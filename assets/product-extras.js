/* The product window's "Storefront page" tab (ProductExtras): the product video, the net quantity and unit price of the
   product and of each option, pre-order and coming soon (paid build), and the prior price rule's warnings (Turkey 10 days, EU 30 days).
   Every value is saved by the same routine as WooCommerce's product screen; the tab has its own concurrency version. */
(() => {
  'use strict';
  const t = (text, ...values) => (window.StoreSuitT ? window.StoreSuitT(text, ...values) : text);

  // The new-product form (product-add.js) says where these are set: in the product window that opens after saving.
  let addHint = t('After saving, the product window opens: its Storefront page tab adds a product video and the net quantity for the unit price.');
  
  window.StoreSuitProductExtrasAddHint = addHint;

  /**
   * A "?" button with a tooltip that says why: shown on hover and on keyboard focus, read by screen readers (the button is
   * described by it), closed with Escape (without closing the product window around it).
   */
  let tipSeq = 0;
  const tip = (U, text) => {
    const id = 'ss-tip-' + (++tipSeq) + '-' + Math.random().toString(36).slice(2, 7);
    return U.el('span', { class: 'ss-tip' }, U.el('button', { type: 'button', class: 'ss-tip__btn', 'aria-describedby': id, 'aria-label': t('Why this warning?') }, '?'), U.el('span', { class: 'ss-tip__bubble', role: 'tooltip', id }, text));
  };
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = [...document.querySelectorAll('.ss-tip:hover,.ss-tip:focus-within')].filter(x => !x.classList.contains('is-closed'));
    if (!open.length) return;
    open.forEach(x => x.classList.add('is-closed'));
    if (open.some(x => x.contains(document.activeElement))) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  ['focusin', 'mouseover'].forEach(n => document.addEventListener(n, e => { const cur = e.target?.closest?.('.ss-tip'); document.querySelectorAll('.ss-tip.is-closed').forEach(x => { if (x !== cur) x.classList.remove('is-closed'); }); }));

  /** The discount rule's warning under a product's sale price in the product list ('' when there is none), with why on "?". */
  window.StoreSuitProductTrFlag = (U, p) => {
    const flags = Array.isArray(p?.tr_flags) ? p.tr_flags : [];
    if (!flags.length) return '';
    const first = flags[0], more = flags.length > 1 ? ' ' + t('(in %s options)', flags.length) : '';
    const why = flags.filter(f => f.gfirst !== false).map(f => f.gwhy || f.why || f.text || f.label).join('\n\n');
    return U.el('span', { class: 'ss-tr-flag-wrap' }, U.el('mark', { class: 'ss-tr-flag' + (first.type === 'higher' ? ' ss-tr-flag-higher' : '') }, first.label + more), tip(U, why));
  };

  // Photos always come from WooCommerce's current thumbnail and gallery through the guarded readiness API.
  // Keep this draft separate from video/unit/pre-order so an image save never submits unrelated fields.
  window.StoreSuitProductPhotosDirty = host => [...host.querySelectorAll('.ss-storefront-photos')].some(node => node.__ssPhotosDirty?.());
  window.StoreSuitProductPhotos = async (U, host, p, C = {}) => {
    const { el, btn, note, api, run, message } = U;
    const box = el('section', { class: 'ss-storefront-photos ss-extras-section', 'aria-label': t('Product photos') });
    host.append(box);
    if (p.type === 'variation') {
      box.append(el('h3', {}, t('Product photos')), note(p.storefront?.own_image_id ? t('This option has its own photo. The shared product gallery is managed on the main product.') : t('This option uses the main product photo and gallery.')),
        p.storefront?.image_url ? el('img', { class: 'ss-storefront-inherited-photo', src: p.storefront.image_url, alt: '', width: 112, height: 112 }) : null,
        note(t('Opening the main product manages shared photos; it does not replace this option’s own photo.')),
        C.parent ? btn(t('Open the main product'), () => C.parent(), 'primary') : null);
      return;
    }
    let base = null, image = 0, gallery = [], photos = new Map(), busy = false, requestKey = crypto.randomUUID();
    const changed = () => base && (image !== (base.image?.id || 0) || JSON.stringify(gallery) !== JSON.stringify(base.gallery.map(x => x.id)));
    box.__ssPhotosDirty = changed;
    const status = el('p', { class: 'ss-storefront-photo-status', role: 'status', 'aria-live': 'polite' });
    const main = el('div', { class: 'ss-storefront-main-preview' });
    const list = el('ol', { class: 'ss-storefront-gallery', 'aria-label': t('Gallery photos') });
    const mutate = fn => { if (busy) return; fn(); requestKey = crypto.randomUUID(); draw(); box.dispatchEvent(new Event('input', { bubbles: true })); };
    const media = (multiple, title, pick) => {
      if (busy) return;
      if (!window.wp?.media) { message(t('The media library is not available on this screen.'), true); return; }
      const frame = window.wp.media({ title, button: { text: t('Use selected photos') }, library: { type: 'image' }, multiple: multiple ? 'add' : false });
      const dialog = box.closest('dialog'); if (dialog && frame.modal?.options) frame.modal.options.container = dialog;
      frame.on('select', () => {
        if (busy || !box.isConnected) return;
        const selected = frame.state().get('selection').toJSON().filter(a => a.type === 'image' && Number.isInteger(Number(a.id)) && Number(a.id) > 0);
        selected.forEach(a => photos.set(Number(a.id), { id: Number(a.id), url: a.sizes?.medium?.url || a.sizes?.thumbnail?.url || a.url, alt: a.alt || '' }));
        if (selected.length) mutate(() => pick(selected.map(a => Number(a.id))));
      });
      frame.open();
    };
    const mainPick = btn(t('Choose main photo'), () => media(false, t('Choose the main photo'), ids => { image = ids[0]; gallery = gallery.filter(id => id !== image); }));
    const mainRemove = btn(t('Remove main photo'), () => mutate(() => { image = 0; }));
    const galleryAdd = btn(t('Add gallery photos'), () => media(true, t('Add gallery photos'), ids => {
      const fresh = [...new Set(ids)].filter(id => id !== image && !gallery.includes(id));
      const room = Math.max(0, base.gallery_max - gallery.length);
      if (fresh.length !== ids.length) message(t('Photos already on this product were not added again.'));
      if (fresh.length > room) message(t('A gallery holds up to %s photos.', base.gallery_max), true);
      gallery = [...gallery, ...fresh.slice(0, room)];
    }));
    const save = btn(t('Save product photos'), () => run(null, async () => {
      if (busy || !changed()) return;
      const payload = { id: base.id, version: base.version, request_key: requestKey };
      if (image !== (base.image?.id || 0)) payload.image_id = image;
      if (JSON.stringify(gallery) !== JSON.stringify(base.gallery.map(x => x.id))) payload.gallery_ids = [...gallery];
      busy = true; box.setAttribute('data-ss-photos-pending', ''); draw();
      let failed = false;
      try {
        const saved = await api('product_readiness_save', payload);
        accept(saved); message(t('Product photos saved.'));
        C.photosSaved?.(saved);
      } catch (error) {
        failed = true;
        status.textContent = t('Photos were not saved. Your selection is kept. Refresh the saved photos if this product changed in another screen.');
        throw error;
      } finally { busy = false; box.removeAttribute('data-ss-photos-pending'); draw(!failed); }
    }), 'primary');
    const refresh = btn(t('Refresh saved photos'), () => run(null, async () => {
      if (busy || (changed() && !window.confirm(t('Discard unsaved photo changes and load the saved photos?')))) return;
      busy = true; box.setAttribute('data-ss-photos-pending', ''); draw();
      try { accept(await api('product_readiness_read', { id: p.id })); }
      finally { busy = false; box.removeAttribute('data-ss-photos-pending'); draw(); }
    }));
    const preview = (id, mainPhoto = false) => {
      const photo = photos.get(id);
      return photo?.url ? el('img', { src: photo.preview_url || photo.url, alt: photo.alt || '', width: mainPhoto ? 240 : 160, height: mainPhoto ? 240 : 160, loading: 'lazy' }) : el('span', { class: 'ss-storefront-image-missing' }, t('Photo unavailable'));
    };
    const move = (index, by) => {
      mutate(() => { const to = index + by; if (to < 0 || to >= gallery.length) return; [gallery[index], gallery[to]] = [gallery[to], gallery[index]]; });
      list.children[index + by]?.querySelector('[data-move="' + by + '"]')?.focus();
    };
    function draw(updateStatus = true) {
      if (!base) return;
      main.replaceChildren(image ? preview(image, true) : el('div', { class: 'ss-storefront-image-empty' }, el('span', { 'aria-hidden': 'true' }, '＋'), el('strong', {}, t('Add a main photo')), el('small', {}, t('The first impression in your shop, cart and product feeds.'))));
      mainPick.textContent = image ? t('Change main photo') : t('Choose main photo'); mainRemove.hidden = !image;
      mainPick.disabled = busy || !base.can_upload; mainRemove.disabled = busy;
      galleryAdd.disabled = busy || !base.can_upload || gallery.length >= base.gallery_max;
      save.disabled = busy || !changed(); refresh.disabled = busy;
      list.replaceChildren(...gallery.map((id, i) => {
        const replace = btn(t('Replace'), () => media(false, t('Replace gallery photo'), ids => {
          const next = ids[0]; if (next === image || (gallery.includes(next) && next !== id)) { message(t('Photos already on this product were not added again.')); return; }
          gallery[i] = next;
        }));
        replace.disabled = busy || !base.can_upload;
        const earlier = el('button', { type: 'button', class: 'ss-button', 'data-move': '-1', 'aria-label': t('Move photo %s earlier', i + 1), onclick: () => move(i, -1) }, '←'); earlier.disabled = busy || i === 0;
        const later = el('button', { type: 'button', class: 'ss-button', 'data-move': '1', 'aria-label': t('Move photo %s later', i + 1), onclick: () => move(i, 1) }, '→'); later.disabled = busy || i === gallery.length - 1;
        const remove = btn(t('Remove'), () => { mutate(() => gallery.splice(i, 1)); (list.children[Math.min(i, gallery.length - 1)]?.querySelector('button') || galleryAdd).focus(); }); remove.disabled = busy;
        const promote = btn(t('Use as main photo'), () => mutate(() => { const old = image; image = id; gallery = gallery.filter(x => x !== id); if (old) gallery.splice(i, 0, old); })); promote.disabled = busy;
        return el('li', { class: 'ss-storefront-gallery-card' }, el('div', { class: 'ss-storefront-gallery-preview' }, preview(id), el('span', { class: 'ss-storefront-photo-number', 'aria-label': t('Gallery photo %s', i + 1) }, String(i + 1))),
          el('div', { class: 'ss-storefront-gallery-controls' }, el('div', { class: 'ss-actions' }, earlier, later, replace, remove), promote));
      }));
      if (!gallery.length) list.append(el('li', { class: 'ss-storefront-gallery-empty' }, t('Show the details: add other angles, close-ups and photos in use.')));
      count.textContent = t('%s / %s photos', gallery.length, base.gallery_max);
      if (updateStatus) status.textContent = busy ? t('Saving product photos…') : changed() ? t('Unsaved photo changes') : t('Showing saved product photos');
    }
    function accept(data) {
      base = data; image = data.image?.id || 0; gallery = data.gallery.map(photo => photo.id);
      photos = new Map([...(data.image ? [data.image] : []), ...data.gallery].map(photo => [photo.id, photo]));
      requestKey = crypto.randomUUID(); draw();
    }
    const count = el('span', { class: 'ss-storefront-count' });
    const content = () => box.replaceChildren(el('div', { class: 'ss-storefront-section-heading' }, el('div', {}, el('h3', {}, t('Product photos')), note(t('Choose your main photo and arrange the gallery in the order shoppers see it.'))), refresh),
      el('div', { class: 'ss-storefront-photo-layout' }, el('div', { class: 'ss-storefront-main' }, el('h4', {}, t('Main photo')), main, el('div', { class: 'ss-actions' }, mainPick, mainRemove)),
        el('div', { class: 'ss-storefront-gallery-panel' }, el('div', { class: 'ss-storefront-gallery-heading' }, el('h4', {}, t('Gallery photos')), count), list, galleryAdd)),
      el('div', { class: 'ss-storefront-photo-footer' }, status, save));
    async function load() {
      box.replaceChildren(el('h3', {}, t('Product photos')), note(t('Loading saved product photos…')));
      try { const data = await api('product_readiness_read', { id: p.id }); if (!box.isConnected) return; content(); accept(data); }
      catch (error) { box.replaceChildren(el('h3', {}, t('Product photos')), el('p', { role: 'alert', class: 'ss-extras-warning' }, error.message || t('Product photos could not be loaded.')), btn(t('Try again'), load)); }
    }
    await load();
  };

  window.StoreSuitProductLinkedDirty = host => [...host.querySelectorAll('.ss-storefront-linked')].some(node => node.__ssLinkedDirty?.());
  window.StoreSuitCompleteLookEditor = async (U, host, p, C = {}) => {
    const { el, btn, note, api, run, message } = U;
    const box = el('section', { class: 'ss-storefront-linked ss-extras-section', 'aria-label': t('Complete the look') });
    host.append(box);
    if (p.type === 'variation') {
      box.append(el('h3', {}, t('Complete the look')), note(t('Complementary products are shared by all options. Manage them on the main product.')),
        C.parent ? btn(t('Open the main product'), () => C.parent()) : null);
      return;
    }
    let base = null, chosen = [], busy = false, searchTicket = 0, requestKey = crypto.randomUUID(), lastVersion = null;
    const ids = rows => rows.map(row => Number(row.id));
    const equal = (a, b) => JSON.stringify(ids(a)) === JSON.stringify(ids(b));
    const changed = () => !!base && !equal(chosen, base.cross_sells || []);
    box.__ssLinkedDirty = changed;
    const status = el('p', { class: 'ss-storefront-linked-status', role: 'status', 'aria-live': 'polite' });
    const list = el('ol', { class: 'ss-storefront-linked-list', 'aria-label': t('Selected complementary products') });
    const results = el('div', { class: 'ss-storefront-linked-results', role: 'list', 'aria-label': t('Product search results') });
    const input = el('input', { type: 'search', maxlength: '80', placeholder: t('Search by product name or SKU'), 'aria-label': t('Search complementary products'), autocomplete: 'off' });
    const preview = el('div', { class: 'ss-storefront-linked-preview' });
    // Store-wide switch: products without a selection get an automatic set, or none (only the merchant's own choices).
    const autoBox = el('input', { type: 'checkbox' });
    autoBox.addEventListener('change', () => run(null, async () => {
      const want = autoBox.checked; pending(true);
      try {
        const saved = await api('product_complete_look_auto_save', { auto: want ? 1 : 0 });
        base.complete_look_auto = !!saved.auto; preview.replaceChildren();
        message(saved.auto ? t('Automatic suggestions are on for the whole store.') : t('Automatic suggestions are off for the whole store.'));
      } catch (error) { autoBox.checked = !want; throw error; }
      finally { pending(false); }
    }));
    const autoRow = el('label', { class: 'ss-storefront-linked-auto' }, autoBox,
      el('span', {}, el('strong', {}, t('Automatic suggestions')), el('small', {}, t('For products without a selection, in the whole store. When off, only the products you choose are shown.'))));
    const mutate = fn => { if (busy) return; fn(); requestKey = crypto.randomUUID(); lastVersion = null; searchTicket++; results.replaceChildren(); preview.replaceChildren(); draw(); box.dispatchEvent(new Event('input', { bubbles: true })); };
    const pending = value => { busy = value; if (value) box.setAttribute('data-ss-linked-pending', ''); else box.removeAttribute('data-ss-linked-pending'); draw(); };
    const row = (product, controls = []) => el('div', { class: 'ss-storefront-linked-row' },
      product.image ? el('img', { src: product.image, alt: '', width: 64, height: 64, loading: 'lazy' }) : el('span', { class: 'ss-storefront-linked-placeholder', 'aria-hidden': 'true' }, '＋'),
      el('div', { class: 'ss-storefront-linked-copy' }, el('strong', {}, product.name),
        el('small', {}, [product.sku, product.price].filter(Boolean).join(' · ')),
        ...(product.notes || []).map(text => el('small', { class: 'ss-storefront-linked-warning' }, text))),
      el('div', { class: 'ss-actions ss-storefront-linked-controls' }, ...controls));
    const find = btn(t('Find products'), () => run(null, search));
    async function search() {
      if (busy) return;
      const term = input.value.trim(), ticket = ++searchTicket;
      if (term.length < 2) { results.replaceChildren(note(t('Enter at least two characters to find products.'))); return; }
      find.disabled = true; results.replaceChildren(note(t('Searching products…')));
      try {
        const data = await api('product_readiness_search', { id: p.id, search: term });
        if (ticket !== searchTicket || !box.isConnected) return;
        const found = data.rows.filter(product => Number(product.id) !== Number(p.id) && !chosen.some(current => Number(current.id) === Number(product.id)));
        results.replaceChildren(...(found.length ? found.map(product => {
          const add = btn(t('Add'), () => mutate(() => { if (chosen.length < (base.cross_max || 6) && !chosen.some(current => Number(current.id) === Number(product.id))) { chosen.push(product); input.value = ''; } }));
          add.disabled = chosen.length >= (base.cross_max || 6);
          return el('div', { role: 'listitem' }, row(product, [add]));
        }) : [note(t('No matching products.'))]));
      } catch (error) { if (ticket === searchTicket) { results.replaceChildren(el('p', { role: 'alert', class: 'ss-extras-warning' }, error.message)); } }
      finally { if (ticket === searchTicket) find.disabled = busy || chosen.length >= (base.cross_max || 6); }
    }
    input.addEventListener('input', e => { e.stopPropagation(); searchTicket++; results.replaceChildren(); find.disabled = busy || chosen.length >= (base.cross_max || 6); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(null, search); } });
    const save = btn(t('Save complementary products'), () => run(null, async () => {
      if (busy || !changed()) return;
      pending(true); let failed = false;
      try {
        // Photos and linked products share the readiness version. Rebase only if this field itself is unchanged.
        const fresh = await api('product_readiness_read', { id: p.id });
        if (!equal(fresh.cross_sells || [], base.cross_sells || [])) throw Error(t('Complementary products changed in another screen. Refresh the saved selection and review your changes.'));
        if (lastVersion && lastVersion !== fresh.version) requestKey = crypto.randomUUID();
        lastVersion = fresh.version;
        const saved = await api('product_readiness_save', { id: p.id, version: fresh.version, request_key: requestKey, cross_sell_ids: ids(chosen) });
        accept(saved); message(t('Complementary products saved.'));
      } catch (error) { failed = true; status.textContent = t('Selection was not saved. Your changes are kept.'); throw error; }
      finally { busy = false; box.removeAttribute('data-ss-linked-pending'); draw(!failed); }
    }), 'primary');
    const refresh = btn(t('Refresh saved selection'), () => run(null, async () => {
      if (busy || (changed() && !window.confirm(t('Discard unsaved complementary products and load the saved selection?')))) return;
      pending(true);
      try { accept(await api('product_readiness_read', { id: p.id })); }
      finally { pending(false); }
    }));
    const automatic = btn(t('Preview automatic suggestions'), () => run(null, async () => {
      if (busy || chosen.length || (base.cross_sells || []).length) return;
      pending(true);
      try {
        const data = await api('product_complete_look_read', { id: p.id });
        preview.replaceChildren(el('h4', {}, t('Automatic suggestions')),
          ...(data.mode === 'automatic' ? data.rows.map(product => row(product)) : []),
          note(data.mode !== 'automatic' ? t('The saved manual selection has changed. Refresh it to see the current products.') : data.rows.length ? t('Automatic suggestions are calculated from the current catalog. This preview does not save a manual selection.') : t('No automatic set for this product: shoppers do not see the "Complete the look" block.')),
          // Why it is empty, so the owner knows what to change (the server's reason; the storefront never shows it).
          ...(data.mode === 'automatic' && !data.rows.length && data.reason ? [note(data.reason)] : []));
      } finally { pending(false); }
    }));
    function draw(updateStatus = true) {
      if (!base) return;
      list.replaceChildren(...chosen.map((product, index) => {
        const move = by => { mutate(() => { const to = index + by; if (to >= 0 && to < chosen.length) [chosen[index], chosen[to]] = [chosen[to], chosen[index]]; }); list.children[index + by]?.querySelector('[data-move="' + by + '"]')?.focus(); };
        const earlier = el('button', { type: 'button', class: 'ss-button', 'data-move': '-1', 'aria-label': t('Move %s up', product.name), onclick: () => move(-1) }, '↑'); earlier.disabled = busy || index === 0;
        const later = el('button', { type: 'button', class: 'ss-button', 'data-move': '1', 'aria-label': t('Move %s down', product.name), onclick: () => move(1) }, '↓'); later.disabled = busy || index === chosen.length - 1;
        const remove = btn(t('Remove'), () => { mutate(() => chosen.splice(index, 1)); input.focus(); }); remove.disabled = busy;
        return el('li', {}, row(product, [earlier, later, remove]));
      }));
      const auto = base.complete_look_auto !== false;
      if (!chosen.length) list.append(el('li', { class: 'ss-storefront-linked-empty' }, auto ? t('Automatic matching is active when no manual products are selected.') : t('Automatic suggestions are off: this product shows no set until you choose products.')));
      autoBox.checked = auto; autoBox.disabled = busy;
      input.disabled = busy || chosen.length >= (base.cross_max || 6); find.disabled = input.disabled;
      save.disabled = busy || !changed(); refresh.disabled = busy; automatic.disabled = busy;
      automatic.hidden = !auto || chosen.length > 0 || (base.cross_sells || []).length > 0;
      if (updateStatus) status.textContent = busy ? t('Updating complementary products…') : changed() ? t('Unsaved complementary product changes') : t('%s of %s products selected', chosen.length, base.cross_max || 6);
    }
    function accept(data) { base = data; chosen = [...(data.cross_sells || [])]; requestKey = crypto.randomUUID(); lastVersion = null; searchTicket++; results.replaceChildren(); preview.replaceChildren(); input.value = ''; draw(); }
    const content = () => box.replaceChildren(el('div', { class: 'ss-storefront-section-heading' }, el('div', {}, el('h3', {}, t('Complete the look')), note(t('Choose complementary products to show together on the product page. Your manual selection takes priority; leave it empty to use automatic matching.'))), refresh),
      autoRow, list, el('div', { class: 'ss-storefront-linked-search' }, input, find), results, automatic, preview,
      el('div', { class: 'ss-storefront-photo-footer' }, status, save));
    async function load() {
      box.replaceChildren(el('h3', {}, t('Complete the look')), note(t('Loading complementary products…')));
      try { const data = await api('product_readiness_read', { id: p.id }); if (!box.isConnected) return; if (data.complete_look_shown === false) { box.remove(); return; } content(); accept(data); }
      catch (error) { box.replaceChildren(el('h3', {}, t('Complete the look')), el('p', { role: 'alert', class: 'ss-extras-warning' }, error.message), btn(t('Try again'), load)); }
    }
    await load();
  };

  window.StoreSuitProductExtras = async (U, target, p, C = {}) => {
    const { el, btn, note, api, run, message, money } = U;
    const d = await api('product_extras_read', { id: p.id });
    const choices = d.unit_choices || {}, isVariation = d.type === 'variation', isVariable = d.type === 'variable';
    const form = el('form', { class: 'ss-product-extras' }), sections = [];
    const section = (title, ...children) => el('section', { class: 'ss-product-section ss-extras-section' }, el('h3', {}, title), ...children);
    const select = (name, label, value, options) => { const s = el('select', { name, 'aria-label': label }, Object.entries(options).map(([key, text]) => el('option', { value: key }, text))); s.value = value; return s; };
    const labelled = (label, control, hint) => el('label', { class: 'ss-field' }, el('span', {}, label), control, hint ? el('small', { class: 'ss-extras-hint' }, hint) : null);
    const mediaFrame = (type, title, button, pick) => {
      if (!window.wp?.media) { message(t('The media library is not available on this screen.'), true); return; }
      const frame = window.wp.media({ title, button: { text: button }, library: { type }, multiple: false });
      // The product window is a modal dialog (top layer): the library opens inside it, or it would sit behind it.
      const host = form.closest('dialog'); if (host && frame.modal?.options) frame.modal.options.container = host;
      frame.on('select', () => pick(frame.state().get('selection').first().toJSON())); frame.open();
    };

    // ---- The prior price rule (Turkey 10 days, EU 30 days; read only): what the storefront shows and why, always in view ----
    if (d.tr_flags?.length) sections.push(el('div', { class: 'ss-extras-tr', role: 'note' }, el('strong', {}, d.tr_flags[0].rule ? t('Price before the discount rule (%s)', d.tr_flags[0].rule) : t('Price before the discount rule')), el('ul', {}, d.tr_flags.filter(f => f.gfirst !== false).map(f => el('li', {}, f.gexplain || f.explain || f.text || f.label, (f.gwhy || f.why) ? tip(U, f.gwhy || f.why) : null)))));

    // ---- Product video (StoreRuler theme) ----
    let video = null;
    if (d.video) {
      const v = d.video, state = { attachment: Number(v.attachment) || 0, poster: Number(v.poster) || 0 };
      const url = el('input', { type: 'url', name: 'video_url', value: v.url || '', placeholder: 'https://www.youtube.com/watch?v=…', inputmode: 'url', autocomplete: 'off' });
      const file = el('small', { class: 'ss-extras-hint' }, state.attachment && v.attachment_name ? t('Media library file: %s', v.attachment_name) : '');
      const clear = btn(t('Remove video'), () => { url.value = ''; state.attachment = 0; file.textContent = ''; clear.hidden = true; url.dispatchEvent(new Event('input', { bubbles: true })); });
      clear.hidden = !url.value;
      url.addEventListener('input', () => { clear.hidden = !url.value; });
      const pick = btn(t('Choose from the media library'), () => mediaFrame('video', t('Choose the product video'), t('Use this video'), a => {
        if (!['video/mp4', 'video/webm', 'video/x-m4v'].includes(a.mime)) { message(t('Choose an MP4 or WebM video file.'), true); return; }
        state.attachment = Number(a.id); url.value = a.url; file.textContent = t('Media library file: %s', a.filename || a.title || ''); clear.hidden = false; url.dispatchEvent(new Event('input', { bubbles: true }));
      }));
      pick.disabled = !d.can_upload && !window.wp?.media;
      const posterImg = el('img', { class: 'ss-extras-cover', alt: '', width: 96, height: 96, src: v.poster_url || v.cover_url || '' }); posterImg.hidden = !(v.poster_url || v.cover_url);
      const posterNote = el('small', { class: 'ss-extras-hint' }, v.poster ? '' : v.cover_url ? t('Now: the product photo or the video service\'s picture.') : '');
      const posterClear = btn(t('Remove cover'), () => { state.poster = 0; posterImg.hidden = true; posterClear.hidden = true; posterNote.textContent = ''; form.dispatchEvent(new Event('input', { bubbles: true })); });
      posterClear.hidden = !state.poster;
      const posterPick = btn(t('Choose cover'), () => mediaFrame('image', t('Choose the video cover'), t('Use as cover'), a => { state.poster = Number(a.id); posterImg.src = a.sizes?.thumbnail?.url || a.url; posterImg.hidden = false; posterClear.hidden = false; posterNote.textContent = ''; form.dispatchEvent(new Event('input', { bubbles: true })); }));
      const position = select('video_position', t('Place in the gallery'), v.position || 'second', { second: t('After the first photo'), last: t('Last') });
      const warnings = (v.warnings || []).map(w => el('p', { class: 'ss-extras-warning', role: 'note' }, w));
      sections.push(section(t('Product video'),
        note(t('Shown in the product gallery like a photo, with a play badge. A short (10–15 s), silent clip works best; for longer videos use a YouTube/Vimeo link — it does not take up your hosting space.')),
        el('div', { class: 'ss-extras-grid' },
          labelled(t('Video link or file'), url, t('Also accepted: a Bunny Stream or Cloudflare Stream player link, or a direct https link to an .mp4 or .webm file.')),
          labelled(t('Place in the gallery'), position)),
        el('div', { class: 'ss-actions' }, pick, clear), file, ...warnings,
        el('div', { class: 'ss-extras-cover-row' }, el('div', {}, el('strong', {}, t('Cover image (optional)')), el('small', { class: 'ss-extras-hint ss-block' }, t('Without a cover: the product\'s main photo, or the YouTube/Vimeo picture of the video.'))), posterImg, posterNote, el('div', { class: 'ss-actions' }, posterPick, posterClear))));
      const initial = JSON.stringify({ url: v.url || '', attachment: state.attachment, poster: state.poster, position: v.position || 'second' });
      video = () => { const now = { url: url.value.trim(), attachment: state.attachment, poster: state.poster, position: position.value }; return JSON.stringify(now) === initial ? null : now; };
    }

    // ---- Net quantity and unit price ----
    const sizes = choices.sizes || {}, bases = choices.base_values || {};
    const measure = (qty, unit, base) => {
      const n = Number(String(qty ?? '').trim().replace(',', '.'));
      if (!(n > 0) || n > Number(choices.max || 1000000) || !sizes[unit]) return null;
      const family = sizes[unit][0], chosen = bases[base] && sizes[bases[base][1]]?.[0] === family ? base : choices.auto?.[family];
      return chosen && bases[chosen] ? { qty: n, unit, base: chosen } : null;
    };
    const unitText = (price, m) => {
      if (!m) return t('No unit price: the storefront shows none without a net quantity.');
      const amountOf = Number(price);
      if (!(amountOf > 0)) return t('The unit price appears once the item has a price.');
      const [baseQty, baseUnit] = bases[m.base], amount = amountOf / (m.qty * sizes[m.unit][1]) * (baseQty * sizes[baseUnit][1]);
      if (Math.abs(amount - amountOf) < 0.005) return t('The unit price equals the price, so the storefront shows no separate line.');
      return t('Storefront: %s', (choices.bases?.[m.base] || m.base) + ': ' + money(amount));
    };
    const unitInputs = (u, option) => {
      const qty = el('input', { type: 'text', inputmode: 'decimal', name: 'net_qty', value: u.qty || '', placeholder: option ? t('As the product') : t('e.g. 250'), 'aria-label': t('Net quantity') });
      const unit = select('net_unit', t('Unit'), option ? u.unit || '' : u.unit || 'g', option ? { '': t('As the product'), ...(choices.units || {}) } : (choices.units || {}));
      const baseChoices = { ...(choices.bases || {}) }; if (option) { delete baseChoices['']; }
      const base = select('unit_base', t('Unit price per'), u.base || '', option ? { '': t('As the product'), ...baseChoices } : baseChoices);
      return { qty, unit, base, value: () => ({ qty: qty.value.trim(), unit: unit.value, base: base.value }) };
    };
    const top = unitInputs(d.unit || {}, isVariation);
    const topPreview = el('p', { class: 'ss-extras-preview', 'aria-live': 'polite' });
    const optionRows = (d.options || []).map(o => ({ o, inputs: unitInputs(o.unit || {}, true), preview: el('small', { class: 'ss-extras-preview' }) }));
    const parentUnit = () => (isVariation ? null : top.value());
    function previews() {
      if (!isVariable) {
        const own = top.value(), inherited = isVariation && d.parent_unit ? d.parent_unit : null;
        const m = isVariation ? measure(own.qty || inherited?.qty, own.unit || inherited?.unit, own.base || inherited?.base) : measure(own.qty, own.unit, own.base);
        topPreview.textContent = isVariation && !m && !own.qty ? (d.unit?.preview?.text ? t('Storefront: %s', d.unit.preview.text) : t('No unit price: the storefront shows none without a net quantity.')) : unitText(p.price, m);
      } else topPreview.textContent = t('Options without their own values use these. The unit price is shown per option.');
      const parent = parentUnit();
      for (const r of optionRows) { const own = r.inputs.value(); r.preview.textContent = unitText(r.o.price, measure(own.qty || parent?.qty, own.unit || parent?.unit, own.base || parent?.base)); }
    }
    form.addEventListener('input', previews); form.addEventListener('change', previews);
    const unitSection = section(t('Net quantity and unit price'),
      note(t('Only for goods sold by weight, volume, length or count (food, cosmetics, cleaning…). The storefront then shows the unit price, for example "100 g: 49,96". Leave empty and no unit price is shown.')),
      el('div', { class: 'ss-extras-grid ss-extras-grid-3' }, labelled(t('Net quantity'), top.qty), labelled(t('Unit'), top.unit), labelled(t('Unit price per'), top.base, t('The quantity the unit price is given for. A choice of another kind than the unit (litres for grams) uses the automatic one.'))),
      topPreview);
    if (isVariation) unitSection.append(note(t('Empty: the product\'s net quantity. Without one, no unit price is shown.')));
    if (optionRows.length) unitSection.append(el('h4', {}, t('Per option')), el('div', { class: 'ss-table-wrap ss-extras-table' }, el('table', { class: 'ss-table' },
      el('thead', {}, el('tr', {}, [t('Option'), t('Price'), t('Net quantity'), t('Unit'), t('Unit price per'), t('Unit price')].map(h => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, optionRows.map(r => el('tr', {}, el('td', { 'data-label': t('Option') }, el('strong', {}, r.o.option || r.o.name), r.o.enabled ? null : el('small', { class: 'ss-block' }, t('Disabled option'))), el('td', { 'data-label': t('Price') }, r.o.price === '' ? t('No price') : money(r.o.price)), el('td', { 'data-label': t('Net quantity') }, r.inputs.qty), el('td', { 'data-label': t('Unit') }, r.inputs.unit), el('td', { 'data-label': t('Unit price per') }, r.inputs.base), el('td', { 'data-label': t('Unit price') }, r.preview)))))));
    sections.push(unitSection);
    const topUnitInitial = JSON.stringify(top.value()), optionUnitInitial = new Map(optionRows.map(r => [r.o.id, JSON.stringify(r.inputs.value())]));

    // ---- Pre-order and coming soon (paid build) ----
    let preorderTop = null; const preorderRows = new Map();
    

    let intro = t('Manage how shoppers see this product: video and unit price.');
    
    const save = el('button', { type: 'submit', class: 'ss-button primary' }, t('Save storefront details'));
    form.append(...sections, el('div', { class: 'ss-actions ss-extras-save' }, save, el('small', { class: 'ss-extras-hint' }, t('Saved with the same checks as the WooCommerce product screen.'))));
    let requestKey = crypto.randomUUID();
    form.addEventListener('input', () => { requestKey = crypto.randomUUID(); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      run(save, async () => {
        if (window.StoreSuitProductPhotosDirty(target)) throw Error(t('Save or discard your photo changes before saving storefront details.'));
        if (window.StoreSuitProductLinkedDirty(target)) throw Error(t('Save or discard your complementary product changes before saving storefront details.'));
        const payload = { id: d.id, version: d.version, request_key: requestKey }, options = [];
        const v = video ? video() : null; if (v) payload.video = v;
        if (JSON.stringify(top.value()) !== topUnitInitial) payload.unit = top.value();
        for (const r of optionRows) { const now = r.inputs.value(); if (JSON.stringify(now) !== optionUnitInitial.get(r.o.id)) options.push({ id: r.o.id, unit: now }); }
        if (preorderTop && JSON.stringify(preorderTop.value()) !== preorderTop.initial) payload.preorder = preorderTop.value();
        for (const [id, i] of preorderRows) { const now = i.value(); if (JSON.stringify(now) !== i.initial) { const row = options.find(o => o.id === id); if (row) row.preorder = now; else options.push({ id, preorder: now }); } }
        if (options.length) payload.options = options;
        if (Object.keys(payload).length === 3) throw Error(t('Nothing changed yet.'));
        const saved = await api('product_extras_save', payload);
        requestKey = crypto.randomUUID();
        if (C.saved) await C.saved(saved);
        message([t('Storefront details saved.'), ...(saved.warnings || [])].join(' '));
      });
    });
    previews();
    const surface = d.storefront || {};
    const statuses = { publish: t('Published'), draft: t('Draft'), pending: t('Pending review'), private: t('Private'), future: t('Scheduled') };
    const visibility = { visible: t('Shop and search results'), catalog: t('Shop only'), search: t('Search results only'), hidden: t('Hidden in the shop') };
    const photoHost = el('div', { class: 'ss-storefront-photo-host' }), linkedHost = el('div', { class: 'ss-storefront-linked-host' });
    const heading = el('div', { class: 'ss-storefront-heading' }, el('div', {}, el('h3', {}, t('Storefront page')), note(intro)),
      surface.url && surface.status === 'publish' ? el('a', { class: 'ss-button', href: surface.url, target: '_blank', rel: 'noopener' }, t('View product page')) : null);
    const overview = el('div', { class: 'ss-storefront-overview' },
      el('div', {}, el('small', {}, t('Publication')), el('strong', { class: surface.status === 'publish' ? 'is-live' : '' }, statuses[surface.status] || t('Not published'))),
      el('div', {}, el('small', {}, t('Catalog visibility')), el('strong', {}, visibility[surface.visibility] || t('Shop and search results'))));
    target.replaceChildren(el('div', { class: 'ss-storefront-page' }, heading, overview, photoHost, linkedHost, form));
    
  };
})();
