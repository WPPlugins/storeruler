/* Guided workspaces over the original stock, purchase and product records. */
window.StoreSuitWorkflows = U => {
  'use strict';
  const {app,cfg,el,btn,link,note,panel,heading,field,table,api,run,formSubmit,submit,dialog,money,date,message,replaceContent} = U;
  const when=U.when||(value=>value);
  const stamp=U.stamp||when;
  // StoreRuler Plus's stock and purchasing bring purchase costs, stock on order and ordering a new product from a supplier;
  // 'off' when the store never had the plan (Plans::flags()). The free build and older configs send no plan: shown as before.
  const planShows=f=>(cfg.plan?.[f]??'on')!=='off',costs=!!cfg.finance&&planShows('stock');
  const t=window.StoreSuitT;
  const tn=U.tn||window.StoreSuitTN||((one,other,count,...values)=>t(Number(count)===1?one:other,count,...values));
  const locale=(window.StoreSuitI18n?.locale||'en_US').replace('_','-'); // Dates and numbers in the merchant's StoreRuler language.
  
  const merchant=window.StoreSuitMerchant(U);
  const status = s => ({draft:t('Draft'),ordered:t('Awaiting delivery'),partial:t('Partially received'),received:t('Completed'),cancelled:t('Cancelled'),open:t('Counting'),review:t('Review / approval'),completed:t('Completed'),restock:t('Stock receipt'),additive:t('Add on top'),full:t('Full count'),partial_count:t('Partial count')})[s]||s;
  const actions = (...nodes) => el('div',{class:'ss-actions'},...nodes);
  const steps = (names,current) => el('ol',{class:'ss-steps','aria-label':t('Process steps')},names.map((name,i)=>el('li',{'aria-current':i===current?'step':undefined,'data-done':i<current},el('span',{},i+1),name)));
  function advanced(key){const g=(window.StoreSuitNavigation||[]).find(x=>x.key===key),names={tool:t('Advanced actions'),report:t('Reports and history'),exception:t('Exceptions and legacy records'),settings:t('Settings and help')},groups=[];Object.entries(names).forEach(([kind,title])=>{const rows=(g?.children||[]).filter(x=>(x.kind||'tool')===kind);if(rows.length)groups.push(el('section',{class:'ss-tool-group'},el('h3',{},title),el('div',{class:'ss-module-links'},rows.map(x=>el('a',{href:x.url},x.name+' →')))));});
    
    return el('details',{class:'ss-advanced'},el('summary',{},el('h2',{},t('Other tools for this task'))),note(t('Special actions, reports and settings that are not needed every day are kept here. They all use the same product, inventory and order records.')),el('div',{class:'ss-tool-groups'},...groups));}
  function pager(page,pages,change){const prev=btn(t('Previous'),()=>change(page-1)),next=btn(t('Next'),()=>change(page+1));prev.disabled=page<=1;next.disabled=page>=pages;return el('div',{class:'ss-list-footer'},prev,el('span',{},t('Page %s / %s',page,pages)),next);}
  function busy(fn){return e=>run(e?.currentTarget||null,fn);}
  function check(name,text){return el('label',{class:'ss-check'},el('input',{type:'checkbox',name,value:'1'}),text);}
  
  async function quickProduct(callback,context={}){
    if(window.StoreSuitProductAdd){return window.StoreSuitProductAdd(U,callback,context);}
    
  }
  function products(){
    // A product with options opens WooCommerce's own product editor in the free build (PLAN Q4).
    let variableForm='post-new.php?post_type=product';
    // The purchase cost, the till's POS price and bulk editing are the paid build's: the free texts leave them out.
    let intro=t('Prices and inventory — in one list.'),priceGuide=t('The online price is the regular selling price; a sale price applies while it is lower. Prices follow the saved tax settings. Save changes only that product; for a product with options, Review prices changes every option after you confirm.'),toolsTitle=t('Saved views');
    
    const productMore=el('details',{class:'ss-product-more'},el('summary',{},t('More product tools')),el('div',{class:'ss-product-more-links'},link(t('Add product with color / size'),variableForm)));
    app.append(el('div',{class:'ss-page-heading ss-product-page-heading'},el('div',{},el('h1',{},t('Products')),el('p',{},intro)),actions(btn(t('Quick add product'),busy(()=>quickProduct(async p=>{await draw();await show(p.id);})),'primary'),productMore)),el('details',{class:'ss-product-price-help'},el('summary',{},t('Price and saving guide')),note(priceGuide)));
    const filters=window.StoreSuitProductFilters(U),listing=el('div',{class:'ss-products-list'}),search=field('search',t('Product name, SKU or barcode'),filters.initial.get('search')||''),visibility=field('visibility',t('Publication status'),'publish','text',{publish:t('Active (published)'),unpublished:t('Inactive (all unpublished)'),draft:t('Draft'),pending:t('Pending review'),private:t('Private'),future:t('Scheduled'),all:t('All statuses')}),find=el('form',{class:'ss-inline-search ss-product-filter-form'}),selected=new Map(),healthBar=el('div',{class:'ss-actions ss-product-health'}),listTools=el('details',{class:'ss-product-list-tools'},el('summary',{},toolsTitle),el('div',{class:'ss-actions ss-product-list-tools-body'}));let page=Math.max(1,parseInt(filters.initial.get('product_page')||'1',10)||1),listTicket=0,health=(k=>['all','out_of_stock','low_stock','missing_price',
      
      'missing_sku','missing_image','missing_category','missing_barcode','tr_price'].includes(k)?k:'all')(filters.initial.get('health'));
    const initialVisibility=filters.initial.get('visibility');visibility.querySelector('select').value=['publish','unpublished','draft','pending','private','future','all'].includes(initialVisibility)?initialVisibility:initialVisibility==='inactive'?'unpublished':'publish';
    function resetFilters(){filters.reset();search.querySelector('input').value='';visibility.querySelector('select').value='publish';health='all';page=1;run(null,draw);}
    // Saved views live on the server (personal, or shared by a team manager), not only in this browser.
    const productViews=window.StoreSuitSavedViews({el,btn,field,note,dialog,api,run,message},'products',{current:()=>({search:search.querySelector('input').value.trim().slice(0,80),health,visibility:visibility.querySelector('select').value}),apply:v=>{filters.reset();search.querySelector('input').value=v.search||'';health=v.health||'all';visibility.querySelector('select').value=['publish','draft','pending','private','future','all'].includes(v.visibility)?v.visibility:'publish';page=1;run(null,draw);},legacy:'storesuit_product_views',convert:o=>({search:String(o.search||'').slice(0,80),health:o.health||'all',visibility:'publish'}),label:t('Saved view'),saveLabel:t('Save this filter'),saveTitle:t('Save product view'),hint:t('Saved views store search, health and publication status. Detailed filters are kept in the page address.')});
    const savedSelect=productViews.select,saveView=productViews.save,deleteView=productViews.remove;
    
    async function draw(){const ticket=++listTicket,state={page,search:search.querySelector('input').value,health,visibility:visibility.querySelector('select').value,...filters.read()},r=await api('product_list',state);if(ticket!==listTicket)return;page=r.page;selected.clear();filters.options(r.filter_options||{});saveView.disabled=state.visibility==='unpublished'||Object.values(r.filters||{}).some(v=>v!==''&&v!==0);saveView.title=saveView.disabled?t('Detailed filters are kept in the page address. Copy the address to reopen this selection.'):'';
      
      const names={all:t('All'),out_of_stock:t('Out of stock'),...(Object.hasOwn(r.health,'low_stock')?{low_stock:t('Low stock')}:{}),missing_price:t('Missing price'),
        
        missing_sku:t('Missing SKU'),missing_image:t('No photo'),missing_category:t('No category'),missing_barcode:t('No barcode'),...(Object.hasOwn(r.health,'tr_price')?{tr_price:t('Discount rule warning')}:{})};healthBar.replaceChildren(...Object.entries(names).map(([key,title])=>{const b=btn(`${title} · ${r.health[key]??0}`,()=>{health=key;page=1;run(null,draw);});b.setAttribute('aria-pressed',String(health===key));return b;}));
      filters.update({...state,page:r.page},resetFilters,{health:names[health]||health,visibility:visibility.querySelector('select').selectedOptions[0].textContent});
      const grid=window.StoreSuitProductGrid(U,{refresh:draw,restore:id=>listing.querySelector('tr[data-product="'+id+'"] .ss-product-title')?.focus({preventScroll:true}),open:(id,origin,matches)=>show(id,origin,matches,['missing_image','missing_category'].includes(health)?'catalog':''),
        
        selected:p=>{if(selected.has(p.id))selected.set(p.id,{...selected.get(p.id),...p});},
        
      });
      listing.replaceChildren(el('div',{class:'ss-list-caption'},tn('%s product family','%s product families',r.count),el('span',{},t('Open a product to see its options.'))),...(r.visibility==='publish'&&r.unpublished_count?[note(t('%s unpublished product families are hidden. Use Visibility to review them; they are not offered to shoppers.',r.unpublished_count))]:[]),...(r.visibility&&r.visibility!=='publish'&&r.visibility!=='all'?[note(t('Unpublished products are not offered to shoppers. Check each product before publishing it.'))]:[]),grid.rows(r.rows),pager(r.page,r.pages,p=>{page=p;run(null,draw);}));
    }
    find.append(el('div',{class:'ss-catalog-filter-basic'},search,visibility,submit(t('Filter list'))),filters.panel);formSubmit(find,async()=>{page=1;await draw();});visibility.querySelector('select').addEventListener('change',()=>{page=1;run(null,draw);});
    
    listTools.querySelector('.ss-product-list-tools-body').append(savedSelect,saveView,deleteView,
      
    );app.append(healthBar,find,filters.summary,listTools,
      
      listing);
    // comeBack: the screen a product opened by its address came from (a report row, a Today card, an alert); closing the window
    // returns there with the browser's Back, so a report keeps its filter, page and scroll (owner, 28 Oct 2026). A new tab has no
    // history and goes to that address.
    const card=el('div');let ticket=0,shown=0,comeBack='';const productModal=window.StoreSuitProductModal(U,card,()=>{ticket++;shown=0;if(comeBack){const to=comeBack;comeBack='';if(history.length>1)history.back();else location.href=to;}},()=>draw(),
      
    );
    // tab: the workspace to show again after a dialog inside the window saved (for example the bundle tab after preparing bundles).
    async function show(id,origin=null,matches=[],tab=''){const request=++ticket,p=await api('product_card',{id});if(request!==ticket)return;shown=p.id;
      const body=el('div',{class:'ss-product-workspace'}),tabs=el('div',{class:'ss-tabs','aria-label':t('Product workspaces'),role:'tablist'}),buttons={};let activeTab='';
      // A variable product is shown as its family (review products-modal-v2 I2): figures come from the options, never from the parent record.
      const family=p.product_type==='variable'?p.family:null,span=(min,max,none)=>min===null||min===undefined?none:Number(min)===Number(max)?money(min):money(min)+'–\u200b'+money(max);
      
      const labelsByCheck={price:t('Selling price'),cost:t('Purchase cost'),sku:t('SKU'),category:t('Product group'),supplier:t('Supplier')};
      const missing=Object.entries(p.checks||{}).filter(([,ok])=>!ok).map(([key])=>labelsByCheck[key]);
      async function switchTo(key){if(key===activeTab)return;if(!productModal.confirmSwitch())return;activeTab=key;window.StoreSuitProductContentDispose?.(card);Object.entries(buttons).forEach(([name,b])=>{b.setAttribute('aria-pressed',String(name===key));b.setAttribute('aria-selected',String(name===key));b.tabIndex=name===key?0:-1;});const host=body,workspace=el('div',{role:'tabpanel',id:'ss-product-tabpanel-'+p.id,'aria-labelledby':buttons[key].id});host.replaceChildren(workspace);await renderWorkspace(key,workspace);}
      async function renderWorkspace(key,body){
        if(key==='options'){await productModal.matrix(p,body);return;}
        // Video, unit price, pre-order and the discount rule's warnings (product-extras.js, ProductExtras): saved like the WooCommerce product screen.
        if(key==='storefront'){await window.StoreSuitProductExtras(U,body,p,{saved:()=>show(p.id,null,[],'storefront'),parent:()=>p.parent_name&&productModal.confirmSwitch()?show(p.catalog_id,null,[],'storefront'):Promise.resolve(),openParent:()=>p.parent_name&&productModal.confirmSwitch()?show(p.catalog_id,null,[],'storefront'):Promise.resolve(),openProduct:id=>productModal.confirmSwitch()?show(id,null,[],'storefront'):Promise.resolve(),go:async(tab,name)=>{await switchTo(buttons[tab]?tab:'overview');const input=name?card.querySelector('.ss-product-workspace [name="'+name+'"]'):null;input?.focus({preventScroll:true});}});return;}
        if(key==='overview'){
          const f=el('form');
          // Prices are typed as text with a decimal comma or point (KIT-1): a number field read "49,90" as 4990 in some browsers.
          const priceFields=p.product_type==='variable'?[note(t('Edit option prices in the option matrix.'))]:[field('regular_price',t('Online selling price'),p.regular_price,'money'),field('sale_price',t('Online sale price'),p.sale_price,'money'),
            
          ];
          // The cost is a moving average with up to 6 decimals: it is shown to the price's decimals (483,33, not 483,333333),
          // the exact value stays in data-raw-cost, and it is sent only when it was changed, so saving a name or a price never
          // rounds the stored average (persona fixes REP-5).
          let shownCost=null;
          
          f.append(el('div',{class:'ss-product-section'},heading(t('Basic details')),el('div',{class:'ss-form-grid'},field('name',t('Product name'),p.name),field('sku',t('SKU'),p.sku),(()=>{const box=field('barcode',t('Barcode'),p.barcode);box.querySelector('input').placeholder=t('No barcode yet; the SKU is used when scanning');return box;})())),el('div',{class:'ss-product-section'},heading(t('Prices')),
            
            el('div',{class:'ss-form-grid'},...priceFields)),
            actions(submit(t('Save changes')),link(t('Open WooCommerce details'),p.edit_url)));
          formSubmit(f,async d=>{if(shownCost!==null&&Object.hasOwn(d,'cost')&&String(d.cost)===String(shownCost))delete d.cost;if(Object.hasOwn(d,'stock')){if(String(d.stock)===String(p.stock??''))delete d.stock;else d.stock_before=p.stock;}try{await api('product_save',{...d,id:p.id,version:p.version,request_key:crypto.randomUUID()});}catch(e){if(Object.hasOwn(d,'stock')){try{p.stock=(await api('product_card',{id:p.id})).stock;}catch{}}throw e;}await draw();await show(p.id);message(t('Product details updated in the shared product record.'));});body.append(f);
        }else if(key==='stock'){
          
        }else if(key==='bundle'){
          
        }else if(key==='content'){
          
          const categoryNames=p.categories.map(name=>name==='Uncategorized'?t('General / no custom group selected'):name);
          body.append(el('div',{class:'ss-product-facts'},el('p',{},t('Product groups: %s',categoryNames.join(', ')||t('Not assigned yet'))),el('p',{},t('Tags: %s',p.tags.join(', ')||t('Not assigned yet'))),...(p.parent_name?[note(t('This record is an option of “%s”. Product group, tags, image and description are managed on the parent product.',p.parent_name))]:[])),actions(
            
            link(t('Edit image, description and options'),p.edit_url),
            
          ));(window.StoreSuitProductContent||window.StoreSuitProductAi)?.(U,card,p,body); // StoreRuler Pro's content panel, or the free AI text for one product (product-ai.js).
        }else{
          
        }
      }
      for(const[key,title]of[['overview',t('Details and prices')],...(p.product_type==='variable'?[['options',t('Option matrix')]]:[]),...(window.StoreSuitProductExtras&&['simple','variable','variation'].includes(p.product_type)?[['storefront',t('Storefront page')]]:[]),
        
        ['content',t('Content')],
        
      ]){buttons[key]=btn(title,busy(()=>switchTo(key)));Object.entries({role:'tab',id:'ss-product-tab-'+p.id+'-'+key,'aria-controls':'ss-product-tabpanel-'+p.id,'aria-selected':'false',tabindex:'-1'}).forEach(([name,value])=>buttons[key].setAttribute(name,value));tabs.append(buttons[key]);}
      tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||!Object.values(buttons).includes(e.target))return;e.preventDefault();const keys=Object.keys(buttons),index=keys.findIndex(key=>buttons[key]===e.target),next=e.key==='Home'?keys[0]:e.key==='End'?keys.at(-1):keys[(index+(e.key==='ArrowRight'?1:-1)+keys.length)%keys.length];run(null,async()=>{await switchTo(next);buttons[activeTab]?.focus();});});
      const costHint=t('Used for margin and stock value; a moving average that includes the stock already on hand.');
      const kpis=family?[[t('Online price'),span(family.price_min,family.price_max,t('No price'))],
        
        [t('Inventory'),family.stock??t('Not tracked')],
        
      ]:[[t('Online price'),money(p.price)],
        
        [t('Inventory'),p.stock??t('Not tracked')],
        
      ];
      
      const state=({publish:t('Published'),draft:t('Draft'),pending:t('Pending review'),private:t('Private'),future:t('Scheduled')})[p.status]||p.status;
      const storefront=p.storefront_url?el('a',{class:'ss-button',href:p.storefront_url,target:'_blank',rel:'noopener noreferrer',title:p.storefront_private?t('Private product: only authorized signed-in users can view it.'):p.storefront_preview?t('Opens an unpublished preview in a new tab.'):t('Opens the storefront product page in a new tab.')},t('View on site')):null;
      // Active / Inactive (owner, 28 Oct 2026): active means published, inactive a draft; a variable product switches as a family.
      const onSale=p.status==='publish',publication=p.can_change_publication?btn(onSale?t('Active: on sale'):t('Inactive: closed to sale (draft)'),e=>run(e.currentTarget,async()=>{
        window.StoreSuitProductPublication(U,p,async status=>{draw();await show(p.id,origin,matches,activeTab);message(status==='publish'?t('%s is now active.',p.name):t('%s is now inactive.',p.name));});
      }),'ss-product-publication '+(onSale?'ss-product-publication-active':'ss-product-publication-inactive')):null;
      if(publication)publication.title=onSale?t('Make inactive'):t('Publish now');
      const storefrontHint=p.storefront_private?t('Private product: only authorized signed-in users can view it.'):p.storefront_preview?t('Opens an unpublished preview in a new tab.'):'';
      replaceContent(card,el('section',{class:'ss-panel ss-product-center'},el('div',{class:'ss-page-heading'},el('div',{},p.parent_name?el('span',{class:'ss-eyebrow'},t('PRODUCT OPTION')):null,el('h2',{},p.name),el('p',{},p.barcode&&p.barcode===p.sku?t('%s · %s',p.sku,state):t('%s · %s · %s',p.sku||t('No SKU'),p.barcode||t('No barcode'),state)),storefrontHint?el('p',{class:'ss-muted'},storefrontHint):null),actions(btn(t('Back to list'),()=>productModal.close()),publication,storefront,link(t('Advanced editing'),p.edit_url))),el('div',{class:'ss-product-chips'},kpis.map(([k,v,hint])=>el('span',{class:'ss-product-chip',...(hint?{tabindex:'0',title:hint,'aria-label':k+': '+v+'. '+hint}:{})},el('small',{},k),el('strong',{},v),hint?el('span',{class:'ss-cost-explanation'},hint):null))),missing.length?el('div',{class:'ss-product-alert'},el('strong',{},t('Complete these for sales readiness')),el('p',{},missing.join(' · ')),
        
      ):el('div',{class:'ss-product-ready'},el('strong',{},t('Basic product details complete')),
        
      ),tabs,body));productModal.decorate(p);productModal.open(origin,p.id,matches);await run(null,async()=>{await switchTo(buttons[tab]?tab:p.product_type==='variable'?'options':'overview');if(tab)buttons[activeTab]?.focus();});
    }
    app.append(card,advanced('products'));
    
    run(null,draw);const query=new URLSearchParams(location.search),id=query.get('id');
    if(id){try{const from=new URL(document.referrer||'');if(from.origin===location.origin&&from.pathname.startsWith(location.pathname.replace(/[^/]*$/,''))&&(from.searchParams.get('page')||'')!=='storesuit-products')comeBack=from.href;}catch{}run(null,()=>show(id,null,[],query.get('tab')||''));}if(query.get('new')==='1')run(null,()=>quickProduct(async p=>{await draw();await show(p.id);}));
  }
  
  async function reports(){
    
    // Reached from the reports home, the detailed page leads back to it (for staff without the finance permission this is the reports page itself).
    if(cfg.finance&&new URLSearchParams(location.search).get('view')==='details')app.append(el('a',{class:'ss-back-link',href:'admin.php?page=storesuit-reports'},t('← Back to reports')));
    // Payments, purchasing and the till's channels are reported by the paid build.
    let reportScope=t('Sales by channel, refunds, open balances and current inventory in one workspace; only the channels you use create data.'),reportTitle=t('Reports');
    
    app.append(el('h1',{},reportTitle),el('details',{class:'ss-report-intro'},el('summary',{},t('What these reports include')),el('p',{},reportScope)));
    
    if(!cfg.finance){app.append(note(t('Cash / payment permission is required to view financial reports.')),
      
      advanced('reports'));return;}
    const f=el('form'),body=el('div'),preset=el('div',{class:'ss-actions ss-report-presets'});const from=field('from',t('Start'),cfg.today.slice(0,7)+'-01','date'),to=field('to',t('End'),cfg.today,'date'),channel=field('channel',t('Sales / payment channel'),'','text',{'':t('All channels'),web:t('Online'),pos:'POS',instagram:'Instagram',whatsapp:'WhatsApp',facebook:'Facebook',phone:t('Phone'),b2b:'B2B',other:t('Other'),unassigned:t('No order / unmatched')});f.append(el('div',{class:'ss-form-grid'},from,to,channel),submit(t('Show report')));
    const iso=d=>d.toISOString().slice(0,10),today=new Date(cfg.today+'T12:00:00');function rangeStart(days){const start=new Date(today);start.setDate(start.getDate()-(days-1));return iso(start);}function range(days){from.querySelector('input').value=rangeStart(days);to.querySelector('input').value=cfg.today;run(null,()=>show(Object.fromEntries(new FormData(f))));}
    preset.append(btn(t('Today'),()=>range(1)),btn(t('Last 7 days'),()=>range(7)),btn(t('Last 30 days'),()=>range(30)),btn(t('This month'),()=>{from.querySelector('input').value=cfg.today.slice(0,7)+'-01';to.querySelector('input').value=cfg.today;run(null,()=>show(Object.fromEntries(new FormData(f))));}));
    const reportViews=window.StoreSuitSavedViews({el,btn,field,note,dialog,api,run,message},'reports',{current:()=>Object.fromEntries(new FormData(f)),apply:v=>{for(const[k,val]of Object.entries(v))if(f.elements[k])f.elements[k].value=val;run(null,()=>show(v));},legacy:'storesuit_report_views',convert:o=>o&&typeof o.filters==='object'?o.filters:{},label:t('Saved report'),saveLabel:t('Save this report'),saveTitle:t('Save report view'),hint:t('Date and channel selection are saved; financial data does not change.')});
    const view=reportViews.select,save=reportViews.save;
    const scope=el('div',{class:'ss-report-scope',role:'status'}),filters=el('details',{class:'ss-report-filters'},el('summary',{},t('Custom date and channel')),panel(f)),saved=el('details',{class:'ss-report-saved'},el('summary',{},t('Saved report views')),actions(view,save,reportViews.remove));
    app.append(preset,scope,filters,saved,
      
      body,
      
      advanced('reports'));
    const method=(title,copy)=>el('details',{class:'ss-report-method'},el('summary',{},title),el('p',{},copy));
    const reportTable=(headers,rows)=>{const list=table(headers,rows);list.classList.add('ss-report-table');list.querySelectorAll('tbody tr').forEach(row=>[...row.children].forEach((cell,index)=>{if(rows.length)cell.dataset.label=headers[index]||'';}));return list;};
    let reportTicket=0;
    const channelName=key=>({web:t('Online store'),pos:t('Retail (POS)'),instagram:'Instagram',whatsapp:'WhatsApp',facebook:'Facebook',phone:t('Phone'),b2b:'B2B',other:t('Other'),unassigned:t('No order / unmatched')})[key]||key;
    // The dashboard over the tables (0.62): the store currency's figures and four charts, each saying what it shows.
    function reportDashboard(r,series,products){
      const C=window.StoreSuitCharts;if(!C)return null;
      const cur=cfg.currency,m=v=>money(v,cur),sum=(rows,k)=>rows.reduce((a,x)=>a+Number(x[k]||0),0);
      const sales=(r.sales||[]).filter(x=>x.currency===cur),cash=(r.cash||[]).filter(x=>x.currency===cur&&!['ss_exchange_credit','ss_store_credit'].includes(x.method_key));
      // Refunds paid back and what exchanges passed on to replacement orders apart (REP-1); after refunds stays the same.
      const net=sum(sales,'net'),gross=sum(sales,'gross'),exchanged=sum(sales,'exchanged'),refunded=Math.max(0,sum(sales,'refunded')-exchanged),orders=sum(sales,'count'),collected=sum(cash,'incoming');
      const points=((series&&series.rows)||[]).filter(x=>x.currency===cur);
      const methods={};cash.forEach(x=>{if(Number(x.incoming||0)>0)methods[x.method_label]=(methods[x.method_label]||0)+Number(x.incoming||0);});
      const day=p=>/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(p)?new Intl.DateTimeFormat(locale,{day:'numeric',month:'short'}).format(new Date(p+'T12:00:00')):p;
      const top=((products&&products.rows)||[]).filter(x=>!x.currency||x.currency===cur).sort((a,b)=>Number(b.qty||0)-Number(a.qty||0)).slice(0,8);
      const card=(cls,eyebrow,title,explain,...content)=>el('section',{class:'ss-home-card '+cls},el('header',{class:'ss-card-head'},el('div',{},el('span',{class:'ss-eyebrow'},eyebrow),el('h2',{},title))),...content,el('p',{class:'ss-card-note'},explain));
      const stat=(label,value,extra)=>el('div',{class:'ss-stat'},el('span',{class:'ss-stat-label'},label),el('strong',{class:'ss-stat-value'},value),el('div',{class:'ss-stat-meta'},extra||null));
      return el('div',{class:'ss-report-dashboard'},
        el('div',{class:'ss-home-kpis ss-report-kpis'},
          // Before and after refunds, tax and shipping included: never "gross" and "net", which German and Spanish read as with
          // and without VAT (persona fixes REP-2).
          stat(t('Sales after refunds'),m(net),[el('small',{},t('Before refunds %s',m(gross))),el('small',{class:'ss-block'},t('Tax and shipping included.'))]),
          stat(t('Order count'),new Intl.NumberFormat(locale).format(orders),el('small',{},t('Average order %s',m(orders?net/orders:0)))),
          stat(t('Refunded to date'),m(refunded),[el('small',{},gross?t('%s of sales before refunds',window.StoreSuitCharts?.percent?window.StoreSuitCharts.percent(refunded/gross*100,1,0):Math.round(refunded/gross*1000)/10+'%'):'—'),exchanged>0?el('small',{class:'ss-block'},t('Exchanges: %s',m(exchanged))):null]),
          
        ),
        el('div',{class:'ss-home-grid'},
          
          // One channel gets no 100 % ring (REP-3): a sentence instead.
          sales.filter(x=>Number(x.net||0)>0).length<=1?card('span-4',t('CHANNEL MIX'),t('Where did customers come from?'),'',el('p',{},sales.some(x=>Number(x.net||0)>0)?t('All sales in this period came from %s.',channelName(sales.find(x=>Number(x.net||0)>0).channel)):t('There are no sales in this period.'))):card('span-4',t('CHANNEL MIX'),t('Where did customers come from?'),t('Share of net sales by the channel the order came from.'),C.donut({items:sales.map(x=>({label:channelName(x.channel),value:Math.max(0,Number(x.net||0))})),format:v=>m(v),center:{value:new Intl.NumberFormat(locale).format(orders),label:t('orders')}})),
          
        ));
    }
    async function show(d){
      const ticket=++reportTicket,days=Math.max(1,Math.round((new Date(d.to+'T12:00:00')-new Date(d.from+'T12:00:00'))/864e5)+1);
      const [r,series,products]=await Promise.all([api('reports_overview',d),
        
      ]);if(ticket!==reportTicket)return;
      // Order value, refunds paid back (and, in the paid build, exchanges apart) and what is left after refunds (REP-1, REP-2).
      let salesHeaders=[t('Channel'),t('Orders'),t('Order value'),t('Refunded to date'),t('After refunds'),t('Current open balance')],salesRow=x=>[channelName(x.channel)+' / '+x.currency,x.count,money(x.gross,x.currency),money(x.refunded,x.currency),money(x.net,x.currency),money(x.due,x.currency)];
      
      const selectedChannel=channel.querySelector('select').selectedOptions[0]?.textContent||t('All channels');
      scope.textContent=t('Showing %s to %s · %s',date(d.from),date(d.to),selectedChannel);
      const activePreset=d.to===cfg.today?[cfg.today,rangeStart(7),rangeStart(30),cfg.today.slice(0,7)+'-01'].findIndex(start=>start===d.from):-1;
      [...preset.querySelectorAll('button')].forEach((button,index)=>button.setAttribute('aria-pressed',String(index===activePreset)));
      body.replaceChildren(
        reportDashboard(r,series,products),
        heading(t('Orders opened in the selected period')),
        method(t('What sales totals include'),t('Excludes pending payment, failed and cancelled orders. Amounts include tax and shipping. Refund and open balance show the current state of these orders, not only activity in the period. This is not a profit calculation.')),
        reportTable(salesHeaders,r.sales.map(x=>salesRow(x))),
        
        heading(t('Current inventory · %s',stamp(r.as_of))),
        el('div',{class:'ss-kpis'},[[t('Inventory pools'),r.stock.products],[t('Total quantity'),r.stock.units],
          
          [t('Negative inventory'),r.stock.negative]].map(([k,v])=>panel(el('span',{},k),el('strong',{class:'ss-number'},v)))),
        
      );
    }
    formSubmit(f,show);await show(Object.fromEntries(new FormData(f)));
  }
  return {products,
    
    reports:()=>run(null,reports)};
};
