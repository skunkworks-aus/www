// The Sales Hub data layer, shared by the staff home page and the sales CRM. SharePoint is the only place the data lives.
// Every call goes to Microsoft Graph as the signed-in person, so SharePoint's own rules apply:
// reps see every company but can only change records they created.
import { getGraphToken, microsoftUser, requireSession } from './portal.js';

const SITE = 'skunkworksaua.sharepoint.com,cdee9bfa-683f-4a99-a53d-f3d9322b4268,891b6a19-f623-45e0-9668-b394cb9ffd95';
export const SITE_URL = 'https://skunkworksaua.sharepoint.com/sites/SalesHub';
export const LIST = {
  companies: '0506ba3b-abbc-4f35-87b9-406ca6274a43',
  contacts: '1b2e333e-65a7-4822-9fb1-3ac4d249a461',
  activities: 'b01627b7-08f1-4402-8af0-a1b41dbd2d12',
  quotes: 'aaf573dc-a42a-42bb-b2ff-66653f4e7f38',
  products: '4bf247ad-1299-4b97-828c-4efa63f25d9f',
  training: '6e080ae3-40e3-4e1a-a1b0-0727ec171c2d',
  calls: '9448b590-d925-4de7-a574-1207df72a41c'
};
// Choice values must match SharePoint exactly. Never change them here without changing SharePoint and the training notes.
export const CHOICE = {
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
export const PRICES_ARE_PLACEHOLDERS = true; // Set to false once real prices are set in the Products list.
const ZONE = 'Australia/Melbourne';

export const session = requireSession(['staff', 'sales', 'admin']);
export const isOwner = session?.user.level === 'admin';
export const me = { email: (microsoftUser() || session?.user.email || '').toLowerCase(), siteId: null };
export const cache = {};

// ---------- Microsoft Graph ----------
export class CrmError extends Error {}
export async function graph(path, { method = 'GET', body, headers = {}, raw } = {}) {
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
export const sitePath = `/sites/${SITE}`;
export const isTest = item => /^test\b/i.test(item.fields?.Title || '');

export async function listItems(key, { fresh = false } = {}) {
  if (!fresh && cache[key]) return cache[key];
  let next = `${sitePath}/lists/${LIST[key]}/items?expand=fields&$top=500`;
  const items = [];
  while (next) { const page = await graph(next); items.push(...page.value); next = page['@odata.nextLink']; }
  // Test records (names starting with "test") are shown, marked TEST, so the CRM can be tried out safely.
  return (cache[key] = items);
}
export const forget = (...keys) => keys.forEach(key => delete cache[key]);
export const createItem = (key, fields) => graph(`${sitePath}/lists/${LIST[key]}/items`, { method: 'POST', body: { fields } });
export const updateItem = (key, id, fields) => graph(`${sitePath}/lists/${LIST[key]}/items/${id}/fields`, { method: 'PATCH', body: fields });

// Site people, for person columns (written as the site user id, not the Microsoft account id).
export async function siteUsers() {
  if (cache.users) return cache.users;
  try {
    const items = [];
    let next = `${sitePath}/lists/${encodeURIComponent('User Information List')}/items?expand=fields(select=Title,EMail,UserName)&$top=500`;
    while (next) { const page = await graph(next); items.push(...page.value); next = page['@odata.nextLink']; }
    cache.users = items.map(item => ({ id: String(item.id), name: item.fields.Title || '', email: String(item.fields.EMail || item.fields.UserName || '').toLowerCase() })).filter(u => u.email);
  } catch { cache.users = []; }
  return cache.users;
}
export const personName = id => cache.users?.find(u => u.id === String(id))?.name || (id ? `Person ${id}` : '');

// ---------- Small helpers ----------
export const createdByMe = item => (item.createdBy?.user?.email || '').toLowerCase() === me.email;
export const ownerOf = company => (company.fields.OwnerRepLookupId ? personName(company.fields.OwnerRepLookupId) : company.createdBy?.user?.displayName || '');
export const ownsLead = company => (company.fields.OwnerRepLookupId ? String(company.fields.OwnerRepLookupId) === me.siteId : createdByMe(company));
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
export const dayOf = value => (value ? new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date(value)) : '');
export const showDate = value => (value ? new Date(value).toLocaleDateString('en-AU', { timeZone: ZONE, day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const toSharePointDate = value => (value ? `${value}T02:00:00Z` : null); // 12 or 1 pm in Victoria, so the day never shifts
export const money = value => (typeof value === 'number' ? value.toLocaleString('en-AU', { style: 'currency', currency: 'AUD' }) : '');
export const normalise = name => String(name || '').toLowerCase().replace(/\bpty\.?\s*ltd\.?\b|\blimited\b|\bltd\.?\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const companyHref = id => `crm.html#company/${id}`;

// Finds the signed-in person's SharePoint user id once, so "my" leads, quotes and training can be matched.
export async function findMe() {
  if (me.siteId === null) me.siteId = (await siteUsers()).find(person => person.email === me.email)?.id || '';
}

export const OPEN_STAGES = CHOICE.Stage.filter(stage => !['Won', 'Lost'].includes(stage));
export const isOpen = company => OPEN_STAGES.includes(company.fields.Stage || 'New');
export const byDue = (a, b) => (a.fields.NextStepDue || '9999').localeCompare(b.fields.NextStepDue || '9999');

// Whole days from today (Victoria) to a SharePoint date: negative is late, 0 is today, null is no date.
export function daysUntil(value) {
  return value ? Math.round((Date.parse(dayOf(value)) - Date.parse(today())) / 864e5) : null;
}
export const isDue = company => isOpen(company) && company.fields.NextStepDue && daysUntil(company.fields.NextStepDue) <= 0;

export const TRAINING_MODULES = 5;
export const isMyTraining = row => String(row.fields.RepLookupId || '') === me.siteId || createdByMe(row);
export const signedModules = rows => new Set(rows.filter(row => row.fields.RaydoSignOff === true).map(row => Number(row.fields.ModuleNumber)));
