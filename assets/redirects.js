/* URL redirects: addresses the store no longer has sent to the right page, and the addresses people did not find. */
window.StoreSuitRedirects = U => {
  'use strict';
  const {app,el,btn,note,field,api,run,dialog,message} = U;
  const t = window.StoreSuitT || (value => value);
  let tab = 'rules', search = '', page = 1, missPage = 1, timer = 0;
  const tabs = el('div',{class:'ss-actions'});
  const tools = el('div',{class:'ss-actions'});
  const content = el('div',{class:'ss-redirects','aria-live':'polite'});
  const find = el('input',{type:'search',class:'ss-mail-log-search',placeholder:t('Find an address'),'aria-label':t('Find an address')});
  const file = el('input',{type:'file',accept:'.csv,text/csv',hidden:'hidden'});
  app.append(el('div',{class:'ss-page-heading'},el('div',{},el('h1',{},t('Redirects and 404s')),el('p',{},t('Send addresses your store no longer has to the right page, so visitors and search engines do not land on “not found”. Useful after moving from another platform or renaming products and categories.')))),tabs,tools,content,file);
  find.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{search=find.value.trim();page=1;run(null,load);},300);});
  // Over hundreds of rules (Almira audit MPS-29): one type or the never-used ones, the busiest or the last used first.
  const option = (value,label) => el('option',{value},label);
  const show = el('select',{'aria-label':t('Show')},option('',t('All redirects')),option('301',t('301 · moved for good')),option('302',t('302 · moved for now')),option('410',t('410 · gone for good')),option('unused',t('Never used')));
  const order = el('select',{'aria-label':t('Sort by')},option('new',t('Newest first')),option('used',t('Most used first')),option('last',t('Last used first')));
  for (const control of [show,order]) control.addEventListener('change',()=>{page=1;run(null,load);});
  const stamp = value => value ? new Intl.DateTimeFormat(document.documentElement.lang||undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)) : '';
  // An address with a Turkish letter is stored encoded (/pamuk-tisort-%c2%b7-denetim/): the list shows it as typed.
  const readable = v => { try { return decodeURI(String(v||'')); } catch (e) { return String(v||''); } };
  const codes = {301:t('301 · moved for good'),302:t('302 · moved for now'),410:t('410 · gone for good')};
  const shown = x => readable(x.source)+(x.prefix?(x.source==='/'?'*':'/*'):'');
  // A target that is itself redirected: visitors are sent straight to the end, shown here so nobody has to change anything.
  const chain = c => !c?null:el('small',{class:'ss-block ss-muted'},c.loop?t('Goes round in a circle with other redirects, so visitors see “not found”.'):c.gone?t('Now ends as gone for good (%s redirects in a row)',c.steps):t('Now goes to %s (%s redirects in a row; visitors get there in one step)',readable(c.to),c.steps));
  const pager = (r,go) => { if(r.pages<=1)return null; const previous=btn(t('Previous'),()=>run(previous,()=>go(r.page-1))), next=btn(t('Next'),()=>run(next,()=>go(r.page+1))); previous.disabled=r.page<=1; next.disabled=r.page>=r.pages; return el('div',{class:'ss-list-footer'},previous,el('span',{},t('Page %s of %s',r.page,r.pages)),next); };
  const table = (heads,rows) => el('div',{class:'ss-table-wrap ss-report-table'},el('table',{class:'ss-table'},el('thead',{},el('tr',{},...heads.map(h=>el('th',{},h)))),el('tbody',{},...rows)));

  function edit(row={}){
    dialog(row.id?t('Edit redirect'):t('New redirect'),[
      el('input',{type:'hidden',name:'id',value:row.id||''}),
      field('source',t('Old address'),row.source||''),
      field('target',t('New address'),row.target||''),
      field('code',t('Type'),String(row.code||301),'text',codes),
      el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'prefix',value:'1',checked:row.prefix?'checked':null}),t('Also every address under it. End the new address with * to keep the rest of the address.')),
    ],async data=>{await api('redirect_save',data);message(t('Redirect saved.'));await load();},t('For example, old address /old-category and new address /product-category/new-category. A full address such as https://example.com/page also works. 410 tells search engines the page is gone for good and needs no new address.'));
  }

  async function preview(csv){
    const r = await api('redirects_import',{csv});
    const errors = r.errors.map(x=>el('li',{},t('Line %s: %s',x.line,x.reason),el('small',{class:'ss-block ss-muted'},x.text)));
    const commit = btn(t('Import %s redirects',r.valid),()=>run(commit,async()=>{const done=await api('redirects_import',{csv,commit:1});message(t('%s redirects imported.',done.saved));tab='rules';page=1;draw();await load();}),'primary');
    commit.disabled = !r.valid;
    content.replaceChildren(el('section',{class:'ss-panel'},
      el('h2',{},t('Check the import')),
      note(t('%s lines are ready. A redirect whose old address is already listed is updated.',r.valid)),
      r.error_count?el('div',{},el('p',{},t('%s lines cannot be imported:',r.error_count)),el('ul',{},...errors)):null,
      el('div',{class:'ss-actions'},commit,btn(t('Cancel'),()=>run(null,load)))));
  }
  file.addEventListener('change',()=>{
    const chosen = file.files[0]; file.value='';
    if(!chosen)return;
    if(chosen.size>190000){message(t('This file is too large to import at once. Split it into files of up to 3,000 lines.'),true);return;}
    run(null,async()=>preview(await chosen.text()));
  });
  async function download(button){
    const r = await api('redirects_export',{});
    const url=URL.createObjectURL(new Blob(['﻿'+r.csv],{type:'text/csv;charset=utf-8'})),a=el('a',{href:url,download:r.name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }

  function draw(){
    tabs.replaceChildren(...[['rules',t('Redirects')],['missing',t('Not found (404)')]].map(([key,label])=>{const b=btn(label,()=>{tab=key;draw();run(null,load);});b.setAttribute('aria-pressed',String(tab===key));return b;}));
    const exporter = btn(t('Export CSV'),()=>run(exporter,()=>download(exporter)));
    tools.replaceChildren(...(tab==='rules'?[btn(t('New redirect'),()=>edit(),'primary'),btn(t('Import CSV'),()=>file.click()),exporter,find,show,order]:[]));
  }

  // Pro steps aside for another redirect manager (Redirects::paused_by()): this list is not used and no 404 is counted.
  const paused = r => r.paused?t('While %s manages redirects on this store, StoreRuler pauses this list: its redirects are not used and pages not found are not counted. Manage redirects there, or turn its redirects off to use this list.',r.other):t('%s is also active on this store and may answer these addresses first. Keep your redirects in one tool.',r.other);

  async function rules(){
    const r = await api('redirects_read',{search,page,show:show.value,order:order.value});
    const rows = r.rows.map(x=>el('tr',{},
      el('td',{'data-label':t('Old address')},el('code',{},shown(x)),x.auto?el('small',{class:'ss-block ss-muted'},t('Added when a category, tag or brand address changed')):null),
      el('td',{'data-label':t('New address')},x.code===410?el('span',{class:'ss-muted'},t('Gone for good')):[el('code',{},readable(x.target)),chain(x.chain)]),
      el('td',{'data-label':t('Type')},codes[x.code]||String(x.code)),
      el('td',{'data-label':t('Used')},String(x.hits),x.last_hit?el('small',{class:'ss-block ss-muted'},t('Last: %s',stamp(x.last_hit))):null),
      el('td',{'data-label':t('Actions')},btn(t('Edit'),()=>edit(x)),' ',btn(t('Delete'),e=>{const b=e.currentTarget;if(!confirm(t('Delete the redirect from %s?',shown(x))))return;run(b,async()=>{await api('redirect_remove',{id:x.id});message(t('Redirect deleted.'));await load();});}))));
    content.replaceChildren(...[
      r.other?note(paused(r)):null,
      r.rules?el('p',{class:'ss-muted'},t('%s redirects · %s used in the last 30 days',r.rules,r.used_30d)+(search||show.value?' · '+t('Matching: %s',r.count):'')):null,
      rows.length?table([t('Old address'),t('New address'),t('Type'),t('Used'),t('Actions')],rows):note(search||show.value?t('No redirect matches.'):t('No redirects yet. Add one, import a CSV from your old platform, or start from the addresses in “Not found”.')),
      pager(r,to=>{page=to;return load();}),
    ].filter(Boolean));
  }

  async function missing(){
    const r = await api('not_found_read',{page:missPage});
    const from = x => x.referrer===''?'—':(x.referrer===r.host?t('A link on this store'):x.referrer);
    const rows = r.rows.map(x=>el('tr',{},
      el('td',{'data-label':t('Address')},el('code',{},x.path)),
      el('td',{'data-label':t('Visitors')},String(x.hits)),
      el('td',{'data-label':t('Search engines and bots')},String(x.bot_hits)),
      el('td',{'data-label':t('Came from')},from(x)),
      el('td',{'data-label':t('Last seen')},stamp(x.last_seen)),
      el('td',{'data-label':t('Actions')},btn(t('Redirect'),()=>edit({source:x.path,code:301})))));
    const clear = btn(t('Clear the list'),()=>{if(!confirm(t('Clear the not-found list? Redirects stay.')))return;run(clear,async()=>{await api('not_found_clear',{});message(t('The not-found list is cleared.'));missPage=1;await load();});});
    content.replaceChildren(...[
      r.other?note(paused(r)):null,
      note(t('Addresses asked for in the last 30 days that the store does not have, most asked first. Visitors and search engines are counted apart; no IP address is kept. Redirect the ones that matter.')),
      rows.length?table([t('Address'),t('Visitors'),t('Search engines and bots'),t('Came from'),t('Last seen'),t('Actions')],rows):note(t('Nothing missing so far. Addresses the store cannot find will appear here.')),
      pager(r,to=>{missPage=to;return load();}),
      rows.length?el('div',{class:'ss-actions'},clear):null,
    ].filter(Boolean));
  }

  const load = () => tab==='rules'?rules():missing();
  draw();
  run(null,load);
};
