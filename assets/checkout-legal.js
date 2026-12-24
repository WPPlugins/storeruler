/* The pre-information form and the distance sales contract open in a window over the checkout (CheckoutLegal). The
   document is written for the shopper's own cart with what the checkout form holds at that moment, so the buyer's name,
   address and phone, the products and the totals are the ones being ordered. Without this script the links open the
   store's pages in a new tab. */
(() => {
  'use strict';
  const cfg = window.StoreSuitLegal || {};
  if (!cfg.endpoint) return;
  const fields = /^(billing|shipping)_[a-z0-9_]+$|^(payment_method|ship_to_different_address)$/;
  let dialog, head, body, opener, ticket = 0;
  const build = () => {
    dialog = document.createElement('dialog');
    dialog.className = 'storesuit-legal-dialog';
    dialog.setAttribute('aria-labelledby', 'storesuit-legal-title');
    const top = document.createElement('div'); top.className = 'storesuit-legal-dialog__head';
    head = document.createElement('h2'); head.id = 'storesuit-legal-title';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'storesuit-legal-dialog__x'; x.dataset.close = ''; x.setAttribute('aria-label', cfg.close || 'Close'); x.textContent = '×';
    top.append(head, x);
    body = document.createElement('div'); body.className = 'storesuit-legal-dialog__body storesuit-legal-document'; body.tabIndex = 0;
    const foot = document.createElement('div'); foot.className = 'storesuit-legal-dialog__foot';
    const print = document.createElement('button'); print.type = 'button'; print.className = 'button storesuit-legal-dialog__print'; print.textContent = cfg.print || 'Print';
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'button alt storesuit-legal-dialog__ok'; ok.dataset.close = ''; ok.textContent = cfg.read || 'OK';
    foot.append(print, ok);
    dialog.append(top, body, foot);
    dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
    dialog.addEventListener('close', () => { document.documentElement.classList.remove('storesuit-legal-is-open'); opener?.focus(); });
    print.addEventListener('click', () => {
      const w = window.open('', '_blank');
      if (!w) { window.print(); return; }
      const title = document.createElement('title'); title.textContent = head.textContent;
      w.document.write('<!doctype html><html lang="' + (document.documentElement.lang || 'tr') + '"><head><meta charset="utf-8">' + title.outerHTML + '<style>body{font:16px/1.55 system-ui,sans-serif;max-width:800px;margin:24px auto;padding:0 16px;color:#111}table{border-collapse:collapse;width:100%;margin:8px 0 16px}th,td{border:1px solid #bbb;padding:6px 8px;text-align:left;vertical-align:top}h2{font-size:22px}h3{font-size:17px;margin-top:24px}</style></head><body>' + body.innerHTML + '</body></html>');
      w.document.close(); w.focus(); w.print();
    });
    document.body.append(dialog);
  };
  const open = async link => {
    if (!dialog) build();
    opener = link; const mine = ++ticket;
    head.textContent = link.textContent.trim();
    body.replaceChildren(Object.assign(document.createElement('p'), { className: 'storesuit-legal-dialog__wait', textContent: cfg.loading || '…' }));
    document.documentElement.classList.add('storesuit-legal-is-open');
    if (!dialog.open) dialog.showModal();
    const data = new FormData();
    const form = document.querySelector('form.checkout');
    if (form) for (const [key, value] of new FormData(form)) if (typeof value === 'string' && fields.test(key)) data.append(key, value);
    data.append('document', link.dataset.storesuitLegal || '');
    data.append('page', link.dataset.storesuitLegalPage || '0');
    try {
      const response = await fetch(cfg.endpoint, { method: 'POST', body: data, credentials: 'same-origin' });
      const json = await response.json();
      if (mine !== ticket) return;
      if (!json || !json.success) throw new Error((json && json.data && json.data.message) || cfg.error);
      head.textContent = json.data.title || head.textContent;
      body.innerHTML = json.data.html; // written and escaped by the store (CheckoutLegal::document() or the page's content)
      body.scrollTop = 0; body.focus({ preventScroll: true });
    } catch (error) {
      if (mine !== ticket) return;
      const note = document.createElement('p'); note.textContent = cfg.error || error.message;
      body.replaceChildren(note);
      if (link.getAttribute('href') && link.getAttribute('href') !== '#') { const a = document.createElement('a'); a.href = link.href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = head.textContent; body.append(a); }
    }
  };
  document.addEventListener('click', e => {
    const link = e.target.closest && e.target.closest('a[data-storesuit-legal]');
    if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); // inside the consent label: the box is not ticked by reading the document
    open(link);
  });
})();
