/* Settings → License (LicensePanel.php): the plan, how long it runs, and every license task in one place. Freemius makes
   every change: these buttons open its pages (its checkout on Freemius's own secure page, FreemiusScreens.php), post its own
   account actions with their nonces, or send the license key to its activation request with its nonce. */
window.StoreSuitLicensePanel = U => {
  'use strict';
  const {app,el,btn,note,heading,api,run,dialog,slowNote,message} = U;
  const t = window.StoreSuitT || (value => value);
  const tn = window.StoreSuitTN || ((one,other,count,...values)=>t(Number(count)===1?one:other,count,...values));
  const box = el('section',{class:'ss-panel ss-license',id:'ss-license','aria-live':'polite'},heading(t('License')),slowNote(note(t('Loading…'))));
  app.append(box);
  const icon = name => el('span',{class:'ss-license-icon dashicons dashicons-'+name,'aria-hidden':'true'});
  // A link to another site (Freemius's portal, the website) opens in a new tab and says so.
  const go = (text,href,cls='') => {
    const a = el('a',{class:'ss-button '+cls,href},text);
    let other = false; try { other = new URL(href,location.href).host !== location.host; } catch (e) { other = false; }
    if (other) { a.target = '_blank'; a.rel = 'noopener noreferrer'; a.append(el('span',{class:'ss-license-out','aria-hidden':'true'},'↗'),el('span',{class:'screen-reader-text'},' '+t('(opens in a new tab)'))); }
    return a;
  };
  // Freemius's own account-page action, posted with the nonce Freemius checks; its page then shows the result.
  const post = action => {
    const form = el('form',{method:'post',action:action.url,hidden:'hidden'},...Object.entries(action.fields).map(([name,value])=>el('input',{type:'hidden',name,value})));
    document.body.append(form); form.submit();
  };
  const cycles = {monthly:t('Monthly'),annual:t('Yearly'),lifetime:t('Lifetime')};
  const badges = {active:[t('Active'),'is-ok'],lifetime:[t('Active'),'is-ok'],ending:[t('Renewal off'),'is-warn'],grace:[t('Ended'),'is-warn'],expired:[t('Ended'),'is-bad'],none:[t('No license'),'is-muted'],pending:[t('Waiting for confirmation'),'is-warn'],off:[t('Licensing off'),'is-muted'],free:[t('Free version'),'is-ok']};
  // The store's plan by StoreRuler's name (Pro, Plus or Business; LicensePanel), for the texts that name it.
  const plan = r => r.plan || 'StoreRuler Pro';
  function summary(r) {
    switch (r.state) {
      case 'active': return r.next_payment ? t('Your license is active and renews automatically on %s.',r.next_payment) : t('Your license is active and renews automatically.');
      case 'ending': return t('Automatic renewal is off. %s keeps working until %s; renew before then to keep it without a break.',plan(r),r.ends);
      case 'lifetime': return t('Your license does not expire.');
      case 'grace': return t('Your %s license has ended. Everything keeps working until %s; after that, the paid tools become view-only and your records stay.',plan(r),r.grace_ends);
      case 'expired': return t('Your license has ended. The paid tools are view-only and your records stay. Renew and everything is back at once.');
      case 'none': return t('No license is active on this site yet. Choose a plan, or activate the license you already bought.');
      case 'pending': return t('Your license key was entered and waits for email confirmation. Freemius sent an email to the license owner\'s address: click the button in it, then finish the activation here. Until then StoreRuler runs as Lite.');
      case 'off': return t('StoreRuler %s is installed. Licensing is off on this copy (a development or test site), so every feature is on.',r.version);
      default: return t('You use StoreRuler Free. It has no time limit and needs no account.');
    }
  }
  function meter(r) {
    if (r.days_left === undefined || !r.period_days) return null;
    const left = Math.max(0,Math.min(r.days_left,r.period_days)), share = Math.max(2,Math.round(left/r.period_days*100));
    const soon = r.state === 'ending' && r.days_left <= 7;
    const when = r.state === 'active' ? [t('Renews on %s',r.next_payment||r.ends),r.amount] : [t('Ends on %s',r.ends)];
    return el('div',{class:'ss-license-meter'+(soon?' is-soon':'')},
      el('p',{class:'ss-license-days'},el('strong',{},String(r.days_left)),el('span',{},tn('day left','days left',r.days_left))),
      el('div',{class:'ss-license-bar',role:'progressbar','aria-valuemin':0,'aria-valuemax':r.period_days,'aria-valuenow':left,'aria-label':t('Time left in this period')},el('span',{style:'width:'+share+'%'})),
      el('p',{class:'ss-license-when'},when.filter(Boolean).join(' · ')));
  }
  function facts(r) {
    const rows = [];
    // The heading names the plan and its billing period; the rows say what it costs and when.
    if (r.amount) rows.push([t('Price'),r.cycle==='monthly'?t('%s a month',r.amount):r.cycle==='annual'?t('%s a year',r.amount):r.amount]);
    if (r.state === 'active' && r.next_payment) rows.push([t('Next payment'),r.next_payment]);
    if (['ending','expired','grace'].includes(r.state) && r.ends) rows.push([t('Ends on'),r.ends]);
    if (r.state === 'grace' && r.grace_ends) rows.push([t('Paid tools work until'),r.grace_ends]);
    if (r.since) rows.push([t('Bought on'),r.since]);
    if (r.key) rows.push([t('License key'),r.key]);
    if (r.sites) rows.push([t('Sites'),r.sites.quota===null?t('%s, no limit',r.sites.used):t('%s of %s in use',r.sites.used,r.sites.quota)]);
    rows.push([t('Version'),r.version]);
    return el('dl',{class:'ss-license-facts'},...rows.map(([k,v])=>el('div',{class:'ss-license-fact'},el('dt',{},k),el('dd',{},v))));
  }
  const check = text => el('label',{class:'ss-check'},el('input',{type:'checkbox',name:'confirmed',value:'1',required:'required'}),text);
  // Freemius changes the license and shows its result on its own page, so the window stays busy until the page leaves.
  const leave = action => async () => { post(action); await new Promise(() => {}); };
  function cancel(r,action) {
    dialog(t('Turn off automatic renewal'),[
      note(t('No more payments are taken. %s keeps working until %s.',plan(r),r.ends)),
      el('p',{},t('After that, everything keeps working for %s more days; then the paid tools become view-only. Your records stay, and renewing brings everything back at once.',r.grace_days)),
      r.refund_until ? el('p',{},t('You can ask for a full refund until %s (%s-day money-back guarantee).',r.refund_until,r.refund_days)) : null,
      check(t('Turn off automatic renewal for this license.')),
    ].filter(Boolean),leave(action),'',t('Turn off renewal'));
  }
  // A lower plan (LicensePanel 'lower'): what becomes view-only, how Freemius prices the change, then its checkout.
  const loses = {plus:t('The till, stock counts, purchasing and profit'),business:t('Dealer prices, quotes and customer accounts')};
  function downgrade(r,lower) {
    dialog(t('Switch to %s',lower.name),[
      note(t('Your records and settings stay. These tools become view-only: you can still view, export, finish and undo work there, but not start new work.')),
      el('ul',{class:'ss-license-loses'},...lower.loses.map(k=>el('li',{},loses[k]))),
      el('p',{},t('In the checkout, choose to change your current license, not to buy a new one: Freemius changes this license, takes the unused part of your current period off the price and shows what you pay before you pay. The new plan\'s billing period starts that day.')),
      check(t('Switch this license to %s.',lower.name)),
    ],async()=>{location.href=lower.url;await new Promise(()=>{});},'',t('Continue to checkout'));
  }
  function move(action) {
    dialog(t('Move the license to another site'),[
      note(t('The license is deactivated on this site, and this site goes back to the free features. Then activate the same key on the new site.')),
      check(t('Deactivate the license on this site.')),
    ],leave(action),'',t('Deactivate on this site'));
  }
  // The key goes to Freemius's own activation request (the one its activation window sends, with its nonce); Freemius
  // answers with the page to open next, which checks the license and comes back to this tab.
  function activate(r,action) {
    const input = el('input',{type:'text',name:'license_key',required:'required',autocomplete:'off',spellcheck:'false',class:'ss-license-key-input',placeholder:'sk_…'});
    const label = el('label',{class:'ss-field'},el('span',{},t('License key')),input);
    dialog(t('Activate a license you bought'),[el('div',{class:'ss-license-activate'},
      el('p',{class:'ss-license-activate-lead'},t('Enter the license key from your purchase email. Your records and settings stay as they are.')),
      label,
      el('p',{class:'ss-muted ss-license-fineprint'},t('Freemius checks the license now and from time to time later, with this site\'s address and its WordPress and plugin versions. Your orders and customers are never sent.')),
      el('p',{class:'ss-license-fineprint'},t('Can\'t find the key? It is in your purchase email and in the customer portal.'),' ',go(t('Open the customer portal'),r.actions?.portal||'https://users.freemius.com/','ss-quiet ss-license-inline'))),
    ],async data => {
      const key = String(data.license_key||'').trim();
      if (!key) throw Error(t('Enter the license key.'));
      const ajax = action.ajax, body = new URLSearchParams({action:ajax.action,security:ajax.security,module_id:ajax.module_id,license_key:key});
      let result = null;
      try { const response = await fetch(ajax.url,{method:'POST',credentials:'same-origin',body}); result = JSON.parse(await response.text()); } catch (e) { result = null; }
      if (!result || typeof result !== 'object') throw Error(t('Freemius did not answer. Check the connection and try again in a moment.'));
      if (!result.success) { const error = result.error && typeof result.error === 'object' ? result.error.message : result.error; throw Error(error ? String(error) : t('This license key could not be activated. Check it and try again.')); }
      location.href = result.next_page || location.href;
      await new Promise(() => {});
    },'',t('Activate license'));
    input.focus();
  }
  // A key waiting for Freemius's email (LicensePanel 'pending'): the server sends the key Freemius kept again, so it is never
  // typed twice. Once the email's button was clicked, in any browser, the license becomes active and the tab reloads.
  async function finish(action) {
    const result = await api(action);
    if (result && result.done) { location.reload(); await new Promise(() => {}); }
    throw Error(result && result.error ? String(result.error) : t('Freemius has not confirmed the email yet. Click the button in the email Freemius sent, then try again. If it has not arrived, check the spam folder.'));
  }
  function tasks(r) {
    const a = r.actions || {}, out = [];
    // One task leads, marked and with the one primary button: a failed payment's card, else renewing, else the next plan,
    // else yearly billing.
    const lead = a.finish ? 'finish' : r.payment_problem && a.portal ? 'card' : a.renew ? 'renew' : a.upgrade ? 'upgrade' : a.yearly ? 'yearly' : '';
    const task = (key,name,title,text,...controls) => out.push(el('li',{class:'ss-license-task'+(key===lead?' is-featured':'')},icon(name),el('div',{class:'ss-license-task-text'},el('h4',{},title),el('p',{},text)),el('div',{class:'ss-license-task-actions'},...controls.filter(Boolean))));
    const primary = key => key === lead ? 'primary' : '';
    const card = () => task('card','id-alt',t('Card and invoices'),t('Update the payment card, download invoices and see every purchase in Freemius\'s customer portal. Sign in with the email you bought with.'),go(t('Open the customer portal'),a.portal,primary('card')),a.invoices?go(t('Billing in WordPress'),a.invoices,'ss-quiet'):null);
    // A failed renewal payment puts the card first: it is the one task that keeps the license.
    if (lead === 'card') card();
    if (a.finish) task('finish','yes-alt',t('Finish the activation'),t('Clicked the button in Freemius\'s email, here or in another browser? Finish the activation here. The key you entered is kept, so you do not type it again.'),btn(t('Finish activation'),e=>run(e.currentTarget,()=>finish(a.finish)),primary('finish')));
    if (a.renew) task('renew',r.state==='none'?'cart':'update',r.state==='none'?t('Choose a plan'):t('Renew %s',plan(r)),r.state==='ending'?t('Renew now and %s goes on without a break after %s.',plan(r),r.ends):r.state==='none'?t('Pro, Plus or Business for your store, each with a %s-day money-back guarantee.',r.refund_days):t('Everything is back at once, with your records as you left them.'),go(r.state==='none'?t('See plans and prices'):t('Renew %s',plan(r)),a.renew,primary('renew')));
    // A higher plan (Plans): what it adds on the same records, and the plans page.
    // Freemius prorates the change of this site's license (ProPage::pricing()): the unused part comes off, a new period starts.
    if (a.upgrade) task('upgrade','arrow-up-alt',t('Upgrade to %s',r.next_plan),r.tier==='pro'?t('The till, stock counts, purchasing and profit, on the same records. The unused part of your current period comes off the price at checkout.'):t('Dealer prices, quotes and customer accounts, on the same records. The unused part of your current period comes off the price at checkout.'),go(t('Compare the plans'),a.upgrade,primary('upgrade')));
    // A lower plan, never the lead: one button for each plan below, each asking first what becomes view-only.
    if (a.downgrade && r.lower && r.lower.length) task('downgrade','arrow-down-alt',t('Move to a lower plan'),t('Pay less if your store no longer needs everything in %s. Your records stay, and the tools of the higher plan become view-only.',plan(r)),...r.lower.map(lower=>btn(t('Switch to %s',lower.name),()=>downgrade(r,lower))));
    if (a.yearly) task('yearly','calendar-alt',t('Switch to yearly billing'),r.yearly_saves>1?t('Pay once a year and get %s months free. Freemius shows the price and what changes before you pay.',r.yearly_saves):t('Pay once a year. Freemius shows the price and what changes before you pay.'),go(t('Switch to yearly'),a.yearly,primary('yearly')));
    if (a.monthly) task('monthly','calendar-alt',t('Switch to monthly billing'),t('Pay every month instead of once a year. Freemius shows the price and what changes before you pay.'),go(t('Switch to monthly'),a.monthly));
    if (a.activate) task('activate','admin-network',t('Activate a license you bought'),t('Enter the license key from your purchase email.'),a.activate.ajax?btn(t('Enter the license key'),()=>activate(r,a.activate)):go(t('Enter the license key'),a.activate.url||a.activate));
    if (a.portal && lead !== 'card') card();
    if (a.sync) task('sync','update-alt',t('Bought or changed something?'),t('Check the license again so this site shows the latest plan, dates and payments.'),go(t('Check the license again'),a.sync));
    if (a.move) task('move','migrate',t('Move the license to another site'),t('Deactivate it here, then activate it on the new site with the same key.'),btn(t('Deactivate on this site'),()=>move(a.move)));
    if (a.cancel) task('cancel','controls-pause',t('Turn off automatic renewal'),t('No more payments are taken. Your plan keeps working until the end of the period you paid for.'),btn(t('Turn off renewal'),()=>cancel(r,a.cancel),'danger'));
    if (a.contact) task('contact','format-chat',t('Questions about the license?'),t('Ask about billing, refunds or your license. The answer comes to your email.'),go(t('Contact support'),a.contact));
    return out.length ? el('section',{class:'ss-license-manage'},el('h3',{},t('Manage your license')),el('ul',{class:'ss-license-tasks'},...out)) : null;
  }
  // Where the owner comes back to from Freemius (FreemiusScreens): the tab says what happened, once.
  function landing() {
    let said = '';
    try { const url = new URL(location.href); said = url.searchParams.get('ss_license') || ''; if (said) { url.searchParams.delete('ss_license'); history.replaceState(null,'',url); } } catch (e) { said = ''; }
    return said === 'checked' ? el('p',{class:'ss-license-landing',role:'status'},icon('yes-alt'),t('StoreRuler asked Freemius for the latest license. This tab now shows the plan, dates and payments Freemius has.')) : null;
  }
  const back = landing();
  function draw(r) {
    const parts = view(r);
    // Licensing off (a development or test copy): the panel with example licenses, one state at a time, so every state and
    // task can be seen. The example's buttons go nowhere and say so.
    if (r.examples) {
      const names = {active:t('Renews automatically'),ending:t('Renewal off'),expired:t('Ended'),none:t('No license'),pending:t('Waiting for confirmation')};
      const stage = el('div',{class:'ss-license-example'});
      stage.addEventListener('click',e=>{const c=e.target.closest('a,button');if(!c)return;e.preventDefault();e.stopPropagation();if(message)message(t('This is an example. On a store with licensing on, this opens Freemius and changes the license there.'));},true);
      const tabs = el('div',{class:'ss-license-example-tabs',role:'group','aria-label':t('Example license')});
      const show = key => { stage.replaceChildren(...view(r.examples[key])); tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.state===key))); };
      Object.keys(names).filter(k=>r.examples[k]).forEach(k=>{const b=btn(names[k],()=>show(k));b.dataset.state=k;tabs.append(b);});
      parts.push(el('section',{class:'ss-license-examples'},el('h3',{},t('How this tab looks on a store with a license')),el('p',{class:'ss-muted'},t('An example license, so you can see every state and task. Nothing here is real and the buttons do nothing.')),tabs,stage));
      box.replaceChildren(...parts.filter(Boolean));
      show('active');
      return;
    }
    box.replaceChildren(...parts.filter(Boolean));
  }
  function view(r) {
    const [badge,tone] = badges[r.state] || badges.free;
    const title = r.build === 'free' ? 'StoreRuler' : (r.state === 'off' ? 'StoreRuler Pro' : [r.plan||'StoreRuler Pro',cycles[r.cycle]].filter(Boolean).join(' · '));
    const body = [meter(r),facts(r)].filter(Boolean), slim = body.length === 1 && body[0].children.length === 1;
    const parts = [
      r.example ? null : back,
      el('article',{class:'ss-license-hero '+tone},
        el('header',{class:'ss-license-head'},
          el('span',{class:'ss-license-mark','aria-hidden':'true'},icon('awards')),
          el('div',{class:'ss-license-heading'},el('span',{class:'ss-license-kicker'},t('License')),el('h2',{},title),el('p',{},summary(r))),
          el('span',{class:'ss-license-badge '+tone},badge)),
        el('div',{class:'ss-license-body'+(slim?' is-slim':body.length===1?' is-single':'')},...body)),
      r.sandbox ? el('p',{class:'ss-license-sandbox'},icon('admin-tools'),t('Test mode: this site uses Freemius\'s sandbox. Checkouts take test cards and no money is charged.')) : null,
      r.payment_problem ? el('p',{class:'ss-error ss-license-alert',role:'alert'},t('The last renewal payment did not go through. Update the card in the customer portal so the license does not end.')) : null,
      r.refund_until ? el('p',{class:'ss-muted ss-license-refund'},icon('shield'),t('You can ask for a full refund until %s (%s-day money-back guarantee).',r.refund_until,r.refund_days)) : null,
    ];
    // The free build activates no key: a bought plan comes as the StoreRuler Pro plugin, from the purchase email or the portal.
    if (r.build === 'free') parts.push(el('section',{class:'ss-license-manage'},el('ul',{class:'ss-license-tasks'},
      el('li',{class:'ss-license-task is-featured'},icon('star-filled'),el('div',{class:'ss-license-task-text'},el('h4',{},t('StoreRuler Pro')),el('p',{},t('Compare the free version with StoreRuler Pro and see the prices.'))),el('div',{class:'ss-license-task-actions'},go(t('See StoreRuler Pro'),r.pro_url,'primary'))),
      r.portal ? el('li',{class:'ss-license-task'},icon('download'),el('div',{class:'ss-license-task-text'},el('h4',{},t('Already bought a plan?')),el('p',{},t('Download StoreRuler Pro from your purchase email or the customer portal, install it in Plugins → Add New Plugin → Upload Plugin, and enter your license key there. Your records and settings stay.'))),el('div',{class:'ss-license-task-actions'},go(t('Open the customer portal'),r.portal))) : null)));
    else if (r.state !== 'off' && !r.admin) parts.push(note(t('Only a site administrator can change the license.')));
    else parts.push(tasks(r));
    if (r.build !== 'free' && r.state !== 'off') parts.push(el('footer',{class:'ss-license-foot'},icon('lock'),el('p',{},t('Freemius runs StoreRuler\'s checkout and licenses. The checkout opens on Freemius\'s secure page and brings you back here.'),r.actions?.account?[' ',el('a',{href:r.actions.account},t('All license details on Freemius\'s account page'))]:[])));
    return parts.filter(Boolean);
  }
  run(null,async()=>{try{draw(await api('license_panel'));}catch(e){box.replaceChildren(heading(t('License')),note(e.message));}});
};
