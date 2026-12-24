/* The SEO health summary on the Marketing page (SeoHealth): the score, the top issues with a few products each, read only. */
(() => {
  'use strict';
  const t=(...args)=>(window.StoreSuitT||(text=>text))(...args);
  window.StoreSuitSeoHealth=U=>{
    const {app,el,btn,note,api,run}=U;
    const id='ss-seo-health-title',body=el('div',{class:'ss-seo-health-body','aria-live':'polite'});
    const section=el('section',{class:'ss-panel ss-seo-health','aria-labelledby':id},el('div',{class:'ss-section'},el('h2',{id},t('SEO health'))),body);
    app.append(section);
    const levels={critical:t('Urgent'),warning:t('Important'),notice:t('Worth a look')};
    function draw(r){
      const again=btn(t('Check again'),()=>run(again,()=>load(true)));
      const score=el('div',{class:'ss-seo-health-score is-'+r.grade},
        el('strong',{class:'ss-seo-health-number'},String(r.score)),el('span',{class:'ss-seo-health-of'},t('of 100')),
        el('meter',{min:0,max:100,low:60,high:85,optimum:100,value:r.score,'aria-label':t('SEO score: %s of 100',r.score)}),
        el('span',{class:'ss-seo-health-grade'},r.grade_label));
      const meta=el('p',{class:'ss-note'},t('Checked: %s',r.checked)+' · '+(r.products===1?t('1 published product'):t('%s published products',r.products))+' · '+(r.passed===1?t('1 check passed'):t('%s checks passed',r.passed)));
      const list=r.top.length?el('ol',{class:'ss-seo-health-issues'},r.top.map(i=>el('li',{class:'is-'+i.level},
        el('span',{class:'ss-seo-health-level'},levels[i.level]||''),
        el('strong',{},i.title+(i.total?' · '+t('%s of %s products',i.count,i.total):'')),
        el('p',{},i.hint),
        i.examples.length?el('p',{class:'ss-seo-health-examples'},t('For example:')+' ',...i.examples.flatMap((e,n)=>[n?', ':'',el('a',{href:e.url},e.name)])):null))):note(t('No issues found in these checks.'));
      const more=r.issues.length>r.top.length?note(t('%s more issues are not shown here.',r.issues.length-r.top.length)):null;
      const fix=r.issues.length&&r.fix?.url?el('div',{class:'ss-seo-health-fix'},el('a',{class:'ss-button primary',href:r.fix.url},r.fix.label),r.fix.text?el('p',{class:'ss-note'},r.fix.text):null):null;
      // replaceChildren() writes a null as the text "null" (a live store's Marketing page, 28 Oct 2026): only real nodes go in.
      body.replaceChildren(...[el('div',{class:'ss-seo-health-head'},score,el('div',{},meta,note(t('This summary only reads your store; it changes nothing.')),again)),list,more,fix].filter(Boolean));
    }
    async function load(refresh=false){
      if(!body.childNodes.length)body.append(note(t('Loading…')));
      try{draw(await api('seo_health_read',refresh?{refresh:1}:{}));}
      catch(e){body.replaceChildren(note(e.message),btn(t('Check again'),()=>load(true)));}
    }
    load();
  };
})();
