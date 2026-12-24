/* StoreSuit owner build. All mutation prices and permissions are checked in PHP. */
(() => {
  'use strict';
  const cfg = window.StoreSuitConfig, app = document.getElementById('ss-app'), t=window.StoreSuitT||((text)=>text), locale=(window.StoreSuitI18n?.locale||'en_US').replace('_','-');
  const tn=window.StoreSuitTN||((one,other,count,...values)=>t(Number(count)===1?one:other,count,...values));
  // The shared kit (money, dates, address fields; persona fixes B01) also serves scripts that get no helpers from this file.
  window.StoreSuitMoney={parse:parseMoney,decimal,canonical:canonicalMoney,text:moneyText,format:formatMoney,amount:amountText,places:currencyPlaces,input:moneyInput,set:setMoney,read:readMoney,values:moneyValues};
  window.StoreSuitDates={day:dayText,stamp:stampText};
  window.StoreSuitAddress={fields:addressFields,stateCode};
  if (!app || !cfg) return;
  let state, listPage = 1, queueFilter='all', orderSearch='', orderChannel='', orderMore={payment:'',period:'',from:'',to:'',sort:'newest'}, viewsBooted=false, selectedOrder=0, detailTab='overview', openTicket=0, loadTicket=0, searchTimer, newIntentHandled=false;
  const initialQuery=new URLSearchParams(location.search),requestedQueue=initialQuery.get('queue');if(['payment','fulfil','returns','new','preparing','ready','done','closed','quote'].includes(requestedQueue))queueFilter=requestedQueue;
  const requestedChannel=initialQuery.get('channel');if(['web','pos','instagram','whatsapp','facebook','phone','b2b','other'].includes(requestedChannel))orderChannel=requestedChannel;
  if(cfg.page==='storesuit-orders'&&!initialQuery.get('new'))orderSearch=(initialQuery.get('search')||'').slice(0,80);
  if(['storesuit-orders','storesuit-operations'].includes(cfg.page)){const payment=initialQuery.get('payment'),period=initialQuery.get('period');if(['due','paid'].includes(payment))orderMore.payment=payment;if(['today','7d','30d','month','custom'].includes(period))orderMore.period=period;if(orderMore.period==='custom'){for(const key of ['from','to']){const value=initialQuery.get(key)||'';if(/^\d{4}-\d{2}-\d{2}$/.test(value))orderMore[key]=value;}}}
  // Every Order desk list request carries the same filters; saved order views store exactly these.
  const orderQuery=()=>({page:listPage,queue:queueFilter,search:orderSearch,channel:orderChannel,...orderMore});
  // Only the Order desk shows a page of orders. Every other screen reads the queue counts alone ('rows' 0, IDX-1): loading
  // and summarising 30 orders it never shows made each of them wait about 0.2 s longer for the server.
  const stateQuery=()=>['storesuit-orders','storesuit-operations'].includes(cfg.page)?orderQuery():{...orderQuery(),rows:0};
  const orderSig=q=>JSON.stringify([q.queue,q.search,q.channel,q.payment,q.period,q.from,q.to,q.sort]);
  const setOrderFilters=f=>{queueFilter=f.queue||'all';orderSearch=f.search||'';orderChannel=f.channel||'';orderMore={payment:f.payment||'',period:f.period||'',from:f.from||'',to:f.to||'',sort:f.sort||'newest'};};
  const labels = {pending:t('Awaiting payment'),'on-hold':t('On hold'),processing:t('Processing'),completed:t('Completed'),cancelled:t('Cancelled'),refunded:t('Refunded'),exchanged:t('Exchange completed'),failed:t('Failed'),instagram:'Instagram',whatsapp:'WhatsApp',facebook:'Facebook',phone:t('Phone'),web:t('Online store'),pos:'POS',b2b:'B2B',other:t('Other'),trendyol:'Trendyol',hepsiburada:'Hepsiburada',n11:'n11',ciceksepeti:'Çiçeksepeti',pazarama:'Pazarama',amazon:'Amazon',shipped:t('Shipped'),abandoned:t('Checkout not completed'),requested:t('Request received'),approved:t('Approved'),rejected:t('Rejected'),open:t('Open'),done:t('Completed')};
  const label = x => labels[x] || x;
  // A screen still saying "Loading…" after 10 s says so and offers a reload (slow servers, KIT-6).
  function slowNote(node){setTimeout(()=>{if(node.isConnected&&!node.querySelector('.ss-slow'))node.append(' ',el('span',{class:'ss-slow'},t('This is taking longer than usual.'),' ',el('a',{href:location.href},t('Reload the page'))));},10000);return node;}
  {const shell=app.querySelector('.ss-loading');if(shell)slowNote(shell);}
  const money = (n, currency) => amountText(n, currency || cfg.currency);
  function el(tag, attrs={}, ...children) {
    const e = document.createElement(tag);
    for (const [k,v] of Object.entries(attrs)) { if (k==='class') e.className=v; else if(k.startsWith('on')) e.addEventListener(k.slice(2),v); else if(k==='text') e.textContent=v; else if(v!==undefined && v!==null) e.setAttribute(k,String(v)); }
    children.flat().forEach(c => { if(c!==null && c!==undefined) e.append(c instanceof Node ? c : document.createTextNode(String(c))); }); return e;
  }
  const btn = (text, click, cls='') => el('button',{type:'button',class:'ss-button '+cls,onclick:click},text);
  const link = (text, href) => el('a',{class:'ss-button',href},text);
  const note = text => el('p',{class:'ss-note'},text);
  const panel = (...children) => el('section',{class:'ss-panel'},...children);
  const heading = text => el('div',{class:'ss-section'},el('h2',{},text));
  // A page whose first heading is its title: the same look, as the page's one main heading (h1) for screen readers.
  const pageTitle = text => el('div',{class:'ss-section'},el('h1',{},text));
  const icon = name => el('span',{class:'dashicons dashicons-'+name,'aria-hidden':'true'});
  // A calendar day ("2026-10-05": an expected delivery, a report's first and last day) is that day on the local calendar.
  // new Date() reads it as midnight UTC, which is the day before anywhere west of UTC (a US store saw every such date one
  // day early). A value with a time keeps its own reading: an offset where it has one, the wall time where it has none.
  const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/;
  const toDate = value => { if(typeof value!=='string') return new Date(value); const text=value.trim(), day=dayOnly.exec(text); return day ? new Date(Number(day[1]),Number(day[2])-1,Number(day[3])) : new Date(text.replace(' ','T')); };
  const date = value => { if(!value) return ''; const d=toDate(value); return isNaN(d)?String(value):new Intl.DateTimeFormat(locale,{day:'2-digit',month:'short',year:'numeric'}).format(d); };
  // A store time ("2026-09-29 06:16", the site's clock) in the same format as the other screens, keeping its wall time; a
  // calendar day alone shows as that day, without a time.
  const when = value => { if(!value) return ''; const d=toDate(value); return isNaN(d)?String(value):new Intl.DateTimeFormat(locale,dayOnly.test(String(value).trim())?{dateStyle:'medium'}:{dateStyle:'medium',timeStyle:'short'}).format(d); };
  // field(name,title,value,'money',{decimals,negative,currency}): an amount typed as text (a decimal comma or point), never a
  // number input, whose reading depends on the browser's language ("49,90" became 4990). It is sent as a "." string.
  function field(name,title,value='',type='text',options=null) {
    // Its name is the title alone (aria-labelledby); the amount echoed under it is its description, not part of the name, and is
    // not announced on every keystroke (review of KIT-1: inside the label it was read twice).
    if(type==='money'){const m=moneyInput(name,value,options||{}),caption=el('span',{class:'ss-money-title',id:m.echo.id+'-title'},title);m.input.setAttribute('aria-labelledby',caption.id);return el('label',{class:'ss-field ss-money-field'},caption,m.input,m.echo);}
    const input = options ? el('select',{name},Object.entries(options).map(([key,text])=>el('option',{value:key},text))) : el(type==='textarea'?'textarea':'input',{name,type:type==='textarea'?undefined:type});
    input.value=value; if(type==='number'){input.min='0';input.step='any';}
    return el('label',{class:'ss-field'},title,input);
  }

  // ---- The shared kit (persona fixes B01) -----------------------------------------------------------------------------------
  // Function declarations that use nothing defined after the page check at the top: window.StoreSuitMoney, StoreSuitDates and
  // StoreSuitAddress hand them to other scripts, also where this file stops early.
  function kitConfig(){return window.StoreSuitConfig||{};}
  function moneyPlaces(){const n=Number(kitConfig().price_decimals);return Number.isInteger(n)&&n>=0&&n<=8?n:2;}
  // The store's decimal mark (WooCommerce's price setting); only "," and "." are read back, so another one counts as the locale's.
  function moneyMark(){const s=kitConfig().price_decimal_sep;if(s===','||s==='.')return s;try{return new Intl.NumberFormat(locale).formatToParts(1.5).find(p=>p.type==='decimal')?.value===','?',':'.';}catch(e){return '.';}}
  function tidyMoney(negative,int,frac){int=int.replace(/^0+(?=\d)/,'')||'0';frac=frac.replace(/0+$/,'');return (negative&&/[1-9]/.test(int+frac)?'-':'')+int+(frac?'.'+frac:'');}
  // A value from the server (a number or a "." decimal string) as canonical text ("1249.8"); '' for none, null for no number.
  // It is never read as typed text, so a stored 1.249 stays 1.249 in a store that groups thousands with ".".
  function canonicalMoney(value){
    if(value===null||value===undefined)return '';
    // A number keeps 15 significant digits: a sum's floating-point noise (0.30000000000000004) is not an amount.
    let s=typeof value==='number'?(Number.isFinite(value)?String(Number(value.toPrecision(15))):'x'):String(value).trim();
    if(s==='')return '';
    if(/^-?\d+(?:\.\d+)?e[-+]?\d+$/i.test(s))s=Number(s).toFixed(12);
    const m=/^(-?)(\d*)(?:\.(\d*))?$/.exec(s);
    return m&&(m[2]!==''||(m[3]||'')!=='')?tidyMoney(m[1]==='-',m[2],m[3]||''):null;
  }
  // A typed amount as canonical text: exact (text only, no floating point) and the same in every browser language. Spaces,
  // currency signs and the store's currency code are ignored. With both "," and "." the last one is the decimal mark and the
  // other one groups thousands ("1.249,80", "1,249.80"). One mark alone is the decimal mark ("49,9", "49.90"), except when
  // exactly three digits follow it and it is not the store's decimal mark (or the currency has no decimals): then it groups
  // thousands ("1.249" in a store that writes 1.249,00). Anything else is refused, as are a minus sign (unless allowed), more
  // decimals than the field takes and more than a trillion. {ok,value,empty} or {ok:false,error}.
  function parseMoney(raw,opts={}){
    const places=Number.isInteger(opts.decimals)?opts.decimals:moneyPlaces(),mark=opts.mark===','||opts.mark==='.'?opts.mark:moneyMark(),bad={ok:false,error:t('Enter a valid amount.')};
    const original=raw===null||raw===undefined?'':String(raw);
    let s=original.normalize('NFKC').replace(/[\s'\u2019]/gu,'').replace(/\p{Sc}/gu,'');
    if(s==='')return original.trim()===''?{ok:true,value:'',empty:true}:bad;
    const code=String(kitConfig().currency||'').toUpperCase();
    for(const c of [code,code==='TRY'?'TL':''].filter(Boolean)){const up=s.toUpperCase();if(up.startsWith(c)){s=s.slice(c.length);break;}if(up.endsWith(c)){s=s.slice(0,-c.length);break;}}
    const signed=/^([-+\u2212]?)([\d.,]*\d[\d.,]*)$/.exec(s);if(!signed)return bad;
    s=signed[2];let int=s,frac='';
    const grouped=(text,g)=>{const e=g==='.'?'\\.':',';return new RegExp('^\\d{1,3}(?:'+e+'\\d{3})+$').test(text)||new RegExp('^\\d{1,2}(?:'+e+'\\d{2})*'+e+'\\d{3}$').test(text);};
    const last=Math.max(s.lastIndexOf(','),s.lastIndexOf('.'));
    if(last>=0){
      const d=s[last],g=d===','?'.':',',head=s.slice(0,last),tail=s.slice(last+1),count=s.split(d).length-1;
      if(head.includes(g)){if(count!==1||!grouped(head,g))return bad;int=head.replace(/[.,]/g,'');frac=tail;}
      else if(count>1){if(!grouped(s,d))return bad;int=s.replace(/[.,]/g,'');}
      else if(tail.length===3&&/^[1-9]\d{0,2}$/.test(head)&&(d!==mark||places===0))int=head+tail;
      else{int=head;frac=tail;}
    }
    return moneyLimits(tidyMoney(signed[1]==='-'||signed[1]==='\u2212',int,frac),{...opts,decimals:places});
  }
  function moneyLimits(value,opts={}){
    const places=Number.isInteger(opts.decimals)?opts.decimals:moneyPlaces(),digits=(value.split('.')[1]||'').length;
    if(value.startsWith('-')&&!opts.negative)return {ok:false,error:t('Enter an amount of 0 or more.')};
    if(digits>places)return {ok:false,error:places===0?t('Enter a whole amount without decimals.'):tn('Use at most %s decimal place.','Use at most %s decimal places.',places)};
    if(value.replace(/^-/,'').split('.')[0].length>12&&Math.abs(Number(value))>1e12)return {ok:false,error:t('The amount is invalid or outside the allowed range.')};
    return {ok:true,value,empty:false};
  }
  /** decimal(text): the typed amount as a "." string for the server ('' when empty), or null when it cannot be read. */
  function decimal(raw,opts={}){const r=parseMoney(raw,opts);return r.ok?r.value:null;}
  // Canonical text written the store's way, without thousands marks: "1249,80" where the store writes 1.249,80.
  function moneyText(value,opts={}){
    const c=canonicalMoney(value);if(!c)return '';
    const places=Number.isInteger(opts.decimals)?Math.min(opts.decimals,moneyPlaces()):moneyPlaces(),mark=opts.mark===','||opts.mark==='.'?opts.mark:moneyMark();
    const [int,frac='']=c.replace('-','').split('.'),f=frac.length<places?frac.padEnd(places,'0'):frac;
    return (c.startsWith('-')?'-':'')+int+(f?mark+f:'');
  }
  // Decimals of an amount in this currency. The store's own currency keeps the store's price decimals; another one its own
  // (ISO 4217, which the browser knows: JPY 0, KWD 3). Of WooCommerce's codes outside ISO 4217, bitcoin has 8 and the Iranian
  // toman none; the others (local pounds, old codes such as BGN or HRK) two.
  function currencyPlaces(currency){
    const code=String(currency||'').toUpperCase();
    if(!code||code===String(kitConfig().currency||'').toUpperCase())return moneyPlaces();
    const own={BTC:8,IRT:0};if(Object.prototype.hasOwnProperty.call(own,code))return own[code];
    try{return new Intl.NumberFormat('en',{style:'currency',currency:code}).resolvedOptions().maximumFractionDigits;}catch(e){return 2;}
  }
  // A currency's figure, in any of the currencies a store can sell in, never an error: a code the browser cannot write as a
  // currency is written after the number ("0.5 XYZ"); without a code, the number alone.
  function currencyFormat(currency,min,max,value){
    const code=String(currency||kitConfig().currency||'').toUpperCase();
    try{return new Intl.NumberFormat(locale,{style:'currency',currency:code,minimumFractionDigits:min,maximumFractionDigits:max}).format(value);}
    catch(e){try{return new Intl.NumberFormat(locale,{minimumFractionDigits:min,maximumFractionDigits:max}).format(value)+(code?' '+code:'');}catch(f){return String(value)+(code?' '+code:'');}}
  }
  // An amount rounded to its currency's decimals ("₺1.249,80", "¥1,250", "KWD 1.250"), as the screens list money.
  function amountText(value,currency){const places=currencyPlaces(currency||kitConfig().currency);return currencyFormat(currency,places,places,Number(value)||0);}
  // The amount as the screens show money ("₺1.249,80"), with every decimal it has.
  function formatMoney(value,currency){
    const c=canonicalMoney(value);if(!c)return '';
    const places=currencyPlaces(currency||kitConfig().currency),frac=(c.split('.')[1]||'').length;
    return currencyFormat(currency,places,Math.min(20,Math.max(places,frac)),c);
  }
  function moneyOptions(input){const o={};if(input.dataset.moneyDecimals!==undefined)o.decimals=Number(input.dataset.moneyDecimals);if(input.dataset.moneyNegative)o.negative=true;if(input.dataset.moneyCurrency)o.currency=input.dataset.moneyCurrency;return o;}
  // What an amount field holds. The text this kit wrote itself (a prefilled or tidied value) stands for its exact stored value.
  function readMoney(input){
    const opts=moneyOptions(input);
    if(input.dataset.moneyText!==undefined&&input.value===input.dataset.moneyText){const v=input.dataset.moneyValue||'';return v===''?{ok:true,value:'',empty:true}:moneyLimits(v,opts);}
    return parseMoney(input.value,opts);
  }
  function showMoney(input){
    const r=readMoney(input),echo=input.ssMoneyEcho;input.setCustomValidity?.(r.ok?'':r.error);
    if(echo){echo.textContent=r.ok?(r.empty?'':formatMoney(r.value,input.dataset.moneyCurrency)):r.error;echo.style.color=r.ok?'':'#922d26';}
    return r;
  }
  /** Puts a server value (number or "." string) into an amount field, written the store's way. */
  function setMoney(input,value){const c=canonicalMoney(value);input.value=c?moneyText(c,moneyOptions(input)):'';input.dataset.moneyText=input.value;input.dataset.moneyValue=c||'';showMoney(input);}
  function moneyInput(name,value='',opts={}){
    moneyInput.seq=(moneyInput.seq||0)+1;
    const input=el('input',{name,type:'text',inputmode:'decimal',autocomplete:'off','data-money':'1'}),echo=el('small',{class:'ss-money-echo ss-muted',id:'ss-money-echo-'+moneyInput.seq});
    echo.style.fontWeight='400';input.setAttribute('aria-describedby',echo.id);input.ssMoneyEcho=echo;
    if(Number.isInteger(opts.decimals))input.dataset.moneyDecimals=String(opts.decimals);if(opts.negative)input.dataset.moneyNegative='1';if(opts.currency)input.dataset.moneyCurrency=String(opts.currency);
    input.addEventListener('input',()=>showMoney(input));
    input.addEventListener('change',()=>{const r=showMoney(input);if(r.ok&&!r.empty)setMoney(input,r.value);});
    setMoney(input,value);
    return {input,echo};
  }
  // The amount fields of a form as "." strings in data. strict: an unreadable visible amount stops the form with its reason.
  function moneyValues(form,data={},strict=false){
    for(const input of form.querySelectorAll('input[data-money]')){
      const name=input.getAttribute('name');if(!name||input.disabled)continue;
      const r=readMoney(input);
      if(r.ok){data[name]=r.value;continue;}
      if(strict&&!input.closest('[hidden]')){input.setCustomValidity?.(r.error);input.reportValidity?.();input.focus();throw new Error(r.error);}
      data[name]='';
    }
    return data;
  }

  // Dates in the reader's language (KIT-3). day('2026-10-05') is that calendar day; stamp('2026-10-05 14:30', or an ATOM time)
  // keeps the store's wall time as written: both are formatted in UTC, so the browser's own time zone never moves them.
  function kitParts(value){
    const m=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(value??'').trim());if(!m)return null;
    const n=m.slice(1).map(x=>Number(x||0)),d=new Date(Date.UTC(n[0],n[1]-1,n[2],n[3],n[4],n[5]));
    return d.getUTCFullYear()===n[0]&&d.getUTCMonth()===n[1]-1&&d.getUTCDate()===n[2]&&n[3]<24&&n[4]<60&&n[5]<60?{date:d,time:m[4]!==undefined}:null;
  }
  function dayText(value){if(!value)return '';const p=kitParts(value);if(!p)return String(value);try{return new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'}).format(p.date);}catch(e){return String(value);}}
  function stampText(value){if(!value)return '';const p=kitParts(value);if(!p)return String(value);if(!p.time)return dayText(value);try{return new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(p.date);}catch(e){return String(value);}}

  // One address block for every form (KIT-2): Country › State/province › City › Street › Address 2 › Postal code. Where
  // WooCommerce lists the country's states (Türkiye's provinces) the state is a choice of them; a stored value that is not in
  // the list stays as an extra choice, so nothing is lost. Changing the country draws the state again.
  // Case and the Turkish dots do not matter: "İSTANBUL", "ISTANBUL" and "istanbul" are one name (but "IGDIR" is not "Iğdır").
  function stateKey(text){return String(text??'').trim().toLowerCase().normalize('NFD').replace(/\u0307/g,'').normalize('NFC').replace(/\u0131/g,'i');}
  /** The state code for a typed or stored value in a country with a states list ('' when none matches); the value itself elsewhere. */
  function stateCode(country,value){
    const list=(kitConfig().states||{})[country];if(!Array.isArray(list)||!list.length)return String(value??'').trim();
    const v=String(value??'').trim();if(v==='')return '';
    const hit=list.find(([code,name])=>code===v.toUpperCase()||stateKey(name)===stateKey(v));return hit?hit[0]:'';
  }
  function addressFields(values={},opts={}){
    const v={country:'',state:'',city:'',address:'',address_2:'',postcode:'',...values},names=opts.names||{};
    const n=key=>names[key]||key;
    const country=field(n('country'),t('Country'),v.country,'text',{'':t('Choose a country'),...(kitConfig().countries||{})});
    const countrySelect=country.querySelector('select');
    let state=null;
    const drawState=(code,current)=>{
      const list=(kitConfig().states||{})[code];let next;
      if(Array.isArray(list)&&list.length){
        const chosen=stateCode(code,current),select=el('select',{name:n('state')},el('option',{value:''},t('Choose…')),...list.map(([key,name])=>el('option',{value:key},name)));
        if(current&&!chosen)select.append(el('option',{value:current},current));
        select.value=chosen||current||'';if(opts.required)select.required=true;
        next=el('label',{class:'ss-field'},t('State / region'),select);
      }else next=field(n('state'),t('State / region'),current||'');
      if(state)state.replaceWith(next);state=next;return next;
    };
    drawState(v.country,v.state);
    // A province chosen from one country's list means nothing in another; text typed where no list exists is kept (and read
    // as a name of the new country's list, when it has one).
    let shownFor=v.country;const listed=code=>((kitConfig().states||{})[code]||[]).length>0;
    countrySelect.addEventListener('change',()=>{const next=countrySelect.value,keep=listed(shownFor)?'':state.querySelector('select,input').value;shownFor=next;drawState(next,listed(next)?stateCode(next,keep):keep);});
    return el('div',{class:'ss-form-grid ss-address-fields'},country,state,field(n('city'),t('City'),v.city),field(n('address'),t('Street address'),v.address),field(n('address_2'),t('Apartment, suite, or address line 2'),v.address_2),field(n('postcode'),t('Postal code'),v.postcode));
  }
  function replaceContent(target,...children){target.replaceChildren(...children.filter(c=>c!==null&&c!==undefined));}
  // An error goes to the top dialog. A success from any dialog opened inside the product window also shows in that window: the page's
  // message box lies under the window's top layer, where it is neither seen nor announced (products window review I3).
  function message(text,error=false) { const opened=[...document.querySelectorAll('dialog[open]')],modal=opened[opened.length-1],product=opened.find(d=>d.classList.contains('ss-product-modal'));if(modal){modal.querySelector('.ss-dialog-error')?.remove();if(error){const alert=el('div',{class:'ss-error ss-dialog-error',role:'alert',tabindex:'-1'},text);modal.querySelector('form').prepend(alert);alert.focus();}}if(!error&&product){product.querySelector('.ss-product-modal-alerts').replaceChildren(el('div',{class:'ss-success',role:'status'},text));} const box=document.getElementById('ss-message');box.replaceChildren(el('div',{class:error?'ss-error':'ss-success',role:error?'alert':'status'},text)); }
  async function api(action,data={}) {
    const body=new URLSearchParams({action:'storesuit',nonce:cfg.nonce,payload:JSON.stringify({...data,action})});
    const response=await fetch(cfg.url,{method:'POST',credentials:'same-origin',body});
    let result; try { result=await response.json(); } catch { throw new Error(t('The server did not return the expected response. Check the order list before trying again.')); }
    // A price of 0 (Denetim R2-2): the person says whether the product is free; if so the same request goes again with free=1.
    if(!result.success&&result.data?.code==='zero_price'&&!data.free&&window.confirm(result.data.message+'\n\n'+t('Choose OK only if the product is free.')))return api(action,{...data,free:1});
    // A shipment that already has another tracking number (Denetim R3-4): correct it after a confirmation; the order history keeps both.
    if(!result.success&&result.data?.code==='tracking_saved'&&!data.correct&&window.confirm(result.data.message+'\n\n'+t('Correct it to %s? The order history keeps the old and the new number.',String(data.tracking||''))))return api(action,{...data,correct:1});
    // A phone another customer holds (Denetim R3-1): open that customer, or keep the number on both accounts and send again.
    if(!result.success&&result.data?.code==='phone_taken'&&!data.shared_phone){const who=result.data.customer||{};if(who.url&&window.confirm(result.data.message+'\n\n'+t('Choose OK to open that customer instead.'))){window.location.href=who.url;throw new Error(result.data.message);}if(window.confirm(t('Keep this phone number on both accounts? Sales on account then wait until you choose which account owns the number.')))return api(action,{...data,shared_phone:1});}
    // A request that needs a yes first (Store::CONFIRM; Denetim R5-2, R5-5): the message asks, OK sends it again with confirmed=1.
    if(!result.success&&result.data?.code==='confirm'&&!data.confirmed&&window.confirm(result.data.message))return api(action,{...data,confirmed:1});
    if(!result.success)throw new Error(result.data?.message||t('The action could not be completed. Check your session.'));
    // After an order change the whole queue is read again, not just its visible row; only where a queue was loaded, and in
    // the background: the button is done when the change is (KIT-6). Reading an order ('order') changes nothing.
    if(state&&[
      
      'order_contact_email_save','cancel','fulfil','shipment_tracking','order_advance','order_message_send','order_mark_paid'].includes(action))refreshQueue();
    return result.data;
  }
  let refreshSeq=0;
  function refreshQueue(){
    const query=orderQuery(),ticket=loadTicket,seq=++refreshSeq;
    return api('state',stateQuery()).then(fresh=>{
      // Only the latest refresh of the same list counts: an older answer arriving later never replaces a newer one.
      if(!fresh.orders||seq!==refreshSeq||ticket!==loadTicket||orderSig(query)!==orderSig(orderQuery()))return;
      state=fresh;listPage=fresh.page;showQueue();
    },()=>{if(seq===refreshSeq)message(t('The order action completed, but list counters could not be refreshed. Refresh the page.'),true);});
  }
  // The fresh queue on screen: the list again when it is shown, with what the user did on it kept (listKeep()), else the stage
  // counters in place above an open order.
  function showQueue(){
    const desk=app.querySelector('.ss-desk');if(!desk||!['storesuit-orders','storesuit-operations'].includes(cfg.page))return;
    if(!desk.classList.contains('has-detail')&&!document.querySelector('dialog[open]')){const restore=listKeep();ordersPage();restore();return;}
    app.querySelectorAll('.ss-queue[data-queue]').forEach(b=>{const n=Number(state.queues?.[b.dataset.queue])||0,count=b.querySelector('.ss-count');if(count)count.textContent=String(n);b.setAttribute('aria-label',t('%s: %s orders',b.querySelector('span')?.textContent||'',n));});
  }
  // Review of KIT-6: a reading can land after the user went back to the list and started working on it. The list drawn again keeps
  // what they did there: the orders ticked (ticked again through their own change event, so the list's selection, its pick list
  // and labels follow; an order that left the list is gone), the panels open, text typed and not used yet ("Open by number"), and
  // the focus: the same control, or, on a row that left the list, the order now in its place.
  function listKeep(){
    const rows=()=>[...app.querySelectorAll('tr[data-order]')],controls=node=>[...node.querySelectorAll('button,a[href],input,select,textarea,summary')];
    const kind=n=>String(n.type||n.getAttribute('type')||'text').toLowerCase(),plain=['BUTTON','A','SUMMARY'];
    const key=n=>n.tagName+'|'+(n.id?'#'+n.id:n.dataset?.queue?'queue:'+n.dataset.queue:n.getAttribute('name')?'name:'+n.getAttribute('name'):n.tagName==='DETAILS'?n.className+':'+(n.querySelector('summary')?.textContent||''):!plain.includes(n.tagName)&&n.getAttribute('aria-label')?'label:'+n.getAttribute('aria-label'):n.className+':'+n.textContent);
    const fields=()=>[...app.querySelectorAll('input,textarea')].filter(i=>!['checkbox','radio','hidden'].includes(kind(i))&&!i.closest('tr[data-order]'));
    const ticked=rows().filter(r=>r.querySelector('input[type=checkbox]')?.checked).map(r=>r.dataset.order);
    const opened=[...app.querySelectorAll('details')].filter(d=>d.open).map(key),typed=new Map(fields().filter(i=>i.value!=='').map(i=>[key(i),i.value]));
    const active=document.activeElement,inside=Boolean(active&&active!==document.body&&app.contains(active)),row=inside?active.closest('tr[data-order]'):null;
    const place=row?{order:row.dataset.order,index:rows().indexOf(row),at:controls(row).indexOf(active)}:null,focusKey=inside&&!row?key(active):'';
    return ()=>{
      ticked.forEach(id=>{const box=app.querySelector('tr[data-order="'+id+'"] input[type=checkbox]');if(box&&!box.disabled&&!box.checked){box.checked=true;box.dispatchEvent(new Event('change',{bubbles:true}));}});
      app.querySelectorAll('details').forEach(d=>{if(opened.includes(key(d)))d.open=true;});
      fields().forEach(i=>{const v=typed.get(key(i));if(v!==undefined&&i.value==='')i.value=v;});
      let target=null;
      if(place){const same=app.querySelector('tr[data-order="'+place.order+'"]'),now=rows();target=same?(controls(same)[place.at]||same.querySelector('.ss-order-open')):(now[Math.min(place.index,now.length-1)]?.querySelector('.ss-order-open')||document.getElementById('ss-order-search'));}
      else if(focusKey)target=controls(app).find(n=>key(n)===focusKey)||null;
      if(!target)return;
      target.focus();if(['text','search'].includes(kind(target))){try{target.setSelectionRange(target.value.length,target.value.length);}catch(e){}}
    };
  }
  async function run(button, fn) { if(button)button.disabled=true;try{return await fn();}catch(e){message(e.message,true);}finally{if(button)button.disabled=false;} }
  function formSubmit(form, handler) {
    form.dataset.key=crypto.randomUUID();
    // Amount fields go to the server as "." strings; one that cannot be read stops the form with its reason.
    form.addEventListener('submit',e=>{e.preventDefault();const button=form.querySelector('[type=submit]');run(button,async()=>{const data=moneyValues(form,{...Object.fromEntries(new FormData(form))},true);await handler({...data,request_key:form.dataset.key});form.dataset.key=crypto.randomUUID();});});
  }
  /** Removes the errors an earlier attempt left: the one in the open dialogs and the page's error message. */
  function clearError(scope=document){scope.querySelectorAll('.ss-dialog-error').forEach(node=>node.remove());const box=document.getElementById('ss-message');if(box?.querySelector('.ss-error'))box.replaceChildren();}
  function submit(text){return el('button',{type:'submit',class:'ss-button primary'},text);}
  function table(headers,rows){return el('div',{class:'ss-table-wrap'},el('table',{class:'ss-table'},el('thead',{},el('tr',{},headers.map(h=>el('th',{},h)))),el('tbody',{},rows.length?rows.map(row=>el('tr',{},row.map(c=>el('td',{},c)))):el('tr',{},el('td',{colspan:headers.length,class:'ss-empty'},t('No records yet.'))))));}
  function searchBox(kind,onSelect){
    const search=field('search',kind==='products'?t('Product name, SKU, or barcode'):t('Customer name, email, or phone'));const input=search.querySelector('input');const results=el('div',{class:'ss-results'});let timer,seq=0;
    async function find(page=1){const ticket=++seq;if(input.value.length<2){results.replaceChildren();return;}try{let action=kind;
      
      const data=await api(action,{search:input.value,page});if(ticket!==seq)return;const rows=kind==='products'?data.rows:data.slice(0,20);results.replaceChildren(...rows.map(r=>{const b=btn(kind==='products'?`${r.name} · ${r.sku||'#'+r.id} · ${money(r.price)}`:`${r.name} · ${[r.email,r.phone].filter(Boolean).join(' · ')}`,()=>{onSelect(r);results.replaceChildren();input.value='';});if(kind==='products'&&'stock' in r){const out='in_stock' in r?r.in_stock===false:r.stock!==null&&Number(r.stock)<=0;b.append(' · ',el('span',{class:out?'ss-stock-warning':''},out?t('Out of stock'):r.stock===null?t('Stock not tracked'):t('Stock: %s',r.stock)));}return b;}));if(kind==='customers'&&data.length>20)results.append(note(t('20+ matches. Refine the name or company to find the right account.')));if(!rows.length)results.append(el('p',{class:'ss-muted'},t('No results found.')),...(kind==='customers'?[link(t('Find guest orders in Sales'),'admin.php?page=storesuit-orders')]:[]));if(kind==='products'&&data.pages>1){const prev=btn(t('Previous'),()=>find(page-1)),next=btn(t('Next'),()=>find(page+1));prev.disabled=page<=1;next.disabled=page>=data.pages;results.append(el('div',{class:'ss-actions'},prev,`${page} / ${data.pages}`,next));}}catch(e){message(e.message,true);}}
    input.addEventListener('input',()=>{clearTimeout(timer);++seq;timer=setTimeout(()=>find(),300);});
    return el('div',{},search,results);
  }
  
  async function load(keepSearch=false){
    
    if(cfg.page==='storesuit-marketing'){render();return;}
    // Home, Today and the dashboard read their own figures, none of the order queue: while the order index is ready they are
    // drawn at once instead of after a whole queue read (admin speed, 28 Oct 2026). Today::read keeps the index up to date.
    if(cfg.page==='storesuit'&&cfg.index_ready){render();return;}
    if([
      
      'storesuit-carts','storesuit-stock-alerts','storesuit-mail-log','storesuit-redirects'].includes(cfg.page)){render();return;}
    if(cfg.page==='storesuit-orders'&&!viewsBooted&&window.StoreSuitOrderViews){viewsBooted=true;const saved=await window.StoreSuitOrderViews.boot({api,message});if(saved)setOrderFilters(saved);}
    const ticket=++loadTicket;let result;
    do{result=await api('state',stateQuery());if(ticket!==loadTicket)return;
      if(!result.index.ready){app.replaceChildren(heading(t('Orders are being prepared')),note(t('%s / %s records are being prepared for search. Sales records are not being changed.',result.index.done,result.index.total)));
        // Another tab or person is taking the step: wait a moment and ask again instead of stopping (8.30 review I2).
        if(result.index.busy){await new Promise(resolve=>setTimeout(resolve,2000));if(ticket!==loadTicket)return;}}
    }while(!result.index.ready);
    state=result;listPage=state.page;render();
    
    if(cfg.page==='storesuit-orders'&&!newIntentHandled&&new URLSearchParams(location.search).get('order')){newIntentHandled=true;await openOrder(new URLSearchParams(location.search).get('order'));}
    if(keepSearch){const s=document.getElementById('ss-order-search');s?.focus();s?.setSelectionRange(s.value.length,s.value.length);}
  }
  function render(){
    app.replaceChildren();
    window.StoreSuitAiEditorUI={app,el,btn,note,panel,field,api,run,dialog,message};
    
    if(cfg.page==='storesuit-marketing'){hubPage();return;}
    
    const flows=window.StoreSuitWorkflows({app,cfg,el,btn,link,note,panel,heading,field,table,api,run,formSubmit,submit,dialog,money,date,when,message,replaceContent,decimal,setMoney,moneyValues,day:dayText,stamp:stampText,addressFields,clearError,tn});
    const merchant=window.StoreSuitMerchant({app,cfg,el,btn,link,note,panel,heading,field,table,api,run,formSubmit,submit,dialog,money,message,replaceContent});
    if(cfg.page==='storesuit-guide'){merchant.guide();return;}
    const pages={'storesuit-mail-log':()=>window.StoreSuitMailLog({app,el,btn,note,panel,api,run,message}),'storesuit-redirects':()=>window.StoreSuitRedirects({app,el,btn,note,field,api,run,dialog,message}),'storesuit-orders':ordersPage,'storesuit-carts':cartSignalsPage,'storesuit-stock-alerts':()=>window.StoreSuitStockAlertsAdmin({app,cfg,el,btn,note,panel,api,run,dialog,message}),'storesuit-operations':ordersPage,'storesuit-modules':modulesPage,'storesuit-audit':auditPage,'storesuit-products':flows.products,'storesuit-customers':customersPage,'storesuit-reports':()=>['details','library'].includes(new URLSearchParams(location.search).get('view'))||!cfg.finance?flows.reports():window.StoreSuitReportsHome({app,cfg,el,api,run,money,day:dayText,stamp:stampText,tn}),'storesuit-settings':hubPage,
      
    };
    (pages[cfg.page]||dashboard)();
  }
  function dashboard(){
    // The logo's page is the home dashboard; "Today" (view=today) keeps the day's work list (0.62).
    if(cfg.manage&&cfg.finance&&window.StoreSuitHome&&new URLSearchParams(location.search).get('view')!=='today'){window.StoreSuitHome({app,cfg,state,el,btn,link,note,panel,heading,field,table,api,run,formSubmit,submit,money,day:dayText,stamp:stampText,tn});return;}
    if(cfg.manage&&cfg.finance){window.StoreSuitDashboard({app,cfg,state,el,btn,link,note,panel,heading,field,table,api,run,formSubmit,submit,money,day:dayText,stamp:stampText,tn});return;}
    if(window.StoreSuitToday){window.StoreSuitToday({app,cfg,state,el,btn,link,note,panel,heading,field,table,api,run,formSubmit,submit,money});return;}
  }
  function modulesPage(){
    const catalogue=window.StoreSuitNavigation||[],journeys=window.StoreSuitJourneys||[];
    // Stock and payment screens, archives, exceptions and the engines' tools are the paid build's.
    let intro=t('Choose a business task; StoreRuler opens the right product, order, or customer screen.'),toolsNote=t('Every StoreRuler tool is listed here by work area.'),example=t('Example: redirect, live carts, awaiting payment…');
    
    app.append(pageTitle(t('All features')),note(intro));
    const journeyGrid=el('div',{class:'ss-journey-grid'});
    journeys.forEach((j,ji)=>journeyGrid.append(el('section',{class:'ss-journey-card'},el('div',{class:'ss-journey-head'},el('span',{class:'ss-journey-icon','aria-hidden':'true'},String(ji+1).padStart(2,'0')),el('div',{},el('h2',{},j.name),el('p',{},j.description))),el('ol',{class:'ss-journey-steps'},j.steps.map((s,i)=>el('li',{},el('span',{class:'ss-step-number'},i+1),el('a',{href:s.url},el('strong',{},s.name),el('small',{},s.description))))))));
    app.append(journeyGrid,heading(t('Looking for a special action?')),note(toolsNote));
    const search=el('input',{type:'search',placeholder:example,'aria-label':t('Search all features'),class:'ss-module-search'}),results=el('div',{class:'ss-tool-groups'});
    const kindNames={tool:t('Advanced actions'),report:t('Reports and history'),exception:t('Exceptions and legacy records'),settings:t('Settings and help')};
    function draw(){const term=search.value.trim().toLocaleLowerCase(locale);results.replaceChildren();for(const m of catalogue){const children=m.children.filter(c=>!term||(m.name+' '+c.name+' '+(c.description||'')).toLocaleLowerCase(locale).includes(term));if(!children.length)continue;const sections=[];Object.entries(kindNames).forEach(([kind,title])=>{const matches=children.filter(c=>(c.kind||'tool')===kind);if(matches.length)sections.push(el('section',{class:'ss-tool-group'},el('h3',{},title),el('nav',{'aria-label':m.name+' · '+title,class:'ss-module-links'},matches.map(c=>el('a',{href:c.url},el('strong',{},c.name+' →'),c.description?el('small',{class:'ss-block'},c.description):null)))));});const countLabel=children.length===1?t('%s · 1 tool',m.name):t('%s · %s tools',m.name,children.length);results.append(el('details',{class:'ss-advanced',open:term?true:undefined},el('summary',{},countLabel),el('p',{class:'ss-muted'},m.description),...sections));}if(!results.children.length)results.append(note(t('No feature matched this search. Try another job name.')));}
    search.addEventListener('input',draw);app.append(search,results);draw();
  }
  function hubPage(){
    const key=cfg.page.replace('storesuit-',''),group=(window.StoreSuitNavigation||[]).find(g=>g.key===key);if(!group){app.append(note(t('There are no tools available for your role in this area.')));return;}
    app.append(el('h1',{},group.name),el('p',{},group.description));
    if(key==='marketing'){
      const sections=[
        
        [t('Customer engagement'),['storesuit-carts','storesuit-stock-alerts',
          
        ]],[t('Search and SEO'),[
          
          'storesuit-redirects']]];
      for(const [title,routes] of sections){const rows=group.children.filter(c=>{const u=new URL(c.url,location.href);return routes.includes((u.searchParams.get('page')||'')+u.hash);});if(!rows.length)continue;app.append(heading(title),el('div',{class:'ss-grid'},rows.map(c=>el('a',{class:'ss-card',href:c.url},el('h3',{},c.name),c.description?el('p',{},c.description):null,el('small',{},t('Open →'))))));}
      // The SEO health summary (seo-health.js, SeoHealth): read only, with the way to fixing the issues.
      if(cfg.manage&&window.StoreSuitSeoHealth)window.StoreSuitSeoHealth({app,el,btn,note,api,run});
      return;
    }
    const guidance={products:t('Create the product → complete price and stock → prepare the category and label. Variants and shared stock options remain in the product flow.'),stock:t('Identify the need → open a purchase order → allocate additional costs inside the order → receive the products when they arrive. Stock counts and stock adjustments serve different purposes.'),finance:t('Manage order collections from the related order and register opening or closing from the register screen. A bank collection is not cash in the drawer.'),reports:t('Check each report\'s period, channel, and currency scope. Sales, collections, and cash in the drawer are different measures.'),settings:t('Settings and help are grouped by work area. Existing specialist options remain available.')};
    if(guidance[key]&&key!=='settings')app.append(note(guidance[key])); // The settings tabs speak for themselves (0.62.5).
    if(key==='settings'&&cfg.manage&&cfg.store_details)app.append(storeDetails());
    if(key==='settings'&&cfg.manage&&cfg.legal_seller&&(cfg.legal_seller.turkish||cfg.legal_seller.saved))app.append(legalSeller());
    
    if(key==='settings'&&cfg.manage){healthCenter();
      
      carrierProfilesCenter();
      if(window.StoreSuitEmailSetup)window.StoreSuitEmailSetup({app,cfg,el,btn,note,panel,api});
      if(window.StoreSuitLicensePanel)window.StoreSuitLicensePanel({app,cfg,el,btn,link,note,heading,api,run,dialog,message,slowNote});}
    const kindNames={tool:t('Common actions'),report:t('Reports and history'),exception:t('Exceptions and legacy records'),settings:t('Settings and help')};
    Object.entries(kindNames).forEach(([kind,title])=>{const rows=group.children.filter(c=>(c.kind||'tool')===kind);if(!rows.length)return;app.append(heading(title),el('div',{class:'ss-grid'},rows.map(c=>el('a',{class:'ss-card',href:c.url},el('h3',{},c.name),c.description?el('p',{},c.description):null,el('small',{},t('Open →'))))));});
    if(key==='settings')settingsTabs();
  }
  // Settings in tabs (0.62.5, owner: "the settings page is far too busy"). Each part keeps its own code and is only placed
  // on its tab; the old links (#ss-automation, #ss-shipping-settings, #ss-carrier-profiles, #ss-team, #ss-health) open it.
  function settingsTabs(){
    const tabs=[['general',t('General')],['team',t('Team')],['shipping',t('Shipping')],['email',t('Email')],['automation',t('Automations')],['sales',t('Sales and pricing')],['products',t('Products and stock')],['system',t('System')],['license',t('License')]];
    const panels=Object.fromEntries(tabs.map(([k])=>[k,el('div',{class:'ss-settings-panel',id:'ss-settings-'+k,role:'tabpanel','aria-labelledby':'ss-settings-tab-'+k})]));
    const grids=Object.fromEntries(tabs.map(([k])=>[k,el('div',{class:'ss-grid'})]));
    const byId={'ss-team':'team','ss-email-setup':'email','ss-health':'system','ss-settings-backup':'system','ss-catalog-export':'products','ss-automation':'automation','ss-shipping-settings':'shipping','ss-carrier-profiles':'shipping','ss-returns':'sales','ss-license':'license','ss-license-updates':'license'};
    const cardTab=href=>{let page='';try{page=new URL(href,location.href).searchParams.get('page')||'';}catch(e){}
      
      return 'general';};
    const head=app.querySelector(':scope > h1'),intro=head?.nextElementSibling;
    [...app.children].forEach(node=>{
      if(node===head||node===intro)return;
      if(node.matches('.ss-grid')&&node.querySelector('a.ss-card')){node.querySelectorAll('a.ss-card').forEach(card=>grids[cardTab(card.href)].append(card));node.remove();return;}
      if(node.matches('.ss-section')&&node.nextElementSibling?.matches('.ss-grid')&&node.nextElementSibling.querySelector('a.ss-card')){node.remove();return;}
      panels[byId[node.id]||'general'].append(node);
    });
    Object.entries(grids).forEach(([k,g])=>{if(g.children.length)panels[k].append(g);});
    const shown=tabs.filter(([k])=>panels[k].children.length);if(!shown.length)return;
    const bar=el('div',{class:'ss-segment ss-settings-tabs',role:'tablist','aria-label':t('Settings')});
    let tabWidth=0;
    const revealSelected=()=>{
      tabWidth=bar.clientWidth||0;if(!tabWidth||bar.scrollWidth<=tabWidth)return;
      const selected=bar.querySelector('[aria-selected="true"]');if(!selected)return;
      const box=bar.getBoundingClientRect(),item=selected.getBoundingClientRect();
      if(item.left<box.left)bar.scrollLeft+=item.left-box.left;else if(item.right>box.right)bar.scrollLeft+=item.right-box.right;
    };
    // Reveal after section selection or a width change; leave manual tab-strip scrolling and page position alone.
    window.addEventListener?.('resize',()=>{if((bar.clientWidth||0)!==tabWidth)revealSelected();});
    const select=(k,focus)=>{shown.forEach(([key])=>{const on=key===k,b=bar.querySelector('#ss-settings-tab-'+key);b.setAttribute('aria-selected',String(on));b.setAttribute('aria-pressed',String(on));b.tabIndex=on?0:-1;panels[key].hidden=!on;});try{localStorage.setItem('storesuit_settings_tab',k);}catch(e){}if(focus)bar.querySelector('#ss-settings-tab-'+k)?.focus();revealSelected();};
    shown.forEach(([k,label])=>{const b=btn(label,()=>{select(k);history.replaceState(null,'','#tab-'+k);});b.setAttribute('role','tab');b.id='ss-settings-tab-'+k;b.setAttribute('aria-controls','ss-settings-'+k);bar.append(b);});
    bar.addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();const i=shown.findIndex(([k])=>bar.querySelector('#ss-settings-tab-'+k)===document.activeElement),n=shown[(i+(e.key==='ArrowRight'?1:-1)+shown.length)%shown.length][0];select(n,true);});
    (intro||head).after(bar,...shown.map(([k])=>panels[k]));
    const hash=location.hash.replace('#','');let first=hash.startsWith('tab-')?hash.slice(4):byId[hash]||'';
    if(!first){try{first=localStorage.getItem('storesuit_settings_tab')||'';}catch(e){first='';}}
    select(shown.some(([k])=>k===first)?first:shown[0][0]);
    // A menu link to a tab of this page (the menu's License, #tab-license) changes only the hash: open that tab.
    window.addEventListener('hashchange',()=>{const h=location.hash.replace('#',''),k=h.startsWith('tab-')?h.slice(4):byId[h];if(k&&shown.some(([key])=>key===k)){select(k);document.querySelector('.ss-mega-group[open]')?.removeAttribute('open');bar.scrollIntoView({block:'start'});}});
  }
  // Store details (KIT-5), first on the General tab: what is filled in where the store's address and bank account are kept (and,
  // in StoreRuler Pro, the receipt header and the shipping label sender). Read-only; each card opens the screen that changes it.
  function storeDetails(){
    const d=cfg.store_details,card=(title,lines,missing,action,open)=>el('article',{class:'ss-card ss-store-detail'},el('h3',{},title),...(lines.length?lines.map(line=>el('p',{},line)):[el('p',{class:'ss-muted'},missing)]),typeof open==='function'?btn(action,open):link(action,open));
    const bank=(d.bank.accounts||[]).map(a=>[a.bank,a.iban].filter(Boolean).join(' · ')).filter(Boolean);
    if(bank.length&&!d.bank.enabled)bank.push(t('Bank transfer is turned off at checkout.'));
    const cards=[card(t('Store address'),d.address.lines||[],t('No store address yet.'),t('Open in WooCommerce'),d.address.url),card(t('Bank transfer accounts'),bank,d.bank.enabled?t('No bank account added yet.'):t('Bank transfer is turned off at checkout.'),t('Open in WooCommerce'),d.bank.url)];
    
    return el('section',{class:'ss-panel ss-store-details',id:'ss-store-details'},heading(t('Store details')),note(t('Check your store\'s details here. Each one is changed where it is kept.')),el('div',{class:'ss-grid'},...cards));
  }
  // The seller details the checkout's pre-information form and distance sales contract are written from (CheckoutLegal, both
  // builds; owner, 26 Oct 2026): Turkish stores, or a store that saved them once. Apart from the store details (OD-11).
  function legalSeller(){
    const s=cfg.legal_seller,v=s.values;
    const edit=()=>dialog(t('Seller and contract details'),[
      field('documents',t('Contracts at checkout'),v.documents==='pages'?'pages':'generated','text',{generated:t('Written by StoreRuler from these details (recommended)'),pages:t('My own published contract pages')}),field('show_essentials',t('Contract essentials above the order button'),v.show_essentials==='0'?'0':'1','text',{'1':t('Show (the regulation, m.6/2, asks for them right before payment)'),'0':t('Hide')}),field('merge_terms',t('WooCommerce terms and conditions box'),v.merge_terms==='0'?'0':'1','text',{'1':t('One box: the terms page joins the contracts sentence (recommended)'),'0':t('Keep its own box')}),field('title',t('Seller name or company title'),v.title),field('mersis',t('MERSİS number (16 digits)'),v.mersis),field('tax_office',t('Tax office'),v.tax_office),field('tax_number',t('Tax number or identity number'),v.tax_number),
      field('address',t('Open address'),v.address,'textarea'),field('phone',t('Phone'),v.phone),field('email',t('Email'),v.email,'email'),field('kep',t('KEP address (optional)'),v.kep),
      field('complaint',t('Other contact for complaints (optional)'),v.complaint,'textarea'),field('return_open',t('Return shipping'),v.return_open==='1'?'1':'0','text',{'0':t('A carrier I name (below)'),'1':t('Not fixed: returns cost the buyer nothing; I send the carrier code')}),field('return_carrier',t('Carrier for returns'),v.return_carrier),field('return_code',t('Return code with the carrier (optional)'),v.return_code),
      field('return_address',t('Return address (empty: the address above)'),v.return_address,'textarea'),field('dispatch_days',t('Handed to the carrier within (business days, at most 30)'),v.dispatch_days,'number'),field('withdrawal_days',t('Return (withdrawal) period, days (at least 14)'),v.withdrawal_days||'14','number'),note(t('The contracts and the \"Request a return\" button in the customer\'s account both use this period.')),field('exceptions',t('Your own note on returns (optional)'),v.exceptions,'textarea'),
      ...(s.disclaimer?[]:[draftNote(),el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'disclaimer',value:'1'}),t('I have read this notice and accept it.'))])],
      async data=>{cfg.legal_seller=await api('legal_seller_save',data);document.getElementById('ss-legal-seller')?.replaceWith(legalSeller());message(t('Seller and contract details saved.'));},
      t('The checkout\'s pre-information form and distance sales contract are written from these details, with the buyer\'s details, the products and the totals added as they order. Turkish law requires the seller\'s title, MERSİS or tax number, address, phone, e-mail and the carrier for returns.'),t('Save details'));
    const lines=s.configured?[v.title,[v.mersis?t('MERSİS: %s',v.mersis):'',v.tax_number?t('Tax number: %s',[v.tax_office,v.tax_number].filter(Boolean).join(' ')):''].filter(Boolean).join(' · '),v.return_open==='1'?t('Returns free for the buyer; carrier code sent on request'):t('Returns by %s',v.return_carrier)].filter(Boolean):[];
    return el('section',{class:'ss-panel ss-legal-seller',id:'ss-legal-seller'},heading(t('Seller and contract details')),
      note(s.configured?t('The checkout\'s pre-information form and distance sales contract are written from these details, with the buyer\'s details, the products and the totals added as they order. Turkish law requires the seller\'s title, MERSİS or tax number, address, phone, e-mail and the carrier for returns.'):s.saved?t('Some required details are missing: the checkout links your contract pages until they are complete.'):t('Not set yet. The checkout\'s pre-information form and distance sales contract are written from these details.')),
      // The confirmation as its own button too: ticked only inside the edit window, it was lost when the window closed unsaved.
      draftNote(),s.disclaimer?el('p',{class:'ss-muted'},t('Confirmed by %1$s on %2$s.',s.disclaimer.by,s.disclaimer.at)):btn(t('I have read this notice and accept it.'),e=>run(e.currentTarget,async()=>{cfg.legal_seller=await api('legal_disclaimer_accept');document.getElementById('ss-legal-seller')?.replaceWith(legalSeller());message(t('Confirmed by %1$s on %2$s.',cfg.legal_seller.disclaimer.by,cfg.legal_seller.disclaimer.at));}),'primary'),
      ...lines.map(line=>el('p',{},line)),
      s.configured&&s.versions?el('p',{class:'ss-muted'},t('Contract text versions: pre-information %1$s, sales contract %2$s',s.versions.preinfo||t('StoreRuler default'),s.versions.sales||t('StoreRuler default'))):null,
      el('div',{class:'ss-actions'},btn(t('Edit details'),edit,s.configured?'':'primary'),btn(t('Edit the pre-information form text'),()=>run(null,()=>legalTemplate('preinfo'))),btn(t('Edit the distance sales contract text'),()=>run(null,()=>legalTemplate('sales')))));
  }
  // The owner's notice (27 Oct 2026): the contract texts are drafts, the store's to check and keep; shown wherever they are edited.
  function draftNote(){
    return el('div',{class:'ss-notice ss-legal-draft',role:'note',style:'border-left:4px solid #b45309;padding:10px 14px;background:#fffbeb;margin:8px 0'},el('strong',{},t('Draft texts')),el('p',{style:'margin:4px 0 0'},t('These contract texts are a general draft, not legal advice. Checking that they suit your store (preferably with a lawyer), keeping them up to date and using them is your responsibility. StoreRuler is not responsible for their content.')));
  }
  // The text of one document, with its placeholders; saving makes a new version, old orders keep what their buyer accepted.
  async function legalTemplate(type){
    const r=await api('legal_template_read',{type}),needs=!r.disclaimer;
    const list=el('details',{open:'open'},el('summary',{},t('Placeholders')),note(t('Placeholders are filled when the document is shown: the seller details from your settings, the buyer, products and totals at checkout. Required parts are marked *.')),
      el('ul',{style:'max-height:220px;overflow:auto;margin:0;padding-left:18px'},...r.placeholders.map(p=>el('li',{},el('code',{},p.key),p.required?' *':'',' ',p.about))));
    const history=r.history.length?el('details',{},el('summary',{},t('Version history')),el('ul',{},...r.history.map(h=>el('li',{},t('Version %1$s · %2$s · %3$s',h.version,h.time,h.by)+(h.default?' '+t('(StoreRuler text)'):'')+' · '+h.hash)))):null;
    let box;const restore=btn(t('Restore StoreRuler\'s text'),()=>run(restore,async()=>{const saved=await api('legal_template_save',{type,restore:1,disclaimer:1});box?.close();cfg.legal_seller.versions[type]=saved.version;cfg.legal_seller.disclaimer=saved.disclaimer;document.getElementById('ss-legal-seller')?.replaceWith(legalSeller());message(t('Contract text saved as version %s.',saved.version));}));
    restore.hidden=!r.custom;
    box=dialog(r.title+' · '+t('Contract text'),[draftNote(),...(needs?[el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'disclaimer',value:'1',required:'required'}),t('I have read this notice and accept it.'))]:[]),
      r.warnings.length?note(t('Check these points:')+' '+r.warnings.join(' ')):null,field('html',t('Contract text'),r.html,'textarea'),list,history,el('div',{class:'ss-actions'},restore)].filter(Boolean),
      async data=>{const saved=await api('legal_template_save',{...data,type});cfg.legal_seller.versions[type]=saved.version;cfg.legal_seller.disclaimer=saved.disclaimer;document.getElementById('ss-legal-seller')?.replaceWith(legalSeller());message(t('Contract text saved as version %s.',saved.version)+(saved.warnings.length?' '+t('Check these points:')+' '+saved.warnings.join(' '):''));},
      t('Saving creates a new version. Orders already placed keep the text their buyer accepted.'),t('Save'));
    box.style.width='min(1100px,96vw)';const area=box.querySelector('textarea[name=html]');if(area){area.rows=22;area.style.fontFamily='ui-monospace,monospace';area.style.fontSize='13px';}
  }
  function healthCenter(){
    const mount=el('section',{class:'ss-health',id:'ss-health'}),content=el('div');
    const refresh=btn(t('Check again'),()=>run(refresh,loadHealth));
    async function copyDiagnostics(data){
      const text=JSON.stringify(data,null,2);
      if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);}
      else{const area=el('textarea',{readonly:'readonly'});area.value=text;document.body.append(area);area.select();document.execCommand('copy');area.remove();}
      message(t('Support summary copied. It contains no passwords, customer details, or order details.'));
    }
    function downloadDiagnostics(data){downloadJson('storeruler-support-'+cfg.today+'.json',data);message(t('Support file downloaded without passwords, customer details, or order details.'));}
    async function loadHealth(){
      const r=await api('health_read'),statusLabels={ready:t('Ready'),attention:t('Review'),blocked:t('Fix first'),info:t('Waiting work')},statusIcons={ready:'yes-alt',attention:'warning',blocked:'dismiss',info:'clock'},priority={records:1,store:2,timezone:2.5,checkout:3,orders:4,shipping:5,payments:6,legal:6.5,catalog:7,background:8,conflicts:9,first_order:10};
      const first=[...r.checks].filter(c=>c.status==='blocked'||c.status==='attention').sort((a,b)=>(a.status==='blocked'?-100:0)+(priority[a.id]||50)-((b.status==='blocked'?-100:0)+(priority[b.id]||50)))[0];
      // A step for when the owner is ready (a test order, a first connection) is not waiting work: its own count, only when there is one.
      const waitingLabel=(r.counts.info===1?t('1 waiting work group'):t('%s waiting work groups',r.counts.info))+(r.counts.later?' · '+t('%s to do when ready',r.counts.later):'');
      replaceContent(content,
        el('div',{class:'ss-health-summary','data-status':r.status},
          el('div',{},el('span',{class:'ss-sale-kicker'},t('STORE HEALTH')),el('h2',{},r.status==='ready'?t('Ready for daily use'):r.status==='blocked'?t('Complete critical settings first'):t('Review a few settings')),el('p',{},t('%s ready · %s to review · %s to fix first · %s',r.counts.ready,r.counts.attention,r.counts.blocked,waitingLabel))),
          el('div',{class:'ss-actions'},refresh,btn(t('Copy support summary'),()=>run(null,()=>copyDiagnostics(r.diagnostics))),btn(t('Download support file'),()=>downloadDiagnostics(r.diagnostics)))
        ),
        first?el('aside',{class:'ss-health-next'},el('strong',{},t('Do this first: %s',first.title)),el('p',{},first.detail),first.url?link(first.action||t('Open setting'),first.url):null):note(t('No critical or incomplete setup was found. Continue daily work from its work area.')),
        el('div',{class:'ss-health-grid'},r.checks.map(c=>el('article',{class:'ss-health-card','data-status':c.status},
          el('div',{class:'ss-health-card-head'},icon(c.optional?'info':statusIcons[c.status]||'info'),el('div',{},el('span',{class:'ss-health-state'},c.optional?t('Optional'):c.later?t('When ready'):statusLabels[c.status]||c.status),el('h3',{},c.title))),
          el('strong',{class:'ss-health-summary-text'},c.summary),el('p',{},c.detail),c.url&&c.action?link(c.action,c.url):null,
          // A one-click repair (Health: the price lookup table, products with options in stock): its route, then the checks again.
          c.fix?btn(c.fix.label,e=>{if(c.fix.confirm&&!window.confirm(c.fix.confirm))return;run(e.currentTarget,async()=>{await api(c.fix.route,{});message(t('Done. The checks were read again.'));await loadHealth();});},'primary'):null,
          // Scheduled jobs stuck or late (Health::scheduled_jobs()): each kind with its group, the plugin that runs it and since when.
          c.jobs&&c.jobs.length?el('ul',{class:'ss-health-items'},...c.jobs.map(j=>el('li',{},el('strong',{},j.hook),' ',el('small',{class:'ss-muted'},(j.kind==='stuck'?t('%1$s stuck in progress since %2$s',j.count,j.since+' UTC'):t('%1$s late since %2$s',j.count,j.since+' UTC'))+(j.via&&c.started?' · '+t('started via %s',c.started[j.via]||j.via):'')+(j.group?' · '+j.group:'')+(j.plugin?' · '+j.plugin:''))))):null,
          // Jobs that stopped half way this week (Health::jobs_died()): each kind, the runners that started them, the plugin.
          c.died&&c.died.length?el('ul',{class:'ss-health-items'},...c.died.map(d=>el('li',{},el('strong',{},d.hook),' ',el('small',{class:'ss-muted'},t('%1$s stopped half way, last %2$s',d.count,d.last+' UTC')+' · '+t('started via %s',Object.entries(d.via||{}).map(([k,n])=>n+' × '+((c.started||{})[k]||k)).join(', '))+(d.group?' · '+d.group:'')+(d.plugin?' · '+d.plugin:''))))):null,
          c.speed?el('p',{},c.speed.text,' ',link(c.speed.label,c.speed.url)):null,
          // Plugins that add to the storefront (Health::storefront_plugins()): each one, the hooks it uses, marked known or not.
          // Addresses that stopped working (Redirects::lost_routes()): the kind, its visits, an example and the closest page (Pro).
          c.routes&&c.routes.length?el('ul',{class:'ss-health-items'},...c.routes.map(r=>el('li',{},el('strong',{},r.prefix+'…'),' ',el('small',{class:'ss-muted'},t('%1$s visits · %2$s addresses · e.g. %3$s',r.hits,r.paths,r.example)+(r.previous?' · '+t('served by the previous theme'):'')+(r.suggestion?' · '+t('closest page: %s',r.suggestion):''))))):null,
          // Pages left from the previous theme (Health::leftover_pages()): to draft, or to draft with a 301 to a page the owner names.
          c.pages&&c.pages.length?el('ul',{class:'ss-health-items'},...c.pages.map(p=>{
            const act=(e,operation,target)=>run(e.currentTarget,async()=>{const x=await api('health_leftover_page',{id:p.id,operation,target:target||'',confirm:1});message(x.redirect?t('Set to draft; its address now redirects to %s.',x.redirect):t('Set to draft.'));await loadHealth();});
            return el('li',{},el('strong',{},p.title),' ',el('small',{class:'ss-muted'},p.path+' · '+t('Template: %s',p.template)),' ',
              btn(t('Set to draft'),e=>{if(window.confirm((p.theme?t('“%s” is set to draft: the theme\'s own page keeps answering its address.',p.title):t('“%s” is set to draft: visitors no longer see it and its address shows “not found”.',p.title))+' '+t('You can publish it again from its edit screen.')))act(e,'draft');}),
              c.redirects&&!p.theme?btn(t('Set to draft and redirect'),e=>{const to=(window.prompt(t('Enter where it goes: a path such as /new-product or a full address.'),'/')||'').trim();if(to&&window.confirm(t('“%s” is set to draft and its address sends visitors and search engines to %s with a 301 redirect.',p.title,to)))act(e,'redirect',to);}):null,
              p.edit?link(t('Edit'),p.edit):null);
          })):null,
          // Address rows of orders that are gone (Health::address_leftovers()): deleted for good after the administrator confirms.
          c.address_leftovers&&c.address_leftovers.can_clean?btn(t('Delete these %s rows',c.address_leftovers.rows),e=>{if(window.confirm(t('%s address rows of orders that no longer exist are deleted for good. Live orders are not touched.',c.address_leftovers.rows)))run(e.currentTarget,async()=>{const x=await api('health_address_leftovers_clean',{confirm:1});message(x.left?t('%1$s rows deleted; %2$s are left. Run it again to delete the rest.',x.removed,x.left):t('%s rows deleted.',x.removed));await loadHealth();});}):null,
          // One subject on the "on hold" and "processing" customer e-mails (Health::same_mail_subjects()): a subject of its own for "on hold".
          c.mail_subjects&&c.mail_subjects.can_fix?btn(t('Use a subject of its own for “on hold”'),e=>{if(window.confirm(t('The “on hold” e-mail gets the subject “%1$s” and the heading “%2$s”. The “processing” e-mail stays as it is. You can change both in WooCommerce → Settings → Emails.',c.mail_subjects.subject_new,c.mail_subjects.heading_new)))run(e.currentTarget,async()=>{await api('health_mail_subjects_fix',{confirm:1});message(t('The “on hold” e-mail now has a subject of its own.'));await loadHealth();});}):null,
          // Pages naming a template the theme lacks (Health::missing_templates()): the default template, one page or all.
          c.templates&&c.templates.length?el('div',{},el('ul',{class:'ss-health-items'},...c.templates.map(p=>el('li',{},el('strong',{},p.title),' ',el('small',{class:'ss-muted'},t('Template: %s',p.template)),' ',
            btn(t('Use the default template'),e=>{if(window.confirm(t('“%s” uses the default template from now on; its content stays as it is.',p.title)))run(e.currentTarget,async()=>{await api('health_template_default',{id:p.id,confirm:1});message(t('Default template set.'));await loadHealth();});}),
            p.edit?link(t('Edit'),p.edit):null))),
            c.templates.length>1?btn(t('Use the default template for all %s',c.templates.length),e=>{if(window.confirm(t('These %s pages use the default template from now on; their content stays as it is.',c.templates.length)))run(e.currentTarget,async()=>{await api('health_template_default',{all:1,confirm:1});message(t('Default template set.'));await loadHealth();});}):null):null,
          // A slow server cron (Health::cron_commands()): the commands to run every minute.
          c.commands&&c.commands.length?el('ul',{class:'ss-health-items'},...c.commands.map(x=>el('li',{},el('code',{},x)))):null,
          c.items&&c.items.length?el('ul',{class:'ss-health-items'},...c.items.map(i=>el('li',{},el('strong',{},i.name),' ',el('small',{class:'ss-muted'},i.hooks.join(', ')),' ',
            btn(i.known?t('Forget'):t('Mark as known'),e=>run(e.currentTarget,async()=>{await api('health_storefront_known',{key:i.key,forget:i.known?1:0});await loadHealth();}))))):null,
          
        ))),
        heading(t('Compatibility & conflicts')),
        el('div',{class:'ss-health-grid'},
          el('article',{class:'ss-health-card','data-status':r.compatibility.versions_ready?'ready':'blocked'},el('h3',{},t('Software versions')),el('strong',{},`WordPress ${r.compatibility.wordpress} · WooCommerce ${r.compatibility.woocommerce} · PHP ${r.compatibility.php}`),el('p',{},r.compatibility.versions_ready?t('These versions meet StoreRuler requirements.'):t('Update the outdated software before using StoreRuler.'))),
          el('article',{class:'ss-health-card','data-status':'ready'},el('h3',{},t('Order storage')),el('strong',{},r.compatibility.order_storage==='HPOS'?t('Optimized order storage'):t('Standard order storage')),el('p',{},t('StoreRuler supports both WooCommerce order storage modes.'))),
          
          el('article',{class:'ss-health-card','data-status':r.compatibility.version_ready?'ready':'blocked'},el('h3',{},t('StoreRuler version')),el('strong',{},r.compatibility.installed_version||t('Not recorded')),el('p',{},r.compatibility.version_ready?t('The code and saved data version match.'):t('The saved data version and installed code do not match.')))
        ),
        note(t('Removing StoreRuler leaves orders, products, customers, stock and saved preferences in WordPress. Make a full site backup with your hosting provider before changing plugins.')),
        el('p',{class:'ss-health-time'},t('Last checked: %s · This screen does not change settings automatically.',stampText(r.generated_at)))
      );
    }
    mount.append(content);app.append(mount);run(null,loadHealth);
  }
  function downloadJson(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
  function carrierProfilesCenter(){
    const mount=el('div',{id:'ss-carrier-profiles'});app.append(mount);mount.append(slowNote(note(t('Loading carrier choices…'))));
    run(null,async()=>{
      const saved=await api('carrier_profiles_read'),form=el('form');
      form.append(panel(el('h2',{},t('Common carriers')),note(t('Add the carrier or courier names you use most, one per line. They will appear first when you record a shipment. No carrier account is connected by saving a name.')),field('names',t('Carrier names (up to 8)'),saved.names.join('\n'),'textarea'),submit(t('Save carrier names'))));
      formSubmit(form,async data=>{const result=await api('carrier_profiles_save',data);cfg.carriers=result.choices;cfg.carrier_default=result.default;message(t('Your carrier choices were saved.'));});
      mount.replaceChildren(form);
    });
  }
  function customersPage(){
    // The profile's dates are the store's calendar days (a note written at 00:45 in Madrid is that day, wherever it is read).
    const storeDay=value=>date(String(value||'').trim().slice(0,10));
    // Sales started from the profile, payments taken there and customer groups (B2B) are the paid build's.
    let intro=t('Find a customer and see orders, balances, notes, and contact preferences in one profile.'),contactHeading=t('Contact preferences');
    
    app.append(el('div',{class:'ss-page-heading ss-customer-page-heading'},el('div',{},el('h1',{},t('Customers')),el('p',{},intro))));
    // An opened profile shows on its own at the top of the page; "All customers" (or the browser's back button) returns to the
    // directory and its tools where they were. The profile used to open under the whole directory, about 2,400px down.
    const listView=el('div',{class:'ss-customer-list-view'}),card=el('div'),backLink=el('a',{class:'ss-back-link',href:'admin.php?page=storesuit-customers'},t('← All customers')),profileView=el('div',{class:'ss-customer-profile-view',hidden:'hidden'},backLink,card);let ticket=0,listScroll=0;
    app.append(profileView,listView);
    let onAccount=false;
    
    const showList=how=>{++ticket;profileView.hidden=true;listView.hidden=false;card.replaceChildren();if(how!=='pop'){const url=new URL(location.href);url.searchParams.delete('id');history.replaceState(null,'',url);}scrollTo(0,listScroll);};
    backLink.addEventListener('click',e=>{e.preventDefault();if(history.state?.ssCustomer)history.back();else showList();});
    window.addEventListener('popstate',()=>{const id=new URLSearchParams(location.search).get('id');if(id)show(id,'pop');else if(!profileView.hidden)showList('pop');});
    let canCollect=()=>false,collect=()=>{};
    
    // The payments taken towards the balance: when, by whom, how and how much (owner, 2 Nov 2026).
    let takenPayments=()=>null;
    
    // A customer without an account (owner, 29 Oct 2026): their phone number's guest orders and till debt, and the payment.
    const guestView=c=>{
      const finance=c.finance!==false,due=Object.entries(c.account.totals).filter(([,n])=>Number(n)>0);let pay=null;
      
      const orders=c.orders.length?el('div',{class:'ss-customer-order-grid'},...c.orders.map(o=>el('article',{class:'ss-customer-order-card'},
        el('div',{class:'ss-customer-order-head'},el('h3',{},el('a',{href:'admin.php?page=storesuit-orders&order='+o.id},'#'+o.number)),el('strong',{class:'ss-customer-order-amount'},money(o.total,o.currency))),
        el('div',{class:'ss-customer-order-meta'},el('span',{},storeDay(o.created)),el('span',{},label(o.channel)),el('span',{class:'ss-state'},o.abandoned?t('Checkout not completed'):o.stage_label&&o.stage!=='closed'?o.stage_label:label(o.status)),o.awaiting_payment?el('span',{class:'ss-state'},t('Awaiting payment')):null)))):el('p',{class:'ss-empty'},t('No orders under this phone number yet.'));
      replaceContent(card,
        panel(el('div',{class:'ss-customer-head'},el('div',{},el('span',{class:'ss-sale-kicker'},t('CUSTOMER HUB')),el('h2',{},c.name||t('No name')),el('p',{class:'ss-muted'},[c.company,c.email,c.phone].filter(Boolean).join(' · '))),el('div',{class:'ss-actions'},pay)),
          el('div',{class:'ss-customer-chips'},el('span',{class:'ss-state'},t('No account'))),note(t('This customer has no account: their guest orders and till debts are kept together under the phone number. To give them one, create a New customer with the same phone number; these orders and debts then join it.'))),
        el('div',{class:'ss-kpis'},panel(el('span',{},t('Valid orders')),el('strong',{class:'ss-number'},c.count),el('small',{},c.last_order?t('Last valid order: %s',storeDay(c.last_order)):t('No valid orders yet'))),finance?panel(el('span',{},t('Outstanding balance')),el('strong',{class:'ss-number'},due.length?due.map(([cur,n])=>money(n,cur)).join(' · '):money(0))):null),
        ...(finance&&(c.account.orders||[]).length?[table([t('Open order'),t('Channel'),t('Remaining')],c.account.orders.map(o=>[link('#'+o.number,'admin.php?page=storesuit-orders&order='+o.id),label(o.channel),money(o.due,o.currency)]))]:[]),
        finance&&Number(c.account.manual)>0?note(t('Manual balance outside orders: %s',money(c.account.manual))):null,
        takenPayments(c),
        heading(t('Latest 20 orders')),orders);
      if(profileView.hidden){profileView.hidden=false;listView.hidden=true;scrollTo(0,0);const name=card.querySelector('.ss-customer-head h2');if(name){name.tabIndex=-1;name.focus({preventScroll:true});}}
    };
    const show=async(id,how='open')=>{const current=++ticket;await run(null,async()=>{const guest=/^g[0-9a-f]{64}$/.test(String(id)),c=await api(guest?'customer_guest_card':'customer_card',{id});if(current!==ticket)return;const profileUrl=new URL(location.href);profileUrl.searchParams.set('id',String(c.id));if(profileView.hidden&&how==='open'){listScroll=scrollY;history.pushState({ssCustomer:c.id},'',profileUrl);}else history.replaceState(history.state,'',profileUrl);
      if(c.guest){guestView(c);return;}
      const eventLabel=e=>({customer_registered:t('Customer account opened'),customer_profile_updated:t('Tag / contact preference updated'),customer_details_updated:t('Customer details updated'),customer_note_added:t('Internal note added'),guest_order_linked:t('Guest order linked'),trade_profile_updated:t('B2B / payment terms updated'),account_collection:t('Collected from shared account'),order:t('Order created'),created:t('Order created'),order_created:t('Order created'),order_edited:t('Order edited'),order_email_updated:t('Order email updated'),invoice_info_updated:t('Invoice information updated'),payment_recorded:t('Collection recorded'),fulfil_picked:t('Products picked'),fulfil_packed:t('Products packed'),fulfil_shipped:t('Shipment recorded'),shipment_tracking_added:t('Tracking information added'),handover:t('Hand-off recorded'),flow_start:t('Preparation started'),flow_ready:t('Order prepared'),flow_delivered:t('Delivery confirmed'),return_request:t('Return request received'),return_approve:t('Return request approved'),return_reject:t('Return request rejected'),return_refund:t('Return completed'),return_exchange:t('Exchange completed'),cancelled:t('Order cancelled')}[e]||t('Other action'));
      const contactLabel={unknown:t('No record'),allowed:t('Contact allowed'),declined:t('Does not want contact')},contactTitle={email:t('Email'),sms:'SMS',whatsapp:'WhatsApp'};
      const editProfile=()=>dialog(t('Tags and contact preferences'),[el('input',{type:'hidden',name:'version',value:c.version}),field('tags',t('Internal business tags'),c.profile.tags.join(', ')),...Object.entries(contactTitle).map(([key,title])=>field('contact_'+key,title,c.profile.contact[key].status,'text',contactLabel))],async data=>{await api('customer_profile_save',{...data,id:c.id,confirmed:1});await show(c.id);message(t('Customer tags and contact preferences updated.'));},t('The saved status should reflect the customer’s latest statement to the business. This record is not legal proof of marketing consent and does not send messages automatically.'),t('Update profile'));
      // The address in the shared order (KIT-2): country, then the province chosen from WooCommerce's list, then the district.
      const editDetails=()=>{const d=c.details,addressBlock=el('details',{class:'ss-customer-details-address'},el('summary',{},t('Billing address (optional)')),addressFields(d));
        const dialogBox=dialog(t('Edit customer details'),[el('input',{type:'hidden',name:'details_version',value:c.details_version}),note(t('These details are used for future sales. Past orders stay unchanged; the customer’s account sign-in email is not changed or notified.')),el('h3',{},t('Name and sales contact')),field('display_name',t('Name shown in StoreRuler'),d.display_name),field('first_name',t('Billing first name'),d.first_name),field('last_name',t('Billing last name'),d.last_name),field('company',t('Company (optional)'),d.company),field('email',t('Sales contact email (optional)'),d.email,'email'),field('phone',t('Phone'),d.phone),note(t('Account sign-in email: %s',d.account_email)),addressBlock,el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirmed',value:'1',required:'required'}),t('I reviewed these customer details.'))],async data=>{if(!data.confirmed)throw Error(t('Confirm the customer details before saving.'));await api('customer_details_save',{...data,id:c.id});await show(c.id);message(t('Customer details saved for future sales.'));},'',t('Save customer details'));
        dialogBox.classList.add('ss-customer-details-dialog');dialogBox.querySelector('[name=display_name]').required=true;
      };
      const addNote=()=>dialog(t('Add internal customer note'),[field('note',t('Note the team should know'),'','textarea')],async data=>{await api('customer_note_add',{...data,id:c.id,confirmed:1});await show(c.id);message(t('Customer note saved with a timestamp.'));},t('This note is visible to store managers. Do not enter card numbers, passwords, or unnecessary sensitive information; notes are retained for activity history.'),t('Add note'));
      
      const noteFooter=n=>[storeDay(n.at),t('Internal note'),n.author].filter(Boolean).join(' · ');
      const notesBox=el('div',{class:'ss-customer-notes'},...c.profile.notes.map(n=>el('article',{},el('p',{},n.text),el('small',{},noteFooter(n)))));let notePage=1;
      const moreNotes=c.profile.notes_has_more?btn(t('Show older notes'),async e=>run(e.currentTarget,async()=>{const page=await api('customer_notes',{id:c.id,page:++notePage});notesBox.append(...page.items.map(n=>el('article',{},el('p',{},n.text),el('small',{},noteFooter(n)))));if(!page.has_more)e.currentTarget.remove();})):null;
      // The order desk's stage (New, Preparing, Ready, Completed), not WooCommerce's status word; a closed order keeps its own word.
      const orderState=o=>o.abandoned?t('Checkout not completed'):o.stage_label&&o.stage!=='closed'?o.stage_label:label(o.status);
      const recentOrders=c.orders.length?el('div',{class:'ss-customer-order-grid'},...c.orders.map(o=>el('article',{class:'ss-customer-order-card'},
        el('div',{class:'ss-customer-order-head'},el('h3',{},el('a',{href:'admin.php?page=storesuit-orders&order='+o.id},'#'+o.number)),el('strong',{class:'ss-customer-order-amount'},money(o.total,o.currency))),
        el('div',{class:'ss-customer-order-meta'},el('span',{},storeDay(o.created)),el('span',{},label(o.channel)),el('span',{class:'ss-state'},orderState(o)),o.awaiting_payment?el('span',{class:'ss-state'},t('Awaiting payment')):null),
        
      ))):el('p',{class:'ss-empty'},t('No orders are linked to this account yet.'));
      
      // Balances and collections are for people with the money permission or the permission to take payments (Store Staff has it unless turned off for them).
      const finance=c.finance!==false,primary=Object.entries(c.totals)[0],dueEntries=Object.entries(c.account.totals).filter(([,n])=>Number(n)>0),dueText=dueEntries.length===0?money(0):dueEntries.length===1?money(dueEntries[0][1],dueEntries[0][0]):t('In %s currencies',dueEntries.length),topChannel=Object.entries(c.channels).sort((a,b)=>b[1]-a[1])[0];
      // The shared account (legacy till debt, manual balance, collecting from it) is the paid build's. The free card's account
      // figures are what this customer's orders still owe, which the purchase table already shows per currency.
      let salesIntro=()=>heading(t('Purchase history'));
      
      replaceContent(card,
        panel(el('div',{class:'ss-customer-head'},el('div',{},el('span',{class:'ss-sale-kicker'},t('CUSTOMER HUB')),el('h2',{},c.name),el('p',{class:'ss-muted'},[c.company,c.email,c.phone].filter(Boolean).join(' · ')),el('details',{class:'ss-customer-advanced'},el('summary',{},t('Advanced account options')),el('div',{class:'ss-actions'},link(t('WooCommerce account profile'),c.edit_url),
          
        ))),el('div',{class:'ss-actions'},
          
          btn(t('Edit customer details'),editDetails),btn(t('Tags and contact'),editProfile))),el('div',{class:'ss-customer-chips'},...(c.segments||[]).map(x=>el('span',{class:'ss-state'},x)),...(c.profile.tags||[]).map(x=>el('span',{class:'ss-state ss-customer-tag'},x)))),
        el('div',{class:'ss-kpis'},panel(el('span',{},t('Valid orders')),el('strong',{class:'ss-number'},c.count),el('small',{},c.last_order?t('Last valid order: %s',storeDay(c.last_order)):t('No valid orders yet'))),finance?panel(el('span',{},t('Outstanding balance')),el('strong',{class:'ss-number'},dueText),el('small',{},c.account.ambiguous?t('Phone match is ambiguous'):dueEntries.length>1?dueEntries.map(([cur,n])=>money(n,cur)).join(' · '):dueEntries.length?t('Still to collect'):t('No balance due'))):null,panel(el('span',{},t('Return records')),el('strong',{class:'ss-number'},c.returns),el('small',{},t('Return requests and refunds'))),panel(el('span',{},t('Most used channel')),el('strong',{class:'ss-number'},label(topChannel?.[0]||'—')),el('small',{},topChannel?tn('%s valid order','%s valid orders',topChannel[1]):t('No sales')))),
        panel(heading(contactHeading),el('div',{class:'ss-customer-contact'},...Object.entries(contactTitle).map(([key,title])=>el('div',{},el('span',{},title),el('strong',{},contactLabel[c.profile.contact[key].status]),el('small',{},c.profile.contact[key].at?t('Last record: %s',storeDay(c.profile.contact[key].at)):t('No preference recorded yet'))))),note(t('Contact preferences are internal information only. They do not send messages automatically and do not replace formal consent records.')),
          
        ),
        
        panel(heading(t('Team notes')),c.profile.notes.length?notesBox:el('p',{class:'ss-empty'},t('No internal notes yet.')),c.profile.notes_total?el('small',{class:'ss-muted'},tn('%s note saved','%s notes saved',c.profile.notes_total)):null,moreNotes,btn(t('Add new note'),addNote)),
        salesIntro(),
        finance?table([t('Currency'),t('Valid orders'),t('Sales after refunds'),t('Net collections'),t('Outstanding balance')],Object.entries(c.totals).map(([currency,row])=>[currency,row.orders,money(row.sales,currency),money(row.collected,currency),money(row.outstanding,currency)])):table([t('Currency'),t('Valid orders'),t('Sales after refunds')],Object.entries(c.totals).map(([currency,row])=>[currency,row.orders,money(row.sales,currency)])),
        
        heading(t('Customer timeline')),note(t('The latest 60 events are shown; order activity covers the latest 100 orders.')),table([t('Date'),t('Event'),t('Record')],(c.timeline||[]).map(row=>[storeDay(row.at),row.event_label||eventLabel(row.type),row.order_id?link('#'+row.order_id,'admin.php?page=storesuit-orders&order='+row.order_id):t('Customer profile')])),
        
        heading(t('Latest 20 orders')),
        
        recentOrders
      );
      if(profileView.hidden){profileView.hidden=false;listView.hidden=true;scrollTo(0,0);const name=card.querySelector('.ss-customer-head h2');if(name){name.tabIndex=-1;name.focus({preventScroll:true});}}
    });};
    const recent=el('section',{class:'ss-customer-recent','aria-label':t('Recent customers')});listView.append(window.StoreSuitCustomerDirectory?window.StoreSuitCustomerDirectory({el,btn,field,api,run,note,panel,heading,link,table},show):searchBox('customers',r=>show(r.id)),
      
      recent,
      
    );
    run(null,async()=>{
      const rows=await api('customer_recent');
      const recentCards=rows.map(r=>el('article',{class:'ss-customer-recent-card'},
        el('button',{type:'button',class:'ss-customer-recent-open',onclick:()=>show(r.id)},r.name),
        el('p',{},[r.email,r.phone].filter(Boolean).join(' · ')),
        el('div',{class:'ss-customer-recent-meta'},el('span',{},storeDay(r.last_order)),el('span',{class:'ss-state'},label(r.last_channel)))
      ));
      recent.replaceChildren(heading(t('Recent customers')),
        rows.length?el('div',{class:'ss-customer-recent-grid'},...recentCards):note(t('No account-linked orders yet.')),
        note(t('This shortcut shows the first 8 registered accounts found in the latest 200 orders. Guest orders remain on the Orders screen; use search to open other customers.')));
    });
    const group=(window.StoreSuitNavigation||[]).find(g=>g.key==='customers'),tools=group?group.children.filter(c=>!c.url.endsWith('page=storesuit-customers')):[];if(tools.length)listView.append(heading(t('Customer tools')),el('div',{class:'ss-actions'},tools.map(c=>link(c.name,c.url))));
    // Opened by address (?id=): the profile alone, at once; if it cannot be read, the list comes back with the error message.
    const id=new URLSearchParams(location.search).get('id');if(id){profileView.hidden=false;listView.hidden=true;card.replaceChildren(slowNote(note(t('Loading…'))));show(id,'initial').then(()=>{if(!card.querySelector('.ss-customer-head'))showList();});}
  }
  function orderDesk(){return window.StoreSuitOrderDesk({app,cfg,state,el,btn,link,note,panel,heading,field,table,money,date,label,api,run,dialog,message,openOrder,detail,prepareItem,decimal,setMoney,moneyValues,day:dayText,stamp:stampText,addressFields,clearError,tn,
    
    searchBox,filters:{queue:queueFilter,search:orderSearch,channel:orderChannel,...orderMore},refresh:()=>run(null,load),close:()=>{++openTicket;const prior=selectedOrder,changed=orderChanged;selectedOrder=0;orderChanged=false;ordersPage();app.querySelector('[data-order="'+prior+'"] .ss-order-open')?.focus();if(changed)run(null,load);},changeFilter:(values,typing=false)=>{
    if(values.queue!==undefined)queueFilter=values.queue;if(values.search!==undefined)orderSearch=values.search;if(values.channel!==undefined)orderChannel=values.channel;if(values.page!==undefined)listPage=values.page;for(const k of ['payment','period','from','to','sort'])if(values[k]!==undefined)orderMore[k]=values[k];
    selectedOrder=0;++openTicket;clearTimeout(searchTimer);const url=new URL(location.href);url.searchParams.set('queue',queueFilter);url.searchParams.delete('order');history.replaceState(null,'',url);
    if(typing){++loadTicket;searchTimer=setTimeout(()=>run(null,()=>load(true)),400);}else run(null,load);
  }});}
  function ordersPage(){orderDesk().list();}
  // Web-cart lists (31 Oct 2026): counters on top, then one compact row per cart with its product pictures, who it is,
  // where the shopper came from, item count, total and last change. The paid Carts screen draws its three lists with these.
  function cartViews(){
    const ago=value=>{const d=new Date(value);if(!value||Number.isNaN(d.getTime()))return '';const m=Math.max(0,Math.floor((Date.now()-d.getTime())/60000));return m<1?t('Just now'):m<60?t('%s min ago',m):m<2880?t('%s h ago',Math.floor(m/60)):t('%s days ago',Math.floor(m/1440));};
    const when=value=>{const d=new Date(value);return el('span',{class:'ss-cart-when',title:Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(d)},ago(value));};
    const tag=(kind,label)=>el('span',{class:'ss-cart-tag is-'+kind},label);
    // A channel badge; the referring site's name shows for "other site" and as the hover text elsewhere.
    // No source ('' or 'none': the browser brought no visit details) reads Unknown; 'link' is a bare add-to-cart link (CartSignals::UNKNOWN).
    const source=r=>r.source&&r.source!=='none'?el('span',{class:'ss-cart-source'+(r.source==='link'?' is-unknown':''),'data-source':r.source,title:r.source==='link'?t('Added through a bare add-to-cart link, without the store’s page scripts or a page it came from: usually a search engine or another automated visitor.'):r.source_host||''},el('i',{'aria-hidden':'true'}),r.source_label||r.source,...(r.source==='other'&&r.source_host?[el('small',{},r.source_host)]:[])):el('span',{class:'ss-cart-source is-unknown',title:t('WooCommerce recorded no source for this visit: its order attribution is off, or the shopper did not allow it.')},el('i',{'aria-hidden':'true'}),t('Unknown'));
    const thumbs=products=>el('span',{class:'ss-cart-thumbs','aria-hidden':'true'},...(products.length?products.slice(0,3).map(p=>p.image?el('img',{src:p.image,alt:'',width:36,height:36,loading:'lazy'}):el('span',{class:'ss-cart-thumb-ph'})):[el('span',{class:'ss-cart-thumb-ph'})]));
    const kpis=items=>el('div',{class:'ss-mini-grid ss-cart-kpis'},...items.map(([label,value,tone])=>el('div',{class:'ss-mini'+(tone?' is-'+tone:'')},el('span',{},label),el('strong',{},String(value)))));
    const sources=list=>list&&list.length?el('div',{class:'ss-cart-sources',role:'group','aria-label':t('Where these carts came from')},el('span',{class:'ss-cart-sources-title'},t('Came from')),...list.map(s=>el('span',{class:'ss-cart-source'+(s.source?'':' is-unknown'),'data-source':s.source||'unknown'},el('i',{'aria-hidden':'true'}),s.label||t('Unknown'),el('b',{},String(s.carts))))):null;
    // rows: {title, tags, products, source, source_label, source_host, count, total, currency, when, extra}.
    const list=(rows,cls='')=>el('div',{class:('ss-cart-list '+cls).trim()},
      el('div',{class:'ss-cart-row ss-cart-row-head','aria-hidden':'true'},...[t('Cart'),t('Source'),t('Quantity'),t('Total'),t('Last change')].map(x=>el('span',{},x))),
      ...rows.map(r=>el('article',{class:'ss-cart-row'},
        el('div',{class:'ss-cart-who'},thumbs(r.products||[]),el('div',{class:'ss-cart-who-text'},el('div',{class:'ss-cart-title'},el('strong',{},r.title),...(r.tags||[])),el('small',{class:'ss-cart-names'},(r.products||[]).map(p=>t('%s × %s',p.name,p.qty)).join(', ')))),
        el('div',{class:'ss-cart-cell','data-label':t('Source')},source(r)),
        el('div',{class:'ss-cart-cell ss-cart-count','data-label':t('Quantity')},r.count===null||r.count===undefined?'—':String(r.count)),
        el('strong',{class:'ss-cart-cell ss-cart-total','data-label':t('Total')},money(r.total,r.currency)),
        el('div',{class:'ss-cart-cell','data-label':t('Last change')},when(r.when)),
        ...(r.extra&&r.extra.length?[el('div',{class:'ss-cart-extra'},...r.extra)]:[])
      )));
    // A cart summary (CartSignals::read()) as a row; a signed-in customer's name opens their profile.
    const signal=(r,extra=[])=>({title:r.customer_url?el('a',{href:r.customer_url},r.customer):r.customer_id?r.customer:t('Anonymous visitor'),tags:r.team?[tag('team',t('Team (test)'))]:r.customer_id?[tag('registered',t('Registered customer'))]:[],products:r.products,source:r.source,source_label:r.source_label,source_host:r.source_host,count:r.item_count,total:r.estimated_total,currency:r.currency,when:r.last_seen,extra});
    // Tracking off: say so, what it keeps and never keeps, and offer the confirmed switch.
    const off=turnOn=>panel(el('span',{class:'ss-sale-kicker'},t('CART TRACKING')),el('h2',{},t('Cart tracking is off')),el('p',{},t('Nothing is recorded while it is off, so the cart lists and the Home page show no carts.')),
      el('ul',{class:'ss-cart-off-list'},el('li',{},t('Kept: the products, quantities and total of each web cart, when it last changed, and where the shopper came from (the channel and the site name only).')),el('li',{},t('Never kept: a guest’s name, email, phone, address, payment details or session token.')),el('li',{},t('Each summary is deleted 72 hours after its last change. Nothing is sent to shoppers.'))),
      btn(t('Turn on cart tracking'),turnOn,'primary'));
    const team=()=>el('p',{class:'ss-cart-team-note'},t('Store team carts are not counted.'));
    return {kpis,sources,list,signal,off,team,tag,when};
  }
  function cartSignalsPage(){
    const C=cartViews();
    
    app.append(el('div',{class:'ss-page-heading'},el('div',{},el('h1',{},t('Live carts')),el('p',{},t('See carts being filled now and carts that stopped changing, before they become an order. This is an internal work signal, not a customer message.')))));
    const content=el('div',{'aria-live':'polite'});app.append(content);
    
    const confirmSetting=enabled=>dialog(enabled?t('Turn on web-cart view'):t('Turn off web-cart view'),[
      note(enabled?t('StoreRuler will start keeping short-lived, minimal cart summaries from now on. Guest names, email addresses, phone numbers and session tokens are not stored.'):t('Turning this off removes StoreRuler cart summaries. It does not remove customers’ WooCommerce carts or orders.')),
      el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirmed',value:'1',required:'required'}),t('I reviewed what this setting stores and removes.'))
    ],async data=>{if(!data.confirmed)throw Error(t('Confirm this change before saving.'));await api('cart_signals_save',{...data,enabled:enabled?'1':'0'});await show(1);message(enabled?t('Web-cart view is on. Carts being filled appear under Active now; a cart unchanged for an hour appears as waiting.'):t('Web-cart view is off. StoreRuler cart summaries were removed.'));},'',enabled?t('Turn on view'):t('Turn off and clear summaries'));
    let view='waiting';
    async function show(page=1,which=view){
      view=which;const data=await api('cart_signals_read',{page,view});
      if(!data.enabled){content.replaceChildren(C.off(()=>confirmSetting(true)));return;}
      // The team's own carts are tests (row.team): the active view lists them, marked, but no figure counts them, so 'Active now'
      // and the 'Active now (%s)' button (recent_active: no team carts, as on Home) say the same number. Team carts are registered.
      const team=data.view==='active'?Math.max(0,data.total-data.recent_active):0;
      const metrics=C.kpis([[t('Active now'),data.recent_active,data.recent_active?'ok':''],[t('Waiting over one hour'),data.waiting,data.waiting?'warn':''],[t('Registered customers'),data.registered-team],[t('Anonymous carts'),data.anonymous]]);
      // Carts being filled now beside those that stopped changing (0.58).
      const views=el('div',{class:'ss-segment ss-cart-signals-views',role:'group','aria-label':t('Which carts')},...[['waiting',t('Waiting over one hour (%s)',data.waiting)],['active',t('Active now (%s)',data.recent_active)]].map(([key,label])=>{const b=btn(label,()=>run(b,()=>show(1,key)));b.setAttribute('aria-pressed',String(data.view===key));return b;}));
      const cards=C.list(data.rows.map(row=>C.signal(row)));
      const previous=btn(t('Previous'),()=>run(previous,()=>show(data.page-1,data.view))),next=btn(t('Next'),()=>run(next,()=>show(data.page+1,data.view)));previous.disabled=data.page<=1;next.disabled=data.page>=data.pages;
      content.replaceChildren(
        metrics,
        el('div',{class:'ss-cart-toolbar'},views,btn(t('Turn off'),()=>confirmSetting(false))),
        el('div',{class:'ss-cart-toolbar'},C.sources(data.sources),C.team()),
        ...(data.source_tracking===false?[note(t('Sources are not recorded yet: the cart table could not be updated. Ask your host to check the database.'))]:[]),
        ...(data.rows.some(r=>r.team)?[note(t('Carts marked Team (test) belong to your signed-in team. They are shown so you can try this screen and are not counted on the Home page.'))]:[]),
        data.rows.length?cards:data.view==='active'?panel(el('h2',{},t('No cart is active right now')),el('p',{},t('Carts being filled in the last hour appear here.'))):panel(el('h2',{},t('No web carts are waiting yet')),el('p',{},data.recent_active?t('Some carts are still active. A cart appears here only after one hour without a change.'):t('New cart activity will appear here after one quiet hour.'))),
        ...(data.pages>1?[el('div',{class:'ss-list-footer'},previous,el('span',{},tn('%s cart · page %s of %s','%s carts · page %s of %s',data.total,data.page,data.pages)),next)]:[]),
        note(t('Only carts changed since this view was enabled are shown. An unchanged cart is not a confirmed lost sale; products, prices and stock must be checked again.'))
      );
    }
    run(null,()=>show());
  }
  async function openOrder(id,button,act=false){const ticket=++openTicket;await run(button,async()=>{const o=await api('order',{id});if(ticket!==openTicket)return;detailTab='overview';detail(o);if(act)orderDesk().next(o);});}
  function dialog(title,fields,handler,warning='',saveLabel=t('Save')){
    if(title===t('Cancel order')&&saveLabel===t('Save'))saveLabel=t('Cancel order');
    const origin=document.activeElement,id='ss-dialog-'+crypto.randomUUID(),d=el('dialog',{class:'ss-dialog','aria-labelledby':id}),f=el('form');let pending=false;
    const cancel=btn(t('Cancel'),()=>{if(!pending)d.close();});
    f.append(el('h2',{id},title));if(warning)f.append(note(warning));
    f.append(el('div',{class:'ss-form-grid'},...fields),el('div',{class:'ss-actions'},submit(saveLabel),cancel));d.append(f);document.body.append(d);
    d.addEventListener('cancel',e=>{if(pending)e.preventDefault();});
    // When the control that opened it was redrawn, focus returns to the window still open underneath (the product window's heading).
    d.addEventListener('close',()=>{d.remove();if(origin?.isConnected)origin.focus();else([...document.querySelectorAll('dialog[open]')].at(-1)?.querySelector('h2[tabindex]')||app.querySelector('.ss-order-detail'))?.focus({preventScroll:true});});
    formSubmit(f,async data=>{pending=true;cancel.disabled=true;try{await handler(data);d.close();}finally{pending=false;cancel.disabled=false;}});d.showModal();return d;
  }
  function prepareItem(o,i){
    const helper=window.StoreSuitMerchant({app,cfg,el,btn,link,note,panel,heading,field,table,api,run,message});
    const remaining={picked:Math.max(0,i.qty-i.refunded_qty-i.fulfilment.picked),packed:Math.max(0,i.fulfilment.picked-i.fulfilment.packed),shipped:Math.max(0,i.fulfilment.packed-i.fulfilment.shipped)};
    const options=Object.fromEntries(Object.entries({picked:t('I picked the product from the shelf'),packed:t('I packed the product'),shipped:o.delivery==='pickup'?t('I handed it to the customer'):t('I handed it to the carrier')}).filter(([k])=>remaining[k]>0));
    if(!Object.keys(options).length){message(t('Delivery steps for this product are complete. Refresh the order to see the latest status.'));return;}
    const stage=field('stage',t('Which task did you just complete?'),Object.keys(options)[0],'text',options),qty=field('qty',t('Quantity completed'),remaining[Object.keys(options)[0]]||1,'number'),code=field('barcode',t('Product barcode or SKU')),ordered=el('div',{class:'ss-qty-badge','aria-label':t('%s in the order',i.qty-i.refunded_qty)},el('strong',{},String(i.qty-i.refunded_qty)),el('span',{},t('in the order'))),all=btn('',()=>{qty.querySelector('input').value=remaining[stage.querySelector('select').value];},'ss-quiet'),bought=(o.labels||[]).filter(l=>l.state==='purchased'||l.state==='closed_paid').pop(),carrier=field('carrier',t('Carrier'),bought?'other':(cfg.carrier_default||'other'),'text',cfg.carriers||{other:t('Other carrier / courier')}),carrierOther=field('carrier_other',t('Other carrier / courier name'),bought?.carrier||''),tracking=field('tracking',t('Tracking number'),bought?.tracking||''),expected=field('expected_delivery',t('Estimated delivery date'),'','date'),hint=note('');
    function toggleCarrier(){carrierOther.hidden=carrier.querySelector('select').value!=='other';}
    stage.addEventListener('change',()=>{qty.querySelector('input').value=remaining[stage.querySelector('select').value];});
    function toggle(){const s=stage.querySelector('select').value,shipping=s==='shipped'&&o.delivery!=='pickup';all.textContent=t('All %s',remaining[s]);qty.querySelector('input').max=remaining[s];qty.querySelector('input').required=true;qty.querySelector('input').min='0.000001';code.hidden=s!=='picked';carrier.hidden=!shipping;carrierOther.hidden=!shipping||carrier.querySelector('select').value!=='other';tracking.hidden=!shipping;expected.hidden=!shipping;code.querySelector('input').required=false;code.querySelector('input').placeholder=t('Scan it; leave empty if the product has no code');hint.textContent=t('You can record at most %s units in this step.',remaining[s])+(shipping?t(' Leave tracking blank if it is not available yet.'):'');}
    stage.addEventListener('change',toggle);carrier.addEventListener('change',()=>{toggleCarrier();toggle();});toggle();
    helper.wizard(t('%s · Delivery',i.name),[
      {title:t('Choose the completed task'),content:el('div',{},stage,note(t('Pick from the shelf, then pack, then deliver. Record only the task you completed.')))},
      {title:t('Confirm quantity'),content:el('div',{},el('div',{class:'ss-qty-head'},ordered,el('div',{class:'ss-qty-input'},qty,all)),hint,code,carrier,carrierOther,tracking,expected),validate:d=>{if(Number(d.qty)<=0||Number(d.qty)>remaining[d.stage])throw Error(t('The completed quantity cannot exceed the remaining quantity for this step.'));if(d.stage==='shipped'&&o.delivery!=='pickup'&&d.carrier==='other'&&!d.carrier_other)throw Error(t('Enter the carrier or courier name.'));}}
    ],async data=>{detailTab='fulfil';detail(await api('fulfil',{...data,id:o.id,item_id:i.id,...(o.unpaid_confirmed?{ship_unpaid:1}:{})}));message(data.stage==='picked'?t('Picking recorded. Next: pack the product.'):data.stage==='packed'?t('Packing recorded. Next: record delivery.'):(o.delivery==='pickup'?t('Hand-off recorded. Check the payment balance separately.'):t('Shipment recorded. Confirm delivery when it reaches the customer, and track the payment balance separately.')));},t('Save completed task'));
  }
  // Set when the open order was saved again (a step, a payment, a review): leaving it reads the list and its queue counts again.
  let orderChanged=false;
  function detail(o){
    orderChanged=orderChanged||selectedOrder===o.id;
    selectedOrder=o.id;
    // Queue rows come from the fresh server query; never put a moved order back into its old queue.
    const index=state.orders.findIndex(x=>x.id===o.id);if(index>=0)state.orders[index]=o;
    ordersPage();orderDesk().show(o);
  }


  function auditPage(){
    const section=el('section',{class:'ss-activity-history'}),filters=el('form',{class:'ss-activity-filters'}),type=field('type',t('Record type'),'','text',{'':t('All record types')}),record=field('record',t('Record number'),'','number'),apply=submit(t('Show activity')),list=el('div',{class:'ss-activity-history-list'}),footer=el('div',{class:'ss-list-footer'});
    const recordInput=record.querySelector('input');recordInput.disabled=true;recordInput.placeholder=t('Select a type first');type.addEventListener('change',()=>{recordInput.disabled=!type.querySelector('select').value;if(recordInput.disabled)recordInput.value='';});
    // Purchases are the paid build's records.
    let intro=t('Find who changed a record and when. Details stay with the related order, product, or customer.');
    
    filters.append(type,record,apply);section.append(pageTitle(t('Activity log')),note(intro),filters,list,footer);app.append(section);
    let cursor=0,loading=false;
    async function loadActivity(reset=false){
      if(loading)return;loading=true;apply.disabled=true;
      if(reset){cursor=0;list.replaceChildren();footer.replaceChildren();}
      try{
        const r=await api('activity_read',{type:type.querySelector('select').value,record:record.querySelector('input').value,cursor});
        const options=type.querySelector('select');if(options.options.length===1)Object.entries(r.types).forEach(([key,label])=>options.append(el('option',{value:key},label)));
        if(!r.items.length&&!list.children.length)list.append(el('p',{class:'ss-empty'},t('No activity matched these filters.')));
        r.items.forEach(item=>list.append(el('article',{class:'ss-activity-history-item'},el('div',{class:'ss-activity-history-main'},el('strong',{},item.event),el('span',{class:'ss-activity-history-meta'},item.type+(item.name?' · '+item.name:'')+(item.record?' #'+item.record:''))),el('div',{class:'ss-activity-history-side'},el('time',{datetime:item.at},stampText(item.at)),el('span',{},item.actor)),item.url?el('a',{href:item.url,class:'ss-activity-history-link'},t('Open record →')):null)));
        cursor=r.next_cursor;footer.replaceChildren(el('span',{},tn('%s activity shown','%s activities shown',list.querySelectorAll('article').length)));if(cursor)footer.append(btn(t('Load earlier activity'),()=>loadActivity()));
      }catch(e){message(e.message,true);}finally{loading=false;apply.disabled=false;}
    }
    filters.addEventListener('submit',e=>{e.preventDefault();loadActivity(true);});
    loadActivity(true);
  }
  // These workspaces fetch only the records they need; a full order queue is unnecessary here.
  if([
    
    'storesuit-guide','storesuit-modules','storesuit-audit','storesuit-products','storesuit-customers','storesuit-marketing','storesuit-reports','storesuit-settings'].includes(cfg.page))render();
  else run(null,load);
})();
