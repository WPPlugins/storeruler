window.StoreSuitProductAdd = async (U,callback,context) => {
  'use strict';
  context=context||{};
  const {cfg,el,btn,field,api,dialog,message}=U,t=window.StoreSuitT||(x=>x);
  // A product with options opens WooCommerce's own product editor in the free build (PLAN Q4).
  let variableForm='post-new.php?post_type=product';
  
  // First the kind (0.62.2): a simple product opens this form; one with options (colour, size…) opens the variation form,
  // where each option has its own price and stock. Inside a purchase or a count this form opens directly, as before.
  if(!context.count_id&&!context.kind){
    const option=(value,title,text,checked)=>el('label',{class:'ss-kind-option'},el('input',{type:'radio',name:'kind',value,required:'required',...(checked?{checked:'checked'}:{})}),el('span',{class:'ss-kind-body'},el('strong',{},title),el('small',{},text)));
    const picker=dialog(t('What kind of product?'),[el('div',{class:'ss-kind-options',role:'radiogroup','aria-label':t('Product kind')},
      option('simple',t('Simple product'),t('One price and one stock, for example a book or a mug.'),true),
      option('variable',t('Product with options'),t('Colours, sizes or other options, each with its own price and stock, for example a T-shirt in S, M and L.')))],
      async v=>{picker.close();if(v.kind==='variable'){
        if(context.purchase_id){
          const destination=el('a',{href:variableForm,target:'_blank',rel:'noopener',class:'ss-button primary'},t('Open the variation editor'));
          const next=dialog(t('Product with options'),[el('p',{class:'ss-note'},t('Your purchase draft stays open. Create the product and its options in a new tab, then return here and select the option to purchase using product search.')),destination],async()=>{},'',t('Return to purchase'));
          next.classList.add('ss-product-kind-dialog');
        }else location.href=variableForm;
        return;
      }await window.StoreSuitProductAdd(U,callback,{...context,kind:'simple'});},context.purchase_id?t('Choose how this product is stocked. The purchase draft and its existing lines stay open.'):'',t('Continue'));
    picker.classList.add('ss-product-kind-dialog');return picker;
  }
  
  // Prices and costs are typed as text with a decimal comma or point and sent as "." strings (KIT-1; persona fixes REP-5, P0): a
  // number field read "49,90" as 4990 in some browsers, on a price the storefront shows.
  const name=field('name',t('Product name')),price=field('price',t('Online selling price (0 if free)'),'','money'),sale=field('sale_price',t('Sale price (optional)'),'','money');
  name.querySelector('input').required=true;price.querySelector('input').required=true;
  const stock=field('opening_stock',t('Physical shelf stock'),0,'number');stock.querySelector('input').min=0;stock.querySelector('input').max=1000000;
  const image=el('input',{type:'hidden',name:'image_id'}),photo=el('div',{class:'ss-field ss-product-photo'},el('span',{},t('Product photo')),image);
  const thumb=el('div');photo.append(thumb,btn(t('Choose photo'),()=>{if(!window.wp?.media){message(t('Choose an image from your media library.'),true);return;}const media=wp.media({title:t('Choose photo'),library:{type:'image'},multiple:false});
    // A native modal is in the top layer. Keep the media library inside that same dialog so it stays interactive.
    const host=photo.closest('dialog');if(host&&media.modal?.options)media.modal.options.container=host;
    media.on('select',()=>{const p=media.state().get('selection').first().toJSON();image.value=p.id;thumb.replaceChildren(el('img',{src:p.sizes?.thumbnail?.url||p.url,alt:'',width:80,height:80}));publication();});media.open();}),btn(t('Remove photo'),()=>{image.value='';thumb.replaceChildren();publication();}));
  // Published at once or kept as a draft (Denetim R2-1: quick add always published). Without a photo it starts as a draft; the
  // person's own choice stays; the save button says which it will be.
  const status=el('fieldset',{class:'ss-product-status'},el('legend',{},t('When should shoppers see it?')),
    ...[['publish',t('Publish now: shoppers see it at once')],['draft',t('Save as a draft: add the photo and description first')]].map(([value,text])=>el('label',{class:'ss-check'},el('input',{type:'radio',name:'status',value}),text)));
  let chosen=false;status.addEventListener('change',()=>{chosen=true;publication();});
  
  const confirm=(key,label)=>el('label',{class:'ss-check-strong'},el('input',{type:'checkbox',name:key,value:'1'}),t(label));
  // Receiving goods, the purchase action and supplier payments are the paid build's: the free form only creates the product.
  let openingLabel='I physically checked the shelf stock.',savedText=t('Product saved.'),footer=t('This creates a published product with the shelf stock you entered.'),saveLabel=t('Save product');
  let draftFooter=t('This creates a draft with the shelf stock you entered. Shoppers do not see it until you publish it.'),draftLabel=t('Save as draft');
  
  const opening=confirm('confirm_opening',openingLabel);
  
  // Without a purchase or a count (always so in the free build) the shelf stock and its confirmation are the stock fields.
  function toggle(){let action='none';const contextual=!!context.purchase_id||!!context.count_id;
    
    stock.hidden=contextual||action==='receive';stock.querySelector('input').disabled=stock.hidden;
    let billed=false;
    
    opening.hidden=stock.hidden||Number(stock.querySelector('input').value)===0||billed;opening.querySelector('input').disabled=opening.hidden;opening.querySelector('input').required=!opening.hidden;
    
  }
  
  stock.addEventListener('input',toggle);
  const variant=el('a',{class:'ss-card ss-product-variant',href:variableForm},el('strong',{},t('Color and size options')),el('p',{},t('Use the variation product form for separate prices and stock per option.')));
  const group=(title,...fields)=>el('fieldset',{class:'ss-product-section'},el('legend',{},title),el('div',{class:'ss-product-section-fields'},...fields));
  const identity=group(t('Product details'),name,photo,field('sku',t('SKU (optional)')),field('barcode',t('Barcode (optional)'))
    
    ,status
  );
  const prices=group(t('Selling prices'),price,sale
    
  );
  const inventory=group(context.purchase_id?t('Order quantity'):t('Inventory action'),stock,opening
    
  );
  const d=dialog(context.purchase_id?t('Add a new product to this purchase'):context.count_id?t('Add a new product to this count'):t('New product'),[el('div',{class:'ss-product-column'},identity,inventory),el('div',{class:'ss-product-column'},prices
    
    ),...(context.kind==='simple'?[]:[variant]),...(window.StoreSuitProductExtrasAddHint&&!context.purchase_id&&!context.count_id?[el('p',{class:'ss-note ss-product-add-next'},window.StoreSuitProductExtrasAddHint)]:[])] /* The Storefront page tab's hint (product-extras.js): video, unit price, pre-order after saving. */,async v=>{
    const {kind,...rest}=context;
    const p=await api('product_create',{...v,...rest,stock_action:v.stock_action||'none',opening_stock:v.opening_stock||0,supplier_id:context.supplier_id||v.supplier_id});
    await callback(p);message(p.entry_bill?t('Product saved and written on purchase invoice %s.',p.entry_bill.reference||'#'+p.entry_bill.id):v.status==='draft'?t('Draft saved. Publish it from the product window when it is ready.'):savedText);
  },footer,saveLabel);
  // Inside a purchase or a count the product is published as before unless the person chooses a draft.
  function publication(){
    const radios=[...status.querySelectorAll('input')],pick=chosen?(radios.find(r=>r.checked)?.value||'publish'):(image.value||context.purchase_id||context.count_id?'publish':'draft');
    radios.forEach(r=>{r.checked=r.value===pick;});
    const submitButton=d.querySelector('.ss-actions button[type=submit]'),warning=[...(d.querySelector('form')?.children||[])].find(c=>c.classList.contains('ss-note'));
    if(submitButton)submitButton.textContent=pick==='draft'?draftLabel:saveLabel;if(warning)warning.textContent=pick==='draft'?draftFooter:footer;
  }
  d.classList.add('ss-product-add');if(context.purchase_id)d.classList.add('ss-product-add-purchase');toggle();publication();return d;
};


