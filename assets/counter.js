/* The daily counter is a view of existing orders, never a second sales ledger. */
window.StoreSuitCounter=U=>{
  'use strict';
  const {state,el,api,money}=U,t=window.StoreSuitT||((value)=>value);
  const tn=U.tn||window.StoreSuitTN||((one,other,count,...values)=>t(Number(count)===1?one:other,count,...values));
  const locale=(window.StoreSuitI18n?.locale||'en_US').replace('_','-');
  const root=el('section',{class:'ss-counter','aria-label':t('Today’s work')});
  // The store's own day (its time zone), like every number on this screen; the device's clock only when it is missing.
  const storeDay=/^\d{4}-\d{2}-\d{2}$/.test(U.cfg?.today||'')?new Date(U.cfg.today+'T12:00:00Z'):null;
  const date=new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long',...(storeDay?{timeZone:'UTC'}:{})}).format(storeDay||new Date());
  const intro=el('div',{class:'ss-counter-intro'},el('div',{},el('small',{},t('TODAY · %s',date).toLocaleUpperCase(locale)),el('p',{},t('Orders, stock and payments — all in one place.'))));
  // A new manual sale is Pro (0.63): the free build has no "New sale" button.
  
  const tabs=el('div',{class:'ss-counter-tabs',role:'tablist','aria-label':t('Work queues')});
  const list=el('div',{class:'ss-counter-list','aria-live':'polite'}),detail=el('aside',{class:'ss-counter-detail','aria-label':t('Selected order'),tabindex:'-1'});
  const work=el('div',{class:'ss-counter-work'},el('div',{class:'ss-counter-left'},tabs,list),detail);
  root.append(intro,work);
  const options=[['fulfil',t('To prepare'),'fulfil',t('Prepare')],['payment',t('Awaiting payment'),'payment',t('Payment')],
  // Returns are Pro (0.63).
  
  ];
  const counts=state?.queues||{};
  let queue='fulfil',rows=[],selected=0,request=0,sort='newest';
  const orderUrl=o=>'admin.php?page=storesuit-orders&order='+encodeURIComponent(o.id);
  // "Next step" opens the order at its next step (the order desk reads step=next).
  const nextUrl=o=>orderUrl(o)+'&step=next';
  const channelName={web:t('Online store'),pos:t('Retail (POS)'),instagram:'Instagram',whatsapp:'WhatsApp',facebook:'Facebook',phone:t('Phone'),b2b:'B2B',other:t('Other')};
  const placedTime=o=>{const time=new Date(o.created||'');return Number.isNaN(time.getTime())?null:time;};
  const placedFull=o=>{const time=placedTime(o);return time?new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(time):'';};
  // Recent work reads as elapsed time; older orders keep a short date.
  const placed=o=>{const time=placedTime(o);if(!time)return '—';const minutes=Math.round((Date.now()-time.getTime())/60000);if(minutes>=0&&minutes<1440){const relative=new Intl.RelativeTimeFormat(locale,{numeric:'auto'});return minutes<60?relative.format(-Math.max(1,minutes),'minute'):relative.format(-Math.round(minutes/60),'hour');}return new Intl.DateTimeFormat(locale,{day:'numeric',month:'short'}).format(time);};
  // Lines and units are two different counts (persona fixes REP-4): "3 products · 6 units", never "Items (6)".
  const itemCount=o=>(o.items||[]).reduce((sum,item)=>sum+Number(item.qty||0),0);
  const unitsText=o=>tn('%s unit','%s units',itemCount(o));
  const linesText=o=>tn('%s product','%s products',(o.items||[]).length)+' · '+unitsText(o);
  const icon=(name)=>el('span',{class:'dashicons dashicons-'+name,'aria-hidden':'true'});
  function drawTabs(){tabs.replaceChildren(...options.map(([key,name,countKey,short])=>el('button',{type:'button',role:'tab','aria-label':name+' '+String(counts[countKey]??0),'aria-selected':String(queue===key),onclick:()=>selectQueue(key)},el('span',{class:'ss-counter-tab-long'},name),el('span',{class:'ss-counter-tab-short'},short),el('strong',{},String(counts[countKey]??0)))));}
  function drawDetail(){
    const o=rows.find(row=>row.id===selected);detail.replaceChildren();
    if(!o){detail.append(el('div',{class:'ss-counter-empty-detail'},icon('editor-alignleft'),el('strong',{},t('Choose an order')),el('p',{},t('Select a row to review the customer, items and next step.'))));return;}
    const payment=Number(o.outstanding||0)<=0,stage=o.flow?.label||o.status;
    const head=el('div',{class:'ss-counter-receipt-head'},el('small',{},t('ORDER DETAILS')),el('div',{},el('h2',{},'#'+o.number),el('a',{href:orderUrl(o),'aria-label':t('Open order #%s',o.number)},t('Open full order'),' →')),el('p',{class:'ss-counter-status'},el('span',{'data-good':String(payment)},payment?t('Paid'):t('Payment due')),el('span',{},' · '),el('span',{'data-stage':o.flow?.stage||''},stage)));
    const customer=el('section',{class:'ss-counter-receipt-section'},el('small',{},t('CUSTOMER')),el('strong',{},o.name||t('Guest customer')),o.email?el('span',{},o.email):null,o.phone?el('span',{},o.phone):null);
    const shipping=el('section',{class:'ss-counter-receipt-section'},el('small',{},t('DELIVERY')),el('strong',{},o.delivery==='pickup'?t('Pickup'):t('Shipping')),o.address?el('span',{},String(o.address).split('\n').join(', ')):null);
    const items=el('section',{class:'ss-counter-receipt-items'},el('h3',{},linesText(o)),...(o.items||[]).map(item=>el('div',{class:'ss-counter-item'},item.image?el('img',{src:item.image,alt:''}):el('span',{class:'ss-counter-item-fallback'},icon('products')),el('div',{},el('strong',{},item.name),el('small',{},item.sku||t('Product'))),el('span',{},String(item.qty)+' ×'),el('b',{},money(item.line_total,o.currency)))));
    const amounts=el('div',{class:'ss-counter-amounts'},el('span',{},t('Order total')),el('strong',{},money(o.total,o.currency)),Number(o.outstanding)>0?el('small',{},t('Still to collect: %s',money(o.outstanding,o.currency))):null);
    const next=o.flow?.next_label||t('Review order');
    const states=el('div',{class:'ss-counter-states'},el('div',{},el('small',{},t('Payment')),el('strong',{'data-good':String(payment)},payment?t('Paid'):t('Payment due')),el('p',{},payment?t('Collected: %s',money(o.collected,o.currency)):t('Remaining: %s',money(o.outstanding,o.currency)))),el('div',{},el('small',{},t('Fulfilment')),el('strong',{},stage)));
    const action=el('div',{class:'ss-counter-next'},el('a',{class:'ss-counter-action',href:nextUrl(o)},icon('arrow-right-alt'),t('Next step: %s',next)));
    detail.append(head,customer,shipping,items,amounts,states,action);
  }
  function drawList(){
    list.replaceChildren();
    if(!rows.length){list.append(el('div',{class:'ss-counter-empty'},icon('yes-alt'),el('strong',{},t('Nothing waiting in this queue')),el('p',{},t('New work will appear here automatically.'))));drawDetail();return;}
    const tools=el('div',{class:'ss-counter-list-tools'},el('span',{},t('Showing the first %s of %s orders',Math.min(rows.length,6),counts[queue]??rows.length)),el('label',{},t('Sort'),el('select',{onchange:event=>{sort=event.target.value;selectQueue(queue);}},el('option',{value:'newest'},t('Newest first')),el('option',{value:'oldest'},t('Oldest first')))));
    tools.querySelector('select').value=sort;
    const ordered=rows;
    // Rows stay real buttons for keyboard and screen readers; the header is visual only.
    const grid=el('div',{class:'ss-counter-table',role:'group','aria-label':t('Orders in the selected queue')},el('div',{class:'ss-counter-th','aria-hidden':'true'},...[t('Order'),t('Customer'),t('Quantity'),t('Source'),t('Total'),t('Placed')].map(name=>el('span',{},name)),el('span',{},'')));
    ordered.slice(0,6).forEach(o=>{const items=unitsText(o),source=channelName[o.channel]||o.channel;const row=el('div',{class:'ss-counter-row'});row.append(el('button',{type:'button','data-order-id':String(o.id),'aria-pressed':String(o.id===selected),'aria-label':[t('Order #%s',o.number),o.name||t('Guest customer'),items,source,money(o.total,o.currency),placedFull(o)].filter(Boolean).join(', '),onclick:()=>{selected=o.id;grid.querySelectorAll('button[data-order-id]').forEach(row=>row.setAttribute('aria-pressed',String(row.dataset.orderId===String(o.id))));drawDetail();if(matchMedia('(max-width:900px)').matches){detail.focus({preventScroll:true});detail.scrollIntoView({behavior:'smooth',block:'start'});}}},el('strong',{},'#'+o.number),el('span',{},o.name||t('Guest customer')),el('span',{},items),el('span',{},source),el('strong',{},money(o.total,o.currency)),el('span',{title:placedFull(o)},placed(o)),icon('arrow-right-alt2')));row.append(el('a',{class:'ss-counter-direct',href:nextUrl(o),'aria-label':t('Order #%s',o.number)+': '+(o.flow?.next_label||t('Review order'))},t('Next step: %s',o.flow?.next_label||t('Review order')),' →'));grid.append(row);});
    list.append(tools,grid,el('a',{class:'ss-counter-all',href:'admin.php?page=storesuit-orders&queue='+encodeURIComponent(queue)},t('View all %s orders',counts[queue]??0),' →'));
    drawDetail();
  }
  async function selectQueue(key){
    if(!options.some(option=>option[0]===key))return;
    queue=key;drawTabs();const current=++request;
    list.replaceChildren(el('p',{class:'ss-counter-loading',role:'status'},t('Loading orders…')));
    detail.replaceChildren();
    try{
      let data;
      do{data=await api('state',{queue:key,page:1,sort});if(current!==request)return;
        // The index step is busy in another tab: wait a moment and ask again (8.30 review I2).
        if(!data.index.ready&&data.index.busy){await new Promise(resolve=>setTimeout(resolve,2000));if(current!==request)return;}}while(!data.index.ready);
      rows=data.orders||[];Object.assign(counts,data.queues||{});selected=rows[0]?.id||0;drawTabs();drawList();
    }catch(error){if(current!==request)return;rows=[];selected=0;list.replaceChildren(el('p',{class:'ss-error',role:'alert'},error.message||t('Orders could not be loaded.'),el('button',{type:'button',onclick:()=>selectQueue(key)},t('Try again'))));drawDetail();}
  }
  drawTabs();selectQueue(queue);
  return root;
};
