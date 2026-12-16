// The frame around every staff page: sidebar, phone bars, the signed-in person, and a few shared pieces.
// Used by staff.js and crm.js. Customers never see it; their account is dashboard.html.
import { CONFIG, el, getGraphToken, session, signOut, startMicrosoft, LEVEL_NAMES } from './portal.js';

// ---------- Icons ----------
const SHAPES = {
  home: 'M4 11l8-7 8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z',
  leads: 'M4 20V9l8-5 8 5v11M4 20h16M9 20v-5h6v5M9 10.5h.01M15 10.5h.01',
  due: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 3v4M16 3v4M4 10h16M9 15l2 2 4-4',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 21 21',
  quotes: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5',
  calls: 'M5 4h4l1.5 5-2 1.5a12 12 0 0 0 5 5l1.5-2 5 1.5v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  training: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6',
  resources: 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',
  tools: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  people: 'M9 5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM2.5 20v-1a6.5 6.5 0 0 1 13 0v1M16 5.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 5v1',
  profile: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21v-1a8 8 0 0 1 16 0v1',
  customer: 'M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6',
  theme: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
  signout: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18'
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', SHAPES[name]);
  svg.append(path);
  return svg;
}

// ---------- Menu ----------
const SALES = ['sales', 'admin'];
const MENU = [
  { items: [
    { id: 'home', label: 'Home', icon: 'home', href: 'staff.html#home' },
    { id: 'profile', label: 'My profile', icon: 'profile', href: 'staff.html#profile' }
  ] },
  { title: 'Sales', levels: SALES, items: [
    { id: 'leads', label: 'My leads', icon: 'leads', href: 'crm.html#leads' },
    { id: 'due', label: 'Follow-ups', icon: 'due', href: 'crm.html#due' },
    { id: 'all', label: 'All businesses', icon: 'search', href: 'crm.html#all' },
    { id: 'quotes', label: 'Quotes', icon: 'quotes', href: 'crm.html#quotes' },
    { id: 'calls', label: 'Calls', icon: 'calls', href: 'crm.html#calls' },
    { id: 'training', label: 'Training', icon: 'training', href: 'crm.html#training' },
    { id: 'resources', label: 'Resources', icon: 'resources', href: 'crm.html#resources' }
  ] },
  { title: 'Team', items: [
    { id: 'tools', label: 'Tools', icon: 'tools', href: 'staff.html#tools' },
    { id: 'people', label: 'People', icon: 'people', href: 'staff.html#people', levels: ['admin'] }
  ] }
];
const PHONE = { staff: ['home', 'tools', 'profile'], sales: ['home', 'leads', 'due', 'quotes'], admin: ['home', 'due', 'quotes', 'people'] };

const allowed = (entry, level) => !entry.levels || entry.levels.includes(level);
const links = () => document.querySelectorAll('[data-menu]');

function menuLink(item) {
  return el('a', { class: 'staff-link', href: item.href, dataset: { menu: item.id } }, icon(item.icon), el('span', {}, item.label));
}

// Fills the frame in staff.html and crm.html. Call once per page.
export function mountShell(user) {
  const sidebar = document.querySelector('#staff-sidebar');
  const groups = MENU.filter(group => allowed(group, user.level)).map(group => el('div', { class: 'staff-group' },
    group.title ? el('h2', {}, group.title) : null,
    group.items.filter(item => allowed(item, user.level)).map(menuLink)));
  const theme = el('button', { class: 'staff-link', type: 'button', onclick: () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('skunkworks-theme', next); } catch {}
    nameTheme();
  } }, icon('theme'), el('span', {}));
  const nameTheme = () => { theme.lastChild.textContent = document.documentElement.dataset.theme === 'light' ? 'Use dark theme' : 'Use light theme'; };
  nameTheme();

  sidebar.replaceChildren(
    el('div', { class: 'staff-brand' },
      el('a', { href: '../index.html', 'aria-label': 'Skunkworks Australia website' }, el('img', { src: '../assets/skunk-mark.png', width: 34, height: 31, alt: '' }), el('span', {}, el('strong', {}, 'Skunkworks'), el('small', {}, 'Australia staff'))),
      el('button', { class: 'staff-icon-button staff-close', type: 'button', 'aria-label': 'Close menu', onclick: () => sidebar.hidePopover() }, icon('close'))),
    el('nav', { 'aria-label': 'Staff' }, groups),
    el('div', { class: 'staff-foot' },
      user.level === 'admin' ? el('a', { class: 'staff-link', href: 'dashboard.html#support' }, icon('customer'), el('span', {}, 'See customer pages')) : null,
      theme,
      el('button', { class: 'staff-link', type: 'button', onclick: leave }, icon('signout'), el('span', {}, 'Sign out')),
      el('a', { class: 'staff-me', href: 'staff.html#profile' }, avatar(user), el('span', {}, el('strong', {}, user.name || user.email), el('small', {}, LEVEL_NAMES[user.level])))));
  sidebar.addEventListener('click', event => { if (event.target.closest('a') && sidebar.matches(':popover-open')) sidebar.hidePopover(); });

  // The sidebar is always on screen on a computer. On a phone or tablet it opens over the page.
  const wide = matchMedia('(min-width:1000px)');
  const place = () => { if (wide.matches) sidebar.removeAttribute('popover'); else sidebar.setAttribute('popover', 'auto'); };
  wide.addEventListener('change', place);
  place();
  document.querySelector('#staff-menu').append(icon('menu'));
  document.querySelector('#staff-menu').addEventListener('click', () => sidebar.showPopover());

  const items = MENU.flatMap(group => group.items);
  document.querySelector('#staff-phone').replaceChildren(...PHONE[user.level].map(id => menuLink(items.find(item => item.id === id))));
}

function leave() {
  try { sessionStorage.removeItem(PHOTO); } catch {}
  signOut();
  location.replace('index.html');
}

export function setActive(id) {
  links().forEach(link => { if (link.dataset.menu === id) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
}
export function setCount(id, count, meaning) {
  links().forEach(link => {
    if (link.dataset.menu !== id) return;
    link.querySelector('.staff-count')?.remove();
    if (count) link.append(el('span', { class: 'staff-count' }, count, el('span', { class: 'sr-only' }, ` ${meaning}`)));
  });
}

// Puts a page on screen. After the first page, focus moves to the new heading so keyboard and screen reader users land on it.
// Redrawing the same page (after a save) keeps the reader where they were.
let shownAt = null;
export function show(title, content) {
  const main = document.querySelector('#main');
  document.title = `${title} | Skunkworks Australia staff`;
  const top = scrollY;
  main.replaceChildren(...[].concat(content).filter(Boolean));
  if (shownAt === location.hash) scrollTo(0, top);
  else if (shownAt !== null) { scrollTo(0, 0); const heading = main.querySelector('h1'); if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); } }
  shownAt = location.hash;
}
export function loading(text) {
  if (shownAt !== location.hash) document.querySelector('#main').replaceChildren(el('p', { class: 'staff-loading', role: 'status' }, text));
}

// A short message at the bottom of the screen after something is saved.
let quiet;
export function say(text) {
  const note = document.querySelector('#staff-said');
  note.textContent = text;
  clearTimeout(quiet);
  quiet = setTimeout(() => { note.textContent = ''; }, 4000);
}

export function pageHead(title, { intro, back, action } = {}) {
  return el('header', { class: 'staff-head' },
    back ? el('a', { class: 'staff-back', href: back.href }, `Back to ${back.label}`) : null,
    el('div', { class: 'staff-head-row' }, el('h1', {}, title), action || null),
    intro ? el('p', {}, intro) : null);
}

// ---------- People ----------
export function initials(person) {
  const words = (person.name || person.email || '?').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((words[0]?.[0] || '?') + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase();
}
export function avatar(person, size = '') {
  const own = session()?.user.id === person.id;
  const node = el('span', { class: `staff-avatar ${size}`.trim(), 'aria-hidden': 'true', ...(own ? { dataset: { own: size || 'small' } } : {}) }, initials(person));
  const photo = own && savedPhoto();
  if (photo) usePhoto(node, photo);
  return node;
}
const usePhoto = (node, photo) => node.replaceChildren(el('img', { src: photo, alt: '' }));

// Job title, phone, place and photo come from the person's own Microsoft 365 account. The details are kept in memory only.
// The photo is kept for this browser tab, so it does not flicker between pages.
const PHOTO = 'skw.staff-photo';
function savedPhoto() {
  try { const saved = JSON.parse(sessionStorage.getItem(PHOTO) || 'null'); return saved?.id === session()?.user.id ? saved.photo : ''; } catch { return ''; }
}
let known = null;
let asking = null;
export async function loadProfile({ fresh = false } = {}) {
  if (known && !fresh) return known;
  asking ??= askMicrosoft().finally(() => { asking = null; });
  return asking;
}
async function askMicrosoft() {
  const headers = { Authorization: `Bearer ${await getGraphToken(CONFIG.profileScope)}` };
  const response = await fetch('https://graph.microsoft.com/v1.0/me?$select=displayName,jobTitle,department,officeLocation,mobilePhone,businessPhones', { headers });
  if (!response.ok) throw new Error('Microsoft 365 did not send your details. Try again in a minute.');
  const details = await response.json();
  known = { title: details.jobTitle || '', department: details.department || '', place: details.officeLocation || '', phone: details.mobilePhone || details.businessPhones?.[0] || '' };
  let photo = '';
  try {
    const picture = await fetch('https://graph.microsoft.com/v1.0/me/photos/240x240/$value', { headers });
    if (picture.ok) photo = await asDataUrl(await picture.blob());
  } catch { /* No photo: the initials stay. */ }
  try { sessionStorage.setItem(PHOTO, JSON.stringify({ id: session()?.user.id, photo })); } catch {}
  if (photo) document.querySelectorAll('.staff-avatar[data-own]').forEach(node => usePhoto(node, photo));
  return known;
}
const asDataUrl = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });

// ---------- Shared pieces ----------
export function microsoftPrompt(message, next) {
  const error = el('p', { class: 'form-error', role: 'alert' });
  return el('div', { class: 'staff-notice' }, el('p', {}, message),
    el('button', { class: 'button', type: 'button', onclick: () => startMicrosoft({ next }).catch(problem => { error.textContent = problem.message; }) }, 'Continue with Microsoft'), error);
}
export function problemNotice(message, retry) {
  return el('div', { class: 'staff-notice', role: 'alert' }, el('p', {}, message), el('button', { class: 'button quiet', type: 'button', onclick: retry }, 'Try again'));
}
export const emptyState = (text, link) => el('div', { class: 'staff-empty' }, el('p', {}, text), link || null);

// Asks before something that takes access away or gives a lot of it. Resolves to true or false.
export function confirmChange({ title, text, action }) {
  return new Promise(resolve => {
    const dialog = el('dialog', { class: 'staff-dialog', 'aria-labelledby': 'confirm-title' },
      el('h2', { id: 'confirm-title' }, title), el('p', {}, text),
      el('form', { method: 'dialog', class: 'staff-actions' }, el('button', { class: 'button', value: 'yes' }, action), el('button', { class: 'button quiet', value: 'no', autofocus: true }, 'Cancel')));
    dialog.addEventListener('close', () => { resolve(dialog.returnValue === 'yes'); dialog.remove(); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// "3 days late", "Today", "Friday", "25 Dec": how soon something is, with the full date on hover.
export function dueLabel(days, value) {
  if (days === null) return el('span', { class: 'staff-due none' }, 'No date');
  const date = new Date(value);
  const text = days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} late` : days === 0 ? 'Today' : days === 1 ? 'Tomorrow'
    : date.toLocaleDateString('en-AU', days < 7 ? { weekday: 'long', timeZone: 'Australia/Melbourne' } : { day: 'numeric', month: 'short', timeZone: 'Australia/Melbourne' });
  return el('time', { class: `staff-due ${days < 0 ? 'late' : days === 0 ? 'now' : ''}`.trim(), datetime: value, title: date.toLocaleDateString('en-AU', { dateStyle: 'full', timeZone: 'Australia/Melbourne' }) }, text);
}
