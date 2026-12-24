/* Small accessibility and feedback fixes around the existing screens. */
(() => {
 'use strict';
 const t=window.StoreSuitT||((value)=>value);
 function ready(){
  const box=document.getElementById('ss-message');let timer;
  if(box){
   const decorate=()=>{clearTimeout(timer);const notice=box.firstElementChild;if(!notice||!notice.matches('.ss-success,.ss-error'))return;
    const close=document.createElement('button');close.type='button';close.className='ss-notice-dismiss';close.setAttribute('aria-label',t('Dismiss notice'));close.textContent='×';close.addEventListener('click',()=>{if(box.firstElementChild===notice)box.replaceChildren();});notice.append(close);
    // A success message stays until the person carries on (a click or a key) after at least six seconds: it never
    // vanishes while they look away (0.62.11; a fixed six-second timer also hid messages the gates read).
    if(notice.classList.contains('ss-success')){const shown=Date.now(),off=()=>{document.removeEventListener('pointerdown',leave,true);document.removeEventListener('keydown',leave,true);},leave=e=>{if(box.firstElementChild!==notice){off();return;}if(Date.now()-shown<6000||notice.contains(e.target))return;off();box.replaceChildren();};document.addEventListener('pointerdown',leave,true);document.addEventListener('keydown',leave,true);}
   };
   new MutationObserver(decorate).observe(box,{childList:true});decorate();
  }
  const markBands=root=>{for(const group of root.querySelectorAll('.ss-price-band')){
   const match=group.querySelector('input[name^="upto_"]')?.name.match(/\d+$/);if(!match)continue;const number=Number(match[0])+1;
   group.setAttribute('role','group');group.setAttribute('aria-label',t('Price band %s').replace('%s',String(number)));
   for(const [name,label] of [['upto_',t('Upper price')],['percent_',t('Markup percent')],['fixed_',t('Fixed amount')]]){
    const control=group.querySelector(`input[name="${name}${number-1}"]`);if(control)control.setAttribute('aria-label',t('Price band %s: %s').replace('%s',String(number)).replace('%s',label));
   }
  }};
  document.querySelectorAll('.ss-dialog').forEach(markBands);
  new MutationObserver(records=>{for(const record of records){for(const node of record.addedNodes){if(!(node instanceof Element))continue;if(node.matches('.ss-dialog'))markBands(node);else if(node.querySelector('.ss-price-band'))markBands(node);}}}).observe(document.body,{childList:true,subtree:true});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})();
