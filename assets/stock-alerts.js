/* Storefront "email me when it is back" box. Works for simple products, grouped rows and options shown after a choice.
   The box is not a form: inside WooCommerce's cart form, Enter and the button must never submit the cart. */
(() => {
  const cfg = window.StoreSuitStockAlerts;
  if (!cfg) return;
  const post = async (url, body) => {
    const response = await fetch(url, { method:'POST', headers:{ 'Content-Type':'application/json' }, credentials:'same-origin', body:JSON.stringify(body) });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.message || cfg.failed);
    return json;
  };
  const field = (box, name) => box.querySelector(`[data-field="${name}"]`);
  const say = (status, text) => { status.textContent = text; };
  const send = async box => {
    const status = box.querySelector('.storesuit-stock-alert__status');
    const button = box.querySelector('.storesuit-stock-alert__send');
    if (!button || button.disabled) return;
    const email = field(box, 'email'), consent = field(box, 'consent');
    if (!email.value.trim() || !email.checkValidity()) { say(status, cfg.email); email.focus(); return; }
    if (!consent.checked) { say(status, cfg.consent); consent.focus(); return; }
    button.disabled = true; say(status, cfg.sending);
    try {
      const result = await post(cfg.url, { product:box.dataset.product, email:email.value.trim(), consent:1, website:field(box, 'website').value });
      box.querySelectorAll('label, .storesuit-stock-alert__send').forEach(node => node.remove());
      say(status, cfg.done);
      if (!result.token) return;
      const cancel = document.createElement('button');
      cancel.type = 'button'; cancel.className = 'button wp-element-button'; cancel.textContent = cfg.cancel;
      cancel.addEventListener('click', async () => {
        cancel.disabled = true;
        try {
          await post(cfg.url + '/cancel', { token:result.token });
          say(status, cfg.cancelled); status.tabIndex = -1; cancel.remove(); status.focus();
        } catch { cancel.disabled = false; say(status, cfg.failed); }
      });
      box.append(cancel); cancel.focus();
    } catch (error) {
      button.disabled = false; say(status, error.message || cfg.failed);
    }
  };
  // A grouped row prints stock text in its narrow price cell; give the box a full-width row of its own.
  const spread = () => document.querySelectorAll('.woocommerce-grouped-product-list td .storesuit-stock-alert').forEach(box => {
    const row = box.closest('tr');
    if (!row) return;
    const line = document.createElement('tr'), cell = document.createElement('td');
    line.className = 'storesuit-stock-alert-row'; cell.colSpan = row.cells.length;
    cell.append(box); line.append(cell); row.after(line);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', spread); else spread();
  document.addEventListener('click', event => {
    const button = event.target.closest && event.target.closest('.storesuit-stock-alert__send');
    if (!button) return;
    event.preventDefault();
    send(button.closest('.storesuit-stock-alert'));
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !event.target.closest || !event.target.closest('.storesuit-stock-alert [data-field]')) return;
    event.preventDefault(); // Enter would otherwise submit the surrounding cart form.
    if (event.target.type !== 'checkbox') send(event.target.closest('.storesuit-stock-alert'));
  });
})();
