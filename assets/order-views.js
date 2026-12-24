/* Order desk: more filters and saved order views. Views are stored on the server; applying one never changes orders. */
(() => {
  'use strict';
  const t = window.StoreSuitT || (text => text);
  const DEFAULTS = { queue:'all', channel:'', payment:'', period:'', from:'', to:'', search:'', sort:'newest' };
  let data = null, loading = null, active = '', moreOpen = false;
  const pick = f => Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, f[k] ?? DEFAULTS[k]]));
  const same = (a, b) => JSON.stringify(pick(a)) === JSON.stringify(pick(b));
  const find = id => [...(data?.mine || []), ...(data?.team || [])].find(v => v.id === id) || null;
  const scopeOf = id => data?.team?.some(v => v.id === id) ? 'team' : 'mine';
  const names = () => ({ queue:t('Order stage'), channel:t('Sales channel'), payment:t('Payment'), period:t('Order date'), from:t('Start'), to:t('End'), search:t('Search'), sort:t('Sort') });
  const issues = v => v.issues.map(k => names()[k] || k).join(', ');
  function remember(id) {
    active = id;
    const url = new URL(location.href);
    if (id) url.searchParams.set('saved_view', id); else url.searchParams.delete('saved_view');
    history.replaceState(null, '', url);
  }
  function fetchViews(api) {
    if (!loading) loading = api('order_views_read').then(r => { data = r; return r; }).catch(() => { loading = null; return null; });
    return loading;
  }

  function more({ el, field, filters, changeFilter, message }) {
    const count = (filters.payment ? 1 : 0) + (filters.period ? 1 : 0) + (filters.sort === 'oldest' ? 1 : 0);
    const box = el('details', { class:'ss-more-filters' }, el('summary', {}, count ? t('More filters · %s', count) : t('More filters')));
    box.open = moreOpen; box.addEventListener('toggle', () => { moreOpen = box.open; });
    const payment = field('payment', t('Payment'), filters.payment, 'text', { '':t('Any payment state'), due:t('Awaiting payment'), paid:t('Payment complete') });
    const period = field('period', t('Order date'), filters.period, 'text', { '':t('Any date'), today:t('Today'), '7d':t('Last 7 days'), '30d':t('Last 30 days'), month:t('This month'), custom:t('Custom dates') });
    const from = field('from', t('Start'), filters.from, 'date'), to = field('to', t('End'), filters.to, 'date');
    const sort = field('sort', t('Sort'), filters.sort || 'newest', 'text', { newest:t('Newest first'), oldest:t('Oldest first') });
    const custom = () => { const on = period.querySelector('select').value === 'custom'; from.hidden = !on; to.hidden = !on; };
    custom();
    payment.querySelector('select').addEventListener('change', e => changeFilter({ payment:e.target.value, page:1 }));
    period.querySelector('select').addEventListener('change', e => { custom(); if (e.target.value !== 'custom') changeFilter({ period:e.target.value, from:'', to:'', page:1 }); });
    const dates = () => {
      const a = from.querySelector('input').value, b = to.querySelector('input').value;
      if (a && b && a > b) { message(t('The start date cannot be after the end date.'), true); return; }
      if (a || b) changeFilter({ period:'custom', from:a, to:b, page:1 });
    };
    from.querySelector('input').addEventListener('change', dates); to.querySelector('input').addEventListener('change', dates);
    sort.querySelector('select').addEventListener('change', e => changeFilter({ sort:e.target.value, page:1 }));
    box.append(el('div', { class:'ss-more-filters-body' }, payment, period, from, to, sort));
    return box;
  }

  function views({ el, btn, note, field, api, run, dialog, message, filters, changeFilter, total }) {
    const box = el('details', { class:'ss-order-views' });
    const keyOf = scope => data.versions[scope];
    const done = (r, text, id) => { data = r; if (id !== undefined) remember(id); message(text); if (box.isConnected) fill(); };
    function apply(view) {
      remember(view.id); box.open = false;
      if (view.issues.length) message(t('Part of this view is no longer available: %s. The rest was applied.', issues(view)), true);
      changeFilter({ ...view.filters, page:1 });
    }
    function saveDialog() {
      const name = field('name', t('View name'), ''); const input = name.querySelector('input'); input.maxLength = 64; input.required = true;
      const scope = data.can_share ? field('scope', t('Who sees this view'), 'mine', 'text', { mine:t('Only me'), team:t('Everyone on the team') }) : null;
      dialog(t('Save order view'), [name, scope].filter(Boolean), async d => {
        const where = d.scope === 'team' ? 'team' : 'mine';
        const r = await api('order_views_save', { scope:where, name:d.name, filters:pick(filters), version:keyOf(where), request_key:d.request_key });
        done(r, t('Order view saved.'), r.saved);
      }, t('Saves the stage, channel, payment, date, sort and search. Orders do not change.'), t('Save view'));
    }
    function renameDialog(view) {
      const name = field('name', t('View name'), view.name); const input = name.querySelector('input'); input.maxLength = 64; input.required = true;
      dialog(t('Rename view'), [name], async d => {
        const where = scopeOf(view.id);
        done(await api('order_views_save', { scope:where, id:view.id, name:d.name, version:keyOf(where), request_key:d.request_key }), t('Order view saved.'));
      }, '', t('Save view'));
    }
    function removeDialog(view) {
      dialog(t('Delete view'), [el('label', { class:'ss-check' }, el('input', { type:'checkbox', name:'confirmed', value:1, required:'required' }), t('Delete “%s”? Orders do not change.', view.name))], async d => {
        const where = scopeOf(view.id);
        const r = await api('order_views_remove', { scope:where, id:view.id, confirmed:d.confirmed, version:keyOf(where), request_key:d.request_key });
        done(r, t('Order view deleted.'), active === view.id ? '' : undefined);
      }, '', t('Delete view'));
    }
    function fill() {
      const current = find(active), dirty = !!current && !same(current.filters, filters);
      const summary = el('summary', {}, el('span', { class:'ss-view-name' }, current ? t('%s · %s orders', current.name, total) : t('Views')), dirty ? el('small', { class:'ss-view-dirty' }, t('Unsaved changes')) : null);
      if (current) summary.title = current.name;
      const body = el('div', { class:'ss-order-views-body' });
      if (!data) body.append(note(t('Loading saved views…')));
      else {
        const group = (title, rows) => el('section', {}, el('h2', {}, title), rows.length ? el('ul', {}, rows.map(v => el('li', {}, btn(v.name, () => apply(v), v.id === active ? 'ss-view-active' : '')))) : note(t('No saved views yet. Filter the list, then save it here.')));
        body.append(group(t('My views'), data.mine));
        if (data.team.length || data.can_share) body.append(group(t('Team views'), data.team));
        const save = btn(t('Save current view'), saveDialog); save.disabled = same(filters, DEFAULTS);
        const actions = el('div', { class:'ss-actions' }, save);
        if (current && (scopeOf(current.id) === 'mine' || data.can_share)) {
          const update = btn(t('Update with current filters'), e => run(e.currentTarget, async () => {
            const where = scopeOf(current.id);
            done(await api('order_views_save', { scope:where, id:current.id, name:current.name, filters:pick(filters), version:keyOf(where), request_key:crypto.randomUUID() }), t('Order view saved.'));
          }));
          update.disabled = !dirty;
          actions.append(update, btn(t('Rename view'), () => renameDialog(current)), btn(t('Delete view'), () => removeDialog(current), 'danger'));
        }
        body.append(actions);
      }
      box.replaceChildren(summary, body);
    }
    fill();
    if (!data) fetchViews(api).then(() => { if (box.isConnected) fill(); });
    box.addEventListener('keydown', e => { if (e.key === 'Escape' && box.open) { box.open = false; box.querySelector('summary').focus(); } });
    return box;
  }

  window.StoreSuitOrderViews = {
    /** Before the first list load: resolves ?saved_view=<id> to its filters, or starts loading views in the background. */
    async boot({ api, message }) {
      const id = new URL(location.href).searchParams.get('saved_view') || '';
      if (!id) { fetchViews(api); return null; }
      await fetchViews(api);
      const view = find(id);
      if (!view) { remember(''); message(t('This saved view is not available. Showing all orders.'), true); return null; }
      active = view.id;
      if (view.issues.length) message(t('Part of this view is no longer available: %s. The rest was applied.', issues(view)), true);
      return view.filters;
    },
    controls: ctx => {
      const boxes = [more(ctx), views(ctx)];
      // One panel at a time: opening one closes the other.
      boxes.forEach(box => box.addEventListener('toggle', () => { if (box.open) boxes.forEach(other => { if (other !== box) other.open = false; }); }));
      return boxes;
    },
  };
})();
