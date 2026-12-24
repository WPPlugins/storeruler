/* New-order alerts (OrderAlerts, 31 Oct 2026): a popup and a short sound on every StoreRuler screen and WooCommerce's order
   screens when a web or marketplace order comes in, without a reload. One tab per browser asks the server (every 20 s while
   in view, once a minute while hidden) and shares the answer with the other tabs; closing an alert in one tab closes it in
   all of them, and the server remembers it for the person's other devices. A browser plays sound only after a click on the
   page, so the first click anywhere turns it on, and a one-time prompt offers it. */
(() => {
  'use strict';
  const cfg = window.StoreSuitOrderAlerts; if (!cfg || !document.body) return;
  const T = cfg.text, VISIBLE = 20000, HIDDEN = 60000, AUTO_CLOSE = 30000;
  const tab = Math.random().toString(36).slice(2), name = n => 'ss-order-alerts-' + cfg.user + '-' + n;
  const store = {
    get(n) { try { return JSON.parse(localStorage.getItem(name(n)) || 'null'); } catch (e) { return null; } },
    set(n, v) { try { localStorage.setItem(name(n), JSON.stringify(v)); } catch (e) { /* private window: this tab works alone */ } },
  };
  const fmt = (text, ...values) => values.reduce((out, v) => out.replace('%s', v), text);
  const el = (tag, attrs = {}, ...children) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : String(v)); }
    children.flat().forEach(c => { if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c))); });
    return e;
  };
  let state = cfg.first || { seen: 0, alerts: [], more: 0, settings: { on: true, sound: true, sticky: false, channels: [] } };
  let stopped = !!state.error, lastPoll = Date.now(), audio = null, closeTimer = 0, panelOpen = false;
  const seen = () => Math.max(Number(state.seen) || 0, Number(store.get('seen')) || 0);
  const waiting = () => (state.alerts || []).filter(a => a.id > seen());

  // ---- Server --------------------------------------------------------------------------------------------------------
  async function ask(op, payload = {}) {
    const body = new URLSearchParams({ action: 'storesuit_order_alerts', nonce: cfg.nonce, op, payload: JSON.stringify(payload) });
    const response = await fetch(cfg.url, { method: 'POST', credentials: 'same-origin', body, keepalive: op === 'seen' });
    let result = null; try { result = await response.json(); } catch (e) { /* not JSON: a login page or an error page */ }
    // An expired page (its key is a day old) or a person who may no longer see orders: stop asking until a reload.
    if (response.status === 403 || result?.data?.code === 'expired') { stopped = true; throw new Error('stopped'); }
    if (!result || !result.success) throw new Error(result?.data?.message || T.failed);
    return result.data;
  }
  function take(data, share = true) {
    state = data; if (share) store.set('feed', { at: Date.now(), data });
    draw(true);
  }
  async function poll() {
    if (stopped) return;
    lastPoll = Date.now();
    try { take(await ask('poll')); } catch (e) { /* the next turn asks again */ }
  }
  // Seen up to this alert: here, in the other tabs (storage event) and on the server.
  function close(upto) {
    if (!upto) return;
    store.set('seen', Math.max(upto, Number(store.get('seen')) || 0));
    state = { ...state, seen: Math.max(upto, Number(state.seen) || 0) };
    draw(false);
    ask('seen', { upto }).catch(() => {});
  }

  // ---- One tab asks for all ------------------------------------------------------------------------------------------
  // The tab that asks writes {tab, at, hidden}. Another takes over when it stops (closed, asleep) or when it is hidden and
  // this one is in view.
  function turn() {
    if (stopped) return;
    const now = Date.now(), lead = store.get('lead'), every = document.hidden ? HIDDEN : VISIBLE;
    const mine = !lead || lead.tab === tab || now - lead.at > (lead.hidden ? HIDDEN : VISIBLE) * 2 + 5000 || (lead.hidden && !document.hidden);
    if (!mine) return;
    store.set('lead', { tab, at: now, hidden: document.hidden });
    if (now - lastPoll >= every) poll();
  }
  setInterval(turn, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastPoll > VISIBLE) { lastPoll = 0; } turn(); });
  window.addEventListener('storage', e => {
    if (e.key === name('feed')) { const feed = store.get('feed'); if (feed?.data) { state = feed.data; lastPoll = Math.max(lastPoll, feed.at || 0); draw(true); } }
    if (e.key === name('seen')) draw(false);
  });

  // ---- Sound ---------------------------------------------------------------------------------------------------------
  function unlock() {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) { audio = null; }
    store.set('asked', 1); drawPrompt();
  }
  const ready = () => !!audio && audio.state === 'running';
  ['pointerdown', 'keydown'].forEach(type => document.addEventListener(type, () => { if (!ready()) unlock(); }, { capture: true, passive: true }));
  // Two short rising notes, quiet enough for a shop floor.
  function chime() {
    if (!ready()) return false;
    const at = audio.currentTime;
    [[880, 0], [1320, 0.18]].forEach(([hz, start]) => {
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.type = 'sine'; tone.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, at + start); gain.gain.exponentialRampToValueAtTime(0.25, at + start + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, at + start + 0.3);
      tone.connect(gain).connect(audio.destination); tone.start(at + start); tone.stop(at + start + 0.32);
    });
    return true;
  }
  // One tab sounds for a new order: the first that can, a tab in view before a hidden one.
  function sound(latest) {
    if (!state.settings?.sound || latest <= (Number(store.get('sounded')) || 0)) return;
    setTimeout(() => { if (latest > (Number(store.get('sounded')) || 0) && chime()) store.set('sounded', latest); }, document.hidden ? 400 : 0);
  }

  // ---- The popup -----------------------------------------------------------------------------------------------------
  const root = el('div', { class: 'ss-oa', role: 'region', 'aria-label': T.title });
  const live = el('div', { class: 'ss-oa-live', 'aria-live': 'assertive', 'aria-atomic': 'true' });
  const prompt = el('div', { class: 'ss-oa-prompt' });
  const card = el('section', { class: 'ss-oa-card', hidden: true });
  const panel = el('form', { class: 'ss-oa-panel', hidden: true });
  const bell = el('button', { type: 'button', class: 'ss-oa-bell', title: T.settings, 'aria-label': T.settings, 'aria-expanded': 'false', onclick: () => togglePanel() }, el('span', { 'aria-hidden': 'true' }));
  root.append(live, panel, card, prompt, bell); document.body.append(root);
  let drawn = '';

  function drawPrompt() {
    const show = state.settings?.on && state.settings?.sound && !ready() && !store.get('asked');
    prompt.replaceChildren(...(show ? [el('span', {}, T.sound_hint), el('button', { type: 'button', class: 'ss-oa-primary', onclick: () => { unlock(); chime(); } }, T.sound), el('button', { type: 'button', class: 'ss-oa-link', onclick: () => { store.set('asked', 1); drawPrompt(); } }, T.later)] : []));
    prompt.hidden = !show;
  }
  function draw(fresh) {
    const list = waiting(), latest = list.length ? list[list.length - 1].id : 0;
    bell.classList.toggle('is-off', !state.settings?.on);
    drawPrompt();
    const sig = list.map(a => a.id).join(',') + '|' + state.more;
    if (!list.length) { card.hidden = true; card.replaceChildren(); drawn = ''; clearTimeout(closeTimer); return; }
    if (sig === drawn) return;
    const before = new Set(drawn.split('|')[0].split(',').filter(Boolean).map(Number)); drawn = sig;
    const count = list.length + (Number(state.more) || 0);
    const rows = list.slice(-5).reverse().map(a => el('li', { class: 'ss-oa-row' },
      el('span', { class: 'ss-oa-badge', 'data-channel': a.channel }, a.channel_label),
      el('span', { class: 'ss-oa-what' }, el('strong', {}, '#' + a.number), el('small', {}, (a.items === 1 ? T.item : fmt(T.items, a.items)) + ' · ' + a.total)),
      el('a', { class: 'ss-oa-open', href: a.url, onclick: () => close(latest) }, T.open)));
    const hidden = count - rows.length;
    // replaceChildren() writes a null out as the text "null", so what is not there stays out of the list.
    card.replaceChildren(...[
      el('div', { class: 'ss-oa-head' }, el('strong', {}, count === 1 ? T.one : fmt(T.many, count)), el('button', { type: 'button', class: 'ss-oa-x', 'aria-label': T.close, title: T.close, onclick: () => close(latest) }, '×')),
      el('ul', { class: 'ss-oa-rows' }, rows),
      hidden > 0 ? el('p', { class: 'ss-oa-more' }, fmt(T.more, hidden)) : null,
      state.settings?.sound && !ready() ? el('button', { type: 'button', class: 'ss-oa-link', onclick: () => { unlock(); chime(); draw(false); } }, T.sound) : null].filter(Boolean));
    card.hidden = false;
    const isNew = list.some(a => !before.has(a.id));
    if (isNew) {
      live.textContent = (count === 1 ? T.one : fmt(T.many, count)) + ': ' + list.slice(-3).map(a => a.channel_label + ' #' + a.number).join(', ');
      if (fresh) sound(latest);
    }
    autoClose();
  }
  // Without "keep until I close it" the popup goes 30 s after it was in view: never while nobody can see it.
  function autoClose() {
    clearTimeout(closeTimer);
    const list = waiting();
    if (!list.length || state.settings?.sticky || document.hidden) return;
    const latest = list[list.length - 1].id;
    closeTimer = setTimeout(() => close(latest), AUTO_CLOSE);
  }
  document.addEventListener('visibilitychange', autoClose);

  // ---- This person's choices -----------------------------------------------------------------------------------------
  function togglePanel(open = !panelOpen) {
    panelOpen = open; bell.setAttribute('aria-expanded', String(open)); panel.hidden = !open;
    if (!open) { panel.replaceChildren(); return; }
    const s = state.settings || {}, box = (field, label, checked, value) => el('label', { class: 'ss-oa-check' }, el('input', { type: 'checkbox', name: field, value: value || '1', checked: !!checked }), label);
    const note = el('p', { class: 'ss-oa-note', role: 'status' });
    panel.replaceChildren(
      el('strong', { class: 'ss-oa-title' }, T.title),
      box('on', T.on, s.on), box('sound', T.play, s.sound), box('sticky', T.sticky, s.sticky),
      el('fieldset', { class: 'ss-oa-channels' }, el('legend', {}, T.for), ...Object.entries(cfg.channels || {}).map(([key, label]) => box('channels', label, (s.channels || []).includes(key), key))),
      el('div', { class: 'ss-oa-actions' }, el('button', { type: 'submit', class: 'ss-oa-primary' }, T.save), el('button', { type: 'button', class: 'ss-oa-link', onclick: () => togglePanel(false) }, T.close)),
      note);
  }
  panel.addEventListener('submit', async e => {
    e.preventDefault();
    const field = n => panel.querySelector('input[name="' + n + '"]')?.checked;
    const payload = { on: field('on'), sound: field('sound'), sticky: field('sticky'), channels: [...panel.querySelectorAll('input[name="channels"]')].filter(i => i.checked).map(i => i.value) };
    const note = panel.querySelector('.ss-oa-note');
    try { take(await ask('save', payload)); if (payload.sound && !ready()) unlock(); note.textContent = payload.on ? T.saved : T.saved + ' ' + T.muted; }
    catch (err) { note.textContent = T.failed; }
  });

  store.set('feed', { at: Date.now(), data: state });
  draw(true); turn();
})();
