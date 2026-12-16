import { api, refreshUser, requireSession, signOut, el, safeUrl, LEVEL_NAMES } from './portal.js';

const current = requireSession();
const ALL = ['customer', 'staff', 'sales', 'admin'];
const TABS = [
  { id: 'overview', label: 'My account', levels: ALL, render: overview },
  { id: 'support', label: 'Get help', levels: ['customer', 'admin'], render: support },
  { id: 'quotes', label: 'Quotes and invoices', levels: ['customer', 'admin'], render: quotes },
  { id: 'services', label: 'My services', levels: ['customer', 'admin'], render: services },
  { id: 'store', label: 'Store orders', levels: ['customer', 'admin'], render: store },
  { id: 'tools', label: 'Tools', levels: ['staff', 'sales', 'admin'], render: tools },
  { id: 'crm', label: 'Sales CRM', levels: ['sales', 'admin'], render: crm },
  { id: 'users', label: 'Users and levels', levels: ['admin'], render: users }
];
const METHODS = { email: 'Email code', microsoft: 'Microsoft (personal or other business)', 'microsoft-staff': 'Skunkworks Microsoft account', invited: 'Not signed in yet' };

const tabList = document.querySelector('#portal-tabs');
const panel = document.querySelector('#portal-panel');
const heading = document.querySelector('#portal-heading');
let user = current?.user;

function problem(error) {
  if (error.signedOut) { location.replace('index.html?next=dashboard.html'); return el('p', {}, 'Signing you out…'); }
  return el('p', { class: 'form-error', role: 'alert' }, error.message);
}

// Staff, sales and admin work in staff.html. Admins can still open the customer tabs from its menu.
const STAFF_PAGES = { overview: 'staff.html', tools: 'staff.html#tools', crm: 'crm.html', users: 'staff.html#people' };
function toStaffSide() {
  if (user.level === 'customer') return false;
  const wanted = TABS.find(tab => tab.id === location.hash.slice(1) && tab.levels.includes(user.level))?.id || 'overview';
  if (!STAFF_PAGES[wanted]) return false;
  location.replace(STAFF_PAGES[wanted]);
  return true;
}

function draw() {
  if (toStaffSide()) return;
  heading.textContent = user.name ? `Hi ${user.name.split(' ')[0]}.` : 'Your account.';
  document.querySelector('#portal-level').textContent = `${LEVEL_NAMES[user.level]} account`;
  const visible = TABS.filter(tab => tab.levels.includes(user.level));
  const wanted = visible.find(tab => tab.id === location.hash.slice(1)) || visible[0];
  tabList.replaceChildren(...visible.map(tab => el('a', {
    href: `#${tab.id}`, role: 'tab', id: `tab-${tab.id}`, 'aria-selected': String(tab === wanted), 'aria-controls': 'portal-panel', class: 'portal-tab'
  }, tab.label)));
  panel.setAttribute('aria-labelledby', `tab-${wanted.id}`);
  panel.replaceChildren(el('p', { class: 'note' }, 'Loading…'));
  Promise.resolve(wanted.render()).then(content => panel.replaceChildren(...[].concat(content))).catch(error => panel.replaceChildren(problem(error)));
}

function overview() {
  return [
    el('h2', {}, 'My account'),
    el('dl', { class: 'portal-facts' },
      el('dt', {}, 'Name'), el('dd', {}, user.name || 'Not given'),
      el('dt', {}, 'Email'), el('dd', {}, user.email || 'Not shared by your Microsoft account'),
      el('dt', {}, 'Account type'), el('dd', {}, LEVEL_NAMES[user.level]),
      el('dt', {}, 'Signed in with'), el('dd', {}, METHODS[user.method] || user.method)),
    user.level === 'customer' && user.method !== 'email'
      ? el('p', { class: 'note' }, 'Skunkworks staff: sign in with your @skunkworksau.com Microsoft account to see your staff tabs.') : null,
    el('button', { class: 'button portal-secondary', type: 'button', onclick: () => { signOut(); location.replace('index.html'); } }, 'Sign out')
  ];
}

const TOPICS = ['Email', 'Computer or device', 'Website', 'Microsoft 365', 'Passwords or sign-in', 'Something else'];
function support() {
  const result = el('p', { class: 'note', role: 'status', hidden: true });
  const error = el('p', { class: 'form-error', role: 'alert' });
  const form = el('form', { class: 'portal-form' },
    el('label', {}, 'What is it about?', el('select', { name: 'topic', required: true }, TOPICS.map(topic => el('option', {}, topic)))),
    el('label', {}, 'What is happening?', el('textarea', { name: 'message', rows: 5, required: true, maxlength: 3000, placeholder: 'What you were doing, what went wrong, and any error message.' })),
    el('label', {}, 'Best phone number (optional)', el('input', { name: 'phone', type: 'tel', maxlength: 40, autocomplete: 'tel' })),
    el('p', { class: 'note' }, `We reply to ${user.email || 'your account email'}. Please never send passwords.`),
    error, el('button', { class: 'button', type: 'submit' }, 'Send to Skunkworks'), result);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = form.querySelector('button');
    button.disabled = true; error.textContent = '';
    try {
      await api('support', { method: 'POST', body: { topic: form.topic.value, message: form.message.value, phone: form.phone.value } });
      form.reset(); result.textContent = 'Sent. We will get back to you, usually within one business day.'; result.hidden = false;
    } catch (e) { error.textContent = e.message; }
    finally { button.disabled = false; }
  });
  return [el('h2', {}, 'Get help'), el('p', {}, 'Tell us what is going wrong and we will get back to you. For anything urgent, call 0493 240 070.'), form];
}

function quotes() {
  return [el('h2', {}, 'Quotes and invoices'), el('p', {}, 'Your quotes and invoices will show here soon. For now, we email them to you.'),
    el('p', {}, el('a', { href: '../contact.html' }, 'Ask about a quote or invoice'))];
}
function services() {
  return [el('h2', {}, 'My services'), el('p', {}, 'The services you have with us (websites, Microsoft 365, support plans) will show here soon.'),
    el('p', {}, el('a', { href: '../services.html' }, 'See what we offer'))];
}
function store() {
  return [el('h2', {}, 'Store orders'),
    el('p', {}, 'Store orders are kept in the Skunkworks store. Sign in there with the same email address and it sends you a code, just like here.'),
    el('a', { class: 'button', href: 'https://store.skunkworksau.com/account' }, 'Open my store account ↗')];
}

async function tools() {
  const { tools: list } = await api('tools');
  if (!list.length) return [el('h2', {}, 'Tools'), el('p', {}, 'No tools have been added for your account yet.')];
  return [el('h2', {}, 'Tools'), el('p', {}, 'The software we have built for the team. Some ask you to sign in with your Skunkworks Microsoft account.'),
    el('ul', { class: 'portal-cards' }, list.map(tool => {
      const href = safeUrl(tool.url);
      return el('li', {}, href ? el('a', { href, rel: 'noopener' }, el('strong', {}, `${tool.name} ↗`), el('span', {}, tool.description)) : el('strong', {}, tool.name));
    }))];
}

function crm() {
  return [el('h2', {}, 'Sales CRM'),
    el('p', {}, 'Your leads, contacts, quotes, calls and training, straight from the Sales Hub in SharePoint.'),
    el('a', { class: 'button', href: 'crm.html' }, 'Open the CRM')];
}

async function users() {
  const { users: list } = await api('users');
  const message = el('p', { role: 'status', class: 'note' });
  const save = async (body, control) => {
    control.disabled = true;
    try { await api('users', { method: 'PUT', body }); message.textContent = 'Saved.'; message.classList.remove('form-error'); }
    catch (error) { message.textContent = error.message; message.classList.add('form-error'); }
    finally { control.disabled = false; }
  };
  const rows = list.map(person => {
    const staffable = person.id.startsWith('email:');
    const level = staffable && !person.fixedAdmin
      ? el('select', { 'aria-label': `Level for ${person.email || person.name}`, onchange: event => save({ id: person.id, level: event.target.value }, event.target) },
        ALL.map(value => el('option', { value, selected: (person.storedLevel || 'customer') === value }, LEVEL_NAMES[value])))
      : el('span', {}, person.fixedAdmin ? 'Admin (fixed)' : 'Customer');
    const off = el('input', { type: 'checkbox', checked: person.disabled, disabled: person.fixedAdmin || person.id === user.id, 'aria-label': `Switch off ${person.email || person.name}`,
      onchange: event => save({ id: person.id, disabled: event.target.checked }, event.target) });
    return el('tr', {}, el('td', {}, person.name || '—'), el('td', {}, person.email || '—'), el('td', {}, METHODS[person.method] || person.method),
      el('td', {}, level), el('td', {}, off), el('td', {}, person.lastSignIn ? new Date(person.lastSignIn).toLocaleString('en-AU') : 'Never'));
  });
  const add = el('form', { class: 'portal-form portal-inline' },
    el('label', {}, 'Email', el('input', { name: 'email', type: 'email', required: true, placeholder: 'name@skunkworksau.com' })),
    el('label', {}, 'Name', el('input', { name: 'name', maxlength: 100 })),
    el('label', {}, 'Level', el('select', { name: 'level' }, ['staff', 'sales', 'admin'].map(value => el('option', { value }, LEVEL_NAMES[value])))),
    el('button', { class: 'button', type: 'submit' }, 'Add person'));
  add.addEventListener('submit', async event => {
    event.preventDefault();
    if (!add.reportValidity()) return;
    await save({ email: add.email.value, name: add.name.value, level: add.level.value }, add.querySelector('button'));
    if (!message.classList.contains('form-error')) draw();
  });
  return [el('h2', {}, 'Users and levels'),
    el('p', {}, 'Staff, sales and admin levels only work when that person signs in with their @skunkworksau.com Microsoft account. Anyone who signs in with an email code, or another Microsoft account, is a customer.'),
    message,
    el('div', { class: 'portal-table' }, el('table', {}, el('thead', {}, el('tr', {}, ['Name', 'Email', 'Signed in with', 'Level', 'Switched off', 'Last sign-in'].map(h => el('th', { scope: 'col' }, h)))), el('tbody', {}, rows))),
    el('h3', {}, 'Add a team member'), add];
}

if (current) {
  window.addEventListener('hashchange', draw);
  draw();
  // Pick up level changes made by an admin since this session started.
  refreshUser().then(fresh => { if (fresh.level !== user.level || fresh.name !== user.name) { user = fresh; draw(); } }).catch(error => { if (error.signedOut) location.replace('index.html'); });
}
