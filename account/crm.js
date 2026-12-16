// Sales CRM: a second screen on the SharePoint Sales Hub. SharePoint is the only place the data lives.
// Every call goes to Microsoft Graph as the signed-in person, so SharePoint's own rules apply:
// reps see every company but can only change records they created. Rules from the Sales Hub brief
// that SharePoint does not enforce (quote approval, training sign-off, lead unlock) are kept here.
import { getGraphToken, microsoftUser, requireSession, startMicrosoft, el, safeUrl } from './portal.js';

const SITE = 'skunkworksaua.sharepoint.com,cdee9bfa-683f-4a99-a53d-f3d9322b4268,891b6a19-f623-45e0-9668-b394cb9ffd95';
const SITE_URL = 'https://skunkworksaua.sharepoint.com/sites/SalesHub';
const LIST = {
  companies: '0506ba3b-abbc-4f35-87b9-406ca6274a43',
  contacts: '1b2e333e-65a7-4822-9fb1-3ac4d249a461',
  activities: 'b01627b7-08f1-4402-8af0-a1b41dbd2d12',
  quotes: 'aaf573dc-a42a-42bb-b2ff-66653f4e7f38',
  products: '4bf247ad-1299-4b97-828c-4efa63f25d9f',
  training: '6e080ae3-40e3-4e1a-a1b0-0727ec171c2d',
  calls: '9448b590-d925-4de7-a574-1207df72a41c'
};
// Choice values must match SharePoint exactly. Never change them here without changing SharePoint and the training notes.
const CHOICE = {
  Industry: ['Trades', 'Retail', 'Hospitality', 'Health', 'Professional services', 'Other'],
  State: ['VIC', 'NSW', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT'],
  Source: ['Company lead', "Rep's network", 'Website', 'Referral', 'Event'],
  Stage: ['New', 'Contacted', 'Check-up booked', 'Check-up done', 'Quote sent', 'Won', 'Lost'],
  ContactPermission: ['Existing relationship', 'Asked and agreed', 'Public business contact', 'Do not contact'],
  ActivityType: ['Call', 'Email', 'Meeting', 'Check-up'],
  Offer: ['Get Online', 'Business Essentials', 'Secure Business', 'Time Saver', 'Skills', 'Microsoft licences'],
  QuoteStatus: ['Draft', 'Awaiting Raydo', 'Approved', 'Sent', 'Accepted', 'Lost'],
  CallType: ['Cold call', 'Follow-up', 'Check-up', 'Quote or close', 'Customer support'],
  CallOutcome: ['No answer or voicemail', 'Not interested', 'Call back later', 'Check-up booked', 'Quote requested', 'Won'],
  RecordingConsent: 'Yes, I told the customer the call was recorded'
};
const PRICES_ARE_PLACEHOLDERS = true; // Set to false once Luca has set real prices in the Products list.
const ZONE = 'Australia/Melbourne';

const session = requireSession(['sales', 'admin']);
const isOwner = session?.user.level === 'admin';
const app = document.querySelector('#crm-app');
const nav = document.querySelector('#crm-nav');
const me = { email: (microsoftUser() || session?.user.email || '').toLowerCase(), siteId: null };
const cache = {};

// ---------- Microsoft Graph ----------
class CrmError extends Error {}
async function graph(path, { method = 'GET', body, headers = {}, raw } = {}) {
  const token = await getGraphToken();
  const url = path.startsWith('https://') ? path : `https://graph.microsoft.com/v1.0${path}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(url, {
      method, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
      headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers }
    });
    if (response.status === 429 && attempt === 0) { await new Promise(r => setTimeout(r, Math.min(10, Number(response.headers.get('Retry-After')) || 3) * 1000)); continue; }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({}));
    if (response.ok) return data;
    const detail = data?.error?.message || '';
    if (/SPDuplicateValuesFoundException|duplicate|unique/i.test(detail)) throw new CrmError('This business is already registered to another rep. Ask Raydo.');
    if (response.status === 403 || /access denied|accessDenied/i.test(detail)) throw new CrmError('SharePoint says you cannot change this record. Reps can only change records they created. Ask Raydo if it needs changing.');
    throw new CrmError(`SharePoint did not accept that (${response.status}). ${detail.slice(0, 200)}`);
  }
  throw new CrmError('SharePoint is busy. Please try again in a minute.');
}
const sitePath = `/sites/${SITE}`;
const isTest = item => /^test\b/i.test(item.fields?.Title || '');

async function listItems(key, { fresh = false } = {}) {
  if (!fresh && cache[key]) return cache[key];
  let next = `${sitePath}/lists/${LIST[key]}/items?expand=fields&$top=500`;
  const items = [];
  while (next) { const page = await graph(next); items.push(...page.value); next = page['@odata.nextLink']; }
  // Test records (names starting with "test") are shown, marked TEST, so the CRM can be tried out safely.
  return (cache[key] = items);
}
const forget = (...keys) => keys.forEach(key => delete cache[key]);
const createItem = (key, fields) => graph(`${sitePath}/lists/${LIST[key]}/items`, { method: 'POST', body: { fields } });
const updateItem = (key, id, fields) => graph(`${sitePath}/lists/${LIST[key]}/items/${id}/fields`, { method: 'PATCH', body: fields });

// Site people, for person columns (written as the site user id, not the Microsoft account id).
async function siteUsers() {
  if (cache.users) return cache.users;
  try {
    const items = [];
    let next = `${sitePath}/lists/${encodeURIComponent('User Information List')}/items?expand=fields(select=Title,EMail,UserName)&$top=500`;
    while (next) { const page = await graph(next); items.push(...page.value); next = page['@odata.nextLink']; }
    cache.users = items.map(item => ({ id: String(item.id), name: item.fields.Title || '', email: String(item.fields.EMail || item.fields.UserName || '').toLowerCase() })).filter(u => u.email);
  } catch { cache.users = []; }
  return cache.users;
}
const personName = id => cache.users?.find(u => u.id === String(id))?.name || (id ? `Person ${id}` : '');

// ---------- Small helpers ----------
const createdByMe = item => (item.createdBy?.user?.email || '').toLowerCase() === me.email;
const ownerOf = company => (company.fields.OwnerRepLookupId ? personName(company.fields.OwnerRepLookupId) : company.createdBy?.user?.displayName || '');
const ownsLead = company => (company.fields.OwnerRepLookupId ? String(company.fields.OwnerRepLookupId) === me.siteId : createdByMe(company));
const canEdit = item => isOwner || createdByMe(item);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
const dayOf = value => (value ? new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date(value)) : '');
const showDate = value => (value ? new Date(value).toLocaleDateString('en-AU', { timeZone: ZONE, day: 'numeric', month: 'short', year: 'numeric' }) : '');
const toSharePointDate = value => (value ? `${value}T02:00:00Z` : null); // 12 or 1 pm in Victoria, so the day never shifts
const money = value => (typeof value === 'number' ? value.toLocaleString('en-AU', { style: 'currency', currency: 'AUD' }) : '');
const normalise = name => String(name || '').toLowerCase().replace(/\bpty\.?\s*ltd\.?\b|\blimited\b|\bltd\.?\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const companyHref = id => `#company/${id}`;

function field(label, control, hint) {
  return el('label', {}, label, control, hint ? el('small', { class: 'crm-hint' }, hint) : null);
}
const input = (name, attrs = {}) => el('input', { name, ...attrs });
const select = (name, options, value, attrs = {}) => el('select', { name, ...attrs }, el('option', { value: '' }, attrs.required ? 'Pick one' : '—'), options.map(o => el('option', { value: o, selected: o === value }, o)));
const textarea = (name, value = '', attrs = {}) => { const t = el('textarea', { name, rows: 3, ...attrs }); t.value = value; return t; };

// A form that runs `action`, shows errors in place and keeps what was typed.
function crmForm(content, submitLabel, action) {
  const error = el('p', { class: 'form-error', role: 'alert' });
  const button = el('button', { class: 'button', type: 'submit' }, submitLabel);
  const form = el('form', { class: 'portal-form' }, content, error, button);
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
const VIEWS = [
  { id: 'leads', label: 'My leads' },
  { id: 'due', label: 'Follow-ups due' },
  { id: 'all', label: 'All businesses' },
  { id: 'quotes', label: isOwner ? 'Quotes' : 'My quotes' },
  { id: 'calls', label: isOwner ? 'Calls' : 'My calls' },
  { id: 'training', label: 'Training' },
  { id: 'resources', label: 'Resources' }
];

async function trainingDone() {
  const rows = await listItems('training');
  const mine = rows.filter(row => String(row.fields.RepLookupId || '') === me.siteId || createdByMe(row));
  return new Set(mine.filter(row => row.fields.RaydoSignOff === true).map(row => Number(row.fields.ModuleNumber))).size >= 5;
}

function companyTable(companies, empty) {
  if (!companies.length) return el('p', { class: 'note' }, empty);
  return el('div', { class: 'portal-table' }, el('table', {},
    el('thead', {}, el('tr', {}, ['Business', 'Stage', 'Next step', 'Due', 'Town', 'Owner'].map(h => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, companies.map(c => {
      const due = dayOf(c.fields.NextStepDue);
      const late = due && due < today() && !['Won', 'Lost'].includes(c.fields.Stage);
      return el('tr', {},
        el('td', {}, el('a', { href: companyHref(c.id) }, c.fields.Title), isTest(c) ? [' ', el('span', { class: 'crm-badge' }, 'TEST')] : null),
        el('td', {}, c.fields.Stage || 'New'), el('td', {}, c.fields.NextStep || ''),
        el('td', { class: late ? 'crm-late' : null }, showDate(c.fields.NextStepDue), late ? ' (late)' : ''),
        el('td', {}, [c.fields.Town, c.fields.State].filter(Boolean).join(', ')), el('td', {}, ownerOf(c)));
    }))));
}
const byDue = (a, b) => (a.fields.NextStepDue || '9999').localeCompare(b.fields.NextStepDue || '9999');

async function leadsView() {
  const companies = (await listItems('companies')).filter(ownsLead).sort(byDue);
  const unlocked = isOwner || await trainingDone();
  return [el('div', { class: 'crm-heading' }, el('h2', {}, 'My leads'), unlocked ? el('a', { class: 'button', href: '#new' }, 'Add a business') : null),
    unlocked ? null : el('p', { class: 'crm-callout' }, 'Leads unlock once Raydo has signed off all 5 training modules. ', el('a', { href: '#training' }, 'See your training')),
    companyTable(companies, 'No leads yet.')];
}
async function dueView() {
  const day = today();
  const companies = (await listItems('companies')).filter(c => (isOwner || ownsLead(c)) && c.fields.NextStepDue && dayOf(c.fields.NextStepDue) <= day && !['Won', 'Lost'].includes(c.fields.Stage)).sort(byDue);
  return [el('h2', {}, isOwner ? 'Follow-ups due (everyone)' : 'Follow-ups due'), companyTable(companies, 'Nothing due. Nice work.')];
}
async function allView() {
  const companies = (await listItems('companies')).slice().sort((a, b) => a.fields.Title.localeCompare(b.fields.Title));
  const holder = el('div', {}, companyTable(companies, 'No businesses yet.'));
  const search = el('input', { type: 'search', placeholder: 'Search by business or town', 'aria-label': 'Search businesses', oninput: () => {
    const term = normalise(search.value);
    holder.replaceChildren(companyTable(companies.filter(c => normalise(`${c.fields.Title} ${c.fields.Town || ''}`).includes(term)), 'No match. The business is not registered yet.'));
  } });
  return [el('h2', {}, 'All businesses'), el('p', {}, 'Every registered business, so you can check whether one is already taken. You can only change your own.'), search, holder];
}

async function newCompanyView() {
  if (!isOwner && !await trainingDone()) return [el('h2', {}, 'Add a business'), el('p', { class: 'crm-callout' }, 'Leads unlock once Raydo has signed off all 5 training modules.')];
  const companies = await listItems('companies');
  const matches = el('div', { 'aria-live': 'polite' });
  const name = input('Title', { required: true, maxlength: 255, autocomplete: 'off', oninput: () => {
    const term = normalise(name.value);
    const found = term.length < 3 ? [] : companies.filter(c => normalise(c.fields.Title).includes(term) || term.includes(normalise(c.fields.Title)));
    matches.replaceChildren(found.length ? el('div', { class: 'crm-callout' }, el('p', {}, 'Already registered (check it is not the same business):'),
      el('ul', {}, found.slice(0, 8).map(c => el('li', {}, el('a', { href: companyHref(c.id) }, c.fields.Title), ` · ${ownerOf(c)}`)))) : '');
  } });
  return [el('h2', {}, 'Add a business'),
    el('p', {}, 'The first rep to register a business owns the lead. Search first so you do not register one twice.'),
    crmForm([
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
      location.hash = companyHref(created.id);
    })];
}

async function companyView(id) {
  const [companies, contacts, activities, quotes, calls] = await Promise.all(['companies', 'contacts', 'activities', 'quotes', 'calls'].map(key => listItems(key)));
  const company = companies.find(c => c.id === id);
  if (!company) return [el('h2', {}, 'Business not found'), el('p', {}, 'It may have been removed, or it is a test record.')];
  const f = company.fields;
  const mine = ownsLead(company) || isOwner || createdByMe(company);
  const linked = list => list.filter(item => String(item.fields.CompanyLookupId) === String(id));
  const companyContacts = linked(contacts);
  const companyActivities = linked(activities).sort((a, b) => (b.fields.ActivityDate || '').localeCompare(a.fields.ActivityDate || ''));
  const companyQuotes = linked(quotes);
  const companyCalls = linked(calls);
  const site = safeUrl(f.Website?.Url || f.Website);

  const details = mine ? crmForm([
    el('div', { class: 'form-grid' },
      field('Stage', select('Stage', CHOICE.Stage, f.Stage || 'New', { required: true })),
      field('Next step', input('NextStep', { maxlength: 255, value: f.NextStep || '' })),
      field('Next step due', input('NextStepDue', { type: 'date', value: dayOf(f.NextStepDue) })),
      field('Industry', select('Industry', CHOICE.Industry, f.Industry)),
      field('Town', input('Town', { maxlength: 255, value: f.Town || '' })),
      field('State', select('State', CHOICE.State, f.State)),
      field('Source', select('Source', CHOICE.Source, f.Source))),
    field('Notes', textarea('Notes', f.Notes || ''))
  ], 'Save changes', async values => {
    await updateItem('companies', id, { ...values, NextStepDue: toSharePointDate(values.NextStepDue), Industry: values.Industry || null, State: values.State || null, Source: values.Source || null });
    forget('companies'); render();
  }) : el('dl', { class: 'portal-facts' },
    ...[['Stage', f.Stage], ['Next step', f.NextStep], ['Due', showDate(f.NextStepDue)], ['Industry', f.Industry], ['Town', [f.Town, f.State].filter(Boolean).join(', ')], ['Source', f.Source], ['Notes', f.Notes]]
      .flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v || '—')]));

  let reassign = null;
  if (isOwner) {
    const people = await siteUsers();
    reassign = people.length ? crmForm([field('Lead owner', select('OwnerRepLookupId', [], null, { required: true }))], 'Reassign lead', async values => {
      await updateItem('companies', id, { OwnerRepLookupId: values.OwnerRepLookupId }); forget('companies'); render();
    }) : null;
    reassign?.querySelector('select').append(...people.map(p => el('option', { value: p.id, selected: p.id === String(f.OwnerRepLookupId || '') }, `${p.name} (${p.email})`)));
  }

  return [
    el('p', {}, el('a', { href: '#leads' }, '← My leads')),
    el('h2', {}, f.Title),
    el('p', { class: 'note' }, `Owned by ${ownerOf(company) || 'unknown'}`, site ? [' · ', el('a', { href: site, rel: 'noopener' }, 'Website ↗')] : ''),
    mine ? null : el('p', { class: 'crm-callout' }, 'This business is registered to another rep. You can see it, but only they or Raydo can change it.'),
    details, reassign,
    section('Contacts', companyContacts.map(contactCard), mine ? addContactForm(id) : null),
    section('Activity', companyActivities.map(activityCard), addActivityForm(company, mine)),
    section('Quotes', companyQuotes.map(quoteCard), addQuoteForm(id)),
    section('Call recordings', companyCalls.map(callCard), addCallForm(company))
  ];
}

function section(title, cards, form) {
  return el('section', { class: 'crm-section' }, el('h3', {}, title),
    cards.length ? el('ul', { class: 'crm-cards' }, cards) : el('p', { class: 'note' }, 'None yet.'),
    form ? el('details', { class: 'crm-add' }, el('summary', {}, `Add ${title.toLowerCase().replace(/s$/, '').replace('activity', 'an activity')}`), form) : null);
}

function contactCard(contact) {
  const f = contact.fields;
  const blocked = f.ContactPermission === 'Do not contact';
  const phone = safeUrl(f.Phone ? `tel:${f.Phone.replace(/[^\d+]/g, '')}` : '');
  const mail = safeUrl(f.Email ? `mailto:${f.Email.trim()}` : '');
  return el('li', {}, el('strong', {}, f.Title), f.Role ? ` · ${f.Role}` : '',
    blocked ? el('p', { class: 'crm-late' }, 'Do not contact') : el('p', {},
      phone ? el('a', { href: phone }, `Call ${f.Phone}`) : '', phone && mail ? ' · ' : '', mail ? el('a', { href: mail }, `Email ${f.Email}`) : ''),
    f.ContactPermission && !blocked ? el('small', { class: 'crm-hint' }, f.ContactPermission) : null);
}
function addContactForm(companyId) {
  return crmForm([
    el('div', { class: 'form-grid' },
      field('Full name', input('Title', { required: true, maxlength: 255 })), field('Role', input('Role', { maxlength: 255 })),
      field('Phone', input('Phone', { type: 'tel', maxlength: 255 })), field('Email', input('Email', { type: 'email', maxlength: 255 }))),
    field('Permission to contact', select('ContactPermission', CHOICE.ContactPermission, null, { required: true }))
  ], 'Save contact', async values => {
    await createItem('contacts', clean({ ...values, CompanyLookupId: String(companyId) })); forget('contacts'); render();
  });
}

function activityCard(activity) {
  const f = activity.fields;
  return el('li', {}, el('strong', {}, `${f.Type || 'Note'}: ${f.Title}`), ` · ${showDate(f.ActivityDate)}`,
    f.Outcome ? el('p', {}, f.Outcome) : null,
    f.NextStep ? el('small', { class: 'crm-hint' }, `Next: ${f.NextStep}${f.NextStepDue ? ` by ${showDate(f.NextStepDue)}` : ''}`) : null,
    typeof f.AIScore === 'number' ? el('small', { class: 'crm-hint' }, `AI score ${f.AIScore}`) : null);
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
    forget('activities', 'companies'); render();
  });
}

const draftLabel = () => (PRICES_ARE_PLACEHOLDERS ? el('span', { class: 'crm-badge' }, 'DRAFT') : null);
function quoteCard(quote) {
  const f = quote.fields;
  const actions = [];
  const set = (status, label, extra = {}) => el('button', { type: 'button', class: 'portal-secondary', onclick: async event => {
    event.target.disabled = true;
    try { await updateItem('quotes', quote.id, { Status: status, ...extra }); forget('quotes'); render(); }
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
  return el('li', {}, el('strong', {}, f.Title), ' ', draftLabel(), el('p', {},
    [f.Offer, f.Quantity ? `× ${f.Quantity}` : '', f.Total !== undefined ? `= ${money(f.Total)} (no GST)` : ''].filter(Boolean).join(' ')),
  el('small', { class: 'crm-hint' }, `Status: ${f.Status || 'Draft'}${f.ApprovedByLookupId ? ` · approved by ${personName(f.ApprovedByLookupId)}` : ''}`),
  actions.length ? el('div', { class: 'crm-actions' }, actions) : null,
  f.Status && !['Approved', 'Sent', 'Accepted', 'Lost'].includes(f.Status) && own ? el('small', { class: 'crm-hint' }, 'Do not send this to the customer until Raydo approves it.') : null);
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
    el('p', { class: 'crm-callout' }, 'Prices are placeholders, so every quote is a DRAFT. No GST is charged. Any discount needs Raydo, so every quote goes to Raydo before it is sent.'),
    el('div', { class: 'form-grid' },
      field('Quote name', input('Title', { required: true, maxlength: 255 })), field('Offer', offer),
      field('Quantity', quantity), field('Unit price (AUD)', unit)),
    el('p', {}, 'Total: ', total)
  ], 'Save and send to Raydo', async values => {
    const q = Number(values.Quantity), p = Number(values.UnitPrice);
    await createItem('quotes', { Title: values.Title, Offer: values.Offer, Quantity: q, UnitPrice: p, Total: Math.round(q * p * 100) / 100, Status: 'Awaiting Raydo', CompanyLookupId: String(companyId) });
    forget('quotes'); render();
  });
}

function callCard(call) {
  const f = call.fields;
  const link = safeUrl(call.webUrl);
  return el('li', {}, link ? el('a', { href: link, rel: 'noopener' }, `${f.CallType || 'Call'} on ${showDate(f.CallDate)} ↗`) : `${f.CallType || 'Call'} on ${showDate(f.CallDate)}`,
    el('p', {}, [f.Outcome, personName(f.RepLookupId)].filter(Boolean).join(' · ')),
    el('small', { class: 'crm-hint' }, `${f.ReviewStatus || 'To review'}${typeof f.CallScore === 'number' ? ` · score ${f.CallScore}` : ''}${f.BestCall ? ' · best call' : ''}`));
}
function addCallForm(company) {
  const progress = el('progress', { max: 100, value: 0, hidden: true });
  return crmForm([
    el('div', { class: 'form-grid' },
      field('Recording', input('file', { type: 'file', accept: 'audio/*,.m4a,.mp3,.wav,.aac,.amr,.3gp', required: true })),
      field('Call date', input('CallDate', { type: 'date', required: true, value: today() })),
      field('Call type', select('CallType', CHOICE.CallType, null, { required: true })),
      field('Outcome', select('Outcome', CHOICE.CallOutcome, null, { required: true }))),
    el('label', { class: 'crm-check' }, el('input', { type: 'checkbox', name: 'RecordingConsent', value: CHOICE.RecordingConsent, required: true }), ` ${CHOICE.RecordingConsent}.`),
    el('p', { class: 'note' }, 'Recordings are private to the team. Never share them outside Skunkworks.'),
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
    forget('calls'); render();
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

async function quotesView() {
  const [quotes, companies] = await Promise.all([listItems('quotes'), listItems('companies')]);
  const name = id => companies.find(c => String(c.id) === String(id))?.fields.Title || 'Unknown business';
  const group = (title, list) => [el('h3', {}, title), list.length ? el('ul', { class: 'crm-cards' }, list.map(q => {
    const card = quoteCard(q); card.prepend(el('a', { href: companyHref(q.fields.CompanyLookupId) }, name(q.fields.CompanyLookupId)), el('br'));
    return card;
  })) : el('p', { class: 'note' }, 'None.')];
  const mine = quotes.filter(createdByMe);
  return [el('h2', {}, isOwner ? 'Quotes' : 'My quotes'), draftLabel() ? el('p', { class: 'note' }, 'Prices are placeholders until Luca sets them, so every quote is a DRAFT.') : null,
    ...(isOwner ? group('Awaiting Raydo', quotes.filter(q => q.fields.Status === 'Awaiting Raydo')) : []),
    ...group(isOwner ? 'Quotes I made' : 'My quotes', mine)];
}

async function callsView() {
  const [calls, companies] = await Promise.all([listItems('calls'), listItems('companies')]);
  const name = id => companies.find(c => String(c.id) === String(id))?.fields.Title || 'Unknown business';
  const show = list => (list.length ? el('ul', { class: 'crm-cards' }, list.map(c => { const card = callCard(c); card.prepend(el('a', { href: companyHref(c.fields.CompanyLookupId) }, name(c.fields.CompanyLookupId)), el('br')); return card; })) : el('p', { class: 'note' }, 'None.'));
  const mine = calls.filter(c => String(c.fields.RepLookupId || '') === me.siteId || createdByMe(c));
  return [el('h2', {}, isOwner ? 'Calls' : 'My calls'), el('p', {}, 'Upload a recording from the business page it belongs to.'),
    ...(isOwner ? [el('h3', {}, 'To review'), show(calls.filter(c => (c.fields.ReviewStatus || 'To review') === 'To review'))] : []),
    el('h3', {}, isOwner ? 'My calls' : 'Recorded calls'), show(mine),
    el('h3', {}, 'Best calls'), show(calls.filter(c => c.fields.BestCall).sort((a, b) => (b.fields.CallScore || 0) - (a.fields.CallScore || 0)))];
}

async function trainingView() {
  const rows = await listItems('training');
  const visible = (isOwner ? rows : rows.filter(row => String(row.fields.RepLookupId || '') === me.siteId || createdByMe(row)))
    .sort((a, b) => personName(a.fields.RepLookupId).localeCompare(personName(b.fields.RepLookupId)) || (a.fields.ModuleNumber || 0) - (b.fields.ModuleNumber || 0));
  const signed = new Set(visible.filter(r => r.fields.RaydoSignOff).map(r => Number(r.fields.ModuleNumber)));
  return [el('h2', {}, 'Training'),
    isOwner ? el('p', {}, 'Only owners can sign off a module. A module passes at 8 out of 10.') : el('p', {}, `${signed.size} of 5 modules signed off. Leads unlock at 5.`),
    visible.length ? el('div', { class: 'portal-table' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Rep', 'Module', 'Quiz score', 'Completed', 'Raydo sign-off'].map(h => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, visible.map(row => {
        const f = row.fields;
        const passed = typeof f.QuizScore === 'number' && f.QuizScore >= 8;
        const sign = isOwner && !f.RaydoSignOff ? el('button', { type: 'button', class: 'portal-secondary', onclick: async event => {
          event.target.disabled = true;
          try { await updateItem('training', row.id, { RaydoSignOff: true }); forget('training'); render(); }
          catch (e) { event.target.after(el('span', { class: 'form-error' }, ` ${e.message}`)); event.target.disabled = false; }
        } }, 'Sign off') : null;
        return el('tr', {}, el('td', {}, personName(f.RepLookupId) || f.Title), el('td', {}, f.ModuleNumber ?? ''),
          el('td', { class: passed ? null : 'crm-late' }, typeof f.QuizScore === 'number' ? `${f.QuizScore}/10` : '—'),
          el('td', {}, showDate(f.CompletedDate)), el('td', {}, f.RaydoSignOff ? 'Signed off' : (sign || 'Waiting')));
      })))) : el('p', { class: 'note' }, 'No training records yet. Your modules are in Resources.')];
}

function resourcesView() {
  const folder = path => `${SITE_URL}/Sales%20Resources/${path}`;
  return [el('h2', {}, 'Sales resources'), el('p', {}, 'These open in SharePoint. They are read only here.'),
    el('ul', { class: 'portal-cards' }, [
      ['Training', 'Modules 1 to 5', folder('Training')],
      ['Scripts', 'What to say on calls', folder('Scripts')],
      ['Playbooks', 'How we run each stage', folder('Playbooks')],
      ['Products', 'One sheet per offer, and the quote calculator', folder('Products')],
      ['Sales Hub', 'The full SharePoint site', SITE_URL]
    ].map(([name, text, href]) => el('li', {}, el('a', { href, rel: 'noopener' }, el('strong', {}, `${name} ↗`), el('span', {}, text)))))];
}

// ---------- Page ----------
function needsMicrosoft(message) {
  const error = el('p', { class: 'form-error', role: 'alert' });
  return [el('h2', {}, 'Sign in with Microsoft'), el('p', {}, message),
    el('button', { class: 'button', type: 'button', onclick: () => startMicrosoft({ next: 'crm.html' }).catch(e => { error.textContent = e.message; }) }, 'Continue with Microsoft'), error];
}

let renderCount = 0;
async function render() {
  const [view, id] = location.hash.slice(1).split('/');
  const active = VIEWS.find(v => v.id === view)?.id || (view === 'company' || view === 'new' ? null : 'leads');
  nav.replaceChildren(...VIEWS.map(v => el('a', { href: `#${v.id}`, class: 'portal-tab', 'aria-current': v.id === active ? 'page' : null }, v.label)));
  const ticket = ++renderCount;
  app.replaceChildren(el('p', { class: 'note' }, 'Loading from SharePoint…'));
  let content;
  try {
    if (me.siteId === null) { const people = await siteUsers(); me.siteId = people.find(p => p.email === me.email)?.id || ''; }
    content = view === 'company' ? await companyView(id)
      : view === 'new' ? await newCompanyView()
        : await ({ leads: leadsView, due: dueView, all: allView, quotes: quotesView, calls: callsView, training: trainingView, resources: resourcesView }[active])();
  } catch (error) {
    if (error.needsMicrosoft) content = needsMicrosoft(error.message);
    else content = [el('p', { class: 'form-error', role: 'alert' }, error instanceof CrmError ? error.message : `Something went wrong: ${error.message}`), el('button', { type: 'button', class: 'portal-secondary', onclick: () => { Object.keys(cache).forEach(k => forget(k)); render(); } }, 'Try again')];
  }
  if (ticket === renderCount) app.replaceChildren(...[].concat(content).filter(Boolean));
}

if (session) {
  window.addEventListener('hashchange', render);
  render();
}
