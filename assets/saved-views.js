/* Saved views for the product list and reports, kept on the server (the Order desk has its own panel). */
window.StoreSuitSavedViews = (U, kind, o) => {
  'use strict';
  const { el, btn, field, dialog, api, run, message } = U;
  const t = window.StoreSuitT || (text => text);
  let data = null;
  const select = field('saved_view_' + kind, o.label, '', 'text', { '':t('Choose a view') });
  const sel = select.querySelector('select');
  const all = () => data ? [...data.mine.map(v => ({ ...v, scope:'mine' })), ...data.team.map(v => ({ ...v, scope:'team' }))] : [];
  const chosen = () => all().find(v => v.scope + ':' + v.id === sel.value) || null;
  const remove = btn(t('Delete view'), () => {
    const v = chosen(); if (!v) return;
    dialog(t('Delete view'), [el('label', { class:'ss-check' }, el('input', { type:'checkbox', name:'confirmed', value:1, required:'required' }), t('Delete “%s”? Nothing else changes.', v.name))], async d => {
      data = await api('order_views_remove', { kind, scope:v.scope, id:v.id, confirmed:d.confirmed, version:data.versions[v.scope], request_key:d.request_key });
      sel.value = ''; refresh(); message(t('View deleted.'));
    }, '', t('Delete view'));
  }, 'danger');
  function refresh() {
    const keep = sel.value;
    const group = (label, rows, scope) => rows.length ? el('optgroup', { label }, ...rows.map(v => el('option', { value:scope + ':' + v.id }, v.name))) : null;
    sel.replaceChildren(...[el('option', { value:'' }, t('Choose a view')), group(t('My views'), data?.mine || [], 'mine'), group(t('Team views'), data?.team || [], 'team')].filter(Boolean));
    sel.value = keep; if (sel.value !== keep) sel.value = '';
    const v = chosen(); remove.disabled = !v || (v.scope === 'team' && !data.can_share);
  }
  async function load() {
    data = await api('order_views_read', { kind });
    // Views saved in this browser before 0.36 move to the account once, so they work on every device.
    let old = []; try { old = JSON.parse(localStorage.getItem(o.legacy) || '[]'); } catch { old = []; }
    if (Array.isArray(old) && old.length) {
      // One request: the server keeps the valid ones and leaves out invalid, repeated or extra views without an error.
      const views = old.slice(-10).filter(v => v && typeof v.name === 'string' && v.name.trim()).map(v => ({ name:v.name.trim().slice(0, 64), filters:o.convert(v) }));
      try {
        if (views.length) { data = await api('order_views_import', { kind, views, request_key:crypto.randomUUID() }); if (data.moved) message(t('%s saved views were moved from this browser to your account; they now work on every device.', data.moved)); }
        localStorage.removeItem(o.legacy);
      } catch { /* They stay in this browser and are moved on the next visit. */ }
    }
    refresh();
  }
  sel.addEventListener('change', () => {
    const v = chosen();
    if (v) { if (v.issues?.length) message(t('Part of this view is no longer available: %s. The rest was applied.', v.issues.join(', ')), true); o.apply(v.filters); }
    refresh();
  });
  const save = btn(o.saveLabel, () => {
    const name = field('name', t('View name'), ''); const input = name.querySelector('input'); input.maxLength = 64; input.required = true;
    const scope = data?.can_share ? field('scope', t('Who sees this view'), 'mine', 'text', { mine:t('Only me'), team:t('Everyone on the team') }) : null;
    dialog(o.saveTitle, [name, scope].filter(Boolean), async d => {
      const where = d.scope === 'team' ? 'team' : 'mine';
      data = await api('order_views_save', { kind, scope:where, name:d.name, filters:o.current(), version:data.versions[where], request_key:d.request_key });
      refresh(); sel.value = where + ':' + data.saved; refresh(); message(t('View saved.'));
    }, o.hint, t('Save view'));
  });
  remove.disabled = true;
  run(null, load);
  return { select, save, remove };
};
