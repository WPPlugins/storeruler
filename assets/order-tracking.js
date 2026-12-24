/* Storefront "Where is my order?" form (StoreSuit). The script only saves a page load: without it (not loaded yet, delayed
   by an optimiser, blocked or switched off) the form posts to the page itself, which answers in place. Either way the order
   number and the email travel in a POST body, never in the address bar. The answer's HTML is built and escaped by the
   server in the store's language; this script only places it. */
(() => {
  'use strict';
  const message = text => {
    const box = document.createElement('div'), line = document.createElement('p');
    box.className = 'ss-tracking__message ss-tracking__message--error';
    line.textContent = text;
    box.appendChild(line);
    return box;
  };
  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!form || !form.classList || !form.classList.contains('ss-tracking__form')) return;
    const endpoint = form.getAttribute('data-endpoint');
    const root = form.closest('.ss-tracking');
    const out = root ? root.querySelector('.ss-tracking__result') : null;
    if (!endpoint || !out || typeof window.fetch !== 'function' || typeof window.FormData !== 'function') return; // The page answers.
    event.preventDefault();
    if (form.getAttribute('aria-busy') === 'true') return; // One check at a time; the button stays focusable.
    const button = form.querySelector('[type="submit"]');
    form.setAttribute('aria-busy', 'true');
    if (button) button.setAttribute('aria-disabled', 'true');
    const wait = document.createElement('p');
    wait.className = 'ss-tracking__wait';
    wait.textContent = form.getAttribute('data-checking') || '';
    out.textContent = '';
    out.appendChild(wait);
    let html = '';
    try {
      const response = await fetch(endpoint, { method: 'POST', body: new FormData(form), credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
      const json = await response.json();
      if (json && json.data && typeof json.data.html === 'string') html = json.data.html;
    } catch (error) {
      html = ''; // A firewall page, a time-out or broken JSON: the generic message below, never a raw error.
    }
    out.textContent = '';
    if (html) out.innerHTML = html; else out.appendChild(message(form.getAttribute('data-error') || ''));
    form.removeAttribute('aria-busy');
    if (button) button.removeAttribute('aria-disabled');
    // A miss or an error takes the focus, so it is read out at once; the fields are one Shift+Tab away.
    if (!out.querySelector('.ss-tracking__card')) out.focus();
  });
})();
