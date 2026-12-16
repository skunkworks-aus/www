// The staff workspace: home, my profile, tools and people. Sales pages are in crm.js; customers use dashboard.js.
import { api, el, refreshUser, requireSession, safeUrl, LEVEL_NAMES } from './portal.js';
import { avatar, confirmChange, dueLabel, emptyState, loadProfile, loading, microsoftPrompt, mountShell, pageHead, problemNotice, say, setActive, setCount, show } from './staff-shell.js';
import { OPEN_STAGES, TRAINING_MODULES, byDue, cache, companyHref, daysUntil, findMe, forget, isDue, isMyTraining, isOpen, listItems, ownerOf, ownsLead, signedModules } from './crm-data.js';

const current = requireSession(['staff', 'sales', 'admin']);
const user = current?.user;
const isAdmin = user?.level === 'admin';
const sells = isAdmin || user?.level === 'sales';
const ONBOARDING = 'https://staff.skunkworksau.com/';
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function panel(title, content, more) {
  return el('section', { class: 'staff-panel' }, el('div', { class: 'staff-panel-head' }, el('h2', {}, title), more || null), content);
}

// ---------- Home ----------
async function home() {
  const summary = el('p', { class: 'staff-summary', role: 'status' }, sells ? 'Checking what is due…' : 'Your tools, onboarding and contact details.');
  const work = el('div', { class: 'staff-stack' });
  const side = el('div', { class: 'staff-stack' });
  show('Home', [
    el('header', { class: 'staff-welcome' }, el('div', {}, el('h1', {}, user.name ? `Hi ${user.name.split(' ')[0]}.` : 'Hi there.'), summary),
      el('img', { src: '../assets/skunkie/skunkie-wave.webp', srcset: '../assets/skunkie/skunkie-wave@2x.webp 2x', width: 110, height: 176, alt: '' })),
    el('div', { class: 'staff-columns' }, work, side)
  ]);
  if (sells) side.append(checkupLink());
  side.append(onboarding());
  if (sells) await salesHome(summary, work, side); else await toolsHome(work);
}

async function toolsHome(work) {
  try { work.append(panel('Tools', toolList((await api('tools')).tools), el('a', { href: 'staff.html#tools' }, 'All tools'))); }
  catch (error) { if (error.signedOut) throw error; work.append(problemNotice(error.message, route)); }
  try {
    const profile = await loadProfile();
    work.append(panel('My details', facts(profile), el('a', { href: 'staff.html#profile' }, 'My profile')));
  } catch { /* The profile page explains what went wrong. */ }
}

async function salesHome(summary, work, side) {
  let companies, quotes, calls, training;
  try {
    await findMe();
    [companies, quotes, calls, training] = await Promise.all(['companies', 'quotes', 'calls', 'training'].map(key => listItems(key)));
  } catch (error) {
    summary.textContent = 'Your leads are not loaded yet.';
    work.append(error.needsMicrosoft ? microsoftPrompt('Sign in with your Skunkworks Microsoft account to see your leads here.', 'dashboard.html')
      : problemNotice(error.message, () => { forget(...Object.keys(cache)); route(); }));
    return;
  }
  const leads = isAdmin ? companies : companies.filter(ownsLead);
  const due = leads.filter(isDue).length;
  const late = leads.filter(company => isDue(company) && daysUntil(company.fields.NextStepDue) < 0).length;
  setCount('due', due, 'due');
  const now = due - late;
  summary.textContent = late && now ? `${plural(late, 'follow-up is', 'follow-ups are')} late and ${now} more ${now === 1 ? 'is' : 'are'} due today.`
    : late ? `${plural(late, 'follow-up is', 'follow-ups are')} late.` : now ? `${plural(now, 'follow-up is', 'follow-ups are')} due today.` : 'Nothing is due today.';

  if (isAdmin) {
    const waiting = [
      [quotes.filter(quote => quote.fields.Status === 'Awaiting Raydo').length, 'quote to approve', 'quotes to approve', 'crm.html#quotes'],
      [calls.filter(call => (call.fields.ReviewStatus || 'To review') === 'To review').length, 'call to review', 'calls to review', 'crm.html#calls'],
      [training.filter(row => !row.fields.RaydoSignOff).length, 'training module to sign off', 'training modules to sign off', 'crm.html#training']
    ].filter(([count]) => count);
    work.append(panel('Waiting on an owner', waiting.length
      ? el('ul', { class: 'staff-waiting' }, waiting.map(([count, one, many, href]) => el('li', {}, el('a', { href }, el('strong', {}, count), count === 1 ? one : many))))
      : emptyState('No quotes, calls or training are waiting.')));
  }

  const next = leads.filter(company => isOpen(company) && company.fields.NextStepDue).sort(byDue).slice(0, 6);
  work.append(panel('Next up', next.length
    ? el('ul', { class: 'staff-next' }, next.map(company => el('li', {}, el('a', { href: companyHref(company.id) },
      el('span', {}, el('strong', {}, company.fields.NextStep || 'Decide the next step'), el('small', {}, isAdmin ? `${company.fields.Title}, ${ownerOf(company)}` : company.fields.Title)),
      dueLabel(daysUntil(company.fields.NextStepDue), company.fields.NextStepDue)))))
    : emptyState('No next steps have a date. Open a lead and set one.', el('a', { href: 'crm.html#leads' }, 'Open my leads')),
  next.length ? el('a', { href: 'crm.html#due' }, 'All follow-ups') : null));

  const open = leads.filter(isOpen);
  work.append(panel(isAdmin ? 'Open leads, whole team' : 'Your open leads', open.length ? pipeline(open) : emptyState('No open leads yet.'), open.length ? el('a', { href: isAdmin ? 'crm.html#all' : 'crm.html#leads' }, isAdmin ? 'All businesses' : 'My leads') : null));

  if (!isAdmin) {
    const signed = signedModules(training.filter(isMyTraining)).size;
    if (signed < TRAINING_MODULES) side.prepend(panel('Training', [
      el('p', {}, `${signed} of ${TRAINING_MODULES} modules signed off. You can register new leads once all ${TRAINING_MODULES} are done.`),
      steps(signed, TRAINING_MODULES), el('a', { class: 'button quiet', href: 'crm.html#training' }, 'See my training')]));
  }
}

const steps = (done, total) => el('div', { class: 'staff-steps', 'aria-hidden': 'true' }, Array.from({ length: total }, (_, index) => el('span', { class: index < done ? 'done' : null })));

function pipeline(open) {
  const counts = OPEN_STAGES.map(stage => open.filter(company => (company.fields.Stage || 'New') === stage).length);
  const most = Math.max(...counts);
  return el('dl', { class: 'staff-pipeline' }, OPEN_STAGES.map((stage, index) => {
    const bar = el('span', { class: 'bar', 'aria-hidden': 'true' });
    bar.style.width = `${(counts[index] / most) * 100}%`;
    return el('div', {}, el('dt', {}, stage), el('dd', {}, bar, el('span', {}, counts[index])));
  }));
}

// The link customers book through. referral.js remembers the name after ?ref= and fills in "Referred by" on the form.
function checkupLink() {
  const link = `https://www.skunkworksau.com/checkup.html?ref=${encodeURIComponent(user.email.split('@')[0])}`;
  const field = el('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Your check-up link', onfocus: event => event.target.select() });
  const copy = el('button', { class: 'button', type: 'button', onclick: async () => {
    try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied'; } catch { field.focus(); copy.textContent = 'Press Ctrl+C'; }
    setTimeout(() => { copy.textContent = 'Copy link'; }, 2500);
  } }, 'Copy link');
  return panel('Your check-up link', [el('p', {}, 'Send this to a business. If they book a free check-up on that device within 30 days, the form names you as the person who referred them.'),
    el('div', { class: 'staff-copy' }, field, copy)]);
}
const onboarding = () => panel('Onboarding', [el('p', {}, 'Your checklist and the sales course are on the onboarding site. It asks you to sign in again.'),
  el('a', { class: 'button quiet', href: ONBOARDING }, 'Open onboarding')]);

// ---------- Profile ----------
const ACCESS = {
  staff: ['Open the team’s tools'],
  sales: ['Open the team’s tools', 'See every registered business and change your own', 'Write quotes and send them for approval', 'Upload call recordings'],
  admin: ['Open the team’s tools', 'Reassign leads and approve quotes', 'Review calls and sign off training', 'Change people’s levels and switch accounts off']
};
const METHODS = { email: 'Email code', microsoft: 'Microsoft account', 'microsoft-staff': 'Skunkworks Microsoft account', invited: 'Not signed in yet' };

function detailRows(profile) {
  return [['Email', user.email, `mailto:${user.email}`], ['Phone', profile.phone, `tel:${profile.phone.replace(/[^\d+]/g, '')}`], ['Location', profile.place], ['Job title', profile.title], ['Department', profile.department]];
}
const facts = profile => el('dl', { class: 'staff-facts' }, detailRows(profile).map(([name, value, href]) => el('div', {}, el('dt', {}, name), el('dd', { class: value ? null : 'missing' }, value && href ? el('a', { href }, value) : value || 'Not added'))));

async function profilePage(fresh = false) {
  const role = el('p', { class: 'pass-role' }, LEVEL_NAMES[user.level]);
  const details = el('div', {}, el('p', { class: 'staff-loading', role: 'status' }, 'Getting your details from Microsoft 365…'));
  show('My profile', [pageHead('My profile'), el('div', { class: 'staff-profile' },
    el('section', { class: 'pass', 'aria-label': 'Staff pass' },
      el('div', { class: 'pass-top' }, el('img', { src: '../assets/skunk-mark.png', width: 30, height: 28, alt: '' }), el('span', {}, 'Skunkworks Australia')),
      avatar(user, 'large'), el('h2', {}, user.name || user.email), role, el('p', { class: 'pass-level' }, `${LEVEL_NAMES[user.level]} access`)),
    el('div', { class: 'staff-stack' }, panel('Contact details', details),
      sells ? checkupLink() : null,
      panel('What you can do here', el('ul', { class: 'staff-ticks' }, ACCESS[user.level].map(text => el('li', {}, text)))),
      panel('Sign-in', [el('p', {}, `You are signed in with your ${METHODS[user.method] || 'account'}. Passwords, the authenticator app and devices are managed by Microsoft.`),
        el('a', { class: 'button quiet', href: 'https://mysignins.microsoft.com/security-info' }, 'Check my sign-in security')])))]);
  try {
    const profile = await loadProfile({ fresh });
    if (profile.title) role.textContent = profile.title; else role.remove();
    const missing = detailRows(profile).some(([, value]) => !value);
    details.replaceChildren(
      facts(profile),
      el('p', { class: 'staff-note' }, `These come from your Microsoft 365 account. ${isAdmin ? 'Change them in the Microsoft 365 admin centre.' : missing ? 'Ask an admin to add what is missing.' : 'Ask an admin if something is wrong.'}`),
      el('div', { class: 'staff-actions' }, el('a', { class: 'button quiet', href: 'https://myaccount.microsoft.com/' }, 'Change my photo'),
        isAdmin ? el('a', { class: 'button quiet', href: 'https://admin.microsoft.com/' }, 'Open admin centre') : null,
        el('button', { class: 'button quiet', type: 'button', onclick: () => profilePage(true) }, 'Refresh details')));
  } catch (error) {
    role.remove();
    details.replaceChildren(el('dl', { class: 'staff-facts' }, el('div', {}, el('dt', {}, 'Email'), el('dd', {}, user.email))),
      error.needsMicrosoft ? microsoftPrompt('Sign in with your Skunkworks Microsoft account to show your photo, phone and job title.', 'dashboard.html') : problemNotice(error.message, () => profilePage(true)));
  }
}

// ---------- Tools ----------
function toolList(tools) {
  // The CRM is in the menu already, so it is not repeated here.
  const list = tools.filter(tool => safeUrl(tool.url) && !tool.url.endsWith('/account/crm.html'));
  return list.length ? el('ul', { class: 'staff-tools' }, list.map(tool => el('li', {}, el('a', { href: safeUrl(tool.url), rel: 'noopener' }, el('strong', {}, tool.name), el('span', {}, tool.description)))))
    : emptyState('No tools have been added for your level yet.');
}
async function toolsPage() {
  const { tools } = await api('tools');
  show('Tools', [pageHead('Tools', { intro: 'Software the team uses. Each one opens its own site, and some ask you to sign in with your Skunkworks Microsoft account.' }),
    toolList([...tools, { name: 'Onboarding', description: 'Your checklist and the sales course.', url: ONBOARDING }])]);
}

// ---------- People ----------
const onTeam = person => person.method === 'microsoft-staff' || (person.storedLevel && person.storedLevel !== 'customer') || person.email.endsWith('@skunkworksau.com');
const lastSeen = value => (value ? `Signed in ${new Date(value).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Has not signed in yet');

async function peoplePage() {
  const { users } = await api('users');
  const status = el('p', { class: 'staff-status', role: 'alert' });
  const save = async (body, done) => {
    status.classList.remove('form-error'); status.textContent = 'Saving…';
    try { await api('users', { method: 'PUT', body }); say(done); await peoplePage(); return true; }
    catch (error) { if (error.signedOut) { location.replace('index.html?next=dashboard.html'); return false; } status.textContent = error.message; status.classList.add('form-error'); return false; }
  };
  const row = person => {
    const name = person.name || person.email || 'No name given';
    const team = onTeam(person);
    const level = !team ? null : person.fixedAdmin ? el('span', { class: 'staff-fixed' }, 'Admin (fixed)')
      : el('select', { 'aria-label': `Level for ${name}`, onchange: async event => {
        const picked = event.target.value;
        const sure = picked !== 'admin' || await confirmChange({ title: `Make ${name} an admin?`, text: 'Admins can approve quotes, change anyone’s level and switch accounts off.', action: 'Make admin' });
        if (!sure || !await save({ id: person.id, level: picked }, `${name} is now ${LEVEL_NAMES[picked]}.`)) event.target.value = person.storedLevel || 'customer';
      } }, Object.entries(LEVEL_NAMES).map(([value, label]) => el('option', { value, selected: (person.storedLevel || 'customer') === value }, label)));
    const locked = person.fixedAdmin || person.id === user.id;
    const toggle = locked ? null : el('button', { class: 'button quiet', type: 'button', 'aria-label': `${person.disabled ? 'Switch on' : 'Switch off'} ${name}`, onclick: async () => {
      if (!person.disabled && !await confirmChange({ title: `Switch off ${name}?`, text: 'They lose access straight away. You can switch them back on here.', action: 'Switch off' })) return;
      await save({ id: person.id, disabled: !person.disabled }, `${name} is switched ${person.disabled ? 'on' : 'off'}.`);
    } }, person.disabled ? 'Switch on' : 'Switch off');
    const warning = team && person.method === 'email' ? 'Used an email code, so sees customer pages only' : null;
    return el('li', { class: person.disabled ? 'off' : null, dataset: { find: `${name} ${person.email}`.toLowerCase() } }, avatar(person),
      el('div', { class: 'who' }, el('strong', {}, name, person.id === user.id ? ' (you)' : '', person.disabled ? el('span', { class: 'staff-tag' }, 'Off') : null), person.name && person.email ? el('span', {}, person.email) : null),
      el('span', { class: 'seen' }, warning || lastSeen(person.lastSignIn)), el('div', { class: 'level' }, level), el('div', { class: 'toggle' }, toggle));
  };
  const group = (title, people, empty) => el('section', { class: 'staff-people' }, el('h2', {}, `${title} (${people.length})`), people.length ? el('ul', {}, people.map(row)) : emptyState(empty));
  const none = el('p', { class: 'staff-empty', hidden: true }, 'Nobody matches that search.');
  const search = el('input', { type: 'search', placeholder: 'Search by name or email', 'aria-label': 'Search people', oninput: () => {
    const term = search.value.trim().toLowerCase();
    const rows = [...document.querySelectorAll('[data-find]')];
    rows.forEach(item => { item.hidden = !item.dataset.find.includes(term); });
    none.hidden = !term || rows.some(item => !item.hidden);
  } });
  const add = el('form', { class: 'staff-form inline' },
    el('label', {}, 'Email', el('input', { name: 'email', type: 'email', required: true, maxlength: 160, pattern: '.+@skunkworksau\\.com', title: 'Use their @skunkworksau.com address', placeholder: 'name@skunkworksau.com' })),
    el('label', {}, 'Name', el('input', { name: 'name', maxlength: 100, autocomplete: 'off' })),
    el('label', {}, 'Level', el('select', { name: 'level' }, ['staff', 'sales', 'admin'].map(value => el('option', { value }, LEVEL_NAMES[value])))),
    el('button', { class: 'button', type: 'submit' }, 'Add person'));
  add.addEventListener('submit', async event => {
    event.preventDefault();
    const { email, name, level } = Object.fromEntries(new FormData(add));
    if (level === 'admin' && !await confirmChange({ title: `Make ${name || email} an admin?`, text: 'Admins can approve quotes, change anyone’s level and switch accounts off.', action: 'Add as admin' })) return;
    await save({ email, name, level }, `${name || email} is added.`);
  });
  show('People', [
    pageHead('People', { intro: 'Levels work when someone signs in with their @skunkworksau.com Microsoft account. Everyone else is a customer.' }),
    el('div', { class: 'staff-toolbar' }, search, status),
    group('Team', users.filter(onTeam), 'Nobody is on the team list yet.'), group('Customers', users.filter(person => !onTeam(person)), 'No customers have signed in yet.'), none,
    panel('Add someone to the team', [el('p', {}, 'They need a @skunkworksau.com Microsoft account. Adding them here sets their level before they first sign in.'), add])
  ]);
}

// ---------- Page ----------
const PAGES = { home, profile: () => profilePage(), tools: toolsPage, ...(isAdmin ? { people: peoplePage } : {}) };
async function route() {
  const id = Object.hasOwn(PAGES, location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  setActive(id);
  if (id === 'tools' || id === 'people') loading('Loading…');
  try { await PAGES[id](); } catch (error) {
    if (error.signedOut) { location.replace('index.html?next=dashboard.html'); return; }
    show('Something went wrong', [pageHead('That did not load'), problemNotice(error.message, route)]);
  }
}

if (current) {
  mountShell(user);
  window.addEventListener('hashchange', route);
  route();
  loadProfile().catch(() => {}); // Fills in the photo. The profile page reports any problem.
  // Pick up a level or name change made since this session started.
  refreshUser().then(fresh => { if (fresh.level !== user.level || fresh.name !== user.name) location.reload(); }).catch(error => { if (error.signedOut) location.replace('index.html'); });
}
