window.StoreSuitStockSaleWarning=(U,blocked)=>{
  const{el,link}=U,t=window.StoreSuitT||((text)=>text);
  // The report library (stock_sale_blocked) is the paid build's; the free Today data has no stock_sale_report.
  
  return null;
};
/* Role-aware daily start and global search; all results point to existing records. */
window.StoreSuitTodayView=(U,data)=>{
  'use strict';
  const{el,link,api}=U,t=window.StoreSuitT||((text)=>text),root=el('div',{class:'ss-today-start'});
  if(U.cfg?.finance&&window.StoreSuitAiAssist)root.append(window.StoreSuitAiAssist(U,{mode:'store_summary',label:t('Summarize the store with AI'),context:()=>({days:7,currency:U.cfg.currency})}));
  const searchInput=el('input',{type:'search',placeholder:t('Order, customer, product, SKU, barcode, or tracking number…'),'aria-label':t('Search the whole store')});
  const searchResults=el('div',{class:'ss-global-results','aria-live':'polite'});let timer=0,ticket=0;
  async function search(){const query=searchInput.value.trim(),current=++ticket;if(query.length<2){searchResults.replaceChildren();return;}searchResults.replaceChildren(el('p',{class:'ss-muted'},t('Searching the store…')));try{const result=await api('global_search',{search:query});if(current!==ticket)return;if(!result.total){searchResults.replaceChildren(el('p',{class:'ss-empty'},t('Nothing matched. Try an order number, customer, product code, barcode, or tracking number.')));return;}searchResults.replaceChildren(...result.groups.map(group=>el('section',{},el('h3',{},group.label),el('div',{class:'ss-global-group'},group.items.map(item=>el('a',{href:item.url},el('strong',{},item.title),el('small',{},item.detail||t('Open record')),el('span',{'aria-hidden':'true'},'→')))))));}catch(error){if(current===ticket)searchResults.replaceChildren(el('p',{class:'ss-error'},error.message));}}
  searchInput.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(search,250);});
  searchInput.addEventListener('keydown',event=>{if(event.key==='Escape'){searchInput.value='';++ticket;searchResults.replaceChildren();}});
  const searchBox=el('section',{class:'ss-global-search'},el('div',{},el('small',{class:'ss-dash-eyebrow'},t('ONE SEARCH')),el('h2',{},t('Find anything in your store')),el('p',{},t('Search once across orders, customers, products, SKU, barcode, and shipment tracking.'))),searchInput,searchResults);
  const welcome=el('section',{class:'ss-today-welcome'},el('div',{},el('small',{class:'ss-dash-eyebrow'},t('TODAY FOR YOU')),el('h2',{},data.role.name),el('p',{},data.role.message)),el('span',{class:'ss-role-chip'},data.first_run?t('Getting started'):t('Daily work')));
  root.append(welcome,searchBox);
  if(data.setup.total){
    const percent=Math.round(data.setup.done/data.setup.total*100);
    const steps=el('div',{class:'ss-setup-steps'},data.setup.steps.map(step=>el('a',{href:step.url,'data-complete':step.complete?'true':'false'},
      el('span',{class:'ss-step-state','aria-hidden':'true'},step.complete?'✓':'•'),
      el('span',{},el('strong',{},step.title),el('small',{},step.description)),
      el('span',{class:'ss-step-action'},step.complete?t('Ready'):t('Continue'))
    )));
    const setup=el('details',{class:'ss-setup-card'},
      el('summary',{},el('div',{},el('small',{class:'ss-dash-eyebrow'},t('SETUP PROGRESS')),el('h2',{},data.setup.complete?t('Your essentials are ready'):t('Finish setting up StoreRuler')),el('p',{},t('%s of %s essential steps ready',data.setup.done,data.setup.total))),el('span',{class:'ss-progress-ring',style:`--progress:${percent}`},window.StoreSuitCharts?.percent?window.StoreSuitCharts.percent(percent):percent+'%')),
      steps
    );
    if(!data.setup.complete)setup.open=true;root.append(setup);
  }
  const work=el('section',{class:'ss-today-section'},el('div',{class:'ss-dash-section'},el('div',{},el('small',{class:'ss-dash-eyebrow'},t('NEXT BEST ACTIONS')),el('h2',{},t('What needs your attention?')))),el('div',{class:'ss-today-cards'},data.work.map(item=>el('a',{href:item.url,'data-tone':item.tone},el('span',{class:'ss-today-count'},item.count||'→'),el('div',{},el('strong',{},item.title),el('small',{},item.description))))));
  // The till and orders recorded by hand are the paid build's guides; the free build starts from the web store.
  let channelsEyebrow=t('YOUR WEB STORE');
  
  const guides=el('section',{class:'ss-today-section'},el('div',{class:'ss-dash-section'},el('div',{},el('small',{class:'ss-dash-eyebrow'},channelsEyebrow),el('h2',{},t('Start from the sales channel')))),el('div',{class:'ss-channel-guides'},data.guides.map(item=>el('a',{href:item.url},el('span',{class:'ss-channel-icon','aria-hidden':'true'},item.id==='web'?'◎':item.id==='store-sale'?'▣':'◇'),el('div',{},el('strong',{},item.title),el('small',{},item.description)),el('span',{class:'ss-channel-status','data-complete':item.complete?'true':'false'},item.complete?t('%s recorded',item.count):t('Start here'))))));
  root.append(work);
  if(!U.hideStockSaleWarning){const warning=window.StoreSuitStockSaleWarning(U,data.stock_sale_report);if(warning)root.append(warning);}
  
  root.append(guides);return root;
};

window.StoreSuitToday=U=>{
  const{app,el,api,run}=U,t=window.StoreSuitT||((text)=>text),body=el('div',{class:'ss-dash-body'});app.classList.add('ss-dashboard');
  app.append(el('header',{class:'ss-dash-header'},el('div',{},el('span',{class:'ss-dash-eyebrow'},t('YOUR STORE TODAY')),el('h1',{},t('Today')),el('p',{},t('Start with the next real task. Everything stays connected to the same order, product, customer, stock, and payment records.')))),body);
  run(null,async()=>{const data=await api('today');body.replaceChildren(window.StoreSuitTodayView(U,data));});
};

/* The owner home page is an operating overview; shortcuts are secondary. */
window.StoreSuitDashboard=U=>{
  'use strict';
  const{app,cfg,state,el,btn,link,note,panel,field,table,api,run,money}=U,t=window.StoreSuitT||((text)=>text),locale=(window.StoreSuitI18n?.locale||'en_US').replace('_','-');
  const day=U.day||(v=>String(v||'')),stamp=U.stamp||(v=>String(v||''));
  const names={web:t('Online store'),pos:t('Store / POS'),instagram:'Instagram',whatsapp:'WhatsApp',facebook:'Facebook',phone:t('Phone'),b2b:'B2B',other:t('Other')};
  const count=n=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n),shortDate=d=>new Intl.DateTimeFormat(locale,{day:'numeric',month:'short'}).format(new Date(d+'T12:00:00'));
  const title=(eyebrow,text,right)=>el('div',{class:'ss-dash-section'},el('div',{},el('small',{class:'ss-dash-eyebrow'},eyebrow),el('h2',{},text)),right||null);
  const box=(...children)=>el('section',{class:'ss-dash-box'},...children),body=el('div',{class:'ss-dash-body'}),days=field('days',t('Period'),'30','text',{'7':t('Last 7 days'),'30':t('Last 30 days'),'90':t('Last 90 days')}),currency=field('currency',t('Currency'),cfg.currency,'text',{[cfg.currency]:cfg.currency});let ticket=0;
  app.classList.add('ss-dashboard');
  const counter=window.StoreSuitCounter?window.StoreSuitCounter(U):null;
  // Recorded collections are the paid build's (its payments and till); the free overview shows what is still due.
  let overviewIntro=t('What sold, what is still due, and where do you need to act?');
  
  const extra=el('details',{class:'ss-counter-extra'},el('summary',{},t('Store setup and business insights')),el('header',{class:'ss-dash-header'},el('div',{},el('span',{class:'ss-dash-eyebrow'},t('YOUR STORE AT A GLANCE')),el('h2',{},t('Business overview')),el('p',{},overviewIntro)),el('div',{class:'ss-dash-controls'},days,currency,btn(t('Refresh'),()=>run(null,refresh)))),body);
  const firstRun=el('div',{class:'ss-first-run'}),stockWarning=el('div',{class:'ss-home-stock-warning'});
  app.append(el('h1',{class:'screen-reader-text'},t('Today')),firstRun,counter,stockWarning,extra);
  days.addEventListener('change',()=>run(null,refresh));currency.addEventListener('change',()=>run(null,refresh));
  function svg(tag,attrs={},...children){const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))node.setAttribute(k,String(v));for(const c of children)node.append(c instanceof Node?c:document.createTextNode(c));return node;}
  function chart(rows,cur){
    const width=760,height=250,left=70,right=15,top=16,bottom=40,max=Math.max(1,...rows.map(r=>r.net)),plotH=height-top-bottom,x=i=>left+i*(width-left-right)/Math.max(1,rows.length-1),y=v=>height-bottom-(v/max)*plotH;
    const root=svg('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':t('Daily net order amount, %s',cur),class:'ss-sales-chart'},svg('title',{},t('Daily net order amounts for the selected period')));
    const defs=svg('defs',{},svg('linearGradient',{id:'ss-chart-fill',x1:'0',y1:'0',x2:'0',y2:'1'},svg('stop',{offset:'0%','stop-color':'#358e79','stop-opacity':'.24'}),svg('stop',{offset:'100%','stop-color':'#358e79','stop-opacity':'.01'})));root.append(defs);
    for(let i=0;i<=4;i++){const v=max*i/4;root.append(svg('line',{x1:left,x2:width-right,y1:y(v),y2:y(v),stroke:'#e8eeeb','stroke-dasharray':'3 5'}),svg('text',{x:left-12,y:y(v)+4,'text-anchor':'end',fill:'#586b61','font-size':11},new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:1}).format(v)));}
    const points=rows.map((r,i)=>`${x(i)},${y(r.net)}`).join(' ');root.append(svg('polygon',{points:`${left},${height-bottom} ${points} ${x(rows.length-1)},${height-bottom}`,fill:'url(#ss-chart-fill)'}),svg('polyline',{points,fill:'none',stroke:'#287c67','stroke-width':3,'stroke-linejoin':'round','stroke-linecap':'round'}));
    rows.forEach((r,i)=>{root.append(svg('circle',{cx:x(i),cy:y(r.net),r:rows.length>30?2:3,fill:'#287c67'},svg('title',{},t('%s: %s · %s orders',shortDate(r.date),money(r.net,cur),r.orders))));if(i===0||i===rows.length-1||i%Math.ceil(rows.length/5)===0)root.append(svg('text',{class:'ss-axis-date','data-compact':i===0||i===rows.length-1||i===Math.ceil(rows.length/5)*2?'show':'hide',x:x(i),y:height-13,'text-anchor':i===0?'start':i===rows.length-1?'end':'middle',fill:'#586b61','font-size':11},shortDate(r.date)));});
    return el('div',{class:'ss-chart-wrap'},root);
  }
  function metric(name,value,hint,cls=''){return el('section',{class:'ss-dash-metric '+cls},el('span',{},name),el('strong',{},value),el('small',{},hint));}
  async function refresh(){const request=++ticket;let todayView=null;body.setAttribute('aria-busy','true');try{
    // The daily work request is cheap. Show it before the full financial report finishes.
    const today=await api('today');if(request!==ticket)return;
    todayView=window.StoreSuitTodayView({...U,hideStockSaleWarning:true},today);
    const stockCard=window.StoreSuitStockSaleWarning(U,today.stock_sale_report);stockWarning.replaceChildren(...(stockCard?[stockCard]:[]));
    const next=todo=>todo.setup.steps.find(step=>!step.complete);
    const step=today.first_run&&!today.setup.complete?next(today):null;
    firstRun.replaceChildren(...(step?[el('section',{class:'ss-first-run-card'},
      el('div',{},el('span',{class:'ss-sale-kicker'},t('FIRST STORE SETUP')),el('strong',{},t('%s of %s essentials ready',today.setup.done,today.setup.total)),el('p',{},step.description)),
      el('div',{class:'ss-first-run-actions'},link(t('Next: %s',step.title),step.url),link(t('See all setup steps'),'admin.php?page=storesuit-guide'))
    )]:[]));
    const loading=el('p',{class:'ss-dash-loading',role:'status','aria-busy':'true'},t('Business data is being prepared…'));
    body.replaceChildren(todayView,loading);
    body.removeAttribute('aria-busy');
    let r;
    do{
      r=await api('dashboard',{days:days.querySelector('select').value,currency:currency.querySelector('select').value});if(request!==ticket)return;
      if(r.building){loading.textContent=t('Preparing the report: %s of %s orders checked…',r.done,r.total);await new Promise(resolve=>setTimeout(resolve,80));}
    }while(r.building);
    const select=currency.querySelector('select');select.replaceChildren(...r.currencies.map(c=>el('option',{value:c},c)));if(!r.currencies.includes(r.currency))select.append(el('option',{value:r.currency},r.currency));select.value=r.currency;
    // A store with one currency has nothing to choose (REP-3).
    currency.hidden=select.options.length<2;
    // Each section reads its own source: a failed one says so, never a false zero, "no sales" or an invented count; the
    // replenishment rows belong to Stock (only their count comes here); receivables above 200 orders link to the queue
    // with their exact count (8.30 dashboard review B1).
    const err=r.errors||{},na=t('Unavailable'),fail=key=>el('p',{class:'ss-error',role:'alert'},err[key]);
    const cur=r.currency,m=n=>money(n,cur),change=r.previous.net>0?((r.totals.net-r.previous.net)/r.previous.net*100):null,comparison=change===null?t('No comparable sales in the previous period'):t('%s% · compared with the previous %s days',(change>=0?'+':'')+count(change),r.days);
    const range=el('div',{class:'ss-dash-meta'},el('span',{},`${shortDate(r.from)} – ${shortDate(r.to)} · ${cur}`),el('span',{},t('Last updated %s · store time',stamp(r.as_of))));
    const receivables=err.due?na:r.due_complete?m(r.due):link(t('View details'),'admin.php?page=storesuit-orders&queue=payment');
    const metrics=el('div',{class:'ss-dash-metrics'},metric(t('Net order amount'),err.sales?na:m(r.totals.net),err.sales||comparison,'ss-dash-featured'),metric(t('Order count'),err.sales?na:count(r.totals.orders),err.sales||t('Average order %s',m(r.totals.orders?r.totals.net/r.totals.orders:0))),
      
      metric(t('Current receivables'),receivables,err.due||t('Orders across all dates · %s open records',count(Number(r.due_count)||0))));
    const chartPanel=box(title(t('SALES PERFORMANCE'),t('Daily sales flow'),el('span',{class:'ss-dash-pill'},'● '+cur)),...(err.sales?[fail('sales')]:[chart(r.series,cur),el('div',{class:'ss-chart-footer'},el('span',{},t('Before refunds %s',m(r.totals.gross))),el('span',{},t('Refunded to date %s',m(Math.max(0,Number(r.totals.refunds)-(Number(r.totals.exchanged)||0))))),Number(r.totals.exchanged)>0?el('span',{},t('Exchanges: %s',m(r.totals.exchanged))):null,el('span',{},t('After refunds %s',m(r.totals.net)))),el('details',{class:'ss-chart-data'},el('summary',{},t('Show daily amounts as a table')),table([t('Day'),t('Orders'),t('Net amount')],r.series.map(x=>[shortDate(x.date),x.orders,m(x.net)])))]));
    const totalChannels=r.channels.reduce((s,c)=>s+Math.max(0,c.net),0),palette=['#287c67','#70a58e','#bdc785','#638fa0','#c7a07e','#a19cb8'];
    const channelPanel=box(title(t('CHANNEL MIX'),t('Where did customers come from?')),...(err.sales?[fail('sales')]:[el('div',{class:'ss-channel-total'},el('strong',{},count(r.totals.orders)),el('span',{},t('orders · selected period'))),el('div',{class:'ss-channel-stack','aria-hidden':'true'},r.channels.map((c,i)=>el('span',{style:`flex:${Math.max(0,c.net)};background:${palette[i%palette.length]}`}))),r.channels.length?el('div',{class:'ss-channel-list'},r.channels.map((c,i)=>el('div',{},el('span',{},el('i',{style:'background:'+palette[i%palette.length]}),names[c.channel]||c.channel),el('strong',{},m(c.net)),el('small',{},t('%s% · %s orders',count(totalChannels?Math.max(0,c.net)/totalChannels*100:0),c.orders))))):el('p',{class:'ss-empty'},t('There are no sales in this period. Your first sales will appear here.'))]));
    const queues=[
      
      [t('Awaiting collection'),r.queues?.payment,'storesuit-orders&queue=payment',t('By order'),err.queues],[t('Orders to prepare'),r.queues?.fulfil,'storesuit-orders&queue=fulfil',t('By order'),err.queues],
      
    ];
    const attention=box(title(t('IMPORTANT NOW'),t('Work waiting for you')),el('div',{class:'ss-attention'},queues.map(([name,n,url,hint,failed])=>el('a',{href:'admin.php?page='+url},el('span',{},name,el('small',{},hint)),el('strong',{'data-active':!failed&&Number(n)>0},failed?na:count(Number(n)||0)),el('span',{'aria-hidden':'true'},'↗')))),err.queues?fail('queues'):null,err.alerts?fail('alerts'):null,el('p',{class:'ss-dash-footnote'},t('Work queues across all dates and currencies.')));
    
    const top=box(title(t('PRODUCT PERFORMANCE'),t('Best sellers')),err.top?fail('top'):r.top.length?el('div',{class:'ss-ranked-list'},r.top.map((p,i)=>el('div',{},el('span',{class:'ss-rank'},String(i+1).padStart(2,'0')),el('div',{},el('strong',{},p.name),el('small',{},t('%s · excludes tax / shipping',m(p.net)))),el('strong',{},t('%s units',count(p.qty)))))):el('p',{class:'ss-empty'},t('There are no product sales in this period.')));
    const eventNames={created:t('New record created'),quick_edited:t('Product details updated'),cost_changed:t('Purchase cost updated'),received:t('Receiving recorded'),receipt_reconciled:t('Delivery and cost corrected together'),workflow_reverse:t('Receiving reversal completed'),payment_recorded:t('Collection recorded'),task_updated:t('Task updated'),order_created:t('Sale created'),landed_allocated:t('Additional purchase cost allocated'),handover:t('Hand-off recorded'),fulfil_picked:t('Products picked'),fulfil_packed:t('Products packed'),fulfil_shipped:t('Shipment recorded'),return_request:t('Return requested'),return_approve:t('Return approved'),return_refund:t('Return processed'),cancelled:t('Order cancelled'),bundle_recipe_updated:t('Bundle recipe updated'),bundle_built:t('Finished bundle added to stock'),bundle_disassembled:t('Bundle disassembled into components'),automation_settings_updated:t('Automation settings updated'),automation_paid_to_preparing:t('Paid order moved to preparing'),automation_low_stock_task:t('Low-stock reminder updated'),automation_low_stock_cleared:t('Low-stock reminder completed'),automation_shipment_email:t('Shipment tracking email prepared'),automation_failed:t('Automation could not run')};
    const activity=box(title(t('RECENT ACTIVITY'),t('What happened in your business?')),el('div',{class:'ss-activity'},err.events?[fail('events')]:r.events.length?r.events.map(e=>{const body=el('div',{},el('strong',{},e.label||eventNames[e.event]||({order:t('Sales record updated'),product:t('Product record updated'),purchase:t('Purchase updated'),task:t('Task updated')}[e.object_type]||t('Activity recorded'))),el('small',{},(e.detail?e.detail+' · ':Number(e.object_id)>0?'#'+e.object_id+' · ':'')+stamp(e.at)));return el('div',{},el('i',{'aria-hidden':'true'}),e.url?el('a',{href:e.url,class:'ss-feed-link',style:'color:inherit;text-decoration:none;display:block'},body):body);}):[el('p',{class:'ss-empty'},t('Activity history is empty.'))]),el('p',{class:'ss-dash-footnote'},t('The latest 8 entries in the StoreRuler activity log.')));
    // Collections, money out and manual debt are recorded by the paid build's payments and till.
    let definitions=t('Sales are orders created from %s to %s; pending-payment, cancelled, and failed orders are excluded. Net amount includes tax and shipping, minus refunds made to those orders to date. The previous period is %s to %s; today is not complete yet. Current receivables are unpaid order balances across all dates. Currencies are never added together. This is not a profit or bank balance report.',day(r.from),day(r.to),day(r.previous_from),day(r.previous_to));
    
    body.replaceChildren(todayView,range,metrics,el('div',{class:'ss-dash-primary'},chartPanel,channelPanel),el('div',{class:'ss-dash-secondary'},attention,
      
      top),activity,el('details',{class:'ss-dash-definitions'},el('summary',{},t('How are these numbers calculated?')),note(definitions)),el('div',{class:'ss-dash-shortcuts'},el('span',{},t('Quick access')),
      
      link(t('Products'),'admin.php?page=storesuit-products'),
      
      link(t('Detailed report'),'admin.php?page=storesuit-reports')));
  }catch(error){if(request===ticket)body.replaceChildren(...(todayView?[todayView]:[]),el('p',{class:'ss-error',role:'alert'},t('Business data could not be loaded. Use Refresh to try again.')));throw error;
  }finally{if(request===ticket)body.removeAttribute('aria-busy');}}
  body.append(note(t('Business data is being prepared…')));run(null,refresh);
};
