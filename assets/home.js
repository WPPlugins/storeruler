/* StoreRuler home (0.62): the whole store at a glance for the owner. Sales and collections with their trend, orders by stage,
   today's work, stock, money owed and the register, marketing and the latest activity. Every number comes from the same
   read-only reports as the rest of StoreRuler (Dashboard::read, Today::read, Home::read); nothing is estimated here. The
   day's work list (the counter) stays one click away: "Today" in the top bar. */
window.StoreSuitHome = U => {
  'use strict';
  const { app, cfg, el, btn, link, note, table, api, run, money } = U;
  const t = window.StoreSuitT || (s => s);
  const C = window.StoreSuitCharts;
  const locale = (window.StoreSuitI18n?.locale || 'en_US').replace('_', '-');
  const count = n => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(n) || 0);
  const shortDate = d => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00:00'));
  const names = { web: t('Online store'), pos: t('Store / POS'), instagram: 'Instagram', whatsapp: 'WhatsApp', facebook: 'Facebook', phone: t('Phone'), b2b: 'B2B', other: t('Other'), trendyol: 'Trendyol', hepsiburada: 'Hepsiburada' };
  const eventNames = { created: t('New record created'), quick_edited: t('Product details updated'), cost_changed: t('Purchase cost updated'), received: t('Receiving recorded'), receipt_reconciled: t('Delivery and cost corrected together'), workflow_reverse: t('Receiving reversal completed'), payment_recorded: t('Collection recorded'), task_updated: t('Task updated'), order_created: t('Sale created'), landed_allocated: t('Additional purchase cost allocated'), handover: t('Hand-off recorded'), fulfil_picked: t('Products picked'), fulfil_packed: t('Products packed'), fulfil_shipped: t('Shipment recorded'), return_request: t('Return requested'), return_approve: t('Return approved'), return_refund: t('Return processed'), cancelled: t('Order cancelled'), bundle_recipe_updated: t('Bundle recipe updated'), bundle_built: t('Finished bundle added to stock'), bundle_disassembled: t('Bundle disassembled into components'), automation_settings_updated: t('Automation settings updated'), automation_paid_to_preparing: t('Paid order moved to preparing'), automation_low_stock_task: t('Low-stock reminder updated'), automation_low_stock_cleared: t('Low-stock reminder completed'), automation_shipment_email: t('Shipment tracking email prepared'), automation_failed: t('Automation could not run') };
  const q = new URLSearchParams(location.search);
  let days = ['7', '30', '90'].includes(q.get('days')) ? q.get('days') : '30', currency = cfg.currency, ticket = 0;
  let sourceErrors={},factsErrors={};
  const unavailable=text=>el('div',{class:'ss-error',role:'alert'},note(text),btn(t('Retry'),()=>{Promise.allSettled([loadWork(),loadSales()]);}));

  const card = (cls, head, ...body) => el('section', { class: 'ss-home-card ' + cls }, head, ...body);
  const cardHead = (eyebrow, title, right = null) => el('header', { class: 'ss-card-head' }, el('div', {}, el('span', { class: 'ss-eyebrow' }, eyebrow), el('h2', {}, title)), right);
  const stat = (label, value, extra = [], spark = null, href = null) => {const key=label===t('Collections recorded in the store')||label===t('Recorded collections')?'cash':label===t('Woo checkout payments recorded')?'online':'sales';if(sourceErrors[key])return el('div',{class:'ss-stat ss-stat-'+key},el('span',{class:'ss-stat-label'},label),unavailable(sourceErrors[key]));return el(href ? 'a' : 'div', { class: 'ss-stat ss-stat-' + key, ...(href ? { href } : {}) }, el('span', { class: 'ss-stat-label' }, label), el('strong', { class: 'ss-stat-value' }, value), el('div', { class: 'ss-stat-meta' }, ...extra), spark);};
  const mini = (label, value, href, tone = '') => el(href ? 'a' : 'div', { class: 'ss-mini' + (tone ? ' is-' + tone : ''), ...(href ? { href: 'admin.php?page=' + href } : {}) }, el('span', {}, label), el('strong', {}, value));
  const loading = text => el('p', { class: 'ss-home-loading', role: 'status' }, text);

  // ---- Frame ------------------------------------------------------------------------------------------------------------
  // The shop's own hour (its time zone, cfg.tz_offset in minutes; persona fixes REP-4), like the date beside it, not the
  // browser's clock: 5–11 morning, 12–17 afternoon, otherwise evening, so 00:00–04:59 is still the evening.
  const hour = Number.isFinite(Number(cfg.tz_offset)) && cfg.tz_offset !== null && cfg.tz_offset !== '' ? new Date(Date.now() + Number(cfg.tz_offset) * 60000).getUTCHours() : Number.isInteger(cfg.hour) ? cfg.hour : new Date().getHours();
  const greet = hour >= 5 && hour < 12 ? t('Good morning, %s') : hour >= 12 && hour < 18 ? t('Good afternoon, %s') : t('Good evening, %s');
  // The person's name, never an email address (0.62.3); without a name the heading says Home.
  const who = (document.querySelector('.ss-topbar')?.dataset.person || '').trim().split(' ')[0];
  const summary = el('p', { class: 'ss-home-summary' }, t('Loading your store…'));
  const segment = el('div', { class: 'ss-segment', role: 'group', 'aria-label': t('Period') }, ['7', '30', '90'].map(d => {
    const b = btn(t('%s days', d), () => { days = d; segment.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); run(null, loadSales); });
    b.setAttribute('aria-pressed', String(d === days)); return b;
  }));
  const currencyText=(code,label)=>{const decoder=document.createElement('textarea');decoder.innerHTML=String(label||code);return code+' · '+decoder.value;};
  // Only the store's currency and those its orders are in, never WooCommerce's ~170; one currency, no picker (REP-3).
  const fillCurrencies=data=>{const labels=data.currency_options||{},codes=[...new Set([...(data.currencies||[]),data.currency])].filter(Boolean);if(JSON.stringify([...currencySelect.options].map(o=>o.value))!==JSON.stringify(codes))currencySelect.replaceChildren(...codes.map(code=>el('option',{value:code},labels[code]?currencyText(code,labels[code]):code)));currencySelect.value=data.currency;currencySelect.title=currencySelect.selectedOptions[0]?.textContent||data.currency;currencySelect.hidden=codes.length<2;fitCurrency();};
  const currencySelect=el('select',{'aria-label':t('Currency'),class:'ss-report-currency',hidden:'hidden'},el('option',{value:currency},currency));currencySelect.addEventListener('change',()=>{currency=currencySelect.value;fitCurrency();loadSales().catch(showSalesError);});
  // The select is as wide as the label it shows ("USD · United States (US) dollar"): a native select cuts a longer label in the
  // middle of a word, and its automatic width is that of its longest label. It never grows past its row (the CSS).
  let measure=null;
  const fitCurrency=()=>{
    const option=currencySelect.selectedOptions[0];if(!option||!currencySelect.isConnected)return;
    const style=getComputedStyle(currencySelect);measure=measure||document.createElement('canvas').getContext('2d');if(!measure)return;
    measure.font=[style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
    const frame=style.boxSizing==='border-box'?['paddingLeft','paddingRight','borderLeftWidth','borderRightWidth'].reduce((sum,key)=>sum+(parseFloat(style[key])||0),0):0;
    currencySelect.style.width=Math.ceil(measure.measureText(option.textContent).width+frame+4)+'px';
  };
  // The page's font arrives after the first paint on some sites: measure again once it is there.
  if(document.fonts){document.fonts.ready.then(fitCurrency);document.fonts.addEventListener?.('loadingdone',fitCurrency);}
  // Shown only when orders in other currencies are left out; an empty note would draw an empty box under the greeting.
  const currencyNote=el('p',{class:'ss-note',role:'status',hidden:'hidden'});
  const actions = el('div', { class: 'ss-home-actions' }, segment,currencySelect,
    link(t('Today’s work'), 'admin.php?page=storesuit&view=today'),
    
  );
  const preferences=el('details',{class:'ss-home-preferences'},el('summary',{'aria-label':t('Settings')},el('span',{class:'dashicons dashicons-admin-settings','aria-hidden':'true'})),
    el('div',{class:'ss-home-preferences-menu'},el('a',{href:'profile.php#locale'},el('span',{},t('Display language')),el('strong',{},locale.split('-')[0].toUpperCase())),
      ...(cfg.manage?[el('a',{href:'admin.php?page=wc-settings&tab=general#woocommerce_currency'},el('span',{},t('Currency')),el('strong',{},cfg.currency))]:[])));
  actions.append(preferences);
  if(window.StoreSuitAiAssist&&cfg.finance)actions.append(window.StoreSuitAiAssist(U,{mode:'store_summary',label:t('Summarize the store with AI'),context:()=>({days:Number(days),currency})}));
  const preferenceStyle=el('style',{},'.ss-home-preferences{position:relative;flex:0 0 auto}.ss-home-preferences>summary{list-style:none;display:grid;place-items:center;width:38px;height:38px;box-sizing:border-box;border:1px solid var(--ss-line);border-radius:9px;cursor:pointer;background:white;color:var(--ss-ink)}.ss-home-preferences>summary::-webkit-details-marker{display:none}.ss-home-preferences-menu{position:absolute;right:0;top:calc(100% + 8px);z-index:30;background:white;border:1px solid var(--ss-line);border-radius:12px;box-shadow:0 10px 30px #172d3b1a;padding:8px;min-width:215px;max-width:calc(100vw - 40px)}.ss-home-preferences-menu a{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px;border-radius:7px;text-decoration:none;color:var(--ss-ink)}.ss-home-preferences-menu a:hover{background:var(--ss-paper)}.ss-home-preferences :focus-visible{outline:2px solid var(--ss-accent);outline-offset:3px}@media(max-width:600px){.ss-home-preferences-menu{left:0;right:auto}}');
  const head = el('header', { class: 'ss-home-head' },
    el('div', {}, el('span', { class: 'ss-eyebrow' }, new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', ...(/^\d{4}-\d{2}-\d{2}$/.test(cfg.today || '') ? { timeZone: 'UTC' } : {}) }).format(/^\d{4}-\d{2}-\d{2}$/.test(cfg.today || '') ? new Date(cfg.today + 'T12:00:00Z') : new Date())),
      el('h1', {}, who ? greet.replace('%s', who) : t('Home')), summary), actions);
  const kpis = el('div', { class: 'ss-home-kpis' }, loading(t('Business data is being prepared…')));
  const sales = card('span-8', cardHead(t('SALES PERFORMANCE'), t('Daily sales flow')), loading(t('Business data is being prepared…')));
  const channels = card('span-4', cardHead(t('CHANNEL MIX'), t('Where did customers come from?')), loading('…'));
  // The guide's own hooks for these cards (fix-B08: ss-home-flow, ss-home-work, ss-home-stock).
  const flow = card('span-6 ss-home-flow', cardHead(t('ORDER FLOW'), t('Orders by stage')), loading('…'));
  const work = card('span-6 ss-home-work', cardHead(t('IMPORTANT NOW'), t('Work waiting for you')), loading('…'));
  const top = card('span-4', cardHead(t('PRODUCT PERFORMANCE'), t('Best sellers')), loading('…'));
  const stock = card('span-4 ss-home-stock', cardHead(t('STOCK HEALTH'), t('Stock that needs you')), loading('…'));
  // The free build shows receivables and web carts only; collections, the drawer, campaigns and reminders are the paid build's.
  let cashTitle = t('Awaiting collection'), marketingTitle = t('Live carts');
  
  const cash = card('span-4', cardHead(t('MONEY'), cashTitle), loading('…'));
  const marketing = card('span-6', cardHead(t('MARKETING'), marketingTitle), loading('…'));
  const activity = card('span-6', cardHead(t('RECENT ACTIVITY'), t('What happened in your business?')), loading('…'));
  // Selling fast, worth buying again (RestockPicks::read; owner, 31 Oct 2026): for the people who manage stock.
  const restock = cfg.manage ? card('span-12 ss-home-restock', cardHead(t('BUY AGAIN'), t('Selling fast, worth buying again')), loading('…')) : null;
  const stockWarning = el('div',{class:'ss-home-stock-warning'});
  const defs = el('details', { class: 'ss-home-definitions' }, el('summary', {}, t('How are these numbers calculated?')));
  app.classList.add('ss-home-app');
  document.querySelector('.ss-job-help')?.remove(); // The home dashboard speaks for itself; the page-help box is for task pages.
  // A store time ("2026-10-08 23:10") as written, in the reader's format (KIT-3), and a store day.
  const when = U.stamp || (v => { const d = new Date(String(v || '').replace(' ', 'T')); return isNaN(d) ? String(v || '') : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(d); });
  const day = U.day || (v => String(v || ''));
  app.append(el('div', { class: 'ss-home' }, preferenceStyle, head, currencyNote, kpis, stockWarning, el('div', { class: 'ss-home-grid' }, sales, channels, flow, work, top, stock, cash, restock, marketing, activity), defs));
  fitCurrency();

  const fill = (box, ...children) => {const error=box===sales||box===channels?sourceErrors.sales:box===top?sourceErrors.top:box===activity?sourceErrors.events:box===work?factsErrors.work:box===flow?factsErrors.flow:box===stock?factsErrors.stock:box===marketing?factsErrors.marketing:box===cash?(sourceErrors.cash||sourceErrors.due||sourceErrors.queues||factsErrors.register||factsErrors.cards):null;box.replaceChildren(box.firstChild,...(error?[unavailable(error)]:children.flat().filter(Boolean)));};
  function showSalesError(e){sourceErrors={sales:e.message,top:e.message,cash:e.message,due:e.message,events:e.message};kpis.replaceChildren(unavailable(e.message));[sales,channels,top,cash,activity].forEach(box=>fill(box));}

  // A review request at a happy moment (0.62.1): the store's own records show success; the owner answers once.
  function reviewCard(r) {
    const answer = (value, button) => run(button, async () => { await api('review_prompt', { answer: value }); box.remove(); });
    const box = el('section', { class: 'ss-review-ask', 'aria-label': t('Review StoreRuler') },
      el('div', {}, el('strong', {}, r.text), el('p', {}, t('If StoreRuler makes your work easier, a short review on WordPress.org helps other small stores find it.'))),
      el('div', { class: 'ss-actions' },
        el('a', { class: 'ss-button primary', href: r.url, target: '_blank', rel: 'noopener', onclick: e => answer('rated', e.currentTarget) }, t('Write a review')),
        btn(t('Later'), e => answer('later', e.currentTarget)),
        btn(t('Do not ask again'), e => answer('never', e.currentTarget), 'ss-quiet')));
    head.after(box);
  }

  // ---- Work, stages, stock, marketing (quick) ------------------------------------------------------------------------------
  async function loadWork(homeFacts) {
    const [today, home] = await Promise.all([api('today').catch(e=>({work:[],error:e.message})), homeFacts]);
    const stockCard=window.StoreSuitStockSaleWarning(U,today.stock_sale_report);stockWarning.replaceChildren(...(stockCard?[stockCard]:[]));
    factsErrors={...(home?.errors||{}),...(today.error?{work:today.error}:{})};
    const waiting = today.work.filter(w => Number(w.count) > 0);
    summary.textContent = today.error ? today.error : waiting.length ? waiting.slice(0, 2).map(w => `${w.title}: ${count(w.count)}`).join(' · ') : t('Nothing is waiting for you right now.');
    fill(work, today.work.length ? el('ul', { class: 'ss-worklist' }, today.work.map(w => el('li', {}, el('a', { href: w.url, 'data-tone': Number(w.count) > 0 ? (w.tone || 'normal') : 'calm' },
      el('span', {}, el('strong', {}, w.title), el('small', {}, w.description)), Number(w.count) ? el('b', { class: 'ss-badge' }, count(w.count)) : el('span', { class: 'ss-worklist-ok', 'aria-label': t('Nothing waiting') }, '✓'))))) : el('p', { class: 'ss-chart-empty' }, t('Nothing is waiting for you right now.')));
    if (!home) { fill(flow, note(t('Order stages could not be loaded.')));fill(stock);fill(marketing); return; }
    if (home.review && !app.querySelector('.ss-review-ask')) reviewCard(home.review);
    const stages = [['new', t('New')], ['preparing', t('Preparing')], ['ready', t('Ready to ship')]];
    fill(flow, el('ol', { class: 'ss-home-pipeline' }, stages.map(([k, label]) => el('li', {}, el('a', { href: 'admin.php?page=storesuit-orders&queue=' + k, 'data-stage': k }, el('strong', {}, count(home.stages?.[k] || 0)), el('span', {}, label))))),
      el('div', { class: 'ss-mini-grid' }, mini(t('Awaiting collection'), count(home.queues?.payment || 0), 'storesuit-orders&queue=payment', (home.queues?.payment || 0) ? 'warn' : ''),
        
      ));
    if (home.stock) {
      const s = home.stock;
      fill(stock, el('div', { class: 'ss-mini-grid' },
        mini(t('Out of stock'), count(s.out), 'storesuit-products&health=out_of_stock', s.out ? 'bad' : ''),
        mini(t('Low stock (%s or fewer)', count(s.threshold)), count(s.low), 'storesuit-products&health=low_stock', s.low ? 'warn' : ''),
        mini(t('Customers waiting for stock'), count(home.alerts?.waiting || 0), 'storesuit-stock-alerts', (home.alerts?.waiting || 0) ? 'info' : ''),
        
      ));
    } else { fill(stock, note(t('Stock figures are shown to people who manage the store.'))); }
    if (home.carts || home.campaigns) {
      const c = home.carts || {}, k = home.campaigns || {};
      fill(marketing, el('div', { class: 'ss-mini-grid' },
        
        mini(t('Carts active now'), c.tracking === false ? t('Off') : c.active === null || c.active === undefined ? '—' : count(c.active), 'storesuit-carts'),
        
      ),
        
        c.tracking === false ? note(t('Cart tracking is off, so carts being filled are not counted. Turn it on under Carts.')) : null,
      );
    } else { fill(marketing, note(t('Marketing figures are shown to people who manage the store.'))); }
    return home;
  }

  // ---- Sales, channels, best sellers, money, activity (the report; it may still be building) ---------------------------------
  async function loadSales(homeFacts = null) {
    const request = ++ticket;
    kpis.replaceChildren(loading(t('Business data is being prepared…')));
    let r;
    do {
      try{r = await api('dashboard', { days, currency });}catch(e){if(request===ticket)showSalesError(e);return;} if (request !== ticket) return;
      if (r.building) { kpis.replaceChildren(loading(t('Preparing the report: %s of %s orders checked…', r.done, r.total))); await new Promise(res => setTimeout(res, 120)); }
    } while (r.building);
    sourceErrors=r.errors||{};
    fillCurrencies(r);
    currencyNote.textContent=(r.excluded||[]).map(row=>t('%s orders in %s are excluded.',count(row.count),row.currency)).join(' · ');currencyNote.hidden=!currencyNote.textContent;
    const cur = r.currency, m = n => money(n, cur), series = r.series || [];
    const avg = r.totals.orders ? r.totals.net / r.totals.orders : 0, prevAvg = r.previous.orders ? r.previous.net / r.previous.orders : 0;
    kpis.replaceChildren(
      stat(t('Net order amount'), m(r.totals.net), [C.delta(r.totals.net, r.previous.net), el('small', {}, t('vs previous %s days', r.days))], C.spark(series.map(x => x.net)), 'admin.php?page=storesuit-reports'),
      stat(t('Order count'), count(r.totals.orders), [C.delta(r.totals.orders, r.previous.orders)], C.spark(series.map(x => x.orders), { tone: 1 }), 'admin.php?page=storesuit-orders'),
      stat(t('Average order'), m(avg), [C.delta(avg, prevAvg)], null),
      
    );
    fill(sales, C.line({ labels: series.map(x => shortDate(x.date)), series: [{ label: t('Net amount'), values: series.map(x => x.net) }], format: v => m(v), label: t('Daily net order amount, %s', cur) }),
      // Before and after refunds, never "gross" and "net" (read as with and without VAT in German and Spanish; REP-2). Refunds
      // are money paid back; what exchanges passed on to their replacement orders is shown apart (REP-1).
      el('div', { class: 'ss-card-foot' }, el('span', {}, t('Before refunds %s', m(r.totals.gross))), el('span', {}, t('Refunded to date %s', m(Math.max(0, Number(r.totals.refunds) - (Number(r.totals.exchanged) || 0))))), Number(r.totals.exchanged) > 0 ? el('span', {}, t('Exchanges: %s', m(r.totals.exchanged))) : null, el('span', {}, t('After refunds %s', m(r.totals.net)))),
      el('details', { class: 'ss-chart-data' }, el('summary', {}, t('Show daily amounts as a table')), table([t('Day'), t('Orders'), t('Net amount')], series.map(x => [shortDate(x.date), x.orders, m(x.net)]))));
    // One channel gets no 100 % ring (REP-3): the paid build says it in a sentence and offers to record a sale from another
    // channel; the free build (where every order is an online one) leaves the card out and the sales card takes the row.
    const sold = (r.channels || []).filter(c => Number(c.net) > 0), single = sold.length <= 1 || (Array.isArray(r.channels_used) && r.channels_used.length <= 1);
    let singleLine = null;
    
    channels.hidden = single && !singleLine; sales.classList.toggle('span-8', !channels.hidden); sales.classList.toggle('span-12', channels.hidden);
    if (single && singleLine) fill(channels, singleLine());
    else if (!single) fill(channels, C.donut({ items: r.channels.map(c => ({ label: names[c.channel] || c.channel, value: Math.max(0, c.net) })), format: v => m(v), center: { value: count(r.totals.orders), label: t('orders') }, label: t('Where did customers come from?') }));
    fill(top, C.bars({ items: r.top.map(p => ({ label: p.name, value: p.qty })), format: v => t('%s units', count(v)), empty: t('There are no product sales in this period.') }));
    
    fill(cash, el('div', { class: 'ss-mini-grid' },
      mini(t('Current receivables'), r.due_complete ? m(r.due) : t('View details'), 'storesuit-orders&queue=payment', r.due > 0 ? 'warn' : ''),
      // Store sales another plugin's till records, which the till and collection figures leave out (admin audit A3).
      r.other_till?.orders > 0 ? mini(t('Store sales recorded with %s', r.other_till.source), m(r.other_till.net) + ' · ' + window.StoreSuitTN('%s sale', '%s sales', r.other_till.orders), 'storesuit-orders&channel=pos', 'info') : null,
      
    ),
      
    );
    // Each entry says what it was about (the order number, the product's name; the server's detail, REP-4) and opens it.
    fill(activity, r.events.length ? el('ol', { class: 'ss-feed' }, r.events.map(e => { const body = el('div', {}, el('strong', {}, e.label || eventNames[e.event] || ({ order: t('Sales record updated'), product: t('Product record updated'), purchase: t('Purchase updated'), task: t('Task updated') }[e.object_type] || t('Activity recorded'))), el('small', {}, (e.detail ? e.detail + ' · ' : Number(e.object_id) ? '#' + e.object_id + ' · ' : '') + when(e.at))); return el('li', {}, el('i', { 'aria-hidden': 'true' }), e.url ? el('a', { href: e.url, class: 'ss-feed-link', style: 'color:inherit;text-decoration:none;display:block' }, body) : body); })) : el('p', { class: 'ss-chart-empty' }, t('Activity history is empty.')));
    // Collections, money out and manual debt are recorded by the paid build's payments and till.
    let definitions = t('Sales are orders created from %s to %s; pending-payment, cancelled, and failed orders are excluded. Net amount includes tax and shipping, minus refunds made to those orders to date. The previous period is %s to %s; today is not complete yet. Current receivables are unpaid order balances across all dates. Currencies are never added together. This is not a profit or bank balance report.', day(r.from), day(r.to), day(r.previous_from), day(r.previous_to));
    
    defs.replaceChildren(defs.firstChild, note(definitions));
  }

  // ---- Selling fast, worth buying again (after the sales report, which brings the sales records up to date) ----------------
  async function loadRestock(tries = 0) {
    if (!restock) return;
    const show = (...body) => restock.replaceChildren(restock.firstChild, ...body.flat().filter(Boolean));
    let r;
    try { r = await api('restock_picks'); } catch (e) { show(note(e.message)); return; }
    if (r.building) {
      if (tries < 5) { setTimeout(() => loadRestock(tries + 1), 1500); return; }
      show(note(t('Sales records are still being prepared. Open Home again in a moment.'))); return;
    }
    const m = n => money(n, r.currency), pct = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
    const runsOut = p => p.out ? el('b', { class: 'ss-restock-out' }, t('Sold out')) : p.days_left < 1 ? t('Today') : t('In %s days', count(Math.round(p.days_left)));
    const product = p => el('a', { href: p.url, class: 'ss-restock-product' }, p.image ? el('img', { class: 'ss-product-thumb', src: p.image, alt: '', width: 40, height: 40, loading: 'lazy', decoding: 'async' }) : el('span', { class: 'ss-product-thumb', 'aria-hidden': 'true' }), el('span', {}, el('strong', {}, p.name), p.variant ? el('small', {}, p.variant) : null));
    const heads = [t('Product'), t('Sold in %s days', r.days), t('Stock now'), t('Runs out'), t('To buy for %s days', r.days)];
    if (r.finance) heads.push(t('Margin'), t('Profit if bought again'));
    const rows = r.rows.map(p => [product(p), t('%s units', count(p.sold)), p.stock === null ? '—' : count(Math.max(0, p.stock)), runsOut(p), t('%s units', count(p.restock)),
      ...(r.finance ? [p.margin === null ? '—' : pct.format(p.margin / 100), p.profit_restock === null ? '—' : m(p.profit_restock)] : [])]);
    show(el('p', { class: 'ss-card-note' }, t('Products that sold in the last %s days and are sold out, or will run out within %s days at that pace.', r.days, r.soon)),
      r.rows.length ? table(heads, rows) : el('p', { class: 'ss-chart-empty' }, t('No product is running out at its sales pace right now.')),
      r.total > r.rows.length ? el('p', { class: 'ss-card-note' }, t('Showing %s of %s products.', count(r.rows.length), count(r.total))) : null,
      el('p', { class: 'ss-card-note' }, cfg.marketplace_part ? t('Sales from every channel are counted: the web store and the marketplaces, with returns taken off. "To buy" is 30 more days of sales at the same pace, minus the stock you have.') : t('Sales are counted with returns taken off. "To buy" is 30 more days of sales at the same pace, minus the stock you have.')),
      r.finance && r.rows.length ? el('p', { class: 'ss-card-note' }, t('Profit is the average selling price of the last 30 days minus the purchase cost, times the units to buy. The list is ordered by profit per day.')) : null,
      r.finance && r.costs < r.total ? note(t('Products without a purchase cost show no margin and come last. Add the cost on the product to see it.')) : null,
      r.buy_url && r.rows.length ? el('p', {}, link(t('Open the buying list'), r.buy_url)) : null);
  }

  // The work list, the home facts and the sales report are asked for at once, the home facts once for both: each request
  // starts WordPress anew (about half a second on a shared host), and one after the other the page waited for all three
  // (admin speed, 28 Oct 2026).
  const homeFacts = api('home').catch(e=>({errors:{flow:e.message,stock:e.message,marketing:e.message,register:e.message,cards:e.message}}));
  Promise.all([loadWork(homeFacts), loadSales(homeFacts)]).catch(showSalesError).finally(() => loadRestock());
};
