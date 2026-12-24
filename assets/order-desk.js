/* One operational workspace; all writes still use the shared PHP services. */
window.StoreSuitOrderDesk = function(U){
  const {app,cfg,state,el,btn,link,note,panel,heading,field,table,money,date,label,api,run,dialog,message,openOrder,detail,prepareItem,
    
    filters,changeFilter,refresh,
    
  }=U;
  const t=window.StoreSuitT;
  // Counts in the singular for one (KIT-7) and store calendar days (KIT-3) from the shared kit, with plain fallbacks.
  const tn=U.tn||((one,other,count,...values)=>t(Number(count)===1?one:other,count,...values)),day=U.day||date;
  const stages=[['new',t('New')],['preparing',t('Preparing')],['ready',t('Ready to ship')],['done',t('Completed')]];
  // A quote is no order yet: its own tab, no payment wording, no preparation or return (0.62.9).
  const quoteStatuses=['qg-request','qg-quoted','qg-declined'];
  const badge=(n)=>el('span',{class:'ss-count'},Number(n)||0);
  // The order page's tabs: a number counts what the tab's section lists, and a tab with nothing to count shows no number
  // (never a "0" beside a card that says $159.00 was received).
  const tabCount=n=>Number(n)>0?badge(n):null;
  // What "Payment summary" lists: the payments StoreRuler holds (the paid build records them) or, when it holds none and
  // the order shows money received, the one payment WooCommerce recorded (a web order, or any order in the free build).
  // The payment WooCommerce recorded that StoreRuler's register does not hold (a checkout paid by transfer, say) stays first in
  // the history beside a later refund, not only while the list is empty (ORD-7, P2-14b).
  const paymentRows=o=>{const rows=o.payments||[];if(Number(o.unrecorded_paid)>0)return [{created_at:o.paid_at||'',method_label:o.payment_title||t('WooCommerce payment record'),amount:o.unrecorded_paid},...rows];return rows.length||!(Number(o.collected)>0)?rows:[{method_label:t('WooCommerce payment record'),amount:o.collected}];};
  // The delivery address under the customer's name, one part to a line as WooCommerce writes it for the country.
  const addressBlock=o=>{const lines=String(o.address||'').split('\n').filter(Boolean);return el('p',{class:'ss-address'},lines.length?lines.flatMap((line,i)=>i?[el('br'),line]:[line]):t('No address provided'));};
  const flow=o=>o.flow||{stage:'new',label:t('New'),next:'view',next_label:t('Review order'),totals:{},open_returns:0};
  // A checkout left before payment owes nothing yet; cash on delivery is collected at the door, not "awaiting" a transfer (ORD-2).
  // Another plugin's marketplace order: the marketplace took the payment (admin audit A2).
  const imported=o=>o.marketplace&&o.marketplace.imported?o.marketplace:null;
  // Cancelling a paid web order gives its whole total back (Orders::cancel_refund()): by hand, which the person confirms, or
  // through its payment provider when the store sends refunds that way (never preselected). An unpaid order is only cancelled.
  const cancelOrder=o=>{
    const r=o.cancel_refund,stockNote=o.flow?.stage==='preparing'?t('Preparation was started, but no products were picked. Cancelling stops the order and restores reserved stock.'):t('Cancelling stops the order and WooCommerce restores reserved stock.');
    if(!r)return dialog(t('Cancel order'),[],async()=>{detail(await api('cancel',{id:o.id}));message(t('Order cancelled.'));},stockNote);
    const amount=money(r.amount,r.currency),gw=r.gateway;let way=null,hint=null;
    const check=el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirm_manual_refund',value:'1'}),el('span',{},t('I give %s back to the customer myself.',amount)));
    const sendNote=note(gw?t('When you save, %s sends the money back to the customer. Nothing leaves the register or the bank.',gw.title):'');sendNote.hidden=true;
    
    return dialog(t('Cancel order'),[way,check,sendNote,hint].filter(Boolean),async data=>{
      const send=!!gw&&data.refund_way==='gateway';
      if(!send&&data.confirm_manual_refund!=='1')throw new Error(t('Confirm that you give %s back to the customer yourself.',amount));
      detail(await api('cancel',{id:o.id,refund_way:send?'gateway':'manual',expected_refund:r.amount,...(send?{expected_gateway:gw.id}:{confirm_manual_refund:'1'})}));
      message(send?t('Refunded %s via %s. The order is cancelled.',amount,gw.title):t('Order cancelled. Give %s back to the customer.',amount));
    },t('This order is paid (%s, %s). Cancelling refunds the whole amount, stops the order, and WooCommerce restores reserved stock and e-mails the customer the refund.',amount,r.method||t('Payment')));
  };
  const paymentText=o=>quoteStatuses.includes(o.status)?t('Quote'):imported(o)&&!['cancelled','failed','refunded'].includes(o.status)?t('Collected by %s',o.marketplace.name):o.abandoned?t('Checkout not completed · nothing owed yet'):o.outstanding>0?(o.collected>0?t('Partially paid'):o.payment_mode==='cod'?t('Cash on delivery · collected on delivery'):t('Awaiting payment')):(['cancelled','failed','refunded'].includes(o.status)?label(o.status):t('Payment complete'));
  // Messages greet by the first name; WhatsApp links open the customer's own chat when the order has a usable number (ORD-8).
  const greet=o=>o.first_name||o.name||'';
  const whatsappLink=(o,text)=>el('a',{class:'ss-button ss-whatsapp-link',href:'https://wa.me/'+(o.whatsapp||'')+'?text='+encodeURIComponent(text),target:'_blank',rel:'noopener'},t('Send on WhatsApp'));
  const paymentMessage=o=>t('Hello %s, for order #%s you can pay %s on our secure payment page:',greet(o),o.number,money(o.outstanding,o.currency))+'\n'+o.payment_url;
  const activityLocale=(window.StoreSuitI18n?.locale||'en_US').replace('_','-');
  const activityDate=(value,timeZone,local)=>{try{return new Intl.DateTimeFormat(activityLocale,{dateStyle:'medium',timeStyle:'short',...(timeZone?{timeZone}:{})}).format(new Date(value));}catch{return local||value;}};
  async function copyText(value){if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return;}const input=el('textarea',{class:'ss-copy-helper','aria-hidden':'true'},value);document.body.append(input);input.select();if(!document.execCommand('copy')){input.remove();throw new Error(t('The link could not be copied. Select the text and copy it manually.'));}input.remove();}
  const shipmentItems=(o,s)=>s.items?.length?s.items.map(row=>t('%s × %s',o.items.find(i=>i.id===row.item_id)?.name||t('Order product'),row.qty)).join(', '):t('%s × %s',o.items.find(i=>i.id===s.item_id)?.name||t('Order product'),s.qty);
  const shipmentMessage=(o,s)=>t('Hello %s, your order #%s was shipped with %s.',greet(o),o.number,s.carrier_label||t('carrier'))+'\n'+t('Tracking number: %s',s.tracking)+(s.expected_delivery?'\n'+t('Estimated delivery: %s',day(s.expected_delivery)):'')+(s.tracking_url?'\n'+t('Carrier tracking page: %s',s.tracking_url):'');
  // An order line opens its product in a new tab, so the order stays open: StoreRuler's product editor, else its store page.
  const productLink=(i,child,image=false)=>{const url=i.product_url||i.view_url;return url?el('a',{class:'ss-order-product-link',href:url,target:'_blank',rel:'noopener',title:i.product_url?t('Open product'):t('View in store'),...(image?{tabindex:'-1','aria-hidden':'true'}:{})},child):child;};
  const paymentLabel=o=>o.payment_title||({manual:t('Manual payment / bank transfer'),link:t('Online payment link'),cod:t('Cash on delivery'),terms:t('Payment terms')}[o.payment_mode]||t('WooCommerce payment record'));
  /**
   * The order as a message for the customer (ORD-8, P1-06): products, total, how it is paid and what is still to pay (the amount at
   * the door for cash on delivery, the store's bank account for a transfer), the delivery address or pickup, and the latest tracking.
   */
  function orderMessage(o){
    const lines=[t('Hello %s, here is a summary of your order #%s:',greet(o),o.number)];
    (o.items||[]).forEach(i=>{const qty=Math.max(0,Number(i.qty)-Number(i.refunded_qty||0));if(qty>0)lines.push('• '+t('%s × %s',i.name,qty));});
    const returned=Math.max(0,Number(o.sale_refunded_total??o.refunded_total)||0),netTotal=Math.max(0,Number(o.sale_total??o.total)-returned);
    lines.push(t('Total: %s',money(netTotal,o.currency)),t('Payment: %s',paymentLabel(o)));
    if(returned>0)lines.push(t('Refunds')+': '+money(returned,o.currency));
    if(o.outstanding>0&&!o.abandoned){
      lines.push(o.payment_mode==='cod'?t('To pay on delivery: %s',money(o.outstanding,o.currency)):t('Still to pay: %s',money(o.outstanding,o.currency)));
      (o.bank_accounts||[]).forEach(a=>lines.push(t('Bank transfer: %s',[a.bank_name,a.account_name,a.iban||a.account_number,a.bic].filter(Boolean).join(' · '))));
    }
    const address=String(o.address||'').split('\n').filter(Boolean).join(', ');
    lines.push(o.delivery==='pickup'?t('Store pickup'):address?t('Delivery address: %s',address):'');
    const s=(o.shipments||[]).filter(x=>x.mode!=='handover'&&x.tracking).at(-1);
    if(s)lines.push(t('Tracking number: %s',[s.carrier_label,s.tracking].filter(Boolean).join(' · ')),s.tracking_url?t('Carrier tracking page: %s',s.tracking_url):'');
    lines.push(t('Thank you for your order.'));
    return lines.filter(Boolean).join('\n');
  }
  /** An order paid in advance whose money has not come in (ORD-3): the amber note shown before it is prepared or shipped. */
  const unpaidBox=o=>el('p',{class:'ss-unpaid-warning',role:'note'},el('strong',{},t('Payment not received yet: %s open.',money(o.outstanding,o.currency))),' ',t('Payment type: %s',paymentLabel(o)));
  // A store-pickup order is handed over, not shipped (FUL-LONG-01).
  const unpaidConsent=o=>el('label',{class:'ss-check ss-check-strong'},el('input',{type:'checkbox',name:'ship_unpaid',value:1,required:'required'}),o?.delivery==='pickup'?t('I want to hand it over without waiting for payment.'):t('I want to ship without waiting for payment.'));
  // Each stage holds at most the quantity less refunds, and no more than the stage before (FUL-LONG-02, Operations::stage_cap()):
  // units refunded after packing are not shipped.
  const netLine=i=>{const net=Math.max(0,Number(i.qty)-Number(i.refunded_qty||0)),f=i.fulfilment||{},picked=Math.min(net,Number(f.picked||0)),packed=Math.min(picked,Number(f.packed||0));return {...f,picked,packed,shipped:Math.min(packed,Number(f.shipped||0))};};
  const shippable=i=>Math.max(0,Math.min(Number(i.qty)-Number(i.refunded_qty||0),Number(i.fulfilment?.packed||0))-Number(i.fulfilment?.shipped||0));
  
  const emailSetupNote=()=>el('p',{class:'ss-note'},t('Enable the WooCommerce customer note email before sending from StoreRuler.'),' ',el('a',{href:cfg.customer_email_settings},t('Open email settings')));
  
  /** Packing slips (0.59): one page per order, opened in a new tab to print. */
  function packingSlips(ids,prices=false){const list=[...new Set(ids.map(Number).filter(Boolean))];if(!list.length){message(t('Select orders on this page.'),true);return;}const url=new URL(cfg.packing_slip_url,location.origin);url.searchParams.set('_wpnonce',cfg.packing_slip_nonce);if(prices)url.searchParams.set('prices','1');list.forEach(id=>url.searchParams.append('order_ids[]',id));window.open(url.toString(),'_blank','noopener');}
  function editEmail(o){
    const input=field('email',t('Order email address'),o.email||'','email');
    input.querySelector('input').required=true;
    const d=dialog(o.email?t('Edit order email'):t('Add order email'),[
      note(t('Current order email: %s',o.email||t('Not added yet'))),
      input,
      el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirmed',value:1}),t('I checked this address with the customer.'))
    ],async data=>{
      if(!data.confirmed)throw Error(t('Confirm the order email address before saving.'));
      detail(await api('order_contact_email_save',{id:o.id,email:data.email,expected_email:o.email||'',request_key:data.request_key,confirmed:1}));
      message(t('Order email saved. No message was sent.'));
    },t('This changes the email on this order for future WooCommerce order messages. It does not change the customer account, payment, products or stock. No email is sent now.'),t('Save email'));
    d.classList.add('ss-order-contact-dialog');
  }
  const missingEmailAction=o=>el('div',{class:'ss-order-email-prompt'},note(t('Add a customer email address to this order to send from StoreRuler.')),btn(t('Add email'),()=>editEmail(o)));
  
  function emailCustomer(o,kind,shipmentId='',button=null){
    if(!cfg.customer_email_ready){message(t('Enable the WooCommerce customer note email before sending from StoreRuler.'),true);return;}
    run(button,async()=>{
      const review=await api('order_message_preview',{id:o.id,kind,shipment_id:shipmentId});
      const preview=el('textarea',{rows:7,readonly:'readonly','aria-label':t('Message preview')},review.body);
      const prior=(o.messages||[]).some(row=>row.kind===kind);
      const reviewDialog=dialog(t('Send customer email'),[
        note(t('Recipient: %s',review.to)),
        el('label',{class:'ss-field'},t('Message preview'),preview),
        prior?note(t('A message of this type was submitted before. Check the order history before sending it again.')):null,
        el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirmed',value:1}),t('I checked the recipient and message. Send through the store email system.'))
      ].filter(Boolean),async data=>{
        if(!data.confirmed)throw Error(t('Review the recipient and message before sending.'));
        const result=await api('order_message_send',{id:o.id,kind,shipment_id:shipmentId,token:review.token,expires:review.expires,request_key:data.request_key,confirmed:1});
        detail(await api('order',{id:o.id}));
        message(result.status==='submitted'?t('Email request submitted to the store email system. Inbox delivery is not verified.'):t('This email request is already recorded. Check the order history.'));
      },review.delivery_note,t('Send email'));
      reviewDialog.classList.add('ss-customer-email-dialog');
    });
  }
  
  const progressText=o=>{if(flow(o).counter)return t('Handed over at the counter');const totals=flow(o).totals;return t('%s/%s picked · %s/%s packed',totals.picked||0,totals.quantity||0,totals.packed||0,totals.quantity||0);};
  // A finished order shows no picking counters (an order completed in WooCommerce has none) and no "Review order" task (ORD-6, P3-09).
  const finished=f=>['done','closed'].includes(f.stage);
  const fulfilmentText=(o,f)=>finished(f)?(f.counter?t('Handed over at the counter'):f.delivery_confirmed?t('Delivered'):''):(f.partial_shipment?t('Partially shipped · remaining items are being prepared'):progressText(o));
  // The delivery cell: the carrier and the date of a shipment saved without a tracking number too (ORD-6, P3-09).
  function deliveryText(o,f,last){
    if(f.counter)return t('Handed over at the counter');
    if(last&&last.mode==='handover')return t('In-store handover');
    if(last)return [last.carrier_label||t('Carrier not specified'),last.tracking,last.at?date(last.at):''].filter(Boolean).join(' · ');
    return finished(f)?'':t('No delivery record yet');
  }
  function queueButton(key,title){const b=btn([el('span',{},title),badge(state.queues[key])],()=>changeFilter({queue:key,page:1}), 'ss-queue');b.dataset.queue=key;b.setAttribute('aria-pressed',String(filters.queue===key));b.setAttribute('aria-label',queueLabel(title,state.queues[key]||0));return b;}
  const queueLabel=(title,n)=>Number(n)===1?t('%s: %s order',title,n):t('%s: %s orders',title,n);
  function list(){
    document.body.classList.remove('ss-order-open');
    app.replaceChildren(el('div',{class:'ss-page-heading ss-order-page-heading'},el('div',{},el('h1',{},t('Order desk')),el('p',{},t('Find the order and complete the next task. Follow every stage in one place.'))),
      
    ));
    const tabs=el('nav',{class:'ss-pipeline','aria-label':t('Order stages')},queueButton('all',t('All')),stages.map(([key,title])=>queueButton(key,title)),queueButton('closed',t('Cancelled / returned')),(state.queues.quote||filters.queue==='quote')?queueButton('quote',t('Quotes')):null);
    const search=el('input',{id:'ss-order-search',type:'search',value:filters.search,placeholder:t('Order number, customer, phone or email…'),'aria-label':t('Search orders'),oninput:e=>changeFilter({search:e.target.value,page:1},true)});
    const channel=field('channel',t('Sales channel'),filters.channel,'text',{ '':t('All channels'),web:t('Online store'),pos:t('Point of sale'),instagram:'Instagram',whatsapp:'WhatsApp',facebook:'Facebook',phone:t('Phone'),b2b:t('Wholesale'),other:t('Other'),
      
    });
    channel.querySelector('select').addEventListener('change',e=>changeFilter({channel:e.target.value,page:1}));
    const extras=window.StoreSuitOrderViews?window.StoreSuitOrderViews.controls({el,btn,note,field,api,run,dialog,message,filters,changeFilter,total:state.total}):[];
    const find=el('input',{type:'number',min:1,placeholder:t('Record number'),'aria-label':t('Record number')});
    app.append(tabs,el('div',{class:'ss-desk-filters'},search,channel,btn(t('Refresh'),refresh),el('div',{class:'ss-desk-extra'},...extras,el('details',{class:'ss-id-lookup'},el('summary',{},t('Open by number')),el('div',{class:'ss-actions'},find,btn(t('Open order'),e=>openOrder(find.value,e.currentTarget)))))),el('nav',{class:'ss-attention-queues','aria-label':t('Other tasks needing attention')},el('span',{class:'ss-muted'},t('Also track')),cfg.warehouse?null:queueButton('payment',t('Awaiting payment')),
      
      filters.queue==='fulfil'?queueButton('fulfil',t('All fulfilment tasks')):null));
    
    // Several orders at once (0.58): address labels for those that ship, and the order steps (start, ready, ship) for open orders.
    const selected=new Set(),pickup=new Set(state.orders.filter(o=>o.delivery==='pickup').map(o=>o.id));
    // The screen's t() fills plain %s only (0.58 review M7). The steps show only to people who may fulfil orders.
    const runStep=async(operation,ids,extra={})=>{const r=await api('orders_flow_bulk',{ids,operation,confirmed:1,request_key:crypto.randomUUID(),...extra});message(t('%s of %s orders updated.',r.done.length,ids.length));if(r.skipped.length)dialog(t('Some orders were skipped'),r.skipped.map(s=>el('p',{},t('Skipped: #%s — %s',s.number,s.reason))),async()=>{},'',t('Close'));await refresh();};
    const unpaidLines=orders=>el('ul',{class:'ss-unpaid-list'},orders.map(o=>el('li',{},t('#%s · %s · %s open',o.number,paymentLabel(o),money(o.outstanding,o.currency)))));
    // Starting or readying unpaid prepaid orders asks first (ORD-3, P2-22): only the paid ones, or all of them. The server stays
    // permissive (cash on delivery and orders on account are prepared before payment).
    function unpaidChoice(operation,ids,unpaid){
      dialog(operation==='start'?t('Start preparing selected'):t('Mark selected as ready'),[
        note(tn('%s selected order is not paid yet:','%s selected orders are not paid yet:',unpaid.length)),unpaidLines(unpaid),
        field('which',t('Which orders?'),'paid','text',{paid:t('Only paid orders'),all:t('All selected orders')})
      ],async data=>{const go=data.which==='all'?ids:ids.filter(id=>!unpaid.some(o=>o.id===id));if(!go.length)throw new Error(t('None of the selected orders is paid yet.'));await runStep(operation,go);},t('Preparing creates no stock or payment movement, but an unpaid order then moves on toward shipping.'),t('Continue'));
    }
    // Shipping the selected ready orders (ORD-3, P3-07): one carrier and an optional date, no tracking number (add it later per order).
    function shipSelected(ids){
      const chosen=state.orders.filter(o=>ids.includes(o.id)),unpaid=chosen.filter(o=>o.unpaid_prepaid&&flow(o).stage==='ready');
      const carrier=field('carrier',t('Carrier'),cfg.carrier_default||'other','text',cfg.carriers||{other:t('Other carrier / courier')}),other=field('carrier_other',t('Other carrier / courier name')),expected=field('expected_delivery',t('Estimated delivery date'),'','date');
      const toggle=()=>{other.hidden=carrier.querySelector('select').value!=='other';};carrier.addEventListener('change',toggle);toggle();
      dialog(t('Ship selected orders'),[
        note(tn('%s order selected. Only orders that are ready to ship are shipped; the others are listed with the reason.','%s orders selected. Only orders that are ready to ship are shipped; the others are listed with the reason.',ids.length)),
        carrier,other,expected,
        ...(unpaid.length?[note(tn('%s of them is not paid yet:','%s of them are not paid yet:',unpaid.length)),unpaidLines(unpaid),el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'ship_unpaid',value:1}),t('Ship the unpaid orders too'))]:[])
      ],async data=>{if(data.carrier==='other'&&!data.carrier_other)throw new Error(t('Enter the carrier or courier name.'));await runStep('ship',ids,{carrier:data.carrier,carrier_other:data.carrier_other||'',expected_delivery:data.expected_delivery||'',ship_unpaid:data.ship_unpaid?1:0});},t('Use this only after the parcels were handed to the carrier. Paid orders are completed, and WooCommerce sends their customers its completed-order email. Add tracking numbers on each order when you have them.'),t('Ship selected'));
    }
    // Almira audit SAT-13: each step says how many of the selection can take it ("· 0/30") and is off when none can, as the
    // server would skip them all (OrderFlow::bulk_refusal()).
    const fits={start:o=>flow(o).stage==='new'&&o.status!=='pending'&&!flow(o).open_returns,ready:o=>flow(o).stage==='preparing'&&!flow(o).open_returns,ship:o=>flow(o).stage==='ready'&&o.delivery!=='pickup'&&!flow(o).open_returns},stepButtons=[];
    const step=(operation,label)=>{if(!cfg.fulfil)return null;const b=btn(label,()=>{const ids=[...selected];if(!ids.length){message(t('Select orders on this page.'),true);return;}
      if(operation==='ship'){shipSelected(ids);return;}
      const unpaid=state.orders.filter(o=>ids.includes(o.id)&&o.unpaid_prepaid);
      if(unpaid.length)unpaidChoice(operation,ids,unpaid);else run(b,()=>runStep(operation,ids));});stepButtons.push({operation,b,label});return b;};
    // Only the steps that fit the queue on screen (P3-07): New: start, Preparing: ready, Ready to ship: ship; all three elsewhere.
    const steps=({new:['start'],preparing:['ready'],ready:['ship'],done:[],closed:[],quote:[]})[filters.queue]||['start','ready','ship'];
    // One pick list for every selected order (0.59), in a new tab, like the address labels.
    const pickList=()=>{const ids=[...selected];if(!ids.length){message(t('Select orders on this page.'),true);return;}const url=new URL(cfg.pick_list_url,location.origin);url.searchParams.set('_wpnonce',cfg.pick_list_nonce);ids.forEach(id=>url.searchParams.append('order_ids[]',id));window.open(url.toString(),'_blank','noopener');};
    
    // The selected orders as CSV (0.60): what this page shows about them, for a spreadsheet. A cell that starts like a formula stays text.
    const exportCsv=()=>{const ids=new Set(selected);if(!ids.size){message(t('Select orders on this page.'),true);return;}
      const cell=v=>{let s=v===null||v===undefined?'':String(v);if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",;\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
      const head=[t('Order'),t('Date'),t('Channel'),t('Customer'),t('Phone'),t('Email'),t('Total'),t('Currency'),t('Remaining'),t('Payment'),t('Fulfilment status'),t('Delivery'),t('Tracking number')];
      const lines=state.orders.filter(o=>ids.has(o.id)).map(o=>[String(o.number),o.created,label(o.channel),o.name||'',o.phone||'',o.email||'',Number(o.total),o.currency,Number(o.outstanding),paymentText(o),flow(o).label,o.channel==='pos'?t('In store'):o.delivery==='pickup'?t('Store pickup'):t('Shipping / delivery'),o.shipments?.at(-1)?.tracking||''].map(cell).join(','));
      const url=URL.createObjectURL(new Blob(['﻿'+[head.map(cell).join(','),...lines].join('\r\n')],{type:'text/csv;charset=utf-8'})),a=el('a',{href:url,download:'orders-'+(cfg.today||'export')+'.csv'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);};
    // A bar shown while orders are selected (P3-07): no panel to open first, and nothing moves the list while none is.
    const selection=el('strong',{class:'ss-selection-count','aria-live':'polite'});
    const bulk=el('div',{class:'ss-selection-bar',role:'region','aria-label':t('Selected orders')},selection,
      
      btn(t('Pick list'),pickList),btn(t('Packing slips'),()=>packingSlips([...selected])),cfg.warehouse?null:btn(t('Order summaries'),()=>packingSlips([...selected],true)),cfg.warehouse?null:btn(t('Export selected (CSV)'),exportCsv),steps.includes('start')?step('start',t('Start preparing selected')):null,steps.includes('ready')?step('ready',t('Mark selected as ready')):null,steps.includes('ship')?step('ship',t('Ship selected')):null,btn(t('Clear selection'),()=>{list.querySelectorAll('tbody input[type=checkbox]').forEach(choice=>{if(choice.checked){choice.checked=false;choice.dispatchEvent(new Event('change'));}});all.checked=false;},'ss-quiet'));
    bulk.hidden=true;
    const showSelection=()=>{bulk.hidden=!selected.size;selection.textContent=tn('%s order selected','%s orders selected',selected.size);
      for(const s of stepButtons){const n=state.orders.filter(o=>selected.has(o.id)&&fits[s.operation](o)).length;s.b.textContent=s.label+' · '+n+'/'+selected.size;s.b.disabled=!n;}};
    const rows=state.orders.map(o=>{
      const f=flow(o),last=o.shipments?.at(-1);
      const choice=el('input',{type:'checkbox','aria-label':t('Select order #%s',o.number)});choice.disabled=['cancelled','failed','refunded','trash',...quoteStatuses].includes(o.status);choice.addEventListener('change',()=>{if(choice.checked)selected.add(o.id);else selected.delete(o.id);showSelection();});
      return [choice,el('div',{},btn('#'+o.number,e=>openOrder(o.id,e.currentTarget),'ss-order-open'),el('small',{class:'ss-block'},date(o.created)),el('small',{class:'ss-channel-label','data-channel':['web','pos','b2b','instagram','whatsapp','facebook','phone'].includes(o.channel)?o.channel:'other'},label(o.channel))),el('div',{},el('strong',{},o.name||t('Guest')),el('small',{class:'ss-block'},o.phone_display||o.phone||o.email||t('No contact details'))),el('div',{},el('strong',{},money(o.sale_total!=null?o.sale_total:o.total,o.currency)),o.cards?.length?el('small',{class:'ss-block'},o.cards.map(c=>c.label).join(', ')):null,o.outstanding>0&&!o.abandoned?el('small',{class:'ss-block'},t('Remaining %s',money(o.outstanding,o.currency))):null),window.StoreSuitOrderPaymentBadges?.cell(o.id)||el('div',{},el('small',{class:'ss-block'},paymentText(o))),el('div',{},el('span',{class:'ss-flow-state','data-stage':f.stage},f.label),fulfilmentText(o,f)?el('small',{class:'ss-block'},fulfilmentText(o,f)):null,f.open_returns?el('small',{class:'ss-block ss-attention'},t('%s open returns',f.open_returns)):null),el('div',{},f.counter||o.channel==='pos'?t('In store'):o.delivery==='pickup'?t('Store pickup'):t('Shipping / delivery'),deliveryText(o,f,last)?el('small',{class:'ss-block'},deliveryText(o,f,last)):null),el('div',{class:'ss-row-actions'},f.next==='view'&&finished(f)&&!f.withdrawal_requested?null:btn(f.next_label,e=>openOrder(o.id,e.currentTarget,true)),btn(t('All details'),e=>openOrder(o.id,e.currentTarget),'ss-quiet'))];
    });
    const all=el('input',{type:'checkbox','aria-label':t('Select all orders on this page')});all.addEventListener('change',()=>{list.querySelectorAll('tbody input[type=checkbox]:not(:disabled)').forEach(choice=>{choice.checked=all.checked;choice.dispatchEvent(new Event('change'));});});
    // Warehouse & shipping (OD-7): no amount and no payment column.
    const cut=cells=>cfg.warehouse?cells.filter((_,i)=>i!==3&&i!==4):cells;
    const headers=cut([all,t('Order / channel'),t('Customer'),t('Amount'),t('Payment'),t('Fulfilment status'),t('Delivery'),t('Next task')]);
    const list=el('section',{class:'ss-order-list','aria-label':t('Order list')},table(headers,rows.map(cut)));
    list.querySelectorAll('tbody tr').forEach((r,i)=>{if(!state.orders[i])return;r.dataset.order=state.orders[i].id;[...r.children].forEach((c,j)=>{const header=headers[j];c.dataset.label=typeof header==='string'?header:'';});});
    if(!rows.length){const empty=list.querySelector('.ss-empty');empty?.replaceChildren(el('strong',{},filters.search||filters.channel||filters.payment||filters.period?t('No orders match your selection.'):t('No orders are waiting at this stage.')),el('p',{},t('Choose another stage or view all orders.')),btn(t('Show all orders'),()=>changeFilter({queue:'all',search:'',channel:'',payment:'',period:'',from:'',to:'',page:1})));
      
    }
    const prev=btn(t('Previous page'),()=>changeFilter({page:state.page-1}));prev.disabled=state.page<=1;
    const next=btn(t('Next page'),()=>changeFilter({page:state.page+1}));next.disabled=state.page>=state.pages;
    list.append(el('div',{class:'ss-list-footer',role:'status'},el('span',{},tn('%s order · Page %s/%s','%s orders · Page %s/%s',state.total,state.page,state.pages||1)),prev,next));
    // The returns queue is the paid build's.
    let countHelp=t('Badges count all orders matching your filters. An order can wait for payment and preparation at the same time.');
    
    app.append(bulk,el('div',{class:'ss-desk ss-desk-wide'},list),el('details',{class:'ss-order-count-help'},el('summary',{},t('How queue counts work')),el('p',{},countHelp)));
    // The payment queue says how much it holds (ORD-6, P1-20): the index's queue totals, read without a page of orders (IDX-1).
    if(filters.queue==='payment'){
      const total=el('p',{class:'ss-queue-total',role:'status'});bulk.before(total);
      api('state',{...filters,page:1,rows:0,totals:1}).then(r=>{const x=r?.totals?.payment;if(!x||!total.isConnected)return;const due=Object.entries(x.due||{}).map(([currency,amount])=>money(amount,currency)).join(' + ');total.textContent=due?tn('%s order · %s to collect','%s orders · %s to collect',x.count,due):tn('%s order','%s orders',x.count);}).catch(()=>total.remove());
    }
    window.StoreSuitOrderPaymentBadges?.hydrate(list,state.orders);
  }
  
  const advancing=new Set();
  function advance(o,operation){
    const delivered=operation==='delivered',ready=operation==='ready';
    if(!delivered){
      if(operation==='start'&&o.unpaid_prepaid&&!o.start_confirmed){dialog(t('Start preparing'),[unpaidBox(o)],async()=>{advance({...o,start_confirmed:true},'start');},t('Preparing creates no stock or payment movement, but an unpaid order then moves on toward shipping.'),t('Start anyway'));return;}
      if(advancing.has(o.id))return;advancing.add(o.id);run(null,async()=>{try{detail(await api('order_advance',{id:o.id,operation,confirmed:1,request_key:crypto.randomUUID()}));}finally{advancing.delete(o.id);}message(ready?(o.delivery==='pickup'?t('Order is ready for in-store pickup. Any unpaid balance remains open.'):t('Order moved to Ready to ship. Any unpaid balance remains open.')):t('Order moved to Preparing. You can start picking products.'));});
      return;
    }
    dialog(delivered?t('Confirm customer delivery'):ready?t('Mark order as ready'):t('Start preparing'),[
      ...(delivered?[field('reference',t('Recipient / confirmation reference'))]:[]),
      el('label',{class:'ss-check ss-check-strong'},el('input',{type:'checkbox',name:'confirmed',value:1,required:'required'}),delivered?t('I confirm that all products reached the customer.'):ready?t('I picked and packed all products; the order is ready to ship.'):t('I am starting to prepare this order.'))
    ],async data=>{detail(await api('order_advance',{...data,id:o.id,operation}));message(delivered?(o.cod_on_delivery&&o.outstanding>0?t('Delivery confirmed. The cash on delivery counts as paid.'):t('Delivery confirmed. The payment balance is tracked separately.')):ready?t('Order moved to Ready to ship. Any unpaid balance remains open.'):t('Order moved to Preparing. You can start picking products.'));},delivered?(o.cod_on_delivery&&o.outstanding>0?t('Confirm only when the customer received the parcel and paid the carrier. The cash on delivery then counts as paid and the order is completed.'):t('Handing an order to the carrier does not mean it was delivered. This confirmation does not record payment, change inventory or notify the carrier.')):ready?t('This shortcut marks all remaining products as picked and packed. It does not create inventory or payment activity; use individual product rows when detailed control is needed.'):t('Only the work queue changes. No picking, inventory or payment activity is created.'),delivered?t('Confirm delivery'):ready?t('Mark as ready'):t('Start preparing'));
  }
  function handover(o){
    dialog(t('In-store handover'),[
      ...(o.unpaid_prepaid?[unpaidBox(o),unpaidConsent(o)]:[]),
      field('tracking',t('Recipient / reference')),
      el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirm_handover',value:1}),t('I physically handed all remaining products to the customer.'))
    ],async data=>{detail(await api('fulfil',{...data,id:o.id,stage:'handover'}));message(t('In-person handover saved.'));},t('Completes picking and packing with a physical handover record. It does not collect payment.'),t('Record handover'));
  }
  // Use existing carrier names, including labels absent from country-specific choices.
  const carrierLabel=value=>{const name=String(value||'').trim(),key=name.toLowerCase(),choices={...(window.StoreSuitOfficialShippingConfig?.carrier_names||{}),...(cfg.carriers||{})};return Object.prototype.hasOwnProperty.call(choices,key)&&typeof choices[key]==='string'?choices[key]:name;};
  async function integratedHandover(o,item=null){
    const bridge=window.StoreSuitOfficialHandover;if(!bridge)return false;
    let record;try{record=await bridge.read(o.id);}catch(error){message(error.message);return true;}
    if(!record.integrated)return false;
    if(!record.available){message(t('Check this order’s shipping record; one ready label could not be verified.'));go('shipping');return true;}
    const packed=item?[{name:item.name,qty:shippable(item)}]:o.items.map(i=>({name:i.name,qty:shippable(i)})).filter(i=>i.qty>0);
    if(!packed.length||!packed.some(i=>i.qty>0)){message(t('There are no packed products to ship. Prepare the products first.'));return true;}
    const summary=el('div',{class:'ss-ship-summary'},el('strong',{},t('Carrier details from the existing label')),el('p',{},record.provider+' · '+carrierLabel(record.carrier)),el('p',{},t('Tracking number: %s',record.tracking||t('Not received from the carrier yet'))),record.reference?el('p',{},t('Label / shipment reference: %s',record.reference)):null,el('ul',{class:'ss-ship-lines'},packed.map(i=>el('li',{},el('b',{class:'ss-qty-pill'},'×'+i.qty),el('span',{},i.name)))));
    const fields=[summary];if(item)fields.push(field('qty',t('Quantity'),packed[0].qty,'number'));if(o.unpaid_prepaid&&!o.unpaid_confirmed)fields.unshift(unpaidBox(o),unpaidConsent(o));
    // The existing Save shipment action confirms physical handover; a bought label never does.
    const key=crypto.randomUUID();
    dialog(t('Ship order'),fields,async data=>{
      const values={source:record.source,request_key:key,confirm:'yes'};if(item){values.item_id=item.id;values.qty=data.qty;}if(data.ship_unpaid||o.unpaid_confirmed)values.ship_unpaid=1;
      detail(await bridge.save(o.id,values));message(record.tracking?t('Shipment and tracking number saved.'):t('Shipment saved. You can add the tracking number to this shipment when it arrives.'));
    },t('Printing a label does not mark the order as shipped; use this screen only after physical handover. Payment is tracked separately.'),t('Save shipment'));
    return true;
  }
  async function prepareLine(o,i){
    // The same open-payment note and consent as the order's Ship and handover, for a pickup line too; the server asks for it (FUL-LONG-01).
    if(o.unpaid_prepaid&&!o.unpaid_confirmed&&shippable(i)>0){dialog(t('Prepare / hand over'),[unpaidBox(o),unpaidConsent(o)],async()=>{prepareLine({...o,unpaid_confirmed:true},i);},o.delivery==='pickup'?t('The next step of this product may be handing it to the customer.'):t('The next step of this product may be handing it to the carrier.'),t('Continue anyway'));return;}
    if(o.delivery!=='pickup'&&shippable(i)>0&&Number(i.fulfilment?.packed||0)>=Number(i.qty)-Number(i.refunded_qty||0)&&await integratedHandover(o,i))return;
    // The step window proposes the net quantities (FUL-LONG-02); the consent given above goes with its request (o.unpaid_confirmed).
    prepareItem(o,{...i,fulfilment:netLine(i)});
  }
  async function shipOrder(o){
    if(await integratedHandover(o))return;

    // What goes out, the carriers the store saved (and where to change them), a connected carrier service, a required confirmation (0.62).
    const packed=o.items.map(i=>({name:i.name,qty:shippable(i)})).filter(x=>x.qty>0);
    const bought=(o.labels||[]).filter(l=>l.state==='purchased'||l.state==='closed_paid').pop();
    let shipNote=t('Leave the tracking number empty if you do not have it yet. Use this screen only after physical handover. Payment is tracked separately.');
    
    const carrier=field('carrier',t('Carrier'),bought?'other':(cfg.carrier_default||'other'),'text',cfg.carriers||{other:t('Other carrier / courier')}),other=field('carrier_other',t('Other carrier / courier name'),bought?.carrier||''),tracking=field('tracking',t('Tracking number (optional)'),bought?.tracking||''),expected=field('expected_delivery',t('Estimated delivery date'),'','date');
    const summary=el('div',{class:'ss-ship-summary'},el('strong',{},t('Packages to hand over')),packed.length?el('ul',{class:'ss-ship-lines'},packed.map(x=>el('li',{},el('b',{class:'ss-qty-pill'},'×'+x.qty),el('span',{},x.name)))):note(t('There are no packed products to ship. Prepare the products first.')));
    const help=el('p',{class:'ss-ship-help'},cfg.manage?el('a',{href:'admin.php?page=storesuit-settings#ss-carrier-profiles'},t('Manage carriers')):null,
      
    );
    // A carrier typed once can go into the store's list, so the next shipment offers it (ORD-8, P3-08).
    const keep=cfg.manage?el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'keep_carrier',value:1,checked:'checked'}),t('Add this carrier to my list')):null;
    const toggle=()=>{const typed=carrier.querySelector('select').value==='other';other.hidden=!typed;if(keep)keep.hidden=!typed||!!bought;};carrier.addEventListener('change',toggle);toggle();
    dialog(t('Ship order'),[...(o.unpaid_prepaid?[unpaidBox(o)]:[]),summary,carrier,other,keep,tracking,expected,help,...(o.unpaid_prepaid?[unpaidConsent(o)]:[])].filter(Boolean),async data=>{if(data.carrier==='other'&&!data.carrier_other)throw Error(t('Enter the carrier or courier name.'));const {keep_carrier,...shipment}=data;detail(await api('fulfil',{...shipment,id:o.id,stage:'ship_order'}));message(data.tracking?t('Shipment and tracking number saved.'):t('Shipment saved. You can add the tracking number to this shipment when it arrives.'));if(keep_carrier&&data.carrier==='other'&&!bought)await keepCarrier(data.carrier_other);},shipNote,t('Save shipment'));
  }
  // The typed carrier joins the store's carrier names (Settings › Shipping); the shipment is saved already, so a full list only says so.
  async function keepCarrier(name){
    try{const saved=await api('carrier_profiles_read');const names=saved.names||[];if(names.some(n=>n.toLowerCase()===String(name).trim().toLowerCase()))return;const r=await api('carrier_profiles_save',{names:[...names,String(name).trim()].join('\n')});cfg.carriers=r.choices;cfg.carrier_default=r.default;}
    catch(e){message(t('The shipment was saved, but the carrier was not added to your list: %s',e.message),true);}
  }
  function go(section){const target=app.querySelector('#ss-order-'+section);target?.scrollIntoView({behavior:'instant',block:'start'});target?.focus({preventScroll:true});}
  
  function next(o){
    const f=flow(o);
    if(f.next==='returns'){go('returns');return;}
    if(f.next==='payment'||f.next==='checkout'){go('payment');return;}
    if(f.next==='start'||f.next==='ready'||f.next==='delivered'){if(cfg.fulfil)advance(o,f.next);else message(t('A team member with fulfilment permission is required for this step.'));return;}
    if(f.next==='prepare'&&f.stage==='ready'&&o.delivery!=='pickup'){if(cfg.fulfil)shipOrder(o);else message(t('A team member with fulfilment permission is required for this step.'));return;}
    if(f.next==='prepare'&&f.stage==='ready'&&o.delivery==='pickup'){if(cfg.fulfil)handover(o);else message(t('A team member with fulfilment permission is required for this step.'));return;}
    if(f.next==='prepare'){
      const item=o.items.find(i=>i.fulfilment.picked<i.qty-i.refunded_qty)||o.items.find(i=>i.fulfilment.packed<i.fulfilment.picked)||o.items.find(i=>shippable(i)>0);
      if(item&&cfg.fulfil)prepareLine(o,item);else go('items');return;
    }
    go('items');
  }
  function markPaid(o){
    dialog(t('Mark as paid'),[
      note(t('Open: %s of %s.',money(o.outstanding,o.currency),money(o.sale_total!=null?o.sale_total:o.total,o.currency))),
      el('label',{class:'ss-check ss-check-strong'},el('input',{type:'checkbox',name:'confirmed',value:1,required:'required'}),t('The full amount has arrived; I checked it in my account.'))
    ],async data=>{detail(await api('order_mark_paid',{id:o.id,confirmed:data.confirmed?1:0}));message(t('Order marked as paid.'));},t('WooCommerce records the full amount as paid and moves the order to Processing, or to Completed when everything was shipped, with its usual email to the customer. No money is charged.'),t('Mark as paid'));
  }
  function show(o){
    // On a phone the open order comes first: the list's heading, filters and queues step aside while it is open (ORD-6, P1-20).
    document.body.classList.add('ss-order-open');
    const desk=app.querySelector('.ss-desk');desk.classList.add('has-detail');desk.querySelector('.ss-order-list')?.remove();
    const f=flow(o),root=el('section',{class:'ss-order-detail ss-unified-detail','aria-label':t('Order #%s',o.number),tabindex:-1});desk.prepend(root);
    // Almira audit SAT-3: a completed, cancelled, failed or refunded order is offered no shipping label; one completed without
    // StoreRuler recording a shipment says so instead of "Picked 0 / 1".
    const labelOpen=!['done','closed'].includes(f.stage)&&!['completed','cancelled','failed','refunded','trash','checkout-draft'].includes(o.status);
    const doneOutside=f.stage==='done'&&!f.counter&&!(o.shipments||[]).length&&!Number(f.totals?.shipped||0);
    const back=()=>{U.close();};
    const position=state.orders.findIndex(x=>x.id===o.id),nextOrder=position>=0?state.orders[position+1]||state.orders.slice(0,position)[0]:state.orders[0];
    
    root.append(el('div',{class:'ss-detail-top'},el('div',{},btn(t('← Order list'),back,'ss-quiet'),el('h2',{},t('Order #%s',o.number)),el('p',{class:'ss-detail-meta'},label(o.channel)+' · '+date(o.created)+' · '+(o.flow?.label||label(o.status)))),el('div',{class:'ss-actions'},
      
      nextOrder?btn(t('Next order →'),e=>openOrder(nextOrder.id,e.currentTarget)):null,btn(t('Refresh'),e=>run(e.currentTarget,async()=>detail(await api('order',{id:o.id})))))));
    root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))back();});
    // Recording a payment by hand is the paid build's.
    let paymentStep=t('Delivery and payment are tracked separately. The open balance stays on this order until it is paid.');
    
    const checkoutText=o.abandoned?t('The customer has not finished checkout. WooCommerce has taken no payment and reduced no stock, so nothing is owed or prepared yet. If the customer paid or confirmed the order another way, mark it as paid or set it to Processing in its WooCommerce record.'):t('The order waits for the customer\'s payment. WooCommerce has reduced no stock yet, so it is not prepared. When the money has arrived, mark it as paid or set it to Processing in its WooCommerce record.');
    root.append(f.counter?el('p',{class:'ss-order-progress ss-counter-sale'},el('strong',{},t('Sold at the counter · handed over')),' ',t('Order #%s',o.number)):el('ol',{class:'ss-order-progress','aria-label':t('Order progress')},stages.map(([key,title],i)=>el('li',{'aria-current':f.stage===key?'step':undefined,'data-done':stages.findIndex(([k])=>k===f.stage)>i},el('span',{},i+1),key==='ready'&&o.delivery==='pickup'?t('Ready for pickup'):title))),el('div',{class:'ss-order-next'},el('div',{},el('strong',{},f.label),el('p',{},f.next==='checkout'?checkoutText:f.next==='start'?t('Add the order to the work queue, then pick the products.'):f.next==='ready'?t('If all products are picked and packed, mark the order ready in one step.'):f.next==='prepare'?(o.delivery==='pickup'?t('The order is ready. Record in-person handover when the customer collects it; payment stays separate.'):t('The order is ready. Hand it to the carrier; any open payment remains tracked separately.')):f.next==='delivered'?(o.cod_on_delivery?t('Handed to the carrier with cash on delivery. Confirm the delivery when the customer has received the parcel and paid; the payment then counts as received.'):t('Shipment is complete. It stays here until customer delivery is confirmed.')):f.next==='payment'?paymentStep:f.next==='returns'?t('Review the return request; check inventory and money impact before confirming.'):t('Product, payment and delivery details are below.'))),
      
      f.next==='checkout'?el('div',{class:'ss-actions'},o.can_mark_paid?btn(t('Mark as paid'),()=>markPaid(o),'primary'):null,link(t('Open WooCommerce record'),o.edit_url)):f.next!=='view'?btn(f.next_label,()=>next(o),'primary'):null));
    // A request from the storefront return form: what the customer asked, and the review that lets preparation go on
    // (StoreRuler Pro: the free build's order summary has no withdrawal and its router no order_withdrawal_review).
    
    
    // What "Shipping and delivery" lists: the shipments recorded and, in the paid build, the shipping labels bought through StoreRuler.
    let shippingCount=(o.shipments||[]).length;
    
    root.append(el('nav',{class:'ss-order-jumps','aria-label':t('Order information')},[['items',t('Products'),o.items.length],...(cfg.warehouse?[]:[['payment',t('Payment summary'),paymentRows(o).length]]),
      
      ['shipments',t('Shipping and delivery'),shippingCount],
      
    ].filter(([id,,n])=>id!=='returns'||n).map(([id,title,count])=>btn([title,tabCount(count)],()=>go(id))),btn(t('Order activity'),()=>go('activity'))));
    const main=el('div',{class:'ss-order-main'}),side=el('aside',{class:'ss-order-side','aria-label':t(cfg.warehouse?'Customer and delivery':'Customer and payment summary')});
    // A fulfilment step's state for its chip (0.62.1): nothing yet, part of it, or all of it.
    const lp=(done,of)=>of>0&&Number(done)>=of?'done':of>0&&Number(done)>0?'some':'none';
    const section=(id,title,...children)=>el('section',{class:'ss-order-section',id:'ss-order-'+id,tabindex:-1},heading(title),...children);
    const items=section('items',t('Products and fulfilment'),table([t('Product'),t('Quantity'),t('Fulfilment'),t(cfg.warehouse?'Actions':'Amount / action')],o.items.map(i=>{
      // The chips show the recorded counts as they are, above the quantity left too (FUL-LONG-02): a unit refunded after packing comes out of the package.
      const remaining=Math.max(0,i.qty-i.refunded_qty),takeOut=Math.min(i.fulfilment.packed-remaining,i.fulfilment.packed-i.fulfilment.shipped),returnEligible=!['cancelled','failed','trash','refunded','pending','checkout-draft',...quoteStatuses].includes(o.status),active=returnEligible&&!f.open_returns&&f.stage!=='done';
      
      return [el('div',{class:'ss-order-product'},productLink(i,i.image?el('img',{src:i.image,alt:'',loading:'lazy'}):el('span',{class:'ss-order-product-ph','aria-hidden':'true'}),true),el('div',{},productLink(i,el('strong',{},i.name)),i.options?.length?el('small',{class:'ss-block ss-order-options'},i.options.join(' · ')):null,el('small',{class:'ss-block'},i.sku||t('No SKU'),i.product_url&&i.view_url?[' · ',el('a',{href:i.view_url,target:'_blank',rel:'noopener'},t('View in store'))]:null))),el('div',{},Number(i.qty)===1?t('1 item'):t('%s items',i.qty),i.refunded_qty?el('small',{class:'ss-block'},t('%s returned · %s remaining',i.refunded_qty,remaining)):null),f.counter?el('div',{class:'ss-line-progress'},el('span',{},t('Handed over at the counter'))):doneOutside?el('div',{class:'ss-line-progress'},el('span',{'data-state':'done'},t('Completed outside StoreRuler'))):el('div',{class:'ss-line-progress'},el('span',{'data-state':lp(i.fulfilment.picked,remaining)},t('Picked %s / %s',i.fulfilment.picked,remaining)),el('span',{'data-state':lp(i.fulfilment.packed,remaining)},t('Packed %s / %s',i.fulfilment.packed,remaining)),el('span',{'data-state':lp(i.fulfilment.shipped,remaining)},t('Shipped %s / %s',i.fulfilment.shipped,remaining)),takeOut>0?el('small',{class:'ss-block'},t('Returned before shipping: take %s out of the package.',takeOut)):null),el('div',{},cfg.warehouse?null:el('strong',{},money(i.line_total,o.currency)),el('div',{class:'ss-actions'},cfg.fulfil&&active&&i.fulfilment.shipped<remaining?btn(t('Prepare / hand over'),()=>prepareLine(o,i)):null,
        
      ))];
    })));
    if(cfg.fulfil&&!f.counter&&!f.open_returns&&f.stage!=='done'&&!['cancelled','failed','trash','refunded','pending','checkout-draft','completed',...quoteStatuses].includes(o.status)&&o.items.some(i=>i.fulfilment.shipped<i.qty-i.refunded_qty)){
      items.append(el('details',{class:'ss-detail-more'},
        el('summary',{},t('If the customer collects in store')),
        note(t('Use this shortcut when you physically hand over the products.')),
        btn(t('Record in-person handover'),()=>handover(o))
      ));
    }
    main.append(items);
    const shipmentCards=(o.shipments||[]).map(s=>{
      const handover=s.mode==='handover',share=handover||!s.tracking?'':shipmentMessage(o,s);
      // A mistyped saved number is corrected (Denetim R3-4): the order history keeps both; an EasyPost link to the old one is removed first.
      const correctAction=!handover&&s.tracking&&s.id?btn(t('Correct tracking number'),()=>dialog(t('Correct tracking number'),[note(t('Saved number: %s',s.tracking)),field('tracking',t('Correct tracking number'))],async data=>{if(!data.tracking)throw Error(t('Enter the tracking number.'));if(data.tracking===s.tracking)throw Error(t('This number is already saved on the shipment.'));detail(await api('shipment_tracking',{...data,id:o.id,shipment_id:s.id,correct:1}));message(t('Tracking number corrected. The order history keeps the old and the new number.'));},t('Use this when the saved number was mistyped. The customer\'s tracking link follows the new number.'),t('Correct the number')),'ss-quiet'):null;
      const trackingAction=!handover&&!s.tracking&&s.id?btn(t('Add tracking number'),()=>dialog(t('Add tracking number'),[field('tracking',t('Carrier tracking number'))],async data=>{if(!data.tracking)throw Error(t('Enter the tracking number.'));detail(await api('shipment_tracking',{...data,id:o.id,shipment_id:s.id}));message(t('Tracking number added to the shipment.'));},t('Add the number you received from the carrier to this shipment. Order and payment status do not change.'),t('Save tracking number')),'primary'):null;
      
      return el('article',{class:'ss-shipment-card'},
        el('div',{class:'ss-shipment-head'},el('div',{},el('span',{class:'ss-sale-kicker'},handover?t('IN-PERSON HANDOVER'):t('SHIPMENT')),el('h3',{},handover?t('In-store handover'):(s.carrier_label||t('Carrier not specified')))),el('time',{},date(s.at))),
        el('p',{class:'ss-shipment-products'},shipmentItems(o,s)),
        el('dl',{class:'ss-shipment-facts'},el('div',{},el('dt',{},handover?t('Recipient / reference'):t('Tracking number')),el('dd',{},s.tracking||t('Not added yet'))),!handover&&s.expected_delivery?el('div',{},el('dt',{},t('Estimated delivery')),el('dd',{},date(s.expected_delivery))):null),
        
        !handover?el('div',{class:'ss-actions'},trackingAction,correctAction,
          
          s.tracking?btn(t('Copy tracking details'),()=>run(null,async()=>{await copyText(share);message(t('Tracking message for the customer copied.'));}),'primary'):null,
          !cfg.warehouse&&s.tracking&&o.email&&cfg.customer_email_ready?btn(t('Send email'),e=>emailCustomer(o,'tracking',s.id,e.currentTarget)):null,
          s.tracking&&!o.whatsapp_declined?whatsappLink(o,share):null,
          s.tracking&&s.tracking_url?el('a',{class:'ss-button',href:s.tracking_url,target:'_blank',rel:'noopener noreferrer'},t('Open carrier tracking')):null
        ):null
      );
    });
    const hasTracking=(o.shipments||[]).some(s=>s.mode!=='handover'&&s.tracking);
    main.append(section('shipments',t('Shipping and delivery'),
      
      // The marketplace ships another plugin's marketplace order through its own carrier: the carrier and tracking that plugin stored.
      shipmentCards.length?el('div',{class:'ss-shipment-grid'},shipmentCards):imported(o)?note(o.marketplace.tracking?t('%s ships this order: %s, tracking number %s.',o.marketplace.name,o.marketplace.carrier||t('Carrier not specified'),o.marketplace.tracking):t('%s ships this order; no tracking number has reached the order yet.',o.marketplace.name)):note(f.counter?t('Handed over at the counter. Nothing to ship.'):o.delivery==='pickup'?t('Prepare the products and record the hand-over when the customer collects them. No carrier or tracking number is needed.'):t('No shipment yet. After preparing products, save the carrier and tracking number in one step.')),!cfg.warehouse&&hasTracking&&!o.email?missingEmailAction(o):null,!cfg.warehouse&&hasTracking&&o.email&&!cfg.customer_email_ready?emailSetupNote():null,f.delivery_confirmed?note(t('Customer delivery confirmed: %s · %s',f.delivery_confirmed.reference,date(f.delivery_confirmed.at))):f.stage==='done'&&o.delivery!=='pickup'&&f.totals?.quantity>0&&f.totals.shipped>=f.totals.quantity?el('div',{class:'ss-actions'},note(t('Handed to the carrier. Record the customer’s receipt here when you know it; it is not a separate step.')),cfg.fulfil?btn(t('Confirm delivery'),()=>advance(o,'delivered')):null):null));
    
    const activity=section('activity',t('Order activity'),note(t('Loading order activity…')));
    main.append(activity);
    let activityTimeZone;
    const activityRow=row=>el('li',{class:'ss-order-activity-row'},el('time',{datetime:row.at},activityDate(row.at,activityTimeZone,row.local_at)),el('div',{},el('strong',{},row.title),typeof row.amount==='number'?el('span',{class:'ss-block ss-order-activity-amount'},money(row.amount,o.currency)):null,row.detail?el('span',{class:'ss-block'},row.detail):null,row.actor?el('small',{class:'ss-block'},row.actor):null));
    const loadActivity=async()=>{
      try{
        const result=await api('order_timeline',{id:o.id});
        if(!activity.isConnected)return;
        activityTimeZone=result.timezone;
        const rows=result.items||[];
        activity.replaceChildren(heading(t('Order activity')),rows.length?el('ol',{class:'ss-order-activity-list'},rows.slice(0,6).map(activityRow)):note(t('No activity recorded for this order.')),rows.length>6?el('details',{class:'ss-order-activity-more'},el('summary',{},t('Show older activity')+' · '+(rows.length-6)),el('ol',{class:'ss-order-activity-list'},rows.slice(6).map(activityRow))):'',result.truncated?note(t('Only the latest 40 activities are shown.')):'');
      }catch{
        if(activity.isConnected)activity.replaceChildren(heading(t('Order activity')),note(t('Order activity could not be loaded.')),btn(t('Retry'),loadActivity));
      }
    };
    void loadActivity();
    const originalSale=Number(o.sale_total??o.total),returnedSale=Math.max(0,Number(o.sale_refunded_total??o.refunded_total)||0);
    const kpis=[[t('Order total'),originalSale],...(returnedSale>0?[[t('Refunds'),returnedSale],[t('Net order amount'),Math.max(0,originalSale-returnedSale)]]:[]),[t('Net received'),o.collected],...(o.abandoned?[]:[[t('Remaining payment'),o.outstanding]])];
    // Almira audit SAT-5: what the total is made of, as WooCommerce's order screen lists it; only when there is more than products and it adds up.
    const b=o.breakdown||{},parts=['discount','shipping','fees','tax'].filter(k=>Math.abs(Number(b[k])||0)>=0.005),sum=(Number(b.items)||0)-(Number(b.discount)||0)+(Number(b.shipping)||0)+(Number(b.fees)||0)+(Number(b.tax)||0);
    const breakdown=parts.length&&Math.abs(sum-originalSale)<0.011?note([t('Products: %s',money(b.items,o.currency)),...parts.map(k=>k==='discount'?t('Discount: −%s',money(b.discount,o.currency)):k==='shipping'?t('Shipping: %s',money(b.shipping,o.currency)):k==='fees'?t('Fees: %s',money(b.fees,o.currency)):t('Tax: %s',money(b.tax,o.currency)))].join(' · ')):null;
    const payment=section('payment',t('Payment summary'),el('div',{class:'ss-kpis'},kpis.map(([title,amount])=>el('div',{},el('span',{},title),el('strong',{class:'ss-number'},money(amount,o.currency))))),breakdown,el('p',{},paymentText(o)),(o.cards||[]).map(c=>note(t('Paid with %s: %s',c.label,money(c.amount,o.currency)))),note(t('Payment type: %s',paymentLabel(o))),imported(o)?note(t('%s takes the payment from the customer and pays it to the store, so this order owes the store nothing here.',o.marketplace.name)):null,o.cod_on_delivery&&o.outstanding>0?note(t('Cash on delivery: the carrier collects it at the door. It counts as paid when you confirm the delivery.')):null,o.outstanding>0&&!o.abandoned&&o.status!=='pending'?note(t('An open payment does not stop preparation or shipping. The order remains in Awaiting payment until collected.')):null,o.due&&o.outstanding>0?note(t('Payment due date: %s',day(o.due))):null,o.can_mark_paid?btn(t('Mark as paid'),()=>markPaid(o),'primary ss-collect'):null);
    
    if(o.payment_url&&o.payment_mode==='link'&&o.outstanding>0){
      const share=paymentMessage(o),ready=cfg.online_payment_ready;
      payment.append(el('section',{class:'ss-payment-link-card','aria-label':t('Customer payment link')},
        el('span',{class:'ss-sale-kicker'},ready?t('PAY ONLINE'):t('PAYMENT SETUP')),
        el('h3',{},ready?t('Payment link ready'):t('Online payment needs setup')),
        ready?el('p',{},t('The customer can pay by choosing one of your active WooCommerce payment methods on this page.')):null,
        !ready?el('p',{class:'ss-error'},t('No active online payment method was found. Before sharing the link, enable one in WooCommerce payment settings.')):null,
        ready?el('label',{class:'ss-field'},t('Link to send the customer'),el('input',{value:o.payment_url,readonly:'readonly','aria-label':t('Payment link'),onclick:e=>e.currentTarget.select()})):null,
        el('div',{class:'ss-actions'},
          ready?btn(t('Copy link'),()=>run(null,async()=>{await copyText(o.payment_url);message(t('Payment link copied.'));}),'primary'):null,
          ready&&o.email&&cfg.customer_email_ready?btn(t('Send email'),e=>emailCustomer(o,'payment_link','',e.currentTarget)):null,
          ready&&!o.whatsapp_declined?whatsappLink(o,share):null,
          ready?el('a',{class:'ss-button',href:o.payment_url,target:'_blank',rel:'noopener'},t('Check payment page')):el('a',{class:'ss-button primary',href:cfg.payment_settings},t('Open WooCommerce payment settings'))
        ),
        ready&&!o.email?missingEmailAction(o):null,
        ready&&o.email&&!cfg.customer_email_ready?emailSetupNote():null,
        ready?el('details',{class:'ss-payment-message'},el('summary',{},t('Show ready message')),el('p',{},share),btn(t('Copy message'),()=>run(null,async()=>{await copyText(share);message(t('Payment message copied.'));}))):null
      ));
    }
    if(o.payment_mode==='link'&&o.outstanding>0&&!o.payment_url){payment.append(...[note(t('This order has no active online payment link.')),o.edit_url?link(t('Open WooCommerce record'),o.edit_url):null].filter(Boolean));}
    
    const messageHistory=(o.messages||[]).length?section('messages',t('Customer email requests'),note(t('Submitted to the store email system; inbox delivery is not verified.')),el('details',{class:'ss-message-history'},el('summary',{},t('View %s requests',o.messages.length)),el('ol',{},o.messages.slice().reverse().map(row=>el('li',{},el('strong',{},row.kind==='tracking'?t('Tracking details'):t('Payment link')),el('span',{},row.status==='submitted'?t('Submitted to email system'):t('Needs review')),el('small',{},date(row.at))))))):null;
    const brought=imported(o),importCard=brought?section('market-import',brought.name,el('p',{},brought.number?t('Marketplace order %s',brought.number):t('Marketplace order')),note(t('This order came from %s through another plugin. Handle cancellations and returns on the marketplace.',brought.name))):null;
    side.append(...[
      importCard,
      
      cfg.warehouse?null:payment,messageHistory,
      
      section('customer',t('Customer and delivery'),el('strong',{},o.name||t('Guest')),el('p',{},o.phone_display||o.phone||t('No phone number')),o.email?el('p',{},o.email):note(t('No order email yet')),cfg.warehouse?null:btn(o.email?t('Edit email'):t('Add email'),()=>editEmail(o)),
        cfg.warehouse||quoteStatuses.includes(o.status)?null:el('div',{class:'ss-actions ss-order-share'},btn(t('Copy order summary'),()=>run(null,async()=>{await copyText(orderMessage(o));message(t('Order summary for the customer copied.'));})),o.whatsapp_declined||imported(o)?null:whatsappLink(o,orderMessage(o))),
        // A marketplace passes on a relay address and number: the customer is reached through the marketplace (admin audit A2).
        imported(o)?null:!cfg.warehouse&&o.whatsapp_declined?note(t('This customer does not want WhatsApp messages.')):!cfg.warehouse&&!o.whatsapp&&o.phone?note(t('WhatsApp could not read this phone number, so it opens without a recipient.')):null,
        
        o.handle?note(t('Social media username: %s',o.handle)):null,el('hr'),el('strong',{},o.delivery==='pickup'?t('Store pickup'):t('Delivery address')),el('p',{},o.shipping_name||o.name),addressBlock(o),o.note?note(t('Note for the customer: %s',o.note)):null,...(o.editor?.internal_notes||[]).map(n=>note(t('Internal note: %s',n.text))),
        
      ),el('details',{class:'ss-detail-more'},el('summary',{},t('Other actions')),
        
        o.edit_url?link(t('Open WooCommerce record'),o.edit_url):null,o.exchange_parent?link(t('Source sale #%s',o.exchange_parent),'admin.php?page=storesuit-orders&order='+o.exchange_parent):null,btn(t('Print packing slip'),()=>packingSlips([o.id])),cfg.warehouse?null:btn(t('Print order summary'),()=>packingSlips([o.id],true)),o.can_cancel?btn(t('Cancel order'),()=>cancelOrder(o),'danger'):o.cancel_label==='unsettled'?note(t('To cancel this order, first check its shipping label in the shipping section.')):o.cancel_label==='bought'?note(t('To cancel this order, first cancel its shipping label in the shipping section, or close it there if it cannot be cancelled.')):null)].filter(Boolean));
    // Keep the safe direct-cancel action visible; exceptions still explain their reason under Other actions.
    if(o.can_cancel){const cancel=Array.from(side.querySelectorAll('.ss-detail-more button')).find(button=>button.textContent===t('Cancel order'));if(cancel)root.querySelector('.ss-detail-top .ss-actions')?.append(cancel);}
    if(!cfg.warehouse&&!o.can_cancel&&!o.cancel_label&&!['cancelled','failed','refunded','trash',...quoteStatuses].includes(o.status)){
      // Returns ("Request return") are the paid build's: the free note points to the WooCommerce record only.
      let paidNote=t('Direct cancellation is unavailable for this order. Review cancellation in its WooCommerce record.');
      
      // Why it is not cancelled here (Orders::cancel_block()); a completed order is refunded like a paid one.
      const why=o.cancel_reason==='closed'&&o.status==='completed'?'paid':o.cancel_reason;
      const cancelNote=({paid:paidNote,activity:paidNote,marketplace:t('Handle marketplace orders on the marketplace; StoreRuler follows their status.'),till:t('A till sale is not cancelled here. Void it or take the products back at the till.'),rights:t('Only someone who may edit WooCommerce orders can cancel this order.'),refund_rights:t('This order is paid. Only someone who may refund payments can cancel it.'),provider:t('The payment provider was asked to refund this order and the outcome is not recorded. Check the payment there, then finish in the WooCommerce record.')})[why]||(o.payment_mode?paidNote:t('This order was created outside StoreRuler. Review cancellation in its WooCommerce record.'));
      side.querySelector('.ss-detail-more')?.append(note(cancelNote));
    }
    // The customer and delivery address come first in the side column, which stays in view while the details scroll (0.62).
    const customerCard=side.querySelector('#ss-order-customer');if(customerCard)side.prepend(customerCard);
    
    root.append(el('div',{class:'ss-order-columns'},main,side));
    root.querySelectorAll('.ss-table').forEach(t=>{const headers=[...t.querySelectorAll('thead th')].map(h=>h.textContent);t.querySelectorAll('tbody tr').forEach(r=>[...r.children].forEach((c,i)=>{if(c.colSpan===1)c.dataset.label=headers[i]||'';}));});
    root.scrollIntoView({behavior:'instant',block:'start'});root.focus({preventScroll:true});
    const intent=new URLSearchParams(location.search);
    if(intent.get('step')==='next'&&Number(intent.get('order'))===Number(o.id)&&!stepIntentDone.has(o.id)){stepIntentDone.add(o.id);if(f.next!=='view')setTimeout(()=>next(o),0);}
  }
  const stepIntentDone=window.StoreSuitStepIntent||(window.StoreSuitStepIntent=new Set());
  return {list,show,next};
};
