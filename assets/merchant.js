/* Task-first guidance. Forms use the same authenticated APIs as the workspaces. */
window.StoreSuitMerchant = U => {
  'use strict';
  const {app,cfg,el,btn,link,note,panel,heading,field,table,api,run,message}=U,t=window.StoreSuitT||((text)=>text);
  const actions=(...children)=>el('div',{class:'ss-actions'},...children);
  const path=page=>'admin.php?page='+page;
  const check=(name,text)=>el('label',{class:'ss-check'},el('input',{type:'checkbox',name,value:'1'}),text);
  function wizard(title,pages,save,saveLabel=t('I checked it, save')){
    const origin=document.activeElement,id='ss-wizard-'+crypto.randomUUID(),d=el('dialog',{class:'ss-dialog ss-wizard','aria-labelledby':id}),f=el('form',{novalidate:'novalidate'}),progress=el('ol',{class:'ss-steps','aria-label':t('Action steps')}),body=el('div'),back=btn(t('← Previous step'),()=>move(-1)),next=el('button',{type:'submit',class:'ss-button primary'},t('Continue →'));
    const requestKey=crypto.randomUUID();let index=0,pending=false;
    const read=()=>({...Object.fromEntries(new FormData(f)),request_key:requestKey});
    const sections=pages.map(p=>{const s=el('section',{class:'ss-wizard-step'},el('h3',{tabindex:'-1'},p.title),p.content);body.append(s);return s;});
    function draw(){progress.replaceChildren(...pages.map((p,i)=>el('li',{'aria-current':i===index?'step':undefined,'data-done':i<index},el('span',{},i+1),p.title)));sections.forEach((s,i)=>s.hidden=i!==index);back.hidden=index===0;next.textContent=index===pages.length-1?saveLabel:t('Continue →');d.scrollTop=0;sections[index].querySelector('h3').focus();}
    async function move(delta){if(pending)return;pending=true;next.disabled=true;back.disabled=true;try{
      if(delta>0){for(const input of sections[index].querySelectorAll('input,select,textarea')){if(input.disabled||input.closest('[hidden]'))continue;if(!input.reportValidity())return;}if(pages[index].validate)await pages[index].validate(read());}
      const target=index+delta;if(target===pages.length){await save(read());d.close();return;}
      if(pages[target].prepare)await pages[target].prepare(read());index=target;d.querySelector('.ss-dialog-error')?.remove();draw();
    }catch(e){message(e.message,true);}finally{pending=false;next.disabled=false;back.disabled=false;}}
    f.addEventListener('submit',e=>{e.preventDefault();move(1);});
    f.append(el('h2',{id},title),progress,body,actions(back,next,btn(t('Cancel'),()=>{if(!pending)d.close();})));d.append(f);document.body.append(d);
    d.addEventListener('cancel',e=>{if(pending)e.preventDefault();});d.addEventListener('close',()=>{d.remove();if(origin?.isConnected)origin.focus();});d.showModal();draw();return d;
  }
  function help(title,text,links=[]){return el('details',{class:'ss-context-help'},el('summary',{},title),note(text),actions(...links.map(([name,page])=>link(name,path(page)))));}
  function guide(){
    app.append(el('h1',{},t('What would you like to do today?')),note(t('You do not need to know plugin or module names. Choose your job; the relevant screen guides you to the next step.')));
    if(cfg.manage){
      const setup=el('section',{class:'ss-guide-setup','aria-live':'polite'},note(t('Checking your store setup…')));app.append(setup);
      run(null,async()=>{const today=await api('today'),steps=today.setup.steps,next=steps.find(s=>!s.complete);
        setup.replaceChildren(el('div',{class:'ss-guide-setup-head'},el('div',{},el('span',{class:'ss-sale-kicker'},t('GETTING STARTED')),el('h2',{},next?t('Your next setup step'):t('Your store basics are ready')),el('p',{},t('%s of %s essentials ready · based on your actual store records',today.setup.done,today.setup.total))),next?el('a',{class:'ss-button primary',href:next.url},t('Continue: %s',next.title)):null),
          next?el('p',{class:'ss-guide-next'},next.description):note(t('You can return here whenever you need help with a sales task.')),
          el('ol',{class:'ss-guide-checklist'},...steps.map(s=>el('li',{'data-complete':s.complete?'true':'false'},el('span',{'aria-hidden':'true'},s.complete?'✓':'○'),el('div',{},el('strong',{},s.title),el('small',{},s.description)),el('a',{href:s.url},s.complete?t('Review'):t('Continue'))))));
      });
    }
    // The free build's words: returns, payments recorded by hand, suppliers, store prices, labels and the till are the paid
    // build's, which keeps its own wording below.
    const words={deliver:t('Deliver an order'),deliverText:t('Find the order first. Follow its payment and record its delivery on the same record.'),awaitingText:t('Open orders with money still due and see the remaining balance on each.'),createText:t('Enter its name, sale price, and shelf stock once.'),prepareText:t('Check its online price, stock, photo and SKU in the product list.'),sellText:t('Web store orders arrive in Sales. Payment and delivery are tracked separately.'),terms:t('Category: a group of similar products. Product option: a colour or size of the same product. Stock: quantity on hand. SKU: the code you use to find a product. Awaiting payment: an order whose money has not arrived yet.'),paid:t('No. An order records the sale. Check its payment status and remaining balance before treating it as paid.')};
    
    // The till, purchasing and stock counts are StoreRuler Plus's: a store that never had the plan is not sent there (Plans::flags()).
    const planShows=f=>(cfg.plan?.[f]??'on')!=='off';
    const jobs=[
      [t('Add a new product'),t('Product details → price → quantity on hand → review and save.'),'storesuit-products&new=1',cfg.manage],
      
      [words.deliver,words.deliverText,'storesuit-orders',true],
      [t('See customers awaiting payment'),words.awaitingText,'storesuit-orders&queue=payment',cfg.finance],
      
    ];
    app.append(el('div',{class:'ss-grid ss-job-grid'},jobs.filter(j=>j[3]).map(([name,description,page])=>el('a',{class:'ss-card',href:path(page)},el('h2',{},name),el('p',{},description),el('span',{},t('Start here →'))))));
    if(cfg.manage)app.append(heading(t('A product\'s journey through your store')),el('ol',{class:'ss-journey'},[
      [t('Create the product'),words.createText],
      
      [t('Prepare it for sale'),words.prepareText],
      [t('Sell and deliver'),words.sellText],
      
    ].map(([title,text])=>el('li',{},el('strong',{},title),el('p',{},text)))));
    app.append(help(t('Explain the terms simply'),words.terms));
    app.append(el('section',{class:'ss-guide-answers'},el('h2',{},t('Common first questions')),
      
      help(t('Does an order mean the customer has paid?'),words.paid,[[t('Open orders'),'storesuit-orders']]),
      
    ));
  }
  
  return {wizard,help,guide,
    
  };
};
