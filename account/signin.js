import { CONFIG, session, startEmail, finishEmail, startMicrosoft, finishMicrosoft } from './portal.js';

const params = new URLSearchParams(location.search);
// Only these pages can be the next stop after signing in.
const PAGES = { 'dashboard.html': 'dashboard.html', 'crm.html': 'crm.html' };
const pick = page => (Object.hasOwn(PAGES, page) ? PAGES[page] : 'dashboard.html');
const next = pick(params.get('next'));
const $ = selector => document.querySelector(selector);
const status = $('#signin-status');
const say = (text, error = false) => { status.textContent = text; status.classList.toggle('form-error', error); status.hidden = !text; };

const emailForm = $('#email-form');
const codeForm = $('#code-form');
const microsoft = $('#microsoft-signin');
let email = '';

if (!CONFIG.clientId) {
  microsoft.disabled = true;
  $('#microsoft-note').hidden = false;
}

microsoft.addEventListener('click', async () => {
  say('');
  microsoft.disabled = true;
  try { await startMicrosoft({ next }); } catch (error) { say(error.message, true); microsoft.disabled = !CONFIG.clientId; }
});

emailForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!emailForm.reportValidity()) return;
  email = emailForm.email.value.trim();
  const button = emailForm.querySelector('button');
  button.disabled = true; button.textContent = 'Sending…';
  try {
    await startEmail(email);
    emailForm.hidden = true;
    codeForm.hidden = false;
    $('#code-email').textContent = email;
    codeForm.code.focus();
    say('');
  } catch (error) { say(error.message, true); }
  finally { button.disabled = false; button.textContent = 'Email me a code'; }
});

codeForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!codeForm.reportValidity()) return;
  const button = codeForm.querySelector('button[type="submit"]');
  button.disabled = true; button.textContent = 'Checking…';
  try {
    await finishEmail(email, codeForm.code.value);
    location.replace(next);
  } catch (error) { say(error.message, true); button.disabled = false; button.textContent = 'Sign in'; }
});

$('#code-back').addEventListener('click', () => { codeForm.hidden = true; emailForm.hidden = false; codeForm.code.value = ''; say(''); emailForm.email.focus(); });

(async () => {
  try {
    const target = await finishMicrosoft();
    if (target) { say('Signed in. Taking you to your account…'); location.replace(pick(target)); return; }
  } catch (error) { say(error.message, true); return; }
  if (session()) location.replace(next);
  if (location.hash === '#create') emailForm.email.focus();
})();
