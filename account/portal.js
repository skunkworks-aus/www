// Shared sign-in code for the account pages. No libraries: the site's security policy only runs our own files.
// Signing in gives a session from the Skunkworks sign-in service (forms.skunkworksau.com/api/portal).
// Microsoft sign-in also keeps a Microsoft refresh token in this browser so the sales CRM can reach SharePoint
// as the signed-in person.

export const CONFIG = {
  api: 'https://forms.skunkworksau.com/api/portal',
  // The "Skunkworks website sign-in" app registration (forms-api SETUP.md section 7a). Empty = Microsoft sign-in is off.
  clientId: '0f3909fb-95c6-41ba-974f-1b4a40883156',
  staffTenant: 'f7f0604a-e2ff-497c-bf84-b55067aad631',
  graphScope: 'https://graph.microsoft.com/Sites.ReadWrite.All https://graph.microsoft.com/User.Read offline_access',
  profileScope: 'https://graph.microsoft.com/User.Read offline_access'
};

const SESSION = 'skw.session';
const MICROSOFT = 'skw.microsoft';
const PENDING = 'skw.pending';
const store = {
  get(key, where = localStorage) { try { return JSON.parse(where.getItem(key) || 'null'); } catch { return null; } },
  set(key, value, where = localStorage) { try { where.setItem(key, JSON.stringify(value)); } catch {} },
  drop(key, where = localStorage) { try { where.removeItem(key); } catch {} }
};

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomText = (size = 32) => b64url(crypto.getRandomValues(new Uint8Array(size)));
export const decodeJwt = token => {
  try { return JSON.parse(decodeURIComponent(escape(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch { return null; }
};

// The account folder's address, which is also the Microsoft redirect address.
export const accountBase = () => location.origin + location.pathname.replace(/[^/]*$/, '');

export function session() {
  const saved = store.get(SESSION);
  if (!saved?.token) return null;
  const claims = decodeJwt(saved.token);
  if (!claims?.exp || claims.exp * 1000 < Date.now() + 30000) { store.drop(SESSION); return null; }
  return saved;
}

export function signOut() {
  store.drop(SESSION);
  store.drop(MICROSOFT);
  store.drop(PENDING, sessionStorage);
}

function keep(result) {
  store.set(SESSION, { token: result.token, user: result.user });
  return result.user;
}

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const current = session();
    if (!current) throw Object.assign(new Error('Please sign in again.'), { signedOut: true });
    headers.Authorization = `Bearer ${current.token}`;
  }
  let response;
  try {
    response = await fetch(`${CONFIG.api}/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  } catch {
    throw new Error('We could not reach the sign-in service. Please check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && auth) { signOut(); throw Object.assign(new Error(data.message || 'Please sign in again.'), { signedOut: true }); }
  if (!response.ok || data.success !== true) throw new Error(data.message || 'Something went wrong. Please try again.');
  return data;
}

// Refreshes what the service knows about you (your level can change while you are signed in).
export async function refreshUser() {
  const data = await api('me');
  const current = session();
  if (current) store.set(SESSION, { ...current, user: data.user });
  return data.user;
}

export const startEmail = email => api('email/start', { method: 'POST', body: { email }, auth: false });
export async function finishEmail(email, code) {
  return keep(await api('email/verify', { method: 'POST', body: { email, code }, auth: false }));
}

// Microsoft sign-in: authorisation code with PKCE, straight from the browser. No secret is involved.
export async function startMicrosoft({ next = 'dashboard.html' } = {}) {
  if (!CONFIG.clientId) throw new Error('Microsoft sign-in is still being set up. Please use email for now.');
  const verifier = randomText(48);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = randomText(16);
  const nonce = randomText(16);
  store.set(PENDING, { verifier, state, nonce, next: next === 'crm.html' ? 'crm.html' : 'dashboard.html' }, sessionStorage);
  const params = new URLSearchParams({
    client_id: CONFIG.clientId, response_type: 'code', redirect_uri: accountBase(), response_mode: 'query',
    scope: 'openid profile email offline_access https://graph.microsoft.com/User.Read',
    code_challenge: challenge, code_challenge_method: 'S256', state, nonce, prompt: 'select_account'
  });
  location.assign(`https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params}`);
}

async function tokenRequest(tenant, fields) {
  const response = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CONFIG.clientId, ...fields })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error_description?.split('\r\n')[0] || 'Microsoft sign-in failed.'), { code: data.error });
  return data;
}

// Called on the account page when Microsoft sends the person back. Returns the page to go to next, or null.
export async function finishMicrosoft() {
  const query = new URLSearchParams(location.search);
  if (!query.has('code') && !query.has('error')) return null;
  history.replaceState(null, '', location.pathname);
  const pending = store.get(PENDING, sessionStorage);
  store.drop(PENDING, sessionStorage);
  if (query.has('error')) throw new Error(query.get('error') === 'access_denied' ? 'Microsoft sign-in was cancelled.' : (query.get('error_description') || 'Microsoft sign-in failed.').split('\r\n')[0]);
  if (!pending || query.get('state') !== pending.state) throw new Error('Microsoft sign-in did not match this browser tab. Please try again.');
  const tokens = await tokenRequest('common', { grant_type: 'authorization_code', code: query.get('code'), redirect_uri: accountBase(), code_verifier: pending.verifier, scope: 'openid profile email offline_access https://graph.microsoft.com/User.Read' });
  const claims = decodeJwt(tokens.id_token);
  if (!claims || claims.nonce !== pending.nonce) throw new Error('Microsoft sign-in could not be checked. Please try again.');
  keep(await api('microsoft', { method: 'POST', body: { idToken: tokens.id_token }, auth: false }));
  store.set(MICROSOFT, { tenant: claims.tid, refresh: tokens.refresh_token, username: claims.preferred_username || '' });
  return pending.next === 'crm.html' ? 'crm.html' : 'dashboard.html';
}

// An access token for Microsoft Graph as the signed-in person: SharePoint access unless a smaller scope is asked for.
// Kept in memory only.
const graphTokens = {};
export async function getGraphToken(scope = CONFIG.graphScope) {
  if (graphTokens[scope]?.expires > Date.now() + 60000) return graphTokens[scope].value;
  const saved = store.get(MICROSOFT);
  if (!saved?.refresh) throw Object.assign(new Error('Sign in with your Skunkworks Microsoft account to use the CRM.'), { needsMicrosoft: true });
  try {
    const tokens = await tokenRequest(saved.tenant, { grant_type: 'refresh_token', refresh_token: saved.refresh, scope });
    store.set(MICROSOFT, { ...saved, refresh: tokens.refresh_token || saved.refresh });
    graphTokens[scope] = { value: tokens.access_token, expires: Date.now() + tokens.expires_in * 1000 };
    return tokens.access_token;
  } catch (error) {
    if (/invalid_grant|interaction_required|consent_required/.test(error.code || '')) store.drop(MICROSOFT);
    throw Object.assign(new Error('Your Microsoft sign-in has expired. Please sign in with Microsoft again.'), { needsMicrosoft: true });
  }
}
export const microsoftUser = () => store.get(MICROSOFT)?.username || '';

// Sends anyone who is not signed in, or lacks the level, back to the sign-in page.
export function requireSession(levels) {
  const current = session();
  if (!current) { location.replace(`index.html?next=${encodeURIComponent(location.pathname.split('/').pop() || 'dashboard.html')}`); return null; }
  if (levels && !levels.includes(current.user.level)) { location.replace('dashboard.html'); return null; }
  return current;
}

// Tiny DOM helper: el('p', {class: 'note'}, 'text', child). Text is always set as text, never as HTML.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child instanceof Node ? child : String(child));
  return node;
}

// Only web and email/phone links from data are turned into links.
export const safeUrl = value => (/^(https:\/\/|http:\/\/|mailto:|tel:)/i.test(String(value || '').trim()) ? String(value).trim() : null);

export const LEVEL_NAMES = { customer: 'Customer', staff: 'Staff', sales: 'Sales team', admin: 'Admin' };
