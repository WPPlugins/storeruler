/* Reports landing page: one currency, comparable periods, and server-owned figures. */
window.StoreSuitReportsHome = U => {
  'use strict';
  const {app,cfg,el,api,run,money} = U;
  const t = window.StoreSuitT || (s => s), C = window.StoreSuitCharts;
  const tn = U.tn || window.StoreSuitTN || ((one,other,count,...values)=>t(Number(count)===1?one:other,count,...values));
  const locale = (window.StoreSuitI18n?.locale||'en_US').replace('_','-');
  // Report days in the reader's language (persona fixes REP-1): "10 Sept – 9 Oct 2026", and "9 Oct" on the chart, never the
  // stored "2026-10-09" or "10-09" (read as 10 September where the day comes first). Built from the day's own parts in UTC,
  // so the browser's time zone never moves a day.
  const day = U.day || window.StoreSuitDates?.day || (v => String(v||''));
  const ymd = v => { const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(v||'')); return m?new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]))):null; };
  const span = (from,to) => { const a=ymd(from),b=ymd(to); if(!a||!b)return day(from)+' – '+day(to); try{const f=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});return typeof f.formatRange==='function'?f.formatRange(a,b):f.format(a)+' – '+f.format(b);}catch(e){return day(from)+' – '+day(to);} };
  const axisDay = v => { const d=ymd(v); try{return d?new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'UTC'}).format(d):String(v||'');}catch(e){return String(v||'');} };
  const root = el('div',{class:'ss-reports-home'});
  // The same channel names as Home's channel mix (the legend showed the stored keys: web, pos, phone…).
  const channelNames = { web: t('Online store'), pos: t('Store / POS'), instagram: 'Instagram', whatsapp: 'WhatsApp', facebook: 'Facebook', phone: t('Phone'), b2b: 'B2B', other: t('Other'), trendyol: 'Trendyol', hepsiburada: 'Hepsiburada' };
  // The report library and its single reports are the paid build's: the free build links to the detailed reports page.
  let libraryLabel = t('Detailed report'), libraryHref = 'admin.php?page=storesuit-reports&view=details', detailsLink = null;
  // Money received, the drawer and the stock value are the paid build's figures; the free page shows sales, refunds and best sellers.
  let intro = t('A clear view of sales, refunds and best sellers. Figures use the same records as the detailed reports.');
  let ordersNote = t('Not counted: orders whose checkout was not completed (WooCommerce status “Pending payment”), failed and cancelled orders. Unpaid bank transfers and cash on delivery are counted.');
  let footnote = t('Currencies are never added together. Sales are counted on the day the order was placed, with refunds taken off to date; this is not a profit or bank balance report.');
  
  const head = el('div',{class:'ss-page-heading'},el('div',{},el('h1',{},t('Reports')),el('p',{},intro)),el('div',{class:'ss-heading-actions'},detailsLink,el('a',{class:'ss-button',href:libraryHref},libraryLabel)));
  const period = el('div',{class:'ss-segment','aria-label':t('Reporting period')});
  const status = el('p',{class:'ss-note',role:'status','aria-live':'polite'});
  const content = el('div');
  if(window.StoreSuitAiAssist&&cfg.finance)head.querySelector('.ss-heading-actions').append(window.StoreSuitAiAssist(U,{mode:'store_summary',label:t('Interpret the report with AI'),context:()=>({days:Number(current),currency})}));
  root.append(head,period,status,content); app.append(root);
  let current = 30, request = 0,currency=cfg.currency,errors={};
  const currencyText=(code,label)=>{const decoder=document.createElement('textarea');decoder.innerHTML=String(label||code);return code+' · '+decoder.value;};
  // The choices are the store's currency and the currencies its orders are in (data.currencies), never WooCommerce's ~170;
  // a store with one currency has no picker (REP-3), so the guide's "Keep currencies separate" step leaves it out too.
  const fillCurrencies=data=>{const labels=data.currency_options||{},codes=[...new Set([...(data.currencies||[]),data.currency])].filter(Boolean);if(JSON.stringify([...currencySelect.options].map(o=>o.value))!==JSON.stringify(codes))currencySelect.replaceChildren(...codes.map(code=>el('option',{value:code},labels[code]?currencyText(code,labels[code]):code)));currencySelect.value=data.currency;currencySelect.title=currencySelect.selectedOptions[0]?.textContent||data.currency;currencySelect.hidden=codes.length<2;};
  const currencySelect=el('select',{'aria-label':t('Currency'),class:'ss-report-currency',hidden:'hidden'},el('option',{value:currency},currency));currencySelect.addEventListener('change',()=>{currency=currencySelect.value;load(current).catch(showError);});period.append(currencySelect);
  const unavailable=text=>el('div',{class:'ss-error',role:'alert'},el('p',{},text),el('button',{type:'button',class:'ss-button',onclick:()=>load(current).catch(showError)},t('Retry')));
  const showError=e=>{status.textContent=t('Report figures could not be loaded.');content.replaceChildren(unavailable(e.message));};
  const n = v => Number(v) || 0;
  const number = v => new Intl.NumberFormat((window.StoreSuitI18n?.locale||'en_US').replace('_','-'),{maximumFractionDigits:1}).format(n(v));
  let url = () => 'admin.php?page=storesuit-reports&view=details';
  
  const card = (label,value,compare,report,note,href='',extra=null) => {const key=label===t('Collections recorded in the store')||label===t('Collections')?'cash':label===t('Woo checkout payments recorded')?'online':label===t('Cash register')?'register':label===t('Stock value')?'stock':label===t('Cash on delivery to collect')?'cod':'sales';if(errors[key])return el('div',{class:'ss-stat'},el('span',{class:'ss-stat-label'},label),unavailable(errors[key]));return el('a',{class:'ss-stat',href:href||url(report)},el('span',{class:'ss-stat-label'},label),el('strong',{class:'ss-stat-value'},value),el('span',{class:'ss-stat-meta'},compare||'',extra,el('small',{},note)));};
  // wide: false (4 columns), true (8) or 'full' (the whole row).
  const chart = (title,inner,caption,report,wide=false) => {const key=report==='sales_product'?'top':report==='sales_category'?'categories':'sales';return el('section',{class:'ss-home-card '+(wide==='full'?'span-12':wide?'span-8':'span-4')},el('header',{class:'ss-card-head'},el('h2',{},title),el('a',{href:url(report)},t('Detailed report →'))),errors[key]?unavailable(errors[key]):inner,caption?el('p',{class:'ss-card-note'},caption):null);};
  const sum = (items,key) => items.reduce((total,row)=>total+n(row[key]),0);
  function render(data, overview, categories, home) {
    if (data.building) { status.textContent=t('The reports are being prepared. No partial total is shown.'); content.replaceChildren(); return; }
    errors={...(data.errors||{}),...(overview?.error?{stock:overview.error}:{}),...(categories?.error?{categories:categories.error}:{}),...(home?.errors?.register?{register:home.errors.register}:{})};
    fillCurrencies(data);
    const currency=data.currency, totals=data.totals, previous=data.previous, cash=data.cash||{}, register=home?.register;
    const stock=overview?.stock, cat=(categories?.rows||[]).filter(x=>x.currency===currency).sort((a,b)=>n(b.qty)-n(a.qty)).slice(0,6);
    const periodNote=t('%s · %s. Previous: %s.',span(data.from,data.to),currency,span(data.previous_from,data.previous_to));
    status.textContent=periodNote+' '+(data.excluded||[]).map(row=>t('%s orders in %s are excluded.',row.count,row.currency)).join(' · ');
    const delta=(key,good=true)=>C.delta(n(totals[key]),n(previous[key]),{goodWhenUp:good});
    // Refunds are money paid back: what an exchange passed on to its replacement order is shown apart (REP-1). Sales after
    // refunds stay as they are (the original order, its replacement and the refund).
    const paidBack=x=>Math.max(0,n(x?.refunds)-n(x?.exchanged)),exchanged=n(totals.exchanged);
    // Cash on delivery the courier still has to bring in, all dates (the order index's payment queue; REP-1).
    const cod=data.cod,showCod=!!cod&&(n(cod.count)>0||!!data.cod_enabled);
    // The Woo checkout card counts online gateways only: without one it would say 0 next to web sales (REP-1).
    const showOnline=!!data.online_enabled||(!!data.online?.complete&&n(data.online.currencies?.[0]?.net)!==0);
    const cards=el('div',{class:'ss-home-kpis ss-reports-kpis'},
      card(t('Sales after refunds'),money(totals.net,currency),delta('net'),'sales_time',t('Orders placed in this period, refunds subtracted. Tax and shipping included.')),
      card(t('Orders'),number(totals.orders),delta('orders'),'sales_time',ordersNote),
      card(t('Average order'),money(totals.orders?n(totals.net)/n(totals.orders):0,currency),C.delta(totals.orders?n(totals.net)/n(totals.orders):0,previous.orders?n(previous.net)/n(previous.orders):0),'sales_product',t('Net sales divided by order count.')),
      card(t('Refunds'),money(paidBack(totals),currency),C.delta(paidBack(totals),paidBack(previous),{goodWhenUp:false}),'sales_time',t('Money paid back on these orders to date.'),'',exchanged>0?el('small',{class:'ss-stat-exchange'},t('Exchanges: %s',money(exchanged,currency))):null),
      showCod?card(t('Cash on delivery to collect'),cod.complete===false&&!n(cod.due)?'—':money(cod.due,currency),el('small',{},tn('%s order','%s orders',n(cod.count))),'receivables',t('Orders paid on delivery that are still to be collected, all dates.'),'admin.php?page=storesuit-orders&queue=payment'):null,
      
    );
    const series=data.series||[], channels=(data.channels||[]).filter(x=>n(x.net)>0);
    // One channel (a store selling only online; the free build always) gets no 100 % ring (REP-3): the paid build says where the
    // sales came from in one sentence and offers to record a sale from another channel; the free build leaves the card out
    // and the trend takes the whole row. The channels the store has orders in come from the order index (data.channels_used).
    const single=channels.length<=1||(Array.isArray(data.channels_used)&&data.channels_used.length<=1);let mix=null;
    
    const trend=chart(t('Daily sales trend'),C.line({labels:series.map(x=>axisDay(x.date)),series:[{label:t('Sales after refunds'),values:series.map(x=>n(x.net))}],format:v=>money(v,currency),label:t('Daily sales after refunds in %s',currency)}),t('Net value on the day an order was placed. Refunds are reflected to date.'),'sales_time',mix?true:'full');
    let bestWidth='full';
    
    const best=chart(t('Best-selling products'),C.bars({items:(data.top||[]).map(x=>({label:x.name||t('Unnamed product'),value:n(x.qty)})),format:v=>t('%s units',number(v)),label:t('Products ranked by units sold')}),t('Units sold, returns taken off.'),'sales_product',bestWidth);
    
    content.replaceChildren(cards,el('div',{class:'ss-home-grid'},trend,mix,best,
      
    ),el('p',{class:'ss-note'},footnote));
  }
  async function load(days) {
    const ticket=++request; current=days;
    period.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.days)===days)));
    status.textContent=t('Loading reports…'); content.replaceChildren();
    // The stock value and today's drawer do not depend on the period: asked for together with its figures, not after them
    // (each request starts WordPress anew; admin speed, 28 Oct 2026).
    // The categories ask for the period's days worked out here from the store's day (cfg.today), as Dashboard::read() does;
    // should the day turn while the page is open, they are asked again for the period the figures came back with.
    let early=[],categoriesFor=null;
    
    let main;try{main=await api('dashboard',{days,currency});}catch(e){if(ticket===request)showError(e);return;}
    if(ticket!==request)return;
    if(main.building){render(main,null,null,null);return;}
    // DashboardFacts owns period sales; the other sources own current stock, category membership and today's drawer.
    // In the free build these sources are not read: the stock value, categories and the drawer are the paid build's.
    const [overview,categories,home]=await Promise.all([
      
    ]);
    if(ticket===request)render(main,overview,categories,home);
  }
  [7,30,90].forEach(days=>{const button=el('button',{type:'button',class:'ss-button','data-days':days,'aria-pressed':String(days===current)},t('Last %s days',days));button.addEventListener('click',()=>load(days).catch(showError));period.append(button);});
  load(current).catch(showError);
};
