/* "Try with sample data" on the Guide page. Loaded only for users who may manage the store; shown only while sample data can
   be created or exists. It talks to StoreSuit's authenticated AJAX action only. */
(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('page') !== 'storesuit-guide') return;
  const t = window.StoreSuitT || ((s, ...v) => v.reduce((out, x) => out.replace('%s', String(x)), s));
  const make = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text !== undefined) n.textContent = text; return n; };
  const api = async (action, extra = {}) => {
    const cfg = window.StoreSuitConfig;
    if (!cfg?.url || !cfg?.nonce) throw Error(t('Reload this page and try again.'));
    const form = new FormData(); form.set('action', 'storesuit'); form.set('nonce', cfg.nonce); form.set('payload', JSON.stringify({action, ...extra}));
    const response = await fetch(cfg.url, {method: 'POST', body: form, credentials: 'same-origin', cache: 'no-store'});
    let json = null; try { json = await response.json(); } catch { json = null; }
    if (!response.ok || !json?.success) throw Error(json?.data?.message || t('This action could not be completed.'));
    return json.data;
  };
  let busy = false, panel = null, live = null;
  // Only this line is announced to screen readers, not the whole panel on every refresh.
  const say = (text, error = false) => { live.textContent = text || ''; live.className = 'ss-demo-status' + (error ? ' ss-demo-error' : '') + (text ? '' : ' ss-demo-empty'); };
  function render(state, done = '') {
    // Nothing to offer (a store with its own records and no sample data): no panel at all.
    if (!state.available && !state.has_demo && !done) { panel.hidden = true; return; }
    panel.hidden = false; panel.replaceChildren();
    const head = make('div', 'ss-demo-head');
    head.append(make('div', 'ss-demo-label', t('LEARN WITH SAMPLE DATA')), make('h2', '', t('Try StoreRuler without entering real data')));
    panel.append(head);
    if (state.available) {
      panel.append(make('p', 'ss-demo-copy', t('Create 3 sample products, 2 customers and 3 orders, clearly marked, then explore the order desk, customers and reports. Remove them all in one step when you are done.')));
      // Marketplaces (v2) are StoreRuler Pro's: the free build does not mention them.
      let sampleNote = t('Sample records send no e-mail or webhook and move no stock. Shoppers cannot buy sample products.');
      
      panel.append(make('p', 'ss-demo-note', sampleNote));
      const button = make('button', 'ss-demo-create', t('Try with sample data')); button.type = 'button';
      button.addEventListener('click', async () => {
        if (busy) return; busy = true; button.disabled = true; button.textContent = t('Creating sample data…'); say('');
        try { render(await api('demo_create', {confirmed: 1})); say(t('Sample data is ready.')); }
        catch (e) { say(e.message, true); button.disabled = false; button.textContent = t('Try with sample data'); }
        finally { busy = false; }
      });
      const actions = make('div', 'ss-demo-actions'); actions.append(button); panel.append(actions);
    } else if (state.has_demo) {
      panel.append(make('p', 'ss-demo-counts', t('%s sample products · %s customers · %s orders', state.counts.products, state.counts.customers, state.counts.orders)));
      panel.append(make('p', 'ss-demo-note', t('A sale you record yourself is a real order: it is never removed, and sample products or customers it uses stay until it is gone.')));
      if (state.reason) panel.append(make('p', 'ss-demo-warning', state.reason));
      const actions = make('div', 'ss-demo-actions');
      [['Order desk', 'storesuit-orders'], ['Customers', 'storesuit-customers'], ['Reports', 'storesuit-reports']].forEach(([label, page]) => { const a = make('a', 'ss-demo-link', t(label)); a.href = 'admin.php?page=' + page; actions.append(a); });
      if (state.can_remove) { const button = make('button', 'ss-demo-remove', t('Remove sample data')); button.type = 'button'; button.addEventListener('click', confirmRemove); actions.append(button); }
      panel.append(actions);
    }
    if (done) panel.append(make('p', 'ss-demo-done', done));
    panel.append(live);
  }
  function confirmRemove() {
    // A form inside the dialog: StoreSuit's shared message() places its errors in the open dialog's form.
    const dialog = make('dialog', 'ss-demo-dialog'); const form = make('form'); form.method = 'dialog';
    const title = make('h2', '', t('Remove sample data permanently?')); title.id = 'ss-demo-dialog-title'; dialog.setAttribute('aria-labelledby', title.id);
    const note = make('p', '', t('Only records marked as StoreRuler samples are removed, with the notes and refunds of sample orders. This cannot be undone. Records of your own are never changed.'));
    const label = make('label', 'ss-demo-confirm'); const checkbox = make('input'); checkbox.type = 'checkbox'; label.append(checkbox, document.createTextNode(' ' + t('I understand that sample records will be permanently deleted.')));
    const error = make('p', 'ss-demo-error'); error.setAttribute('role', 'alert'); error.hidden = true;
    const actions = make('div', 'ss-demo-actions');
    const cancel = make('button', 'ss-demo-link', t('Cancel')); cancel.type = 'button'; cancel.addEventListener('click', () => dialog.close());
    const remove = make('button', 'ss-demo-remove', t('Remove sample data')); remove.type = 'button'; remove.disabled = true;
    checkbox.addEventListener('change', () => { remove.disabled = !checkbox.checked || busy; });
    remove.addEventListener('click', async () => {
      if (busy) return; busy = true; remove.disabled = true; error.hidden = true;
      try {
        const state = await api('demo_remove', {confirmed: 1}); dialog.close();
        const kept = (state.kept || []).length ? ' ' + t('The category %s was kept because your own products or categories use it.', state.kept.join(', ')) : '';
        render(state, t('Sample data was removed.') + kept);
      } catch (e) { error.textContent = e.message; error.hidden = false; remove.disabled = !checkbox.checked; }
      finally { busy = false; }
    });
    actions.append(cancel, remove); form.append(title, note, label, error, actions); dialog.append(form);
    document.body.append(dialog); dialog.addEventListener('close', () => dialog.remove(), {once: true}); dialog.showModal(); checkbox.focus();
  }
  function mount() {
    const app = document.getElementById('ss-app'), heading = app?.querySelector('h1'); if (!heading) return;
    if (panel) { if (!panel.isConnected) heading.insertAdjacentElement('afterend', panel); return; }
    panel = make('section', 'ss-demo-panel'); panel.id = 'ss-demo-panel'; panel.hidden = true; panel.setAttribute('aria-label', t('Sample data'));
    live = make('p', 'ss-demo-status ss-demo-empty'); live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
    heading.insertAdjacentElement('afterend', panel);
    api('demo_status').then(state => render(state)).catch(() => { panel.hidden = true; });
  }
  const start = () => { mount(); const app = document.getElementById('ss-app'); if (app) new MutationObserver(mount).observe(app, {childList: true}); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true}); else start();
})();
