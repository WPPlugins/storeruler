/* Waiting customers: back-in-stock requests as a purchasing signal and a one-time email. */
window.StoreSuitStockAlertsAdmin = U => {
  'use strict';
  const {app,el,btn,note,panel,api,run,dialog,message} = U;
  const t = window.StoreSuitT || (value => value);
  const content = el('div',{class:'ss-stock-alerts','aria-live':'polite'});
  app.append(el('div',{class:'ss-page-heading'},el('div',{},el('h1',{},t('Waiting customers')),el('p',{},t('Shoppers who asked to be emailed when an out-of-stock product is back. Use the count to decide what to reorder.')))),content);
  const confirmBox = text => el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirmed',value:'1',required:'required'}),text);
  function toggle(on){
    dialog(on?t('Turn on back-in-stock requests'):t('Turn off back-in-stock requests'),[
      note(on?t('Out-of-stock product pages will show an email box with a consent tick. Each request gets one email when the product is in stock again; addresses are used only for that.'):t('The email box disappears from product pages. Waiting requests are kept and are not emailed while this is off.')),
      confirmBox(on?t('Show the request box on out-of-stock products.'):t('Hide the request box.')),
    ],async data=>{await api('stock_alerts_save',{...data,enabled:on?'1':'0'});await load();message(on?t('Back-in-stock requests are on.'):t('Back-in-stock requests are off.'));},'',on?t('Turn on'):t('Turn off'));
  }
  function draw(data){
    if(!data.settings.enabled&&!data.waiting){
      content.replaceChildren(panel(el('span',{class:'ss-sale-kicker'},t('OPTIONAL · WEB STORE')),el('h2',{},t('Let shoppers ask for a back-in-stock email')),
        el('p',{},t('When a product runs out, shoppers can leave their email with a clear consent tick. You see how many people wait for each product, and each person gets one email when it is back.')),btn(t('Turn on requests'),()=>toggle(true),'primary')));
      return;
    }
    const auto=el('label',{class:'ss-check'},el('input',{type:'checkbox'}),t('Email waiting shoppers automatically when a product is back in stock'));
    const box=auto.querySelector('input');box.checked=data.settings.auto_send;
    box.addEventListener('change',()=>run(null,async()=>{await api('stock_alerts_save',{enabled:data.settings.enabled?'1':'0',auto_send:box.checked?'1':'0'});await load();}));
    const rows=data.rows.map(r=>el('tr',{},
      el('td',{'data-label':t('Product')},el('a',{href:'admin.php?page=storesuit-products&id='+r.parent},r.name),r.sku?el('small',{class:'ss-block'},r.sku):null),
      el('td',{'data-label':t('Waiting')},el('strong',{},String(r.waiting))),
      el('td',{'data-label':t('Waiting since')},r.since),
      el('td',{'data-label':t('Stock')},r.in_stock?t('In stock'):t('Out of stock')),
      el('td',{'data-label':t('Next task')},r.in_stock?btn(t('Email them now'),e=>run(e.currentTarget,async()=>{await api('stock_alerts_send',{id:r.id});await load();message(t('Emails are being sent in the background.'));})):plan(r))));
    content.replaceChildren(...[
      el('div',{class:'ss-kpis'},...[[t('Waiting requests'),data.waiting],[t('Emails sent (30 days)'),data.sent]].map(([k,v])=>panel(el('span',{},k),el('strong',{class:'ss-number'},String(v))))),
      el('div',{class:'ss-actions'},data.settings.enabled?btn(t('Turn off requests'),()=>toggle(false)):btn(t('Turn on requests'),()=>toggle(true),'primary'),el('a',{class:'ss-button',href:data.email_settings},t('Edit the email'))),
      data.settings.enabled?auto:null,
      data.email_enabled?null:note(t('The back-in-stock email is switched off in WooCommerce email settings, so nothing will be sent.')),
      rows.length?el('div',{class:'ss-table-wrap ss-report-table'},el('table',{class:'ss-table'},el('thead',{},el('tr',{},...[t('Product'),t('Waiting'),t('Waiting since'),t('Stock'),t('Next task')].map(h=>el('th',{},h)))),el('tbody',{},...rows))):note(t('No one is waiting for a product right now.')),
    ].filter(Boolean));
  }
  async function load(){draw(await api('stock_alerts_read'));}
  // Out of stock: planning a purchase is the paid build's (stock workspace); the free build opens the product.
  let plan=r=>el('a',{class:'ss-button',href:'admin.php?page=storesuit-products&id='+r.id},t('Open product'));
  
  // What shoppers searched for and did not find: the other half of the demand signal.
  const searches=el('section',{class:'ss-search-signals','aria-live':'polite'});
  app.append(searches);
  async function loadSearches(){
    const r=await api('search_signals_read');
    const rows=r.terms.map(x=>el('tr',{},
      el('td',{'data-label':t('Search')},el('strong',{},x.term)),
      el('td',{'data-label':t('Times')},String(x.count)),
      el('td',{'data-label':t('Last searched')},x.last),
      el('td',{'data-label':t('Next task')},el('a',{class:'ss-button',href:x.search},t('Check products')),' ',btn(t('Dismiss'),e=>run(e.currentTarget,async()=>{await api('search_signals_dismiss',{term:x.term});await loadSearches();})))));
    searches.replaceChildren(el('h2',{},t('Searched but not found (30 days)')),el('p',{class:'ss-muted'},t('What shoppers looked for in your shop and did not find. Stock it, or add the word to a product so they find it next time.')),
      rows.length?el('div',{class:'ss-table-wrap ss-report-table'},el('table',{class:'ss-table'},el('thead',{},el('tr',{},...[t('Search'),t('Times'),t('Last searched'),t('Next task')].map(h=>el('th',{},h)))),el('tbody',{},...rows))):note(t('No unanswered searches yet. They appear here when a shopper searches the shop and finds nothing.')));
  }
  run(null,load);
  run(null,loadSearches);
};
