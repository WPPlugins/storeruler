/* One catalogue row per family. All prices use the existing guarded mutation routes. */
// Prices and costs are typed as text with a decimal comma or point (KIT-1; persona fixes REP-5, P0): a number field read
// "49,90" as 4990 in some browsers, on prices the storefront shows. The admin kit (window.StoreSuitMoney, admin.js) reads
// them exactly and sends "." strings. A cost (a moving average with up to 6 decimals) is shown to the price's decimals and
// counts as unchanged while the shown value is not edited, so it is never rewritten by another field's save.
/** Read-only filters stay in the URL, including a zero bound and the family page. */
window.StoreSuitProductFilters = (U) => {
  const {el,field,btn,note}=U,t=window.StoreSuitT,params=new URLSearchParams(location.search),controls={},titles={brand_id:t('Brand'),category_id:t('Category'),product_type:t('Product type'),stock_status:t('Stock status'),price_min:t('Minimum online price'),price_max:t('Maximum online price'),quantity_min:t('Minimum stock quantity'),quantity_max:t('Maximum stock quantity'),catalog_visibility:t('Catalog visibility'),on_sale:t('Sale status')};
  const choices={brand_id:{'':t('All brands')},category_id:{'':t('All categories')},product_type:{'':t('All product types'),simple:t('Simple product'),variable:t('Variable product')},stock_status:{'':t('All stock states'),instock:t('In stock'),outofstock:t('Out of stock'),onbackorder:t('On backorder')},catalog_visibility:{'':t('All catalog visibility'),visible:t('Shop and search'),catalog:t('Shop only'),search:t('Search only'),hidden:t('Hidden from shop and search')},on_sale:{'':t('All sale states'),yes:t('On sale'),no:t('Not discounted')}};
  const grid=el('div',{class:'ss-catalog-filter-grid'}),summary=el('div',{class:'ss-catalog-filter-summary',role:'status','aria-live':'polite'}),panel=el('details',{class:'ss-catalog-filters'},el('summary',{},t('Detailed filters')),grid,note(t('Filters work together. Price, stock and quantity must match the same enabled option. Stock quantity uses managed physical stock; untracked stock is excluded.')),note(t('Active means published. A published product can still be hidden from the shop and search.')));
  for(const [key,title] of Object.entries(titles)){
    const value=params.get(key)||'',options=choices[key]?{...choices[key]}:null;
    if(options&&value&&!Object.hasOwn(options,value))options[value]='#'+value;
    const wrap=field(key,title,value,'text',options),input=wrap.querySelector('input,select');controls[key]=input;
    if(!options){input.inputMode='decimal';input.placeholder='0';input.autocomplete='off';input.addEventListener('input',()=>input.setCustomValidity(''));}
    grid.append(wrap);
  }
  if(Object.values(controls).some(i=>i.value!==''))panel.open=true;
  function read(){
    const out=Object.fromEntries(Object.entries(controls).map(([k,i])=>[k,i.value.trim()]));
    for(const key of ['price_min','price_max','quantity_min','quantity_max']){const input=controls[key],value=out[key];input.setCustomValidity('');if(value!==''&&!/^\d+(?:[.,]\d+)?$/.test(value)){input.setCustomValidity(t('Enter a valid non-negative filter amount.'));input.reportValidity();throw Error(t('Enter a valid non-negative filter amount.'));}out[key]=value.replace(',','.');}
    for(const kind of ['price','quantity']){if(out[kind+'_min']!==''&&out[kind+'_max']!==''&&Number(out[kind+'_min'])>Number(out[kind+'_max'])){controls[kind+'_max'].setCustomValidity(t('The minimum filter amount cannot exceed the maximum.'));controls[kind+'_max'].reportValidity();throw Error(t('The minimum filter amount cannot exceed the maximum.'));}}
    return out;
  }
  function options(r){for(const [key,list] of [['brand_id',r.brands],['category_id',r.categories]]){const select=controls[key],value=select.value;select.replaceChildren(el('option',{value:''},choices[key]['']),...(list||[]).map(term=>el('option',{value:String(term.id)},(term.parent?'↳ ':'')+term.name)));if(value&&!Array.from(select.options).some(o=>o.value===value))select.append(el('option',{value},'#'+value));select.value=value;}controls.brand_id.closest('label')?.toggleAttribute('hidden',!r.brand_available);}
  function update(state,reset,labels={}){
    const url=new URL(location.href),parts=[];for(const [key,value] of Object.entries(state)){const urlKey=key==='page'?'product_page':key;if(value!==''&&value!==0&&!(key==='health'&&value==='all')&&!(key==='visibility'&&value==='publish')&&!(key==='page'&&Number(value)===1)){url.searchParams.set(urlKey,String(value));if(key!=='page'){const input=controls[key],label=labels[key]||(input?.tagName==='SELECT'?input.selectedOptions[0]?.textContent:String(value));parts.push(el('span',{class:'ss-catalog-filter-chip'},(titles[key]||({search:t('Search'),health:t('Health filter'),visibility:t('Publication status')})[key]||key)+': '+label));}}else url.searchParams.delete(urlKey);}
    history.replaceState(null,'',url);summary.replaceChildren(...parts,...(parts.length?[btn(t('Reset all filters'),reset)]:[el('span',{},t('No additional filters selected.'))]));
  }
  return {panel,summary,read,options,update,reset:()=>{for(const input of Object.values(controls)){input.value='';input.setCustomValidity('');}},initial:params};
};
window.StoreSuitProductAmount = (() => {
  const kit = () => window.StoreSuitMoney || null, t = text => (window.StoreSuitT ? window.StoreSuitT(text) : text);
  const places = () => { const n = Number(window.StoreSuitConfig?.price_decimals); return Number.isInteger(n) && n >= 0 && n <= 8 ? n : 2; };
  const shown = (value, round) => value === null || value === undefined || value === '' ? '' : round && Number.isFinite(Number(value)) ? Number(value).toFixed(places()) : String(value);
  const canonical = (value, round = false) => { const v = shown(value, round), M = kit(); if (!M) return v; const c = M.canonical(v); return c === null ? v : c; };
  function input(name, value, label, { round = false, placeholder = '' } = {}) {
    const M = kit();
    if (!M) { const i = document.createElement('input'); i.setAttribute('type', 'text'); i.setAttribute('inputmode', 'decimal'); i.setAttribute('name', name); i.setAttribute('data-money', '1'); i.value = shown(value, round); i.setAttribute('aria-label', label); if (placeholder) i.setAttribute('placeholder', placeholder); return i; }
    const i = M.input(name, shown(value, round)).input;
    // The grid shows no echo line under each price; a value that cannot be read is said when saving.
    i.removeAttribute('aria-describedby'); i.setAttribute('aria-label', label); if (placeholder) i.setAttribute('placeholder', placeholder);
    return i;
  }
  function set(i, value, round = false) { const M = kit(); if (M) M.set(i, shown(value, round)); else i.value = shown(value, round); }
  /** The field's amount as a "." string ('' when empty); an unreadable one throws its reason. */
  function read(i) {
    const M = kit(), r = M ? M.read(i) : (/^\s*\d*(?:\.\d+)?\s*$/.test(i.value) ? { ok: true, value: i.value.trim() } : { ok: false, error: t('Enter a valid amount.') });
    i.setCustomValidity?.(r.ok ? '' : r.error);
    if (!r.ok) throw Error(r.error);
    return r.value;
  }
  return { input, set, read, canonical, money: i => i?.hasAttribute?.('data-money') };
})();
window.StoreSuitProductNumber = input => {
  if(window.StoreSuitProductAmount.money(input)){window.StoreSuitProductAmount.read(input);return;}
  if(input.validity?.badInput||!input.checkValidity()||(input.value!==''&&(!/^\d*(?:\.\d+)?$/.test(input.value)||!Number.isFinite(Number(input.value)))))throw Error(window.StoreSuitT('Enter a valid number.'));
};
// The server stores prices rounded to the store's decimals (PHP rounding) and a SKU with its spaces collapsed: a typed value and a
// stored one are compared the way the server stores them, so a successful save is never reported as failed (review M1).
window.StoreSuitProductSame = (U,key,typed,stored) => {
  const value=String(typed??''),blank=stored===''||stored===null||stored===undefined;
  if(key==='sku')return String(stored??'')===value.trim().replace(/\s+/g,' ');
  if(value.trim()==='')return blank;
  return !blank&&Number.isFinite(Number(stored))&&Math.abs(Number(stored)-Number(value))<=0.5*10**-Number(U.cfg.price_decimals??2)+1e-9;
};
window.StoreSuitProductValueCheck = (U,values,saved) => {
  for(const[key,value]of Object.entries(values))if(!window.StoreSuitProductSame(U,key,value,saved[key]))throw Error(window.StoreSuitT('The saved value differs. Refresh and review this option.'));
};
// A refused save never moves a draft onto newer data (review B1). A draft may follow a new version of its option only while every
// field it edits still holds the value the draft started from; otherwise the window drops it and shows the current value.
window.StoreSuitDraftKept = (change,current) => !!current&&(current.version===change.product.version||Object.keys(change.values).every(key=>String(current[key]??'')===String(change.product[key]??'')));
window.StoreSuitFamilyPrice = async (U,p,values,onSaved) => {
  const {api,dialog,note,el,money}=U,t=window.StoreSuitT,payload={id:p.id,version:p.family_version||p.version,...values},preview=await api('product_family_price_preview',payload);
  return dialog(t('Review option price change'),[
    note(t('%s options will change together.',preview.count)),
    note(preview.old_min===''?t('No price'):t('Current online price range: %s–%s',money(preview.old_min),money(preview.old_max))),
    ...Object.entries(preview.values).map(([key,value])=>note(({regular_price:t('Online price'),sale_price:t('Sale price'),pos_override:t('POS price')})[key]+': '+(value===''?t('Use default / remove sale price'):money(value)))),
    el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirmed',value:1,required:true}),t('I reviewed the prices and want to change every option.'))
  ],async d=>{if(!d.confirmed)throw Error(t('Confirm the option prices.'));await onSaved(()=>api('product_family_price_save',{...payload,preview_token:preview.token,confirmed:1,request_key:d.request_key}),preview.count);},t('If another option changed after the preview, nothing will be saved.'),t('Save all option prices'));
};
/* A product's Active / Inactive change, reviewed and confirmed: the product list, the product window and the stock-sale report.
   Active means published; inactive is a draft (a variable product's whole family). done(status) runs after the save. */
window.StoreSuitProductPublication=(U,p,done)=>{
  const{dialog,note,el,api}=U,t=window.StoreSuitT,active=p.status==='publish';
  const warning=active?t('This product will become a draft and will no longer be offered to shoppers.'):p.status==='future'?t('This product is scheduled. Publishing now makes it available immediately and replaces its scheduled publication.'):p.status==='private'?t('This product is private. Publishing now makes it publicly available to shoppers.'):p.status==='pending'?t('This product is pending review. Publishing now approves it for shoppers.'):t('Publishing now makes this draft available to shoppers.');
  return dialog(active?t('Make product inactive'):t('Publish product now'),[
    note(p.name),note(warning),(p.product_type||p.kind)==='variable'?note(t('This changes the whole product family. Enabled and disabled options keep their own settings.')):null,
    el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirmed',value:'1',required:true}),active?t('I want to remove this product from sale.'):t('I reviewed this product and want to publish it now.'))
  ].filter(Boolean),async d=>{
    const saved=await api('product_publication',{id:p.id,publication_version:p.publication_version,status:active?'draft':'publish',confirmed:d.confirmed,request_key:d.request_key});
    await done(saved.status);
  },t('Active means published. A published product can still be hidden from the shop and search.'),active?t('Make inactive'):t('Publish now'));
};
window.StoreSuitProductGrid = (U,C) => {
  'use strict';
  const {cfg,el,btn,table,api,run,money,message,dialog,note}=U,t=window.StoreSuitT;
  // '100' and '100.00' are one price (review M6); an empty value only equals an empty value.
  const same=(a,b)=>String(a??'')===''||String(b??'')===''?String(a??'')===String(b??''):Number(a)===Number(b);
  const common=(rows,key)=>rows.length&&rows.every(r=>same(r[key],rows[0][key]))?String(rows[0][key]??''):null;
  const priced=(rows,key)=>rows.map(r=>r[key]).filter(v=>v!==''&&v!==null&&v!==undefined).map(Number);
  const range=(rows,key)=>{const values=priced(rows,key);if(!values.length)return t('No price');const low=Math.min(...values),high=Math.max(...values);return low===high?money(low):money(low)+'–'+money(high);};
  // Under a variable product's price (a live store, 28 Oct 2026: "Different prices ₺1.099,90–₺1.099,90" because one published
  // variation had no price): "different" only when set prices differ; a variation with no online price is said as such.
  const priceNote=(rows,key)=>{
    const values=priced(rows,key),missing=rows.length-values.length,notes=[];
    if(new Set(values).size>1||(missing&&key!=='regular_price'))notes.push(t('Different prices'));
    if(missing&&key==='regular_price')notes.push((window.StoreSuitTN||((one,other,n)=>t(n===1?one:other,n)))('%s variation has no price','%s variations have no price',missing));
    return notes.length?el('small',{},notes.join(' · ')):null;
  };
  
  function rows(products){
    // Selecting rows (labels, bulk editing), the POS price, the purchase cost and stock on order are the paid build's. The free
    // list keeps an empty first column, as the split did for the older list (the shared mobile layout puts the first cell in the corner).
    let selectHeader='',inventoryHeader=t('Inventory'),posPrice=false,costs=false,incoming=false,marketPrices=false;
    
    const headers=[selectHeader,t('Product'),t('Status'),t('Online price'),t('Sale price'),
      
      inventoryHeader,t('Actions')];
    const node=table(headers,products.map(p=>{
      const variable=p.kind==='variable',options=p.children||[],controls={},originals={},changed=new Set(),matches=options.filter(x=>x.matched).map(x=>x.id);
      const open=source=>C.open(p.id,source,matches);
      let select='';
      
      // Ctrl/Cmd/Shift-click keeps the browser's own "open in a new tab" (review M8).
      const name=el('a',{href:'admin.php?page=storesuit-products&id='+p.id,class:'ss-product-title',onclick:e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();run(e.currentTarget,()=>open(e.currentTarget));}},p.name);
      const keys=['regular_price','sale_price',
        
      ];
      for(const key of keys){const value=variable?common(options,key):String(p[key]??''),label={regular_price:t('Online price'),sale_price:t('Sale price'),pos_override:t('POS price'),cost:t('Purchase cost')}[key];controls[key]=window.StoreSuitProductAmount.input(key,value??'',p.name+' · '+label,{round:key==='cost',placeholder:value===null?range(options,key):''});originals[key]=controls[key].value;}
      let requestKey=crypto.randomUUID(),saving=false;
      const save=btn(variable?t('Review prices'):t('Save'),e=>run(e.currentTarget,async()=>{
        if(saving)return;saving=true;
        try{
          for(const i of Object.values(controls))window.StoreSuitProductNumber(i);
          const values=Object.fromEntries([...changed].map(key=>[key,window.StoreSuitProductAmount.read(controls[key])]));if(!Object.keys(values).length)return;
          if(Object.hasOwn(values,'regular_price')&&values.regular_price.trim()==='')throw Error(t('Enter the new online price. It cannot be left blank.'));
          Object.values(controls).forEach(i=>i.disabled=true);
          // The list is redrawn while the confirmation is still open: focus goes to this product's new row once it closes (review M2).
          if(variable){let done=0;const d=await window.StoreSuitFamilyPrice(U,p,values,async(commit,n)=>{await commit();await C.refresh();done=n;message(t('%s options updated.',n));});d?.addEventListener('close',()=>{if(done)C.restore(p.id);});return;}
          const saved=await api('product_save',{id:p.id,version:p.version,...values,request_key:requestKey});
          // The row takes the stored values and version first, so a value check that fails never leaves a stale row behind.
          requestKey=crypto.randomUUID();p={...p,...saved};for(const key of keys){window.StoreSuitProductAmount.set(controls[key],p[key]??'',key==='cost');originals[key]=controls[key].value;}changed.clear();C.selected(p);
          window.StoreSuitProductValueCheck(U,values,saved);message(t('%s saved.',p.name));
        }finally{saving=false;Object.values(controls).forEach(i=>i.disabled=false);setTimeout(()=>save.disabled=!changed.size,0);}
      }));save.disabled=true;
      for(const[key,i]of Object.entries(controls))i.addEventListener('input',()=>{requestKey=crypto.randomUUID();if(!i.validity.badInput&&i.value===originals[key])changed.delete(key);else changed.add(key);save.disabled=!changed.size;});
      const active=p.status==='publish',state=({draft:t('Draft'),private:t('Private'),future:t('Scheduled'),pending:t('Pending review')})[p.status]||p.status;
      const publication=btn(active?t('Active product'):t('Inactive product')+' · '+state,e=>run(e.currentTarget,async()=>{
        if(changed.size||saving)throw Error(t('Save or undo the price changes before changing publication.'));
        let saved=false;
        const review=window.StoreSuitProductPublication(U,p,async()=>{saved=true;await C.refresh();message(active?t('%s is now inactive.',p.name):t('%s is now active.',p.name));});
        review?.addEventListener('close',()=>{if(saved)C.restore(p.id);});
      }));
      publication.classList.add('ss-product-publication',active?'ss-product-publication-active':'ss-product-publication-inactive');
      publication.setAttribute('aria-label',p.name+' · '+(active?t('Active product'):t('Inactive product')+' · '+state)+' · '+(active?t('Make inactive'):t('Publish now')));
      publication.disabled=!p.can_change_publication;
      if(publication.disabled)publication.title=t('You do not have permission to change product publication.');
      const priceCell=key=>el('div',{class:'ss-price-cell'},controls[key],variable&&common(options,key)===null?priceNote(options,key):null,key==='sale_price'?window.StoreSuitProductTrFlag?.(U,p)||null:null); // The Turkish 10-day rule's warning (product-extras.js), as WooCommerce's list shows it.
      const stock=el('div',{class:'ss-stock-summary'},el('strong',{},p.stock??t('Not tracked')),variable?el('small',{},p.shared_stock?t('Shared stock'):t('In options')):null,
        
      );
      // The supplier beside a simple product's SKU is the paid build's, and suppliers come with Plus's purchasing.
      let code=p.sku||t('No code');
      
      // The product's small picture first (owner, 0.63.3); a product without one keeps the place empty.
      const thumb=p.image?el('img',{class:'ss-product-thumb',src:p.image,alt:'',loading:'lazy',width:40,height:40}):el('span',{class:'ss-product-thumb ss-product-thumb-empty','aria-hidden':'true'});
      return[select,el('div',{class:'ss-product-cell'},thumb,el('div',{class:'ss-product-name'},name,el('small',{},code),variable?el('small',{},t('%s options',p.variant_count)):null,matches.length?el('small',{class:'ss-product-match'},t('Matches: %s',options.filter(x=>x.matched).map(x=>x.name).join(' · '))):null)),publication,priceCell('regular_price'),priceCell('sale_price'),
        
        stock,el('div',{class:'ss-actions'},save,btn(t('Open Product Center'),e=>run(e.currentTarget,()=>open(e.currentTarget))),
          
        )];
    }));
    node.classList.add('ss-product-catalogue');
    // A click anywhere on a row opens the product. Keyboard and screen-reader users have the name link, so a row is no extra tab stop (review M8).
    node.querySelectorAll('tbody tr').forEach((row,index)=>{const p=products[index];if(!p)return;const matches=(p.children||[]).filter(x=>x.matched).map(x=>x.id);row.dataset.product=p.id;
      row.addEventListener('click',e=>{if(e.target.closest('a,button,input,select,textarea,label'))return;run(null,()=>C.open(p.id,row,matches));});
      [...row.children].forEach((cell,i)=>cell.dataset.label=headers[i]);
    });return node;
  }
  return{rows};
};
window.StoreSuitProductModal = (U,card,closed,refresh,labels) => {
  'use strict';
  const {el,btn,api,run,table,note,message}=U,t=window.StoreSuitT;
  let modal=null,origin=null,productId=0,matched=[],dirty=false,saving=false;
  // History is rendered by the existing workflow. Label its cells with the actual translated headers for narrow screens.
  function decorateHistory(){
    const active=card.querySelector('.ss-tabs button[aria-pressed="true"]');
    if(!active||active.textContent.trim()!==t('Activity history'))return;
    card.querySelectorAll('.ss-product-workspace table').forEach(node=>{
      const headers=[...node.querySelectorAll('thead th')].map(th=>th.textContent.trim());
      if(!headers.length)return;
      node.classList.add('ss-product-history-table');node.parentElement.classList.add('ss-product-history-wrap');
      node.querySelectorAll('tbody tr').forEach(row=>[...row.children].forEach((cell,i)=>cell.dataset.label=headers[i]||''));
    });
  }
  const historyObserver=new MutationObserver(decorateHistory);
  const restore=()=>{const link=document.querySelector('tr[data-product="'+productId+'"] .ss-product-title');if(link)link.focus({preventScroll:true});else if(origin?.isConnected)origin.focus({preventScroll:true});};
  // The option matrix keeps its own count of drafts; only an edit elsewhere in the window marks it changed (review M3).
  card.addEventListener('input',e=>{if(!e.target.closest('.ss-variant-matrix,.ss-matrix-apply,.ss-product-content,.ss-storefront-photos,.ss-storefront-linked'))dirty=true;});
  // Leaving the page (a link, reload or Back) with unsaved changes in the window asks first.
  window.addEventListener('beforeunload',e=>{if(modal?.open&&(dirty||window.StoreSuitProductContentDirty?.(card)||(window.StoreSuitProductPhotosDirty?.(card)||window.StoreSuitProductLinkedDirty?.(card)))){e.preventDefault();e.returnValue='';}});
  const question=()=>(!dirty&&!window.StoreSuitProductContentDirty?.(card)&&!(window.StoreSuitProductPhotosDirty?.(card)||window.StoreSuitProductLinkedDirty?.(card)))||window.confirm(t('Discard unsaved product changes?'));
  const blocked=()=>saving||!!card.querySelector('button[type=submit]:disabled,[data-ss-content-pending],[data-ss-photos-pending],[data-ss-linked-pending]');
  function close(){if(!blocked()&&question())modal?.close();}
  function open(source,id,matches=[]){
    productId=id;matched=matches.map(Number);
    if(source?.isConnected&&!modal?.contains(source))origin=source;
    if(!modal){
      const title=el('h2',{id:'ss-product-modal-title'},t('Product details')),alertHost=el('form',{class:'ss-product-modal-alerts','aria-live':'polite',onsubmit:e=>e.preventDefault()});
      modal=el('dialog',{class:'ss-product-modal','aria-labelledby':title.id},el('header',{class:'ss-product-modal-header'},title,btn(t('Close'),close)),alertHost,card);
      modal.addEventListener('cancel',e=>{e.preventDefault();close();});
      modal.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
      modal.addEventListener('close',()=>{if(blocked()){modal.showModal();return;}historyObserver.disconnect();window.StoreSuitProductContentDispose?.(card);dirty=false;closed();restore();modal.remove();modal=null;});
      document.body.append(modal);
    }
    // The window is named after the product it shows (review M8).
    historyObserver.observe(card,{childList:true,subtree:true});decorateHistory();
    dirty=false;if(!modal.open)modal.showModal();const heading=card.querySelector('h2');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});modal.setAttribute('aria-label',heading.textContent);modal.removeAttribute('aria-labelledby');}card.scrollTop=0;
  }
  // The photo, then the name with its code and product groups, then the actions: the groups line belongs to the name block, so
  // the name starts next to the photo instead of being pushed to the middle of the heading.
  function decorate(p){window.StoreSuitProductContentDispose?.(card);const heading=card.querySelector('.ss-page-heading');if(!heading)return;const text=heading.querySelector(':scope>div:not(.ss-actions)');if(p.image)heading.prepend(el('img',{src:p.image,alt:'',class:'ss-product-modal-image',width:72,height:72}));(text||heading).append(el('p',{class:'ss-product-modal-categories'},t('Product groups: %s',(p.categories||[]).join(', ')||t('Not assigned yet'))));}
  async function matrix(p,target){
    if(p.product_type!=='variable'||!Array.isArray(p.children))throw Error(t('The options changed. Refresh the list.'));
    let options=p.children,page=1;const pageSize=25,attributes=[...new Set(options.flatMap(product=>Object.keys(product.attributes||{})))],controls=new Map(),changes=new Map(),invalid=new Set(),status=el('p',{role:'status',class:'ss-note'}),error=el('div',{role:'alert'});
    const keys=['sku','regular_price','sale_price',
      
    ],titles={sku:t('SKU'),regular_price:t('Online price'),sale_price:t('Sale price'),pos_override:t('POS price'),cost:t('Purchase cost')};
    function sortMatches(){options.sort((a,b)=>Number(matched.includes(Number(b.id)))-Number(matched.includes(Number(a.id))));}sortMatches();
    // After a save the window reads the options again. A draft is kept only by StoreSuitDraftKept; any other draft is dropped, the
    // option shows its current value and the merchant is told, unless the option already holds exactly the drafted values.
    async function reload(){
      const fresh=await api('product_card',{id:p.id});Object.assign(p,fresh);options=p.children;sortMatches();const moved=[];
      for(const[id,change]of changes){
        const current=options.find(x=>Number(x.id)===Number(id));
        // A stock draft is kept only while the option's stock is still the one it started from (0.63.4 review).
        if(window.StoreSuitDraftKept(change,current)&&!(Object.hasOwn(change.values,'stock')&&String(current.stock??'')!==String(change.product.stock??''))){change.product=current;continue;}
        changes.delete(id);if(!current||!Object.entries(change.values).every(([key,value])=>window.StoreSuitProductSame(U,key,value,current[key])))moved.push((current||change.product).name);
      }
      if(moved.length)error.append(el('p',{class:'ss-error'},t('These options were changed in another screen. Their current values are shown; enter your change again if it is still needed: %s',moved.join(', '))));
      dirty=changes.size>0||invalid.size>0;page=Math.min(page,Math.max(1,Math.ceil(options.length/pageSize)));
    }
    const save=btn(t('Save changed options'),e=>run(e.currentTarget,async()=>{
      if(saving)return;const planned=[...changes.values()];if(!planned.length)return;if(invalid.size)throw Error(t('Enter a valid number.'));
      for(const inputs of controls.values())for(const[key,i]of Object.entries(inputs))if(key!=='sku')window.StoreSuitProductNumber(i);
      for(const change of planned)if(Object.hasOwn(change.values,'regular_price')&&change.values.regular_price.trim()==='')throw Error(t('Enter the new online price. It cannot be left blank.'));
      if(planned.length>1&&!window.confirm(t('Save the separate changes to %s options?',planned.length)))return;
      saving=true;error.replaceChildren();let saved=0,current=null;target.querySelectorAll('button,input,select').forEach(c=>c.disabled=true);
      try{
        // A saved option leaves the drafts before its value is checked: it then shows what the server stored.
        for(const change of planned){current=change;const result=await api('product_save',{id:change.product.id,version:change.product.version,...change.values,...(Object.hasOwn(change.values,'stock')?{stock_before:change.product.stock}:{}),request_key:change.key});changes.delete(change.product.id);Object.assign(change.product,result);saved++;window.StoreSuitProductValueCheck(U,change.values,result);}
        dirty=false;status.textContent=t('%s options updated.',saved);
      }catch(e){status.textContent=t('%s options saved; remaining changes were not saved.',saved);const text=(current?current.product.name+': ':'')+e.message;error.append(el('p',{class:'ss-error'},text));message(text,true);dirty=changes.size>0;}
      finally{try{await reload();await refresh();}catch(e){error.append(el('p',{class:'ss-error'},e.message));message(e.message,true);}saving=false;target.querySelectorAll('button,input,select').forEach(c=>c.disabled=false);draw();}
    }));
    function sync(product,key,i){
      const token=product.id+':'+key;try{if(key!=='sku')window.StoreSuitProductNumber(i);invalid.delete(token);}catch{invalid.add(token);status.textContent=t('Enter a valid number.');save.disabled=true;dirty=true;return;}
      const change=changes.get(product.id)||{product,values:{},key:''};change.key=crypto.randomUUID();
      // An amount compares as the stored value it reads as ("49,90" is 49.9); a cost as the value it is shown as.
      const amount=['regular_price','sale_price','pos_override','cost'].includes(key),typed=amount?window.StoreSuitProductAmount.read(i):i.value,stored=amount?window.StoreSuitProductAmount.canonical(product[key],key==='cost'):String(product[key]??'');
      if(typed===stored)delete change.values[key];else change.values[key]=typed;
      if(Object.keys(change.values).length)changes.set(product.id,change);else changes.delete(product.id);
      dirty=changes.size>0||invalid.size>0;save.disabled=!changes.size||!!invalid.size;status.textContent=t('%s changed options',changes.size);
    }
    const viewport=el('div',{class:'ss-variant-matrix'}),previous=btn(t('Previous'),()=>{if(invalid.size){message(t('Enter a valid number.'),true);return;}page--;draw();}),next=btn(t('Next'),()=>{if(invalid.size){message(t('Enter a valid number.'),true);return;}page++;draw();}),pageLabel=el('span');
    const applyKey=el('select',{'aria-label':t('Column to apply')},['regular_price','sale_price',
      
    ].map(key=>el('option',{value:key},titles[key]))),applyValue=window.StoreSuitProductAmount.input('apply_value','',t('Value for every option')),apply=btn(t('Apply to all'),e=>run(e.currentTarget,async()=>{
      if(saving)return;window.StoreSuitProductNumber(applyValue);const key=applyKey.value,value=window.StoreSuitProductAmount.read(applyValue);if(key==='regular_price'&&value.trim()==='')throw Error(t('Enter the new online price. It cannot be left blank.'));
      if(dirty&&!question())return;
      await window.StoreSuitFamilyPrice(U,p,{[key]:value},async(commit,n)=>{saving=true;try{await commit();changes.clear();invalid.clear();dirty=false;await reload();await refresh();status.textContent=t('%s options updated.',n);draw();}finally{saving=false;}});
    }));
    function draw(){
      controls.clear();const slice=options.slice((page-1)*pageSize,page*pageSize);
      viewport.replaceChildren(table([t('Options'),...attributes,...keys.map(key=>titles[key]),t('Inventory'),...(labels?[t('Actions')]:[])],slice.map(product=>{
        const inputs={};for(const key of keys){const draft=changes.get(product.id)?.values[key],value=draft??String(product[key]??''),i=key==='sku'?el('input',{type:'text',value,'aria-label':product.name+' · '+titles[key]}):window.StoreSuitProductAmount.input(key,value,product.name+' · '+titles[key],{round:key==='cost'&&draft===undefined});i.addEventListener('input',()=>sync(product,key,i));inputs[key]=i;}controls.set(product.id,inputs);
        // A search hit and a disabled option are said in words, not by colour only (review M6); an empty attribute is WooCommerce's "any".
        const hit=matched.includes(Number(product.id)),value=label=>{const v=product.attributes?.[label];return v===undefined||v===null?'—':v===''?t('Any value'):v;};
        // Stock links open in a new tab, so drafts in this window are kept (review M3).
        let stockShown=el('strong',{class:'ss-block'},product.stock??t('Not tracked'));
        
        return[el('div',{class:hit?'ss-product-match':''},el('strong',{},product.name),el('small',{class:'ss-block'},'#'+product.id),hit?el('small',{class:'ss-block'},t('Search match')):null,product.option_status==='private'?el('small',{class:'ss-block'},t('Disabled option')):null),...attributes.map(value),...keys.map(key=>inputs[key]),el('div',{},stockShown,Number(product.stock_owner)!==Number(product.id)?el('small',{class:'ss-block'},t('Shared stock')):null,
          
        ),...(labels?[btn(t('Print label'),()=>labels([product]))]:[])];
      })));
      previous.disabled=page===1;next.disabled=page*pageSize>=options.length;pageLabel.textContent=t('Page %s / %s',page,Math.max(1,Math.ceil(options.length/pageSize)));save.disabled=!changes.size||!!invalid.size;setTimeout(()=>save.disabled=saving||!changes.size||!!invalid.size,0);
    }
    target.replaceChildren(el('h3',{},t('Option matrix')),note(t('Edit only the options that differ. Prices and SKU use the existing product save checks.')),el('div',{class:'ss-matrix-apply'},applyKey,applyValue,apply),viewport,el('div',{class:'ss-list-footer'},previous,pageLabel,next),status,error,save,
      
      note(t('To swap SKUs between two options, give one of them a temporary SKU first.')),
    );draw();
  }
  return{open,close,decorate,matrix,restore,confirmSwitch:()=>{if(blocked()||!question())return false;dirty=false;return true;}};
};
