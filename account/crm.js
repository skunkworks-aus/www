// Sales CRM: a second screen on the SharePoint Sales Hub, inside the staff workspace. Data comes from crm-data.js.
// Rules from the Sales Hub brief that SharePoint does not enforce (quote approval, training sign-off, lead unlock) are kept here.
import { requireSession, el, safeUrl } from './portal.js';
import { dueLabel, emptyState, loading, microsoftPrompt, mountShell, loadProfile, pageHead, problemNotice, say, setActive, setCount, show } from './staff-shell.js';
import { CHOICE, CrmError, LIST, OPEN_STAGES, PRICES_ARE_PLACEHOLDERS, SITE_URL, TRAINING_MODULES, byDue, cache, companyHref, createItem, createdByMe, dayOf, daysUntil, findMe, forget, graph, isDue, isMyTraining, isOpen, isOwner, isTest, listItems, me, money, normalise, ownerOf, ownsLead, personName, showDate, signedModules, sitePath, siteUsers, toSharePointDate, today, updateItem } from './crm-data.js';

const session = requireSession(['sales', 'admin']);

// ---------- Forms ----------
function field(label, control, hint) {
  return el('label', {}, label, control, hint ? el('small', {}, hint) : null);
}
const input = (name, attrs = {}) => el('input', { name, ...attrs });
const select = (name, options, value, attrs = {}) => el('select', { name, ...attrs }, el('option', { value: '' }, attrs.required ? 'Pick one' : '—'), options.map(o => el('option', { value: o, selected: o === value }, o)));
const textarea = (name, value = '', attrs = {}) => { const t = el('textarea', { name, rows: 3, ...attrs }); t.value = value; return t; };

// A form that runs `action`, shows errors in place and keeps what was typed.
function crmForm(content, submitLabel, action) {
  const error = el('p', { class: 'form-error', role: 'alert' });
  const button = el('button', { class: 'button', type: 'submit' }, submitLabel);
  const form = el('form', { class: 'staff-form' }, content, error, button);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    button.disabled = true; error.textContent = '';
    try { await action(Object.fromEntries(new FormData(form)), form); } catch (e) { error.textContent = e.message; }
    finally { button.disabled = false; }
  });
  return form;
}
const clean = fields => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== '' && v !== null && v !== undefined));

// ---------- Views ----------
// How far a lead has come: one step per open stage, with the stage named beside it.
function stageMark(stage = 'New') {
  const at = OPEN_STAGES.indexOf(stage);
  return el('span', { class: `stage ${stage === 'Won' ? 'won' : stage === 'Lost' ? 'lost' : ''}`.trim() },
    at < 0 ? null : el('span', { class: 'stage-steps', 'aria-hidden': 'true' }, OPEN_STAGES.map((_, index) => el('span', { class: index <= at ? 'done' : null }))), stage);
}
const testTag = item => (isTest(item) ? el('span', { class: 'staff-tag' }, 'TEST') : null);
const place = company => [company.fields.Town, company.fields.State].filter(Boolean).join(', ');

const trainingDone = async () => signedModules((await listItems('training')).filter(isMyTraining)).size >= TRAINING_MODULES;

function companyTable(companies, empty, { owners = false } = {}) {
  if (!companies.length) return emptyState(empty);
  return el('table', { class: `staff-table leads ${owners ? 'owners' : ''}`.trim() },
    el('thead', {}, el('tr', {}, ['Business', 'Stage', 'Next step', 'Due', owners ? 'Owner' : null].filter(Boolean).map(h => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, companies.map(c => el('tr', {},
      el('td', { class: 'name' }, el('a', { href: companyHref(c.id) }, c.fields.Title), testTag(c), el('small', {}, [c.fields.Industry, place(c)].filter(Boolean).join(', '))),
      el('td', { class: 'at' }, stageMark(c.fields.Stage)),
      el('td', { class: 'step' }, c.fields.NextStep || ''),
      el('td', { class: 'when' }, isOpen(c) ? dueLabel(daysUntil(c.fields.NextStepDue), c.fields.NextStepDue) : ''),
      owners ? el('td', { class: 'owner' }, ownerOf(c)) : null))));
}

// Leads with a row of stage buttons above them. Only stages that hold a lead are shown.
function leadsByStage(companies, empty, options) {
  const holder = el('div', {});
  const groups = [['Open', companies.filter(isOpen)], ...CHOICE.Stage.map(stage => [stage, companies.filter(c => (c.fields.Stage || 'New') === stage)]), ['All', companies]].filter(([name, list]) => list.length || name === 'Open');
  const buttons = groups.map(([name, list]) => el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => pick(name) }, name, el('span', {}, list.length)));
  const pick = name => {
    groups.forEach(([group], index) => buttons[index].setAttribute('aria-pressed', String(group === name)));
    holder.replaceChildren(companyTable(groups.find(([group]) => group === name)[1], companies.length ? 'No open leads. Pick another stage to see the rest.' : empty, options));
  };
  pick('Open');
  return [companies.length ? el('div', { class: 'staff-filter', role: 'group', 'aria-label': 'Show leads by stage' }, buttons) : null, holder];
}

const addButton = () => el('a', { class: 'button', href: '#new' }, 'Add a business');
const trainingNotice = () => el('div', { class: 'staff-notice' }, el('p', {}, `You can register new leads once Raydo has signed off all ${TRAINING_MODULES} training modules.`), el('a', { class: 'button quiet', href: '#training' }, 'See my training'));

async function leadsView() {
  const companies = (await listItems('companies')).filter(ownsLead).sort(byDue);
  const unlocked = isOwner || await trainingDone();
  return ['My leads', pageHead('My leads', { action: unlocked ? addButton() : null }), unlocked ? null : trainingNotice(),
    leadsByStage(companies, unlocked ? 'No leads yet. Add the first business you want to talk to.' : 'No leads yet.')];
}
async function dueView() {
  const companies = (await listItems('companies')).filter(c => (isOwner || ownsLead(c)) && isDue(c)).sort(byDue);
  return ['Follow-ups', pageHead('Follow-ups', { intro: isOwner ? 'Due today or late, for the whole team.' : 'Due today or late.' }), companyTable(companies, 'Nothing is due. Leads show here on the day their next step is due.', { owners: isOwner })];
}
async function allView() {
  const companies = (await listItems('companies')).slice().sort((a, b) => a.fields.Title.localeCompare(b.fields.Title));
  const holder = el('div', {}, companyTable(companies, 'No businesses yet.', { owners: true }));
  const search = el('input', { type: 'search', placeholder: 'Search by business or town', 'aria-label': 'Search businesses', oninput: () => {
    const term = normalise(search.value);
    holder.replaceChildren(companyTable(companies.filter(c => normalise(`${c.fields.Title} ${c.fields.Town || ''}`).includes(term)), 'No match, so nobody has registered this business yet.', { owners: true }));
  } });
  return ['All businesses', pageHead('All businesses', { intro: 'Check here before you contact a business. You can open any of them, and change the ones you registered.' }),
    el('div', { class: 'staff-toolbar' }, search), holder];
}

async function newCompanyView() {
  if (!isOwner && !await trainingDone()) return ['Add a business', pageHead('Add a business', { back: { href: '#leads', label: 'my leads' } }), trainingNotice()];
  const companies = await listItems('companies');
  const matches = el('div', { 'aria-live': 'polite' });
  const name = input('Title', { required: true, maxlength: 255, autocomplete: 'off', oninput: () => {
    const term = normalise(name.value);
    const found = term.length < 3 ? [] : companies.filter(c => normalise(c.fields.Title).includes(term) || term.includes(normalise(c.fields.Title)));
    matches.replaceChildren(found.length ? el('div', { class: 'staff-notice' }, el('p', {}, 'Already registered. Check it is not the same business:'),
      el('ul', {}, found.slice(0, 8).map(c => el('li', {}, el('a', { href: companyHref(c.id) }, c.fields.Title), `, ${ownerOf(c)}`)))) : '');
  } });
  return ['Add a business', pageHead('Add a business', { intro: 'The first rep to register a business owns the lead.', back: { href: '#leads', label: 'my leads' } }),
    el('div', { class: 'staff-panel narrow' }, crmForm([
      field('Business name', name, 'The trading name, as the owner would say it.'), matches,
      el('div', { class: 'form-grid' },
        field('Industry', select('Industry', CHOICE.Industry)), field('Source', select('Source', CHOICE.Source)),
        field('Town', input('Town', { maxlength: 255 })), field('State', select('State', CHOICE.State, 'VIC')),
        field('Next step', input('NextStep', { maxlength: 255 })), field('Next step due', input('NextStepDue', { type: 'date' }))),
      field('Notes', textarea('Notes'))
    ], 'Register business', async values => {
      const title = values.Title.trim();
      if (companies.some(c => normalise(c.fields.Title) === normalise(title))) throw new CrmError('This business is already registered to another rep. Ask Raydo.');
      const created = await createItem('companies', clean({ ...values, Title: title, Stage: 'New', NextStepDue: toSharePointDate(values.NextStepDue) }));
      forget('companies');
      location.assign(companyHref(created.id));
    }))];
}

async function companyView(id) {
  const [companies, contacts, activities, quotes, calls] = await Promise.all(['companies', 'contacts', 'activities', 'quotes', 'calls'].map(key => listItems(key)));
  const company = companies.find(c => c.id === id);
  if (!company) return ['Business not found', pageHead('Business not found', { back: { href: '#leads', label: 'my leads' } }), emptyState('It may have been removed from the Sales Hub.')];
  const f = company.fields;
  const mine = ownsLead(company) || isOwner || createdByMe(company);
  const linked = list => list.filter(item => String(item.fields.CompanyLookupId) === String(id));
  const companyContacts = linked(contacts);
  const companyActivities = linked(activities).sort((a, b) => (b.fields.ActivityDate || '').localeCompare(a.fields.ActivityDate || ''));
  const companyQuotes = linked(quotes);
  const companyCalls = linked(calls);
  const site = safeUrl(f.Website?.Url || f.Website);

  const details = mine ? crmForm([
    field('Stage', select('Stage', CHOICE.Stage, f.Stage || 'New', { required: true })),
    field('Next step', input('NextStep', { maxlength: 255, value: f.NextStep || '' })),
    field('Due', input('NextStepDue', { type: 'date', value: dayOf(f.NextStepDue) })),
    field('Notes', textarea('Notes', f.Notes || '')),
    el('details', {}, el('summary', {}, 'Business details'), el('div', { class: 'form-grid' },
      field('Industry', select('Industry', CHOICE.Industry, f.Industry)),
      field('Source', select('Source', CHOICE.Source, f.Source)),
      field('Town', input('Town', { maxlength: 255, value: f.Town || '' })),
      field('State', select('State', CHOICE.State, f.State))))
  ], 'Save changes', async values => {
    await updateItem('companies', id, { ...values, NextStepDue: toSharePointDate(values.NextStepDue), Industry: values.Industry || null, State: values.State || null, Source: values.Source || null });
    forget('companies'); say('Changes saved'); render();
  }) : el('dl', { class: 'staff-facts' },
    [['Next step', f.NextStep], ['Due', showDate(f.NextStepDue)], ['Source', f.Source], ['Notes', f.Notes]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', { class: v ? null : 'missing' }, v || 'Not added'))));

  let reassign = null;
  if (isOwner) {
    const people = await siteUsers();
    reassign = people.length ? crmForm([field('Lead owner', select('OwnerRepLookupId', [], null, { required: true }))], 'Reassign lead', async values => {
      await updateItem('companies', id, { OwnerRepLookupId: values.OwnerRepLookupId }); forget('companies'); say('Lead reassigned'); render();
    }) : null;
    reassign?.querySelector('select').append(...people.map(p => el('option', { value: p.id, selected: p.id === String(f.OwnerRepLookupId || '') }, `${p.name} (${p.email})`)));
  }

  const first = companyContacts.find(contact => contact.fields.ContactPermission !== 'Do not contact' && contact.fields.Phone);
  return [f.Title,
    pageHead(f.Title, { back: { href: mine ? '#leads' : '#all', label: mine ? 'my leads' : 'all businesses' },
      action: first ? el('a', { class: 'button', href: telLink(first.fields.Phone) }, `Call ${first.fields.Title}`) : null,
      intro: [testTag(company), [f.Industry, place(company)].filter(Boolean).join(' in '), `Registered to ${ownerOf(company) || 'unknown'}`, site ? el('a', { href: site, rel: 'noopener' }, 'Website') : null].filter(Boolean).map(part => el('span', {}, part)) }),
    stagePath(f.Stage),
    mine ? null : el('div', { class: 'staff-notice' }, el('p', {}, 'This business is registered to another rep. Only they or Raydo can change it.')),
    el('div', { class: 'staff-columns company' },
      el('div', { class: 'staff-stack' }, el('section', { class: 'staff-panel' }, el('div', { class: 'staff-panel-head' }, el('h2', {}, 'Next step')), details),
        reassign ? el('section', { class: 'staff-panel' }, el('div', { class: 'staff-panel-head' }, el('h2', {}, 'Lead owner')), reassign) : null),
      el('div', { class: 'staff-stack' },
        section('Contacts', companyContacts.map(contactCard), 'Add a contact', mine ? addContactForm(id) : null),
        section('Activity', companyActivities.map(activityCard), 'Log an activity', addActivityForm(company, mine), 'timeline'),
        section('Quotes', companyQuotes.map(quoteCard), 'Write a quote', addQuoteForm(id)),
        section('Call recordings', companyCalls.map(callCard), 'Upload a recording', addCallForm(company))))
  ];
}

// The five open stages in order, with the current one marked. Won and lost leads show their result instead.
function stagePath(stage = 'New') {
  if (!OPEN_STAGES.includes(stage)) return el('p', { class: `stage-result ${stage.toLowerCase()}` }, stage === 'Won' ? 'Won. This business is a customer.' : 'Lost. Change the stage to open it again.');
  const at = OPEN_STAGES.indexOf(stage);
  return el('ol', { class: 'stage-path', 'aria-label': 'Stage' }, OPEN_STAGES.map((name, index) => el('li', { class: index < at ? 'done' : null, 'aria-current': index === at ? 'step' : null }, name)));
}

function section(title, cards, addLabel, form, kind = '') {
  return el('section', { class: 'staff-panel' }, el('div', { class: 'staff-panel-head' }, el('h2', {}, title)),
    cards.length ? el('ul', { class: `staff-cards ${kind}`.trim() }, cards) : el('p', { class: 'staff-note' }, 'None yet.'),
    form ? el('details', { class: 'staff-add' }, el('summary', {}, addLabel), form) : null);
}

const telLink = phone => `tel:${phone.replace(/[^\d+]/g, '')}`;
function contactCard(contact) {
  const f = contact.fields;
  const blocked = f.ContactPermission === 'Do not contact';
  const mail = safeUrl(f.Email ? `mailto:${f.Email.trim()}` : '');
  return el('li', {}, el('div', { class: 'card-top' }, el('strong', {}, f.Title), f.Role ? el('span', {}, f.Role) : null),
    blocked ? el('p', { class: 'staff-late' }, 'Do not contact') : el('div', { class: 'staff-actions' },
      f.Phone ? el('a', { class: 'button quiet', href: telLink(f.Phone) }, `Call ${f.Phone}`) : null, mail ? el('a', { class: 'button quiet', href: mail, title: f.Email }, 'Email') : null),
    f.ContactPermission && !blocked ? el('small', {}, f.ContactPermission) : null);
}
function addContactForm(companyId) {
  return crmForm([
    el('div', { class: 'form-grid' },
      field('Full name', input('Title', { required: true, maxlength: 255 })), field('Role', input('Role', { maxlength: 255 })),
      field('Phone', input('Phone', { type: 'tel', maxlength: 255 })), field('Email', input('Email', { type: 'email', maxlength: 255 }))),
    field('Permission to contact', select('ContactPermission', CHOICE.ContactPermission, null, { required: true }))
  ], 'Save contact', async values => {
    await createItem('contacts', clean({ ...values, CompanyLookupId: String(companyId) })); forget('contacts'); say('Contact added'); render();
  });
}

function activityCard(activity) {
  const f = activity.fields;
  return el('li', {}, el('div', { class: 'card-top' }, el('strong', {}, f.Title), el('span', {}, `${f.Type || 'Note'}, ${showDate(f.ActivityDate)}`)),
    f.Outcome ? el('p', {}, f.Outcome) : null,
    f.NextStep ? el('small', {}, `Next: ${f.NextStep}${f.NextStepDue ? ` by ${showDate(f.NextStepDue)}` : ''}`) : null,
    typeof f.AIScore === 'number' ? el('small', {}, `AI score ${f.AIScore}`) : null);
}
function addActivityForm(company, canUpdateCompany) {
  return crmForm([
    el('div', { class: 'form-grid' },
      field('Summary', input('Title', { required: true, maxlength: 255 })), field('Type', select('Type', CHOICE.ActivityType, 'Call', { required: true })),
      field('Date', input('ActivityDate', { type: 'date', required: true, value: today() })),
      field('Next step', input('NextStep', { maxlength: 255 })), field('Next step due', input('NextStepDue', { type: 'date' }))),
    field('What happened', textarea('Outcome'))
  ], 'Log activity', async values => {
    await createItem('activities', clean({ ...values, CompanyLookupId: String(company.id), ActivityDate: toSharePointDate(values.ActivityDate), NextStepDue: toSharePointDate(values.NextStepDue) }));
    // The brief asks for the company's next step to match the latest activity.
    if (canUpdateCompany && (values.NextStep || values.NextStepDue)) await updateItem('companies', company.id, clean({ NextStep: values.NextStep, NextStepDue: toSharePointDate(values.NextStepDue) }));
    forget('activities', 'companies'); say('Activity logged'); render();
  });
}

const draftLabel = () => (PRICES_ARE_PLACEHOLDERS ? el('span', { class: 'staff-tag' }, 'DRAFT') : null);
function quoteCard(quote, business) {
  const f = quote.fields;
  const actions = [];
  const set = (status, label, extra = {}) => el('button', { type: 'button', class: `button ${['Approved', 'Awaiting Raydo', 'Sent', 'Accepted'].includes(status) ? '' : 'quiet'}`.trim(), onclick: async event => {
    event.target.disabled = true;
    try { await updateItem('quotes', quote.id, { Status: status, ...extra }); forget('quotes'); say(`Quote moved to ${status}`); render(); }
    catch (e) { event.target.after(el('span', { class: 'form-error' }, ` ${e.message}`)); event.target.disabled = false; }
  } }, label);
  const own = createdByMe(quote);
  if (own && f.Status === 'Draft') actions.push(set('Awaiting Raydo', 'Send to Raydo for approval'));
  if (isOwner && f.Status === 'Awaiting Raydo') {
    actions.push(set('Approved', 'Approve', me.siteId ? { ApprovedByLookupId: me.siteId } : {}));
    actions.push(set('Draft', 'Send back to draft'));
  }
  if ((own || isOwner) && f.Status === 'Approved') actions.push(set('Sent', 'Mark as sent to customer'));
  if ((own || isOwner) && f.Status === 'Sent') actions.push(set('Accepted', 'Customer accepted'), set('Lost', 'Lost'));
  const status = f.Status || 'Draft';
  return el('li', {}, business || null,
    el('div', { class: 'card-top' }, el('strong', {}, f.Title, draftLabel()), el('span', { class: `quote-status ${status === 'Accepted' ? 'won' : status === 'Awaiting Raydo' ? 'waiting' : ''}`.trim() }, status)),
    el('p', {}, [f.Offer, f.Quantity ? `× ${f.Quantity}` : '', f.Total !== undefined ? `= ${money(f.Total)} (no GST)` : ''].filter(Boolean).join(' ')),
    f.ApprovedByLookupId ? el('small', {}, `Approved by ${personName(f.ApprovedByLookupId)}`) : null,
    !['Approved', 'Sent', 'Accepted', 'Lost'].includes(status) && own ? el('small', {}, 'Do not send this to the customer until Raydo approves it.') : null,
    actions.length ? el('div', { class: 'staff-actions' }, actions) : null);
}
function addQuoteForm(companyId) {
  const total = el('output', {}, money(0));
  const quantity = input('Quantity', { type: 'number', min: 1, step: 1, value: 1, required: true });
  const unit = input('UnitPrice', { type: 'number', min: 0, step: '0.01', required: true });
  const update = () => { total.textContent = money((Number(quantity.value) || 0) * (Number(unit.value) || 0)); };
  quantity.addEventListener('input', update); unit.addEventListener('input', update);
  const offer = select('Offer', CHOICE.Offer, null, { required: true });
  listItems('products').then(products => {
    offer.addEventListener('change', () => {
      const product = products.find(p => normalise(p.fields.Title) === normalise(offer.value));
      if (product && typeof product.fields.Price === 'number') { unit.value = product.fields.Price; update(); }
    });
  }).catch(() => {});
  return crmForm([
    el('p', { class: 'staff-note' }, 'Prices are placeholders, so every quote is a DRAFT. No GST is charged. Any discount needs Raydo, so every quote goes to Raydo before it is sent.'),
    el('div', { class: 'form-grid' },
      field('Quote name', input('Title', { required: true, maxlength: 255 })), field('Offer', offer),
      field('Quantity', quantity), field('Unit price (AUD)', unit)),
    el('p', { class: 'form-total' }, 'Total ', total)
  ], 'Save and send to Raydo', async values => {
    const q = Number(values.Quantity), p = Number(values.UnitPrice);
    await createItem('quotes', { Title: values.Title, Offer: values.Offer, Quantity: q, UnitPrice: p, Total: Math.round(q * p * 100) / 100, Status: 'Awaiting Raydo', CompanyLookupId: String(companyId) });
    forget('quotes'); say('Quote sent to Raydo'); render();
  });
}

function callCard(call, business) {
  const f = call.fields;
  const link = safeUrl(call.webUrl);
  const title = `${f.CallType || 'Call'}, ${showDate(f.CallDate)}`;
  return el('li', {}, business || null,
    el('div', { class: 'card-top' }, el('strong', {}, link ? el('a', { href: link, rel: 'noopener' }, title) : title), el('span', {}, f.ReviewStatus || 'To review')),
    el('p', {}, [f.Outcome, personName(f.RepLookupId)].filter(Boolean).join(', ')),
    typeof f.CallScore === 'number' || f.BestCall ? el('small', {}, [typeof f.CallScore === 'number' ? `Score ${f.CallScore}` : '', f.BestCall ? 'Best call' : ''].filter(Boolean).join(', ')) : null);
}
function addCallForm(company) {
  const progress = el('progress', { max: 100, value: 0, hidden: true });
  return crmForm([
    el('div', { class: 'form-grid' },
      field('Recording', input('file', { type: 'file', accept: 'audio/*,.m4a,.mp3,.wav,.aac,.amr,.3gp', required: true })),
      field('Call date', input('CallDate', { type: 'date', required: true, value: today() })),
      field('Call type', select('CallType', CHOICE.CallType, null, { required: true })),
      field('Outcome', select('Outcome', CHOICE.CallOutcome, null, { required: true }))),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', name: 'RecordingConsent', value: CHOICE.RecordingConsent, required: true }), ` ${CHOICE.RecordingConsent}.`),
    el('p', { class: 'staff-note' }, 'Recordings are private to the team. Never share them outside Skunkworks.'),
    progress
  ], 'Upload recording', async (values, form) => {
    if (values.RecordingConsent !== CHOICE.RecordingConsent) throw new CrmError('Tick the box to confirm you told the customer the call was recorded.');
    if (!me.siteId) throw new CrmError('Your SharePoint account could not be found. Open the Sales Hub in SharePoint once, then try again.');
    const file = form.file.files[0];
    progress.hidden = false;
    const item = await uploadRecording(file, `${values.CallDate} ${company.fields.Title}`, done => { progress.value = done; });
    await graph(`${sitePath}/lists/${LIST.calls}/items/${item}/fields`, { method: 'PATCH', body: {
      RepLookupId: me.siteId, CompanyLookupId: String(company.id), CallDate: toSharePointDate(values.CallDate),
      CallType: values.CallType, Outcome: values.Outcome, RecordingConsent: CHOICE.RecordingConsent
    } });
    forget('calls'); say('Recording uploaded'); render();
  });
}
// Uploads in 5 MB pieces (call audio is usually over the 4 MB single-upload limit). Returns the list item id.
async function uploadRecording(file, label, onProgress) {
  if (!file) throw new CrmError('Pick the recording file first.');
  if (file.size > 500 * 1024 * 1024) throw new CrmError('That file is over 500 MB. Please trim the recording.');
  const drive = cache.drive || (cache.drive = await graph(`${sitePath}/lists/${LIST.calls}/drive?$select=id`));
  const extension = (/\.[a-z0-9]{1,5}$/i.exec(file.name) || ['.m4a'])[0].toLowerCase();
  const name = `${label.replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80)} ${Date.now().toString(36)}${extension}`;
  const upload = await graph(`/drives/${drive.id}/root:/${encodeURIComponent(name)}:/createUploadSession`, { method: 'POST', body: { item: { '@microsoft.graph.conflictBehavior': 'rename' } } });
  const piece = 320 * 1024 * 16; // must be a multiple of 320 KB
  let result;
  for (let start = 0; start < file.size; start += piece) {
    const end = Math.min(start + piece, file.size);
    const response = await fetch(upload.uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${start}-${end - 1}/${file.size}` }, body: file.slice(start, end) });
    if (!response.ok) throw new CrmError(`The upload stopped (${response.status}). Please try again.`);
    result = await response.json().catch(() => null);
    onProgress(Math.round((end / file.size) * 100));
  }
  const listItem = await graph(`/drives/${drive.id}/items/${result.id}/listItem?$select=id`);
  return listItem.id;
}

// The business a quote or call belongs to, shown on the lists that mix businesses.
async function businessLinks() {
  const companies = await listItems('companies');
  return id => { const company = companies.find(c => String(c.id) === String(id)); return company ? el('a', { class: 'card-business', href: companyHref(id) }, company.fields.Title) : el('span', { class: 'card-business' }, 'Unknown business'); };
}
const cardGroup = (title, cards, empty) => el('section', { class: 'staff-section' }, el('h2', {}, title), cards.length ? el('ul', { class: 'staff-cards grid' }, cards) : emptyState(empty));

async function quotesView() {
  const [quotes, business] = await Promise.all([listItems('quotes'), businessLinks()]);
  const card = quote => quoteCard(quote, business(quote.fields.CompanyLookupId));
  const waiting = quotes.filter(q => q.fields.Status === 'Awaiting Raydo');
  return ['Quotes', pageHead('Quotes', { intro: PRICES_ARE_PLACEHOLDERS ? 'Prices are placeholders until real prices are set, so every quote is a DRAFT. Write a quote from the business’s page.' : 'Write a quote from the business’s page.' }),
    isOwner ? cardGroup('Awaiting approval', waiting.map(card), 'No quotes are waiting.') : null,
    cardGroup(isOwner ? 'Quotes I made' : 'My quotes', quotes.filter(createdByMe).map(card), 'You have not written a quote yet.')];
}

async function callsView() {
  const [calls, business] = await Promise.all([listItems('calls'), businessLinks()]);
  const cards = list => list.map(call => callCard(call, business(call.fields.CompanyLookupId)));
  const mine = calls.filter(c => String(c.fields.RepLookupId || '') === me.siteId || createdByMe(c));
  return ['Calls', pageHead('Calls', { intro: 'Upload a recording from the page of the business you called.' }),
    isOwner ? cardGroup('To review', cards(calls.filter(c => (c.fields.ReviewStatus || 'To review') === 'To review')), 'No calls are waiting for review.') : null,
    cardGroup('My calls', cards(mine), 'You have not uploaded a call yet.'),
    cardGroup('Best calls', cards(calls.filter(c => c.fields.BestCall).sort((a, b) => (b.fields.CallScore || 0) - (a.fields.CallScore || 0))), 'No calls have been picked as best calls yet.')];
}

async function trainingView() {
  const rows = await listItems('training');
  const visible = (isOwner ? rows : rows.filter(isMyTraining))
    .sort((a, b) => personName(a.fields.RepLookupId).localeCompare(personName(b.fields.RepLookupId)) || (a.fields.ModuleNumber || 0) - (b.fields.ModuleNumber || 0));
  const signed = signedModules(visible).size;
  return ['Training', pageHead('Training', { intro: isOwner ? 'Only owners can sign off a module. A module passes at 8 out of 10.' : `${signed} of ${TRAINING_MODULES} modules signed off. You can register new leads once all ${TRAINING_MODULES} are done.`,
    action: el('a', { class: 'button quiet', href: `${SITE_URL}/Sales%20Resources/Training`, rel: 'noopener' }, 'Open the modules') }),
  visible.length ? el('table', { class: 'staff-table training' },
    el('thead', {}, el('tr', {}, [isOwner ? 'Rep' : null, 'Module', 'Quiz score', 'Completed', 'Sign-off'].filter(Boolean).map(h => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, visible.map(row => {
      const f = row.fields;
      const scored = typeof f.QuizScore === 'number';
      const sign = isOwner && !f.RaydoSignOff ? el('button', { type: 'button', class: 'button quiet', onclick: async event => {
        event.target.disabled = true;
        try { await updateItem('training', row.id, { RaydoSignOff: true }); forget('training'); say('Module signed off'); render(); }
        catch (e) { event.target.after(el('span', { class: 'form-error' }, ` ${e.message}`)); event.target.disabled = false; }
      } }, 'Sign off') : null;
      return el('tr', {}, isOwner ? el('td', { class: 'name' }, personName(f.RepLookupId) || f.Title) : null, el('td', { class: 'at' }, `Module ${f.ModuleNumber ?? ''}`),
        el('td', { class: scored && f.QuizScore < 8 ? 'staff-late' : null }, scored ? `${f.QuizScore} out of 10` : 'No score yet'),
        el('td', { class: 'when' }, showDate(f.CompletedDate)), el('td', { class: 'sign' }, f.RaydoSignOff ? el('span', { class: 'stage won' }, 'Signed off') : (sign || 'Waiting for Raydo')));
    }))) : emptyState('No training records yet. Open the modules to start the first one.')];
}

function resourcesView() {
  const folder = path => `${SITE_URL}/Sales%20Resources/${path}`;
  return ['Resources', pageHead('Resources', { intro: 'These open in SharePoint.' }),
    el('ul', { class: 'staff-tools' }, [
      ['Training', 'Modules 1 to 5', folder('Training')],
      ['Scripts', 'What to say on calls', folder('Scripts')],
      ['Playbooks', 'How we run each stage', folder('Playbooks')],
      ['Products', 'One sheet per offer, and the quote calculator', folder('Products')],
      ['Sales Hub', 'The full SharePoint site', SITE_URL]
    ].map(([name, text, href]) => el('li', {}, el('a', { href, rel: 'noopener' }, el('strong', {}, name), el('span', {}, text)))))];
}

// ---------- Page ----------
// Each view returns its title, then what goes on the page.
const VIEWS = { leads: leadsView, due: dueView, all: allView, quotes: quotesView, calls: callsView, training: trainingView, resources: resourcesView, new: newCompanyView, company: companyView };

let renderCount = 0;
async function render() {
  const [wanted, id] = location.hash.slice(1).split('/');
  const view = Object.hasOwn(VIEWS, wanted) ? wanted : 'leads';
  const ticket = ++renderCount;
  setActive(view === 'new' || view === 'company' ? 'leads' : view);
  loading('Loading from SharePoint…');
  let page;
  try {
    await findMe();
    page = await VIEWS[view](id);
    listItems('companies').then(list => setCount('due', list.filter(c => (isOwner || ownsLead(c)) && isDue(c)).length, 'due')).catch(() => {});
  } catch (error) {
    page = ['Sales CRM', pageHead('Sales CRM'), error.needsMicrosoft ? microsoftPrompt(error.message, 'crm.html')
      : problemNotice(error instanceof CrmError ? error.message : `Something went wrong: ${error.message}`, () => { forget(...Object.keys(cache)); render(); })];
  }
  if (ticket !== renderCount) return;
  const [title, ...content] = page;
  show(title, content.flat());
}

if (session) {
  mountShell(session.user);
  window.addEventListener('hashchange', render);
  render();
  loadProfile().catch(() => {}); // Fills in the photo.
}
