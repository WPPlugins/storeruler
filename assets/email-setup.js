/* One optional WordPress mail connection for the whole store. No automatic tests or browser credential storage. */
window.StoreSuitEmailSetup = U => {
  'use strict';
  const {app,cfg,el,btn,note,api}=U, t=window.StoreSuitT||(text=>text);
  const mount=el('section',{class:'ss-panel ss-email-setup',id:'ss-email-setup','aria-labelledby':'ss-email-heading'});
  const body=el('div',{class:'ss-email-content'}),feedback=el('div',{class:'ss-email-feedback',role:'status','aria-live':'polite',tabindex:'-1'});
  mount.append(el('h2',{id:'ss-email-heading'},t('Store email connection')),note(t('One connection for order emails, B2B quotes, abandoned cart reminders and stock alerts. Each feature keeps its own sending and consent settings.')),body,feedback);
  app.append(mount);
  if(!cfg.email_setup_manage){body.append(note(t('A WordPress administrator connects and tests the store email account here.')));return;}
  let state=null,busy=false,edit=false;
  const providers={hostinger:'Hostinger Email',gmail:'Gmail / Google Workspace',custom:t('Another email provider')};
  const external={wp_mail_smtp:'WP Mail SMTP',fluent_smtp:'FluentSMTP',post_smtp:'Post SMTP',easy_wp_smtp:'Easy WP SMTP',smtp_mailer:'SMTP Mailer',wp_smtp:'WP SMTP',wordpress_handler:t('Existing WordPress email connection')};
  const revision=()=>({expected_revision:state.revision});
  const field=(name,title,value='',type='text',attrs={})=>{
    const input=el('input',{name,type,...attrs});input.value=value;
    return {input,node:el('label',{class:'ss-field'},el('span',{},title),input)};
  };
  function status(text,error=false){feedback.textContent=text;feedback.className='ss-email-feedback '+(error?'ss-error':'ss-success');feedback.setAttribute('role',error?'alert':'status');}
  async function perform(action,data,success){
    if(busy)return;busy=true;mount.setAttribute('aria-busy','true');mount.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{state=await api(action,data);draw();if(success)status(success);feedback.focus?.();}
    catch(error){status(error.message||t('The email connection could not be used.'),true);try{state=await api('email_setup_read');draw();}catch{}feedback.focus?.();}
    finally{busy=false;mount.removeAttribute('aria-busy');mount.querySelectorAll('button[data-email-action]').forEach(b=>b.disabled=b.getAttribute('data-email-disabled')==='1');}
  }
  const action=(text,fn,disabled=false,primary=false)=>{const b=btn(text,fn,primary?'primary':'');b.setAttribute('data-email-action','1');b.setAttribute('data-email-disabled',disabled?'1':'0');b.disabled=disabled;return b;};
  function testPanel(mode){
    const current=state.last_test?.mode===mode?state.last_test:null,box=el('section',{class:'ss-email-step'},el('h3',{},t('2. Send and verify a test email')));
    box.append(note(t('Send one test email to your WordPress account: %s.',state.test_recipient||t('No email address is set.'))));
    box.append(action(t('Send one test email'),()=>perform('email_setup_test',{...revision(),mode,confirmed:1},t('Test result updated.')),!state.can_test||(!state.configured&&mode==='connection'),!current));
    if(current){
      if(current.status==='accepted'){
        box.append(el('p',{class:'ss-email-result'},current.inbox_confirmed?t('The test email reached your inbox and was confirmed.'):t('The mail server accepted the test. Check your inbox and spam folder; delivery has not been confirmed yet.')));
        if(current.can_confirm&&!current.inbox_confirmed){
          const code=field('email_test_code',t('Six-digit code from the test email'),'','text',{inputmode:'numeric',pattern:'[0-9]{6}',maxlength:'6',autocomplete:'one-time-code',required:'required'});
          const form=el('form',{class:'ss-email-code',onsubmit:event=>{event.preventDefault();if(!form.reportValidity?.())return;const value=code.input.value;code.input.value='';perform('email_setup_confirm',{test_id:current.id,code:value},t('Test email confirmed.'));}},code.node);
          const verify=el('button',{type:'submit',class:'ss-button primary','data-email-action':'1','data-email-disabled':'0'},t('Verify the code'));form.append(verify);box.append(form);
          box.append(note(t('The code expires after 10 minutes. If it has expired, send a new test.')));
        }else if(!current.inbox_confirmed)box.append(note(t('Send a new test to receive a fresh verification code.')));
      }else box.append(el('p',{class:'ss-error',role:'alert'},current.error_code==='external_mailer'?t('Another email connection handled this test. Check its settings before trying this account.'):t('The test email could not be sent. Check the account details and the email provider settings.')));
    }
    if(!state.can_test)box.append(note(t('Set a valid email address in your WordPress profile to test delivery.')));
    return box;
  }
  function accountForm(){
    const provider=el('select',{name:'email_provider'},Object.entries(providers).map(([value,text])=>el('option',{value},text)));provider.value=state.provider||'hostinger';
    const from=field('email_from',t('Store email address'),state.from_email,'email',{required:'required',autocomplete:'email',maxlength:'254'});
    const name=field('email_sender_name',t('Sender name'),state.from_name,'text',{required:'required',maxlength:'120'});
    const user=field('email_username',t('Account username'),'','text',{autocomplete:'off',maxlength:'320'});
    const password=field('email_password',t('Email password or app password'),'','password',{autocomplete:'new-password',maxlength:'1024'});
    const host=field('email_host',t('Email server (SMTP)'),state.host,'text',{autocomplete:'off',maxlength:'253'});
    const secure=el('select',{name:'email_security'},el('option',{value:'ssl'},t('Secure connection · port 465')),el('option',{value:'tls'},t('Secure connection · port 587')));secure.value=state.security||'ssl';
    const advanced=el('div',{class:'ss-email-grid ss-email-advanced'},host.node,el('label',{class:'ss-field'},t('Connection security'),secure));
    const help=el('div',{class:'ss-note ss-email-provider-help'});
    function providerHelp(){
      advanced.hidden=provider.value!=='custom';host.input.required=provider.value==='custom';
      user.node.hidden=provider.value!=='custom';user.input.required=provider.value==='custom'&&(!state.has_credentials||provider.value!==state.provider);password.input.required=!state.has_credentials||provider.value!==state.provider;
      if(provider.value==='gmail')help.replaceChildren(t('Use an app password from your Google account. Your email account must allow this connection.'),' ',el('a',{href:'https://support.google.com/accounts/answer/185833',target:'_blank',rel:'noopener noreferrer'},t('Open provider instructions')));
      else if(provider.value==='hostinger')help.replaceChildren(t('Use your Hostinger Email mailbox password. Gmail, Titan and other email services use their own provider settings.'),' ',el('a',{href:'https://www.hostinger.com/support/1575756-how-to-get-email-account-configuration-details-for-hostinger-email/',target:'_blank',rel:'noopener noreferrer'},t('Open provider instructions')));
      else help.replaceChildren(t('Copy the outgoing email server details from your email provider. Use secure port 465 or 587; no account is created by StoreRuler.'));
    }
    provider.addEventListener('change',providerHelp);providerHelp();
    const form=el('form',{class:'ss-email-account',onsubmit:async event=>{
      event.preventDefault();if(busy||!form.reportValidity?.())return;
      const custom=provider.value==='custom',security=custom?secure.value:provider.value==='gmail'?'tls':'ssl';
      const data={...revision(),provider:provider.value,host:custom?host.input.value:'',port:security==='ssl'?465:587,security,from_email:from.input.value,from_name:name.input.value,username:custom?user.input.value:from.input.value,password:password.input.value};
      password.input.value='';user.input.value='';edit=false;await perform('email_setup_save',data,t('Account saved. Send and verify a test before enabling it.'));data.password='';data.username='';
    }});
    form.append(el('label',{class:'ss-field'},t('Email provider'),provider),help,el('div',{class:'ss-email-grid'},from.node,name.node,user.node,password.node),advanced,note(state.has_credentials?t('Saved login details are hidden. Leave the username and password empty to keep them for the same account.'):t('Enter the login details for the email account you already own. They are encrypted on this WordPress site.')),
      note(t('Saving does not send email or enable the connection. A test sends your email account details to your chosen email server for sign-in.')),
      el('button',{type:'submit',class:'ss-button primary','data-email-action':'1','data-email-disabled':state.crypto_ready?'0':'1',disabled:state.crypto_ready?undefined:'disabled'},t('Save account for testing')));
    return form;
  }
  function draw(){
    body.replaceChildren();
    const connection=state.other_mailer?external[state.other_mailer]||external.wordpress_handler:state.enabled?t('StoreRuler email connection is enabled.'):state.configured?t('Account saved; connection is not enabled.'):t('No StoreRuler email account connected yet.');
    body.append(el('p',{class:'ss-email-summary'},connection));
    if(state.other_mailer){
      body.append(note(t('Another email connection already handles WordPress email. StoreRuler uses that connection for every feature. Manage the account in that connection’s settings.')),el('a',{class:'ss-button',href:'plugins.php'},t('Open installed plugins')),testPanel('existing'));
    }else{
      const step=el('section',{class:'ss-email-step'},el('h3',{},t('1. Connect your store email account')));
      if(!state.crypto_ready)step.append(el('p',{class:'ss-error'},t('Secure email credential storage is unavailable on this server.')));
      if(!state.configured||edit)step.append(accountForm());
      else step.append(el('p',{},state.from_name+' · '+state.from_email),action(t('Change account details'),()=>{edit=true;draw();}));
      body.append(step);
      if(state.configured){
        body.append(testPanel('connection'));
        const enable=el('section',{class:'ss-email-step'},el('h3',{},t('3. Use this connection for store emails')));
        enable.append(note(t('This connection applies to WordPress and WooCommerce emails, including StoreRuler notifications. It does not turn on campaigns or resend earlier emails.')));
        if(state.enabled)enable.append(action(t('Turn off this email connection'),()=>perform('email_setup_off',revision(),t('Connection turned off. WordPress uses its previous mail settings.'))));
        else enable.append(action(t('Enable for all store emails'),()=>perform('email_setup_enable',{...revision(),confirmed:1},t('Email connection enabled for the store.')),!state.can_enable,true));
        if(!state.enabled&&!state.can_enable)enable.append(note(t('Verify the code from the test email before enabling this account.')));
        body.append(enable);
      }else{
        const existing=el('details',{class:'ss-email-existing'},el('summary',{},t('Test the current WordPress email settings')),testPanel('existing'));body.append(existing);
      }
    }
    const links=el('div',{class:'ss-actions'},el('a',{class:'ss-button',href:'admin.php?page=storesuit-mail-log'},t('Open email history')));
    body.append(links,note(t('For reliable delivery, complete your email provider’s domain authentication settings (SPF, DKIM and DMARC).')));
    if(state.configured){
      const disconnect=el('details',{class:'ss-email-disconnect'},el('summary',{},t('Disconnect the saved account')));
      const confirm=el('input',{type:'checkbox'}),remove=action(t('Delete saved email login details'),()=>{if(confirm.checked)perform('email_setup_forget',{...revision(),confirmed:1},t('Saved email account disconnected.'));},true);
      confirm.addEventListener('change',()=>{remove.disabled=busy||!confirm.checked;remove.setAttribute('data-email-disabled',confirm.checked?'0':'1');});
      disconnect.append(note(t('WordPress will use its previous mail settings. This deletes only the saved connection details.')),el('label',{class:'ss-email-confirm'},confirm,t('I confirm disconnecting this email account.')),remove);body.append(disconnect);
    }
  }
  body.append(note(t('Loading…')));
  api('email_setup_read').then(result=>{state=result;draw();}).catch(error=>{body.replaceChildren(el('p',{class:'ss-error',role:'alert'},error.message),action(t('Try again'),()=>perform('email_setup_read',{})));});
};
