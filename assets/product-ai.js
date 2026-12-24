/*
 * The product window's Content tab: a description, or the main photo's alt text, written by AI for one product with the
 * store's own OpenAI key (ProductAi). The draft is reviewed and edited before it is applied, and the last one can be undone.
 * StoreRuler Pro's product content panel (product-content.js) takes its place where it is loaded.
 */
(() => {
  'use strict';
  const t=(...args)=>(window.StoreSuitT||(text=>text))(...args);
  window.StoreSuitProductAi=(U,card,product,host=card)=>{
    const {el,btn,note,field,api,run,dialog,message}=U;
    if(product.product_type==='variation'||product.parent_name)return;
    const panel=el('details',{class:'ss-panel ss-product-ai'},el('summary',{},t('Description and photo text with AI'))),body=el('div',{'aria-live':'polite'});
    panel.append(body);host.append(panel);
    let data=null;
    async function load(){
      body.replaceChildren(note(t('Loading…')));
      try{data=await api('product_ai_read',{id:product.id});if(panel.isConnected)draw();}
      catch(e){body.replaceChildren(note(e.message),btn(t('Check again'),()=>load()));}
    }
    function draw(){
      const c=data.connection,parts=[note(t('AI writes a draft from this product\'s name, texts, categories and attributes, or from its photo for the alt text. You review and edit the draft before anything changes.'))];
      if(!c.configured){
        parts.push(note(t('This uses your own OpenAI account: you pay OpenAI for what you use, and the product details go to OpenAI only when you ask for a draft.')));
        parts.push(c.can_configure?el('div',{class:'ss-actions'},btn(t('Connect your OpenAI key'),connect,'primary')):note(t('Ask an administrator to connect the store\'s OpenAI key.')));
      }else{
        const describe=btn(t('Write the description'),()=>ask('description'),'primary'),alt=btn(t('Write the photo\'s alt text'),()=>ask('alt'));
        alt.disabled=!data.image;
        const actions=el('div',{class:'ss-actions'},describe,alt);
        if(data.undo){const undo=btn(t('Undo the last AI change'),()=>run(undo,async()=>{data=await api('product_ai_undo',{id:product.id});draw();message(t('The AI change was undone.'));}));actions.append(undo);}
        parts.push(actions);
        if(!data.image)parts.push(note(t('Add a main photo to write its alt text.')));
        parts.push(note(t('Drafts left today: %s of %s.',c.usage.remaining,c.usage.limit)+(c.hint?' · '+t('Key ending in %s',c.hint):'')));
        if(c.can_configure){const remove=btn(t('Remove the OpenAI key'),()=>{if(!window.confirm(t('Remove the store\'s OpenAI key? Texts already applied stay.')))return;run(remove,async()=>{await api('product_ai_disconnect',{});await load();message(t('OpenAI key removed.'));});});parts.push(el('div',{class:'ss-actions'},btn(t('Change the daily limit'),()=>limit(c.usage.limit)),remove));}
      }
      if(data.pro_url)parts.push(el('p',{class:'ss-note'},t('Texts for your whole catalog at once, product photos and a history of every change:')+' ',el('a',{href:data.pro_url},t('AI Studio in StoreRuler Pro'))));
      body.replaceChildren(...parts);
    }
    function connect(){
      dialog(t('Connect your OpenAI key'),[note(t('Create a key at platform.openai.com → API keys. It is saved encrypted on this site and never shown again; deleting StoreRuler removes it.')),field('key',t('OpenAI API key'),'','password')],
        async d=>{await api('product_ai_connect',{key:d.key});await load();message(t('OpenAI key saved.'));},'',t('Save the key'));
    }
    function limit(current){
      dialog(t('Change the daily limit'),[note(t('The most AI drafts your team can ask for in one day. Each draft is charged to your OpenAI account.')),field('limit',t('Drafts a day (1 to 999)'),String(current),'number')],
        async d=>{await api('product_ai_limit',{limit:d.limit});await load();message(t('Daily limit saved.'));},'',t('Save the limit'));
    }
    function ask(kind){
      const alt=kind==='alt',fields=alt?[]:[field('brief',t('Anything the AI should know (optional)'),'','textarea')];
      dialog(alt?t('Write the photo\'s alt text with AI'):t('Write the description with AI'),[note(alt?t('The product\'s main photo and its name go to OpenAI.'):t('The product\'s name, texts, categories and attributes go to OpenAI.')),...fields],
        async d=>{const r=await api('product_ai_draft',{id:product.id,kind,brief:d.brief||''});data.connection.usage=r.usage;draw();setTimeout(()=>review(r),0);},'',t('Write the draft'));
    }
    function review(r){
      const rows=r.kind==='alt'
        ?[field('alt',t('Alt text'),r.draft.alt,'textarea'),...(r.draft.notes?[note(t('Note from the AI: %s',r.draft.notes))]:[])]
        :[field('description',t('Long description'),r.draft.description,'textarea'),field('short_description',t('Short description'),r.draft.short_description,'textarea')];
      dialog(t('Review the AI draft'),[note(t('Edit the text if needed. Applying replaces the current text; you can undo it afterwards.')),...rows],async d=>{
        const values=r.kind==='alt'?{alt:d.alt}:{description:d.description,short_description:d.short_description};
        data=await api('product_ai_apply',{id:product.id,revision:r.revision,values});draw();message(t('The AI text was applied to the product.'));
      },'',t('Apply to the product'));
    }
    panel.addEventListener('toggle',()=>{if(panel.open&&!data)load();});
  };
})();
