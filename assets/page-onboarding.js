/* StoreRuler's module guide. On a person's first visit to a module it points at that screen's own controls, one at a time,
   and says what each is for; afterwards "Open guide" in the page heading brings it back, and "Don't show guides
   automatically" stops the first-visit opening on every module.
   It never stands in the way: it is not modal (no focus trap, nothing made inert, the page stays clickable), Escape or a
   click on another control closes it, it does not open while a dialog is open or the person is already working, it closes
   when a dialog opens, and a screen without any of its controls gets no guide and no button. It never clicks, submits,
   saves or loads anything: no request leaves the page. The one thing it keeps is which modules this person has seen, in
   this browser's localStorage, under a key made of the site's address and the WordPress user's number (no name, e-mail or
   other profile field). Design::assets() gives it the module, its kind and the user (StoreSuitOnboardingConfig). */
(() => {
  'use strict';
  if (window.StoreRulerOnboarding) return;
  const config = window.StoreSuitOnboardingConfig || {};
  const warehouse = Boolean(window.StoreSuitConfig?.warehouse);
  const t = (text, ...values) => window.StoreSuitT ? window.StoreSuitT(text, ...values) : values.reduce((s, v) => s.replace('%s', v), text);
  const SAFE = /^[-a-zA-Z0-9_]{1,80}$/;
  const FAMILIES = ['home', 'reports', 'integrations', 'b2b', 'purchasing', 'stock', 'products', 'customers', 'marketing', 'help', 'settings', 'orders', 'till', 'new-order', 'general'];
  const OWNED = '.ss-tour-launcher,.ss-tour-bubble,.ss-tour-ring,.ss-tour-status';
  const node = (tag, attrs = {}, ...children) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, String(v));
    children.flat().forEach(child => { if (child != null) n.append(child instanceof Node ? child : document.createTextNode(String(child))); });
    return n;
  };
  const button = (text, action, kind = '') => { const b = node('button', { type: 'button', class: ('ss-tour-button ' + kind).trim() }, text); b.addEventListener('click', action); return b; };
  let launcher = null, info = null, active = null, observer = null, frame = 0, positionFrame = 0, disposed = false, touched = false, noticeTimer = 0;
  // The screen draws its controls after the page loads (from the server's answers): the guide opens by itself only once the
  // screen has been still for QUIET ms, so it starts on its first step instead of on whatever control came first.
  const QUIET = 500;
  let lastChange = Date.now(), waiting = 0;
  const memory = new Map();

  /** A control a person can see and use now: not hidden, inert, disabled, inside a dialog or a password field. */
  const visible = e => Boolean(e?.isConnected && e.getClientRects().length && !e.closest('[hidden],[inert],[aria-hidden="true"],dialog,.ss-tour-bubble')
    && !e.matches(':disabled,[aria-disabled="true"],input[type="hidden"],input[type="password"]') && getComputedStyle(e).visibility !== 'hidden');
  /** An open dialog of the page (an edit, payment or carrier window): the guide waits, or closes when one opens. The
      "add to home screen" bar is no dialog: it never stops the guide. */
  const blockingDialog = () => [...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')].some(e => !e.matches('.ss-tour-bubble,.ss-app-hint') && e.getClientRects().length);
  /** A link that calls or writes to someone (a supplier's phone, a customer's e-mail) is never a step. */
  const contactLink = e => { const a = e.closest('a'); return Boolean(a && /^\s*(?:tel|mailto|sms):/i.test(a.getAttribute('href') || '')); };
  // 1.2.9 review of a live run: an address that names one record (admin.php?page=storesuit-orders&order=4047, a product, a customer ...) is work the person came to
  // do: the guide does not open over it by itself, and the module is not marked seen; "Open guide" stays. A filter or a view (status=, view=) is no record.
  const RECORD_KEYS = ['order', 'product', 'customer', 'id', 'post', 'quote', 'purchase', 'count', 'return', 'supplier', 'campaign', 'bundle', 'brand', 'card', 'user', 'item', 'record'];
  const deepLink = () => { try { const q = new URLSearchParams(location.search); return RECORD_KEYS.some(k => (q.get(k) || '').trim() !== ''); } catch { return false; } };

  /** This screen's module and the key its seen-state is kept under (null: kept for this page view only). */
  function route() {
    const module = String(config.module || ''), family = FAMILIES.includes(config.family) ? config.family : '';
    if (!SAFE.test(module) || !family) return null;
    if (!document.body.classList.contains('ss-workspace') && !document.querySelector('.wrap.storesuit')) return null;
    // [data-ss-guide-root]: a screen drawn without WordPress's .wrap (the counter's sale and cash book) names its own root.
    const root = document.querySelector('#ss-app') || document.querySelector('.wrap.storesuit') || document.querySelector('[data-ss-guide-root]') || document.querySelector('#wpbody-content > .wrap');
    const heading = root?.querySelector('h1,h2');
    if (!root || !heading || root.closest('dialog')) return null;
    const uid = String(config.userId || window.userSettings?.uid || '');
    let sitePath = '/';
    try {
      const site = new URL(String(config.sitePath || window.userSettings?.url || '/'), location.origin);
      if (site.origin === location.origin) sitePath = site.pathname.slice(0, 160);
    } catch {}
    const storeKey = /^[1-9][0-9]{0,19}$/.test(uid) ? 'storeruler:module-tours:v2:' + location.origin + sitePath + ':u' + uid : null;
    return { root, heading, key: module, family, storeKey };
  }

  /** What this person chose in this browser: the modules already seen, and whether guides open by themselves at all. */
  function state(key) {
    const fallback = memory.get(key) || { seen: {}, off: false };
    if (!key) return fallback;
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '{}') || {};
      const seen = Object.fromEntries(Object.entries(raw.seen || {}).filter(([k, v]) => SAFE.test(k) && v === true).slice(-300));
      return { seen, off: raw.off === true };
    } catch { return fallback; }
  }
  function canRemember(key) { if (!key) return false; try { localStorage.getItem(key); return true; } catch { return false; } }
  function save(next) {
    memory.set(info.storeKey, next);
    if (info.storeKey) try { localStorage.setItem(info.storeKey, JSON.stringify(next.off ? { seen: next.seen, off: true } : { seen: next.seen })); } catch {}
  }
  function markSeen() { const s = state(info.storeKey); save({ ...s, seen: { ...s.seen, [info.key]: true } }); }
  function setAutomatic(on) { const s = state(info.storeKey); save({ ...s, off: !on }); }

  /** A selector list split at its top-level commas (none inside brackets, parentheses or quotes). */
  function parts(selector) {
    const out = []; let depth = 0, quote = '', start = 0;
    for (let i = 0; i < selector.length; i++) {
      const c = selector[i];
      if (quote) { if (c === quote) quote = ''; continue; }
      if (c === '"' || c === '\'') quote = c;
      else if (c === '[' || c === '(') depth++;
      else if (c === ']' || c === ')') depth--;
      else if (c === ',' && !depth) { out.push(selector.slice(start, i).trim()); start = i + 1; }
    }
    out.push(selector.slice(start).trim());
    return out.filter(Boolean);
  }
  /** The step's control: the selectors are tried in the order written (the screen's own control first, the general ones
      as the fallback), and the first visible match of the earliest one wins, so a broad selector never takes the place of
      an exact one that comes later in the page. A control another step already shows is skipped. */
  function select(selector, used = new Set()) {
    for (const part of parts(selector)) {
      const found = [...info.root.querySelectorAll(part)].find(e => visible(e) && !e.closest(OWNED) && !contactLink(e) && !used.has(e));
      if (found) return found;
    }
    return null;
  }
  const step = (id, selector, title, text) => ({ id, selector, title, text });
  /** Where each general step looks, in priority order. */
  const WHERE = {
    search: 'input[type="search"],input[name="search"],input[name="q"]',
    tabs: '[role="tab"],.ss-tabs button,.ss-tabs a,.ss-b2b-tabs button,.ss-b2b-tabs a',
    filter: '.ss-filters select,.ss-toolbar select,.ss-filter select,.ss-purchase-filters select',
    primary: '.ss-heading-actions .primary,.ss-b2b-head-actions .primary,.ss-page-heading .primary,.ss-actions .primary,form button[type="submit"],.ss-heading-actions a',
    record: '.ss-row-actions button,table tbody a,table tbody button',
  };
  /** A kind of screen's own control for a general step, tried before the general selectors. */
  const OWN = {
    home: { primary: '.ss-home-card a' },
    purchasing: { tabs: '.ss-pur-tabs a', primary: '.ss-pur-head-actions button' },
  };
  const where = (family, id) => (OWN[family]?.[id] ? OWN[family][id] + ',' : '') + WHERE[id];
  /** The steps of this kind of screen, in order; only those whose control is on the screen are shown. */
  function definitions() {
    const family = info.family;
    if (family === 'new-order') return [
      step('channel', '.ss-channel-picker button', t('Choose the sales channel'), t('Choose where this sale came from. The channel stays with the order and its reports.')),
      step('customer', '.ss-sale-personal input[name="name"]', t('Choose the customer'), t('Find a saved customer or enter their details. Check the delivery address before creating the order.')),
      step('products', '.ss-sale-search .ss-product-search', t('Build the cart'), t('Scan or search for products, then check the option, quantity and stock in each line.')),
      step('payment', '.ss-sale-composer select[name="payment_mode"]', t('Choose the payment plan'), t('Choose how the customer will pay. Creating an order does not collect the payment.')),
      step('review', '.ss-sale-summary', t('Review before saving'), t('Check the customer prices, discount, shipping, tax and final total before creating the order.')),
    ];
    // The till kind covers the cash register day and the counter's own screens (quick sale, cash book): those mark the
    // controls a step explains with data-ss-guide="till-…"; each screen shows only the steps whose control it has.
    if (family === 'till') return [
      step('period', '.ss-till-period .ss-segment button', t('Choose the period'), t('Choose today to use the day actions, or another period to review receipts and money movements.')),
      step('scan', '[data-ss-guide="till-scan"]', t('Add the products'), t('Scan a barcode here, or type a barcode, SKU or product name and pick the product. Check the cart before taking payment.')),
      step('customer', '[data-ss-guide="till-customer"]', t('Add the customer if needed'), t('A customer is optional for a paid sale. Enter their phone number to find them; an amount left on their account needs it.')),
      step('discount', '[data-ss-guide="till-discount"]', t('Give a discount'), t('Choose percent or amount, enter the discount and press Apply. The total below shows the result.')),
      step('payment', '[data-ss-guide="till-payment"]', t('Choose how the customer pays'), t('Choose the payment method. A total can be split across several methods.')),
      step('total', '[data-ss-guide="till-total"]', t('Check the total'), t('Check the subtotal, discount and total. Complete the sale once the cart and the payment are right.')),
      step('opening', '.ss-till-opening,[data-ss-guide="till-opening"]', t('Check the opening cash'), t('Check the cash carried over or entered for the start of the day. Use Opening to correct it before closing.')),
      step('drawer', '.ss-till-stat.is-drawer,[data-ss-guide="till-expected"]', t('Check the expected cash'), t('Compare the expected drawer cash with your physical count. Card payments do not belong in the cash drawer.')),
      step('cash-in', '[data-ss-guide="till-cash-in"]', t('Record cash in and expenses'), t('Use Cash in for money put into the drawer and Expense for cash paid out of it. A short note makes the day easier to check.')),
      step('close', '.ss-till-actions .primary', t('Close the day'), t('Count the cash, review the difference and choose how much stays for tomorrow. A reason for a difference is optional.')),
      step('close-book', '[data-ss-guide="till-close"]', t('Close the day'), t('Count the cash and enter how much stays for tomorrow; the rest is recorded as taken out. The difference from the expected cash is kept with the day.')),
      step('receipt', '.ss-till-table tbody a', t('Review the receipt'), t('Open the original receipt to review its sale, payments and any return.')),
    ];
    if (family === 'home') return [
      step('period', '.ss-home-actions .ss-segment button', t('Choose the period'), t('Use these shortcuts to compare the same reporting period.')),
      step('currency', '.ss-home-actions .ss-report-currency', t('Keep currencies separate'), t('Choose one currency. Amounts in different currencies are never added together.')),
      step('tasks', '.ss-home-actions a[href="admin.php?page=storesuit&view=today"]', t('Open today’s task'), t('Open the task you want to finish from today’s workspace.')),
      
      step('definitions', '.ss-home-definitions summary', t('How these figures are counted'), t('Check what each figure includes before comparing sales, collections and open balances.')),
    ];
    if (family === 'purchasing') return [
      step('task', '.ss-pur-tabs a', t('Choose the purchasing task'), t('Review what to buy, existing purchase orders or goods waiting to arrive. Stock changes only when goods are received.')),
      step('new', '.ss-pur-head-actions button', t('Start a purchase order'), t('Choose the supplier and products. Review quantities and costs before saving the order.')),
      step('filter', '.ss-pur-filters input[type="search"],.ss-pur-filters select', t('Narrow the list'), t('Use the available filters to work with the records relevant to your task.')),
      step('quantity', '.ss-pur-needs .ss-pur-qty', t('Check the purchase quantity'), t('Check the suggested quantities and unit costs. Adding products to a draft does not add them to stock.')),
      step('order', '.ss-pur-arrival a,.ss-pur-table tbody a,table tbody a', t('Review the purchase order'), t('Open the purchase order to check its status and record only the goods that actually arrived.')),
    ];
    if (family === 'reports') return [
      step('choose', '.ss-report-choice', t('Choose your report'), t('Choose the question you want to answer. Selecting a report opens its own filters and tools.')),
      step('currency-overview', '.ss-report-currency', t('Keep currencies separate'), t('Choose one currency. Amounts in different currencies are never added together.')),
      step('period-overview', '.ss-segment button[data-days]', t('Choose the period'), t('Use these shortcuts to compare the same reporting period.')),
      step('start', '.ss-report-form input[name="from"]', t('Set the start date'), t('Include orders from this date. Current-stock and open-balance reports do not need a period.')),
      step('end', '.ss-report-form input[name="to"]', t('Set the end date'), t('Include orders through this date. You can also use a date shortcut above.')),
      step('channel', '.ss-report-form select[name="channel"]', t('Focus on a sales channel'), t('Keep all channels or choose the sales channel you want to compare.')),
      step('group', '.ss-report-form select[name="group"]', t('Set the time scale'), t('Compare days, weeks, months or years without changing the selected date range.')),
      step('state', '.ss-report-form select[name="state"]', t('Choose which stock to see'), t('Narrow the list to current stock, low stock, out-of-stock or negative stock records.')),
      step('category', '.ss-report-form select[name="category"]', t('Narrow the product group'), t('Use a category when you want to review only part of your stock.')),
      step('run', '.ss-report-form button[type="submit"]', t('Show the result'), t('Apply your filters or refresh current figures with this button.')),
      step('currency', '[data-report-control="currency"]', t('Keep currencies separate'), t('Choose one currency. Amounts in different currencies are never added together.')),
      step('metric', '[data-report-control="metric"]', t('Choose the chart metric'), t('Switch between the available measures. The table keeps all of its columns.')),
      step('chart', '.ss-report-timeline,.ss-report-comparison', t('Read the visual summary'), t('The chart summarizes the listed rows. Use the table for exact records; totals may cover more rows.')),
      step('sort', '.ss-report-sort', t('Sort the records'), t('Press a column heading to sort its rows. Press it again to reverse the order.')),
      step('csv', '.ss-report-output > .ss-actions button', t('Keep a copy'), t('Download the listed rows as CSV. Exporting does not change the store records.')),
      step('library', '.ss-heading-actions a[href*="view=library"],.ss-back-link', t('Open another report'), t('Return to the report list here.')),
    ];
    const items = [];
    if (family === 'orders') items.push(
      step('search', '#ss-order-search,input[type="search"]', t('Find the order'), t('Search by order number or customer details to continue from the same record.')),
      step('stage', '.ss-pipeline button', t('Choose the work queue'), t(warehouse ? 'Open the orders that need picking, packing, or hand-off.' : 'Payment, preparation and delivery are separate stages. Choose the queue for your next task.')),
      step('channel', '.ss-desk-filters select', t('Focus on a sales channel'), t('Keep all channels or choose the sales channel you want to compare.')),
      step('order', '.ss-order-open,.ss-row-actions button,table tbody a,table tbody button', t('Open the order record'), t(warehouse ? 'Prepare labels and mark packages handed over.' : 'Open a record to review payment, products and delivery before changing its next stage.')),
    );
    else items.push(step('search', where(family, 'search'), t('Find the record'), t('Use search to find an existing record before creating another one.')));
    items.push(step('tabs', where(family, 'tabs'), t('Choose the task'), t('Switch between this module\'s sections here.')));
    items.push(step('filter', where(family, 'filter'), t('Narrow the list'), t('Use the available filters to work with the records relevant to your task.')));
    const primary = {
      home: () => [t('Open today’s task'), t('Open the task you want to finish from today’s workspace.')],
      products: () => [t('Create or update a product'), t('Use the product action for the item you need. Review prices, options and stock before saving.')],
      purchasing: () => [t('Start a purchase order'), t('Choose the supplier and products. Review quantities and costs before saving the order.')],
      stock: () => [t('Record your stock task'), t('Enter what you received or counted, then review the resulting adjustment.')],
      b2b: () => [t('Start from the customer'), t('Choose the customer for the quote or order. A draft quote is not a completed sale.')],
      customers: () => [t('Continue from the customer'), t('Review the customer record and its related orders before editing details.')],
      settings: () => [t('Review before saving'), t('Review your entries, then save.')],
      integrations: () => [t('Review the connection'), t('Check the service requirements and connection status.')],
      marketing: () => [t('Review the rule'), t('Check the affected products or audience before enabling a rule. Communication permissions still apply.')],
      help: () => [t('Open the relevant help'), t('Choose the guide for the business task you want to complete.')],
      orders: () => [t('Start the next order task'), t('Use this action when you need a new record. Existing orders continue from their own record.')],
      general: () => [t('Review the next action'), t('Check the scope of the action before confirming a change.')],
    }[family]();
    items.push(step('primary', where(family, 'primary'), ...primary));
    // The order desk's "Open the order record" step is its record step.
    if (family !== 'orders') items.push(step('record', where(family, 'record'), t('Review the record'), t('Open the record for its details and available actions.')));
    return items;
  }
  /** The steps whose control is on the screen now, each control and each step once. */
  function available() {
    const used = new Set(), ids = new Set(), out = [];
    for (const s of definitions()) {
      if (ids.has(s.id)) continue;
      const target = select(s.selector, used);
      if (target) { used.add(target); ids.add(s.id); out.push({ ...s, target }); }
    }
    return out;
  }

  function clearDescription() {
    if (!active?.target) return;
    const e = active.target, tokens = (e.getAttribute('aria-describedby') || '').split(/\s+/).filter(s => s && s !== 'ss-tour-description');
    tokens.length ? e.setAttribute('aria-describedby', tokens.join(' ')) : e.removeAttribute('aria-describedby');
  }
  /** Closes the guide. Focus goes back to "Open guide" only when it was in the guide: work elsewhere keeps its focus. */
  function end(restore = true) {
    if (!active) return;
    const inside = active.bubble.contains(document.activeElement);
    clearDescription(); active.bubble.remove(); active.ring.remove(); active = null;
    launcher?.setAttribute('aria-expanded', 'false');
    if (restore && inside && launcher?.isConnected && !launcher.hidden) launcher.focus({ preventScroll: true });
  }
  /** A short line beside "Open guide" when it cannot open now (it never fails without a word). */
  function notice(text) {
    if (!launcher?.isConnected) return;
    let line = launcher.nextElementSibling;
    if (!line?.matches?.('.ss-tour-status')) { line = node('span', { class: 'ss-tour-status', role: 'status' }); launcher.after(line); }
    line.textContent = text;
    clearTimeout(noticeTimer); noticeTimer = setTimeout(() => line.remove(), 6000);
  }
  function start(steps = available(), asked = false) {
    if (active) return;
    if (blockingDialog() || !steps.length) {
      if (asked) notice(blockingDialog() ? t('Close the open window first, then open the guide.') : t('This screen is still loading. Try again in a moment.'));
      return;
    }
    if (launcher?.nextElementSibling?.matches?.('.ss-tour-status')) launcher.nextElementSibling.remove();
    active = {
      steps, id: steps[0].id, shown: new Set(), target: null,
      bubble: node('section', { class: 'ss-tour-bubble', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'ss-tour-title', 'aria-describedby': 'ss-tour-description', tabindex: '-1' }),
      ring: node('div', { class: 'ss-tour-ring', 'aria-hidden': 'true' }),
    };
    document.body.append(active.ring, active.bubble);
    launcher.setAttribute('aria-expanded', 'true');
    markSeen(); show(true);
  }
  function move(direction) {
    if (!active) return;
    const index = active.steps.findIndex(s => s.id === active.id), next = active.steps[index + direction];
    if (!next) { end(); return; }
    active.id = next.id; active.moved = true; show(true);
  }
  function show(focus = false) {
    if (!active) return;
    const s = active.steps.find(x => x.id === active.id);
    if (!s || !visible(s.target)) { schedule(); return; }
    clearDescription(); active.target = s.target; active.shown.add(s.id);
    const descriptions = (s.target.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
    if (!descriptions.includes('ss-tour-description')) descriptions.push('ss-tour-description');
    s.target.setAttribute('aria-describedby', descriptions.join(' '));
    const i = active.steps.indexOf(s), last = i === active.steps.length - 1;
    const close = button('×', () => end(), 'ss-tour-close'); close.setAttribute('aria-label', t('Close guide'));
    const previous = i ? button(t('Previous'), () => move(-1)) : null;
    const next = button(last ? t('Finish guide') : t('Next'), () => move(1), 'primary');
    const off = node('input', { type: 'checkbox' }); off.checked = state(info.storeKey).off;
    off.addEventListener('change', () => setAutomatic(!off.checked));
    active.bubble.replaceChildren(
      node('div', { class: 'ss-tour-top' }, node('span', {}, t('Module guide')), close),
      node('h2', { id: 'ss-tour-title' }, s.title),
      node('p', { id: 'ss-tour-description' }, s.text),
      node('label', { class: 'ss-tour-off' }, off, node('span', {}, t('Don\'t show guides automatically'))),
      node('div', { class: 'ss-tour-footer' }, node('span', { class: 'ss-tour-counter' }, t('%s of %s', i + 1, active.steps.length)),
        node('div', { class: 'ss-tour-actions' }, button(t('Skip guide'), () => end(), 'quiet'), previous, next)),
    );
    // A control under StoreRuler's fixed top bar (or the WordPress bar) or below the screen is scrolled into sight; if the
    // page cannot centre it (it sits near the top), it is scrolled just far enough to clear the bar.
    const top = topInset();
    let r = s.target.getBoundingClientRect();
    if (r.top < top + 12 || r.bottom > innerHeight - 12) {
      s.target.scrollIntoView({ block: 'center', behavior: 'auto' });
      r = s.target.getBoundingClientRect();
      if (r.top < top + 12 && typeof window.scrollBy === 'function') window.scrollBy({ top: r.top - top - 12, behavior: 'auto' });
    }
    position();
    if (focus) {
      next.focus({ preventScroll: true });
      // On a short screen the guide scrolls inside itself: keep the button that has the focus in sight.
      const b = active.bubble.getBoundingClientRect(), n = next.getBoundingClientRect();
      if (n.bottom > b.bottom) active.bubble.scrollTop += n.bottom - b.bottom + 8;
    }
  }
  /** The bottom edge of the bars fixed at the top of the screen (StoreRuler's top bar, the WordPress bar): the guide keeps
      its ring and its explanation below them. */
  function topInset() {
    return [...document.querySelectorAll('#wpadminbar,.ss-topbar')].reduce((edge, bar) => {
      const r = bar.getBoundingClientRect(), place = getComputedStyle(bar).position;
      return (place === 'fixed' || place === 'sticky') && r.top <= 0 && r.bottom > 0 && r.height ? Math.max(edge, r.bottom) : edge;
    }, 0);
  }
  /** The ring around the control and the explanation beside it (below, above, right, left, or else at the bottom), inside the visible page. */
  function position() {
    if (!active || !visible(active.target)) return;
    const r = active.target.getBoundingClientRect(), w = Math.min(innerWidth, document.documentElement.clientWidth || innerWidth), h = innerHeight, top = topInset(), margin = 12, gap = 14;
    const left = Math.max(4, r.left - 5), right = Math.min(w - 4, r.right + 5), y = Math.max(top + 4, r.top - 5), bottom = Math.min(h - 4, r.bottom + 5);
    Object.assign(active.ring.style, { left: left + 'px', top: y + 'px', width: Math.max(0, right - left) + 'px', height: Math.max(0, bottom - y) + 'px' });
    active.bubble.style.width = Math.min(350, w - margin * 2) + 'px';
    active.bubble.style.maxHeight = Math.max(100, h - top - margin * 2) + 'px';
    const b = active.bubble.getBoundingClientRect();
    let x = Math.min(Math.max(margin, r.left), w - b.width - margin), ty;
    if (h - r.bottom >= b.height + gap + margin) ty = r.bottom + gap;
    else if (r.top - top >= b.height + gap + margin) ty = r.top - b.height - gap;
    else if (w - r.right >= b.width + gap + margin) { x = r.right + gap; ty = r.top; }
    else if (r.left >= b.width + gap + margin) { x = r.left - b.width - gap; ty = r.top; }
    else ty = h - b.height - margin;
    ty = Math.max(top + margin, Math.min(ty, h - b.height - margin));
    Object.assign(active.bubble.style, { left: Math.max(margin, x) + 'px', top: ty + 'px' });
  }
  function schedulePosition() { if (!positionFrame) positionFrame = requestAnimationFrame(() => { positionFrame = 0; position(); }); }
  function schedule() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); }); }

  function refresh() {
    if (disposed) return;
    const current = route();
    if (!current) { end(false); launcher?.remove(); launcher = null; info = null; return; }
    info = current;
    if (!launcher?.isConnected) {
      launcher = node('button', { type: 'button', class: 'ss-tour-launcher', 'aria-expanded': 'false', 'aria-label': t('Open guide') }, t('Open guide'));
      launcher.addEventListener('click', () => (active ? end() : start(available(), true)));
      const actions = info.root.querySelector('.ss-heading-actions,.ss-b2b-head-actions');
      if (actions) actions.append(launcher); else info.heading.after(launcher);
    }
    const steps = available();
    // A screen without any of the guide's controls (still loading, or none of them) offers no guide.
    if (launcher.hidden !== (!steps.length && !active)) launcher.hidden = !steps.length && !active;
    if (active) {
      if (blockingDialog()) { end(false); return; }
      // Until the person moves on, the guide stays on the screen's first step (more controls may arrive after it opened).
      const old = active.steps.find(s => s.id === active.id), next = (!active.moved && steps[0]) || steps.find(s => s.id === active.id) || steps.find(s => !active.shown.has(s.id));
      if (!next) { end(false); return; }
      const changed = old?.target !== next.target || active.steps.map(s => s.id).join() !== steps.map(s => s.id).join();
      active.steps = steps; active.id = next.id;
      if (changed) show(active.bubble.contains(document.activeElement)); else schedulePosition();
      return;
    }
    // First visit only, and only before the person starts working: not while a field has the focus (a barcode scanner, a
    // search box) or after a click or a key press on the page, and never over a dialog.
    const editing = document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
    const s = state(info.storeKey);
    if (!touched && !editing && !deepLink() && !s.off && !s.seen[info.key] && canRemember(info.storeKey) && !blockingDialog() && steps.length) {
      const wait = lastChange + QUIET - Date.now();
      if (wait > 0) { clearTimeout(waiting); waiting = setTimeout(schedule, wait + 20); return; }
      start(steps);
    }
  }
  function keydown(event) {
    if (!event.target?.closest?.(OWNED)) touched = true;
    if (event.key === 'Escape' && active) { event.preventDefault(); event.stopPropagation(); end(); }
  }
  function pointerdown(event) {
    const target = event.target;
    if (!target?.closest?.(OWNED)) touched = true;
    // Working elsewhere closes the guide: a click on another button, link or field than the one it points at.
    if (active && !active.bubble.contains(target) && target !== launcher && target?.closest?.('button,a,input,select,textarea,summary,label') && !active.target.contains(target)) end(false);
  }
  window.StoreRulerOnboarding = {
    refresh: schedule,
    dispose() {
      disposed = true; end(false); launcher?.nextElementSibling?.matches?.('.ss-tour-status') && launcher.nextElementSibling.remove(); launcher?.remove(); observer?.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(positionFrame); clearTimeout(waiting); clearTimeout(noticeTimer);
      window.removeEventListener('popstate', schedule); window.removeEventListener('resize', schedulePosition);
      document.removeEventListener('scroll', schedulePosition, true); document.removeEventListener('keydown', keydown, true);
      document.removeEventListener('pointerdown', pointerdown, true); document.removeEventListener('focusout', schedule);
      delete window.StoreRulerOnboarding;
    },
  };
  observer = new MutationObserver(changes => { if (changes.some(c => !c.target.closest?.(OWNED))) { lastChange = Date.now(); schedule(); } });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'disabled', 'aria-disabled', 'open', 'class'] });
  window.addEventListener('popstate', schedule); window.addEventListener('resize', schedulePosition);
  document.addEventListener('scroll', schedulePosition, true); document.addEventListener('keydown', keydown, true);
  document.addEventListener('pointerdown', pointerdown, true); document.addEventListener('focusout', schedule);
  schedule();
})();
