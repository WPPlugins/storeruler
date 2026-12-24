/* All account records, paged independently of orders. */
window.StoreSuitCustomerDirectory = (U, open) => {
  'use strict';
  const {el,btn,field,api,run,note,panel,heading,link,table} = U, t=window.StoreSuitT||((s)=>s), tn=window.StoreSuitTN||((one,other,n,...v)=>t(Number(n)===1?one:other,n,...v));
  const cfg=window.StoreSuitConfig||{},lang=document.documentElement?.lang||undefined;
  // Orders and what they came to (OD-10 a): the store's money format, one line per currency; a count in the reader's digits.
  const amount=(value,currency)=>window.StoreSuitMoney?.format?window.StoreSuitMoney.format(value,currency):new Intl.NumberFormat(lang,{style:'currency',currency:currency||cfg.currency||'USD'}).format(Number(value)||0);
  const count=n=>Number(n||0).toLocaleString(lang);
  const form=el('form',{class:'ss-directory-filter'}),search=field('search',t('Name, company, email or phone')),scope=field('scope',t('Account type'),'all','text',{all:t('All accounts'),customers:t('Customer accounts'),team:t('Team accounts'),sample:t('Sample accounts')});
  const content=el('div',{'aria-live':'polite'}),newCustomer=btn(t('New customer'),()=>createCustomer(),'primary ss-new-customer');
  const root=panel(el('div',{class:'ss-section ss-directory-head'},heading(t('All customer accounts')),newCustomer),note(t('Registered accounts are shown even if they have never ordered. Customers without an account (guest orders and till debts under a phone number) are listed as “No account”; team and sample accounts are marked.')),form,content);
  form.append(search,scope,el('button',{type:'submit',class:'ss-button primary'},t('Filter accounts')));
  // Every column heading sorts the whole list (owner, 29 Oct 2026): a figure starts with the most, a name or a type with A; the
  // same heading again turns it round. The server sorts, so the pages and a search keep the order.
  let page=1,serial=0,timer,sort='name',dir='asc';
  async function draw() {
    const ticket=++serial;content.replaceChildren(note(t('Loading…')));
    try {
      const r=await api('customer_directory',{...Object.fromEntries(new FormData(form)),sort,dir,page});
      if(ticket!==serial)return;page=r.page;sort=r.sort;dir=r.dir;
      // What the account owes (CustomerDirectory::listing(), for those who may see money owed): beside the total spent.
      const columns=[['name',t('Customer')],['',t('Contact')],['orders',t('Orders')],['spent',t('Total spent')],...(r.owed?[['owed',t('Owes')]]:[]),['type',t('Account type')],['',t('Actions')]],headers=columns.map(([,title])=>title);
      const sums=(values,cls)=>{const parts=Object.entries(values||{}).filter(([,v])=>Number(v)>0);return parts.length?el('div',{},...parts.map(([cur,v])=>el('span',{class:'ss-block ss-number'+(cls?' '+cls:'')},amount(v,cur)))):el('span',{class:'ss-muted'},'—');};
      const grid=table(headers,r.rows.map(c=>[
        el('div',{},btn(c.name||(c.guest?t('No name'):'#'+c.id),()=>open(c.id)),c.company?el('small',{class:'ss-block'},c.company):null),
        el('div',{},el('span',{class:'ss-block'},c.email||'—'),el('span',{class:'ss-block'},c.phone||'—')),
        el('span',{class:'ss-number'},count(c.orders)),
        sums(c.spent),
        ...(r.owed?[sums(c.owed,'ss-owed')]:[]),
        el('div',{},...(c.guest?[el('span',{class:'ss-badge ss-badge-guest'},t('No account'))]:[]),...(c.team?[el('span',{class:'ss-badge'},t('Team'))]:[]),...(c.sample?[el('span',{class:'ss-badge'},t('Sample'))]:[]),!c.guest&&!c.team&&!c.sample?t('Customer'):null),
        el('div',{class:'ss-actions'},btn(t('Open profile'),()=>open(c.id)),
          
        )
      ]));grid.classList.add('ss-directory-table');
      grid.querySelectorAll('thead th').forEach((th,i)=>{const key=columns[i][0];if(!key)return;const on=key===sort,arrow=on?(dir==='asc'?' ▲':' ▼'):'';
        th.setAttribute('aria-sort',on?(dir==='asc'?'ascending':'descending'):'none');
        th.replaceChildren(el('button',{type:'button',class:'ss-sort'+(on?' is-sorted':''),onclick:()=>{dir=on?(dir==='asc'?'desc':'asc'):(['orders','spent','owed'].includes(key)?'desc':'asc');sort=key;page=1;run(null,draw);}},columns[i][1],el('span',{'aria-hidden':'true'},arrow)));});
      grid.querySelectorAll('tbody tr').forEach(row=>[...row.children].forEach((cell,i)=>{cell.dataset.label=headers[i]||'';}));
      const previous=btn(t('Previous'),()=>{page--;run(null,draw);}),next=btn(t('Next'),()=>{page++;run(null,draw);});previous.disabled=page<=1;next.disabled=page>=r.pages;
      content.replaceChildren(...[el('p',{class:'ss-list-caption'},tn('%s account · page %s of %s','%s accounts · page %s of %s',r.capped||r.sort_capped?r.count+'+':r.count,r.page,r.pages)),r.guests?note(t('Customers without an account among them: %s',count(r.guests))):null,r.sort_capped?note(t('Sorting covers the first 10,000 accounts. Search to narrow the list.')):null,r.rows.length?grid:panel(heading(t('No account matches these filters.')),note(t('A guest sale has no customer account yet. Find its order in Sales.')),link(t('Open Sales'),'admin.php?page=storesuit-orders')),el('div',{class:'ss-actions'},previous,next)].filter(Boolean));
    } catch(e) { if(ticket===serial)content.replaceChildren(el('p',{class:'ss-error',role:'alert'},e.message)); }
  }
  // A new customer account (OD-9): name, company, contact and the address block; no e-mail goes out unless the box is ticked. The
  // same request key answers with the same account, so a second click never makes two.
  function createCustomer(){
    const d=el('dialog',{class:'ss-dialog ss-new-customer-dialog','aria-labelledby':'ss-new-customer-title'}),f=el('form'),error=el('div',{role:'alert'});let key=crypto.randomUUID(),busy=false;
    const addressBlock=window.StoreSuitAddress?.fields?window.StoreSuitAddress.fields({country:cfg.country||''}):el('div');
    const send=el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'send_email',value:'1'}),t('Email the customer a link to set a password'));
    const save=el('button',{type:'submit',class:'ss-button primary'},t('Create customer')),cancel=btn(t('Cancel'),()=>{if(!busy)d.close();});
    f.append(el('h2',{id:'ss-new-customer-title'},t('New customer')),note(t('Creates a WooCommerce customer account. Nothing is sent to the customer unless you tick the email box.')),error,
      el('div',{class:'ss-form-grid'},field('first_name',t('First name')),field('last_name',t('Last name')),field('company',t('Company (optional)')),field('email',t('Email'),'','email'),field('phone',t('Phone'))),
      el('details',{class:'ss-customer-details-address',open:'open'},el('summary',{},t('Billing and delivery address (optional)')),addressBlock),send,el('div',{class:'ss-actions'},save,cancel));
    f.querySelector('[name=email]').required=true;
    f.addEventListener('submit',e=>{e.preventDefault();if(busy)return;busy=true;save.disabled=true;error.replaceChildren();
      run(null,async()=>{try{const data=Object.fromEntries(new FormData(f));const made=await api('customer_create',{...data,send_email:data.send_email==='1'?1:0,request_key:key});key=crypto.randomUUID();d.close();page=1;await draw();open(made.id);}
        catch(err){error.replaceChildren(el('p',{class:'ss-error'},err.message));}finally{busy=false;save.disabled=false;}});});
    d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});d.addEventListener('close',()=>{d.remove();newCustomer.focus();});
    d.append(f);document.body.append(d);d.showModal();f.querySelector('[name=first_name]').focus();
  }
  form.addEventListener('submit',e=>{e.preventDefault();page=1;run(null,draw);});
  scope.querySelector('select').addEventListener('change',()=>{page=1;run(null,draw);});
  // A collection taken on a profile changes what is owed: the list reads its page again, in the same order.
  window.addEventListener('storesuit:customers-changed',()=>run(null,draw));
  // One letter is not a search yet: wait for the second (or an empty box).
  search.querySelector('input').addEventListener('input',e=>{clearTimeout(timer);if(e.target.value.trim().length===1)return;++serial;timer=setTimeout(()=>{page=1;run(null,draw);},300);});
  run(null,draw);return root;
};
