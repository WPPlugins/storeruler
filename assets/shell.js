/* Shared StoreSuit navigation and search. Original engine forms remain untouched. */
(() => {
  'use strict';
  const t=window.StoreSuitT||((value)=>value);
  const route=new URLSearchParams(location.search);
  const nav=document.getElementById('ss-global-nav');
  const toggle=document.querySelector('.ss-nav-toggle');
  if(!nav||!toggle)return;
  
  // The screen's help (Guide::intro) on a phone (up to 782 px): one line, its title, that opens the rest, so it no longer
  // fills the top of every screen. Opening it is remembered in this browser for that screen only (screen names, nothing else).
  const help=document.querySelector('.ss-job-help');
  if(help&&window.matchMedia){
    const narrow=window.matchMedia('(max-width:782px)'),memoryKey='storeruler:job-help:v1';
    const screen=['page','view','tab'].map(key=>route.get(key)||'').filter(Boolean).join(':').slice(0,120);
    const opened=()=>{try{const list=JSON.parse(localStorage.getItem(memoryKey)||'[]');return Array.isArray(list)&&list.includes(screen);}catch(e){return false;}};
    const remember=open=>{try{let list=JSON.parse(localStorage.getItem(memoryKey)||'[]');list=(Array.isArray(list)?list:[]).filter(x=>typeof x==='string'&&x!==screen);if(open)list.push(screen);localStorage.setItem(memoryKey,JSON.stringify(list.slice(-50)));}catch(e){/* Browser storage unavailable: it starts folded. */}};
    const foldHelp=()=>{
      const box=help.querySelector(':scope > .ss-job-fold');
      if(narrow.matches&&!box){
        const details=document.createElement('details'),summary=document.createElement('summary'),title=help.querySelector(':scope > strong');
        details.className='ss-job-fold';
        if(title)summary.append(title);else summary.textContent=help.getAttribute('aria-label')||'';
        details.append(summary,...[...help.childNodes]);help.append(details);help.classList.add('is-folded');
        details.open=opened();details.addEventListener('toggle',()=>remember(details.open));
      }else if(!narrow.matches&&box){
        const title=box.querySelector(':scope > summary > strong'),kids=[...box.childNodes].filter(node=>!(node.matches&&node.matches('summary')));
        help.prepend(...(title?[title]:[]),...kids);box.remove();help.classList.remove('is-folded');
      }
    };
    foldHelp();narrow.addEventListener?.('change',foldHelp);
  }
  const groups=[...nav.querySelectorAll('.ss-mega-group')];
  const account=document.querySelector('.ss-account-menu');
  const search=document.getElementById('ss-global-search');
  // The placeholder is the longest of three texts that fits the box, so it is never cut in the middle of a word: the full
  // description (the box's title), the short text the page prints, then "Search". How wide the box is depends on the screen,
  // on the menu (more entries, longer words in another language) and on the font. Phones show "Search" so the box never
   // looks like an empty field. Folded and closed the box has no width yet: it is measured when it opens.
  if(search){
    const texts=[search.title,search.getAttribute('placeholder')||'',t('Search')].filter(Boolean),narrow=window.matchMedia('(max-width:400px)'),measure=document.createElement('canvas').getContext('2d');
    const fit=()=>{
      if(narrow.matches){search.placeholder=texts[texts.length-1];return;}
      const style=getComputedStyle(search),room=search.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      if(!(room>0)||!measure)return;
      measure.font=[style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
      search.placeholder=texts.find(text=>measure.measureText(text).width+2<=room)||texts[texts.length-1];
    };
    fit();narrow.addEventListener('change',fit);
    if(window.ResizeObserver)new ResizeObserver(fit).observe(search);
    if(document.fonts)document.fonts.ready.then(fit);
  }
  const results=document.getElementById('ss-top-search-results');
  let lastSummary=null;
  const closeGroups=(except=null)=>groups.forEach(group=>{if(group!==except)group.open=false;});
  const closeNav=()=>{document.body.classList.remove('ss-menu-open');toggle.setAttribute('aria-expanded','false');};
  const closeSearch=()=>{if(results){results.replaceChildren();results.hidden=true;}if(search)search.setAttribute('aria-expanded','false');};
   // Measure the actual menu, rather than a screen-width guess: language, fonts and role change how much room it needs.
  const searchBox=document.querySelector('.ss-top-search'),opener=searchBox?.querySelector('.ss-search-open');
  if(opener&&search){
     const fitSearch=()=>{
       document.body.classList.remove('ss-search-compact');
       if(window.matchMedia('(min-width:1121px)').matches&&nav.scrollWidth>nav.clientWidth+1)document.body.classList.add('ss-search-compact');
     };
     fitSearch();window.addEventListener('resize',fitSearch);
     if(window.ResizeObserver)new ResizeObserver(fitSearch).observe(document.querySelector('.ss-topbar'));
     if(document.fonts)document.fonts.ready.then(fitSearch);
    const fold=()=>{searchBox.classList.remove('is-open');opener.setAttribute('aria-expanded','false');};
    opener.addEventListener('click',()=>{const open=!searchBox.classList.contains('is-open');searchBox.classList.toggle('is-open',open);opener.setAttribute('aria-expanded',String(open));if(open)search.focus();else{closeSearch();}});
    searchBox.addEventListener('focusout',e=>{if(!searchBox.contains(e.relatedTarget))fold();});
    search.addEventListener('keydown',e=>{if(e.key==='Escape'&&searchBox.classList.contains('is-open')){closeSearch();fold();opener.focus();}});
  }

  toggle.addEventListener('click',()=>{
    const open=document.body.classList.toggle('ss-menu-open');
    toggle.setAttribute('aria-expanded',String(open));
    if(!open)closeGroups();
  });
  groups.forEach(group=>group.addEventListener('toggle',()=>{
    if(!group.open)return;
    const summary=group.querySelector(':scope > summary');
    lastSummary=summary;
    closeGroups(group);
    if(account)account.open=false;
    closeSearch();
    if(window.matchMedia('(max-width:1120px)').matches){
      requestAnimationFrame(()=>summary?.scrollIntoView({block:'start'}));
    }
  }));
  groups.forEach(group=>group.querySelector('.ss-mega-close')?.addEventListener('click',()=>{group.open=false;group.querySelector(':scope > summary')?.focus();}));
  // Each area's tabs (0.62): its daily work and its other tools, one at a time; the arrow keys move between them.
  groups.forEach(group=>{
    const tabs=[...group.querySelectorAll('.ss-mega-tab')];if(!tabs.length)return;
    const select=tab=>tabs.forEach(x=>{const on=x===tab;x.setAttribute('aria-selected',String(on));x.tabIndex=on?0:-1;const panel=document.getElementById(x.getAttribute('aria-controls'));if(panel)panel.hidden=!on;});
    tabs.forEach(tab=>tab.addEventListener('click',()=>select(tab)));
    group.querySelector('.ss-mega-tabs').addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();const i=tabs.indexOf(document.activeElement),next=tabs[(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];next.focus();select(next);});
  });
  if(account)account.addEventListener('toggle',()=>{if(account.open){closeGroups();closeSearch();}});
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(results&&!results.hidden){closeSearch();search?.focus();return;}
    if(account?.open){account.open=false;account.querySelector('summary')?.focus();return;}
    if(groups.some(group=>group.open)){closeGroups();lastSummary?.focus();return;}
    if(document.body.classList.contains('ss-menu-open')){closeNav();toggle.focus();}
  });
  document.addEventListener('click',event=>{
    if(!nav.contains(event.target)&&!toggle.contains(event.target)){closeGroups();closeNav();}
    if(account&&!account.contains(event.target))account.open=false;
    if(search&&results&&!search.parentElement.contains(event.target))closeSearch();
  });

  if(!search||!results||!window.StoreSuitShellConfig)return;
  search.setAttribute('aria-expanded','false');
  search.setAttribute('aria-controls',results.id);
  let timer=0,ticket=0;
  const line=(tag,className,value)=>{const node=document.createElement(tag);node.className=className;node.textContent=value;return node;};
  const status=value=>{results.replaceChildren(line('p','ss-search-state',value));results.hidden=false;search.setAttribute('aria-expanded','true');};
  // Screens (owner, 1 Oct 2026): a search for a feature ("stok", "etiket") finds the screen, not only records. The menu's
  // links are already limited to what this user may open.
  // Matching is by whole words (P1-27): a query word counts when it is a word of the screen, or the start of one; never
  // the middle of a word, so "kâr" (profit) no longer finds "karşılaştırın". Best first: the same word with the same
  // accents, the same word without accents, the start of a word of the title or of the screen's search words
  // (data-keywords, e.g. "profit, margin" in the store's language), then the start of a word of its description or area.
  // A query with a circumflex (kâr, hâlâ) is matched with it first; only when no screen has such a word is it matched
  // without it, and then as a whole word only. In the title, a query word of 4 letters or more may also sit inside a
  // compound word ("Kassenbuch"), ranked last.
  let screens=null;
  const lower=value=>String(value||'').toLocaleLowerCase('tr-TR');
  const fold=value=>lower(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
  const keepCircumflex=value=>lower(value).normalize('NFD').replace(/[\u0300\u0301\u0303-\u036f]/g,'').normalize('NFC').replace(/ı/g,'i');
  const wordsOf=value=>String(value||'').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(word=>({plain:fold(word),exact:keepCircumflex(word)}));
  function screenIndex(){
    if(screens)return screens;const seen=new Set();screens=[];
    for(const a of nav.querySelectorAll('.ss-mega-group a[href]')){
      let url;try{url=new URL(a.getAttribute('href'),location.href);}catch(e){continue;}
      if(url.origin!==location.origin||seen.has(url.href))continue;seen.add(url.href);
      const title=(a.querySelector('strong')?.textContent||a.textContent||'').trim(),detail=(a.querySelector('small')?.textContent||'').trim(),area=(a.closest('.ss-mega-group')?.querySelector(':scope > summary')?.textContent||'').trim();
      if(title)screens.push({url:url.href,title,detail,area,head:wordsOf(title+' '+(a.getAttribute('data-keywords')||'')),rest:wordsOf(detail+' '+area)});
    }
    return screens;
  }
  /** How well one query word meets a list of words (0: not at all). mode 'accent': with the circumflex; 'whole': whole words only. */
  function wordScore(q,list,head,mode){
    let best=0;
    for(const w of list){
      let s=0;
      if(w.exact===q.exact)s=head?8:7;
      else if(mode==='accent')s=w.exact.startsWith(q.exact)?(head?4:2):0;
      else if(w.plain===q.plain)s=head?6:5;
      else if(mode==='whole')s=0;
      else if(w.plain.startsWith(q.plain))s=head?4:2;
      else if(head&&q.plain.length>=4&&w.plain.includes(q.plain))s=1;
      if(s>best)best=s;
    }
    return best;
  }
  function matchScreens(query){
    const words=wordsOf(query);if(!words.length)return [];
    const run=mode=>screenIndex().map(s=>{let score=0;for(const q of words){const one=Math.max(wordScore(q,s.head,true,mode),wordScore(q,s.rest,false,mode));if(!one)return {s,score:0};score+=one;}return {s,score};})
      .filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,6).map(x=>x.s);
    if(!words.some(q=>q.exact!==q.plain))return run('plain');
    const found=run('accent');return found.length?found:run('whole');
  }
  function screenSection(found){
    if(!found.length)return null;
    const section=document.createElement('section');section.className='ss-search-screens';section.append(line('h2','ss-search-group-title',t('Screens')));
    for(const s of found){const link=document.createElement('a');link.href=s.url;link.append(line('strong','',s.title),line('small','',s.area&&s.detail?s.area+' · '+s.detail:(s.detail||s.area||t('Open screen'))));section.append(link);}
    return section;
  }
  async function runSearch(){
    const query=search.value.trim(),request=++ticket;
    if(query.length<2){closeSearch();return;}
    const found=matchScreens(query),screenPart=()=>screenSection(found);
    results.replaceChildren(...[screenPart(),line('p','ss-search-state',t('Searching the store…'))].filter(Boolean));results.hidden=false;search.setAttribute('aria-expanded','true');
    try{
      const body=new URLSearchParams({action:'storesuit',nonce:window.StoreSuitShellConfig.nonce,payload:JSON.stringify({action:'global_search',search:query})});
      const response=await fetch(window.StoreSuitShellConfig.url,{method:'POST',credentials:'same-origin',body});
      const json=await response.json();
      if(request!==ticket)return;
      if(!response.ok||!json.success)throw new Error(json.data?.message||t('Search could not be completed.'));
      const data=json.data;
      if(!data.total&&!found.length){status(t('Nothing matched. Try an order number, customer, product code, barcode, tracking number, or a screen name.'));return;}
      const content=document.createDocumentFragment();const screensFirst=screenPart();if(screensFirst)content.append(screensFirst);
      for(const group of data.groups){
        const section=document.createElement('section');section.append(line('h2','ss-search-group-title',group.label));
        for(const item of group.items){
          const url=new URL(item.url,location.href);if(url.origin!==location.origin)continue;
          const link=document.createElement('a');link.href=url.href;link.append(line('strong','',item.title),line('small','',item.detail||t('Open record')));section.append(link);
        }
        content.append(section);
      }
      results.replaceChildren(content);results.hidden=false;search.setAttribute('aria-expanded','true');
    }catch(error){if(request!==ticket)return;const kept=screenPart();if(kept){results.replaceChildren(kept,line('p','ss-search-state',error.message||t('Search could not be completed.')));}else{status(error.message||t('Search could not be completed.'));}}
  }
  search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(runSearch,250);});
  search.addEventListener('keydown',event=>{if(event.key==='ArrowDown'&&!results.hidden){event.preventDefault();results.querySelector('a')?.focus();}});
})();
