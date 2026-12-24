/* Email history: what the store handed to the mail server, and why a message was not sent. */
window.StoreSuitMailLog = U => {
  'use strict';
  const {app,el,btn,note,api,run} = U;
  const t = window.StoreSuitT || (value => value);
  let status = '', search = '', page = 1, timer = 0;
  const content = el('div',{class:'ss-mail-log','aria-live':'polite'});
  const filters = el('div',{class:'ss-actions'});
  const find = el('input',{type:'search',class:'ss-mail-log-search',placeholder:t('Find an email address or subject'),'aria-label':t('Find an email address or subject')});
  app.append(el('div',{class:'ss-page-heading'},el('div',{},el('h1',{},t('Email history')),el('p',{},t('Emails the store sent in the last 30 days: order emails, reminders and alerts. “Sent” means your mail server accepted the message; it does not guarantee the inbox.')))),filters,find,content);
  app.append(el('a',{class:'ss-button',href:'admin.php?page=storesuit-settings#tab-email'},t('Store email connection')));
  find.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{search=find.value.trim();page=1;run(null,load);},300);});
  const stamp = value => new Intl.DateTimeFormat(document.documentElement.lang||undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
  async function load(){
    const r = await api('mail_log_read',{status,search,page});
    filters.replaceChildren(...[['',t('All · %s',r.sent+r.failed)],['failed',t('Not sent · %s',r.failed)]].map(([key,label])=>{const b=btn(label,()=>{status=key;page=1;run(null,load);});b.setAttribute('aria-pressed',String(status===key));return b;}));
    const rows = r.rows.map(x=>el('tr',{},
      el('td',{'data-label':t('Date')},stamp(x.created)),
      el('td',{'data-label':t('To')},x.recipient||'—'),
      el('td',{'data-label':t('Subject')},x.subject||'—'),
      el('td',{'data-label':t('Result')},x.status==='sent'?t('Sent'):el('strong',{},t('Not sent')),x.error?el('small',{class:'ss-block ss-muted'},x.error):null)));
    const previous=btn(t('Previous'),()=>{page--;run(previous,load);}), next=btn(t('Next'),()=>{page++;run(next,load);});
    previous.disabled=r.page<=1; next.disabled=r.page>=r.pages;
    // When the history started: "0" right after StoreRuler was installed is not a broken log.
    const day = r.since?new Intl.DateTimeFormat(document.documentElement.lang||undefined,{dateStyle:'medium'}).format(new Date(r.since)):'';
    content.replaceChildren(...[
      day?el('p',{class:'ss-muted'},t('History kept since %s',day)):null,
      r.failed?note(t('Not sent in the last 30 days: %s. The reason is shown next to each one; your host’s mail (SMTP) settings usually fix it.',r.failed)):null,
      rows.length?el('div',{class:'ss-table-wrap ss-report-table'},el('table',{class:'ss-table'},el('thead',{},el('tr',{},...[t('Date'),t('To'),t('Subject'),t('Result')].map(h=>el('th',{},h)))),el('tbody',{},...rows))):note(status||search?t('No email matches.'):day?t('No email has been sent since %s.',day):t('No email has been sent since this history started.')),
      r.pages>1?el('div',{class:'ss-list-footer'},previous,el('span',{},t('Page %s of %s',r.page,r.pages)),next):null,
    ].filter(Boolean));
  }
  run(null,load);
};
