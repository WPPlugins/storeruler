/* Offers once, on Today, to add StoreSuit to the phone's home screen: an install button where the browser allows it
   (Chrome, Edge, Samsung Internet), the Share → Add to Home Screen steps on an iPhone or iPad. A small bar at the
   bottom that never moves the page. Phones and tablets only (a touch screen, or a screen up to 820 px wide): a desktop
   browser keeps its own install button in the address bar. The bar is a labelled region, not a dialog, so it never
   stands in the way of the page or of its module guide. */
(function () {
  'use strict';
  const cfg = window.StoreSuitConfig || {}, t = window.StoreSuitT || (text => text);
  if (cfg.page !== 'storesuit') return;
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  let dismissed = false;
  try { dismissed = window.localStorage.getItem('storesuit_app_hint') === 'dismissed'; } catch (e) { dismissed = false; }
  if (standalone || dismissed) return;
  const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const media = query => Boolean(window.matchMedia && window.matchMedia(query).matches);
  const touch = () => media('(pointer: coarse)');
  const phone = () => touch() || media('(max-width: 820px)');
  let prompt = null;
  function button(text, cls, onClick) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ss-button ' + cls; b.textContent = text; b.addEventListener('click', onClick); return b; }
  function show() {
    if (document.querySelector('.ss-app-hint') || !phone()) return;
    // A narrow desktop window: "install as an app", since it has no home screen.
    const name = touch() ? t('Add to home screen') : t('Install as an app');
    const box = document.createElement('div'); box.className = 'ss-app-hint'; box.setAttribute('role', 'region'); box.setAttribute('aria-live', 'polite'); box.setAttribute('aria-label', name);
    const text = document.createElement('p');
    text.textContent = !prompt ? t('To open StoreRuler like an app: tap Share, then Add to Home Screen.') : touch() ? t('Add StoreRuler to your home screen to open it like an app.') : t('Install StoreRuler to open it in its own window, like an app.');
    const actions = document.createElement('div'); actions.className = 'ss-app-hint__actions';
    const close = () => { box.remove(); try { window.localStorage.setItem('storesuit_app_hint', 'dismissed'); } catch (e) { /* Browser storage unavailable: it asks again next time. */ } };
    if (prompt) actions.append(button(name, 'primary', async () => { const p = prompt; prompt = null; p.prompt(); try { await p.userChoice; } catch (e) { /* Closed. */ } close(); }));
    actions.append(button(t('Not now'), '', close));
    box.append(text, actions);
    document.body.append(box);
  }
  // On a desktop the browser's own install offer is left alone (no preventDefault): the bar is for phones.
  window.addEventListener('beforeinstallprompt', event => { if (!phone()) return; event.preventDefault(); prompt = event; show(); });
  window.addEventListener('appinstalled', () => { document.querySelector('.ss-app-hint')?.remove(); try { window.localStorage.setItem('storesuit_app_hint', 'dismissed'); } catch (e) { /* ignore */ } });
  if (ios && !window.navigator.standalone) window.setTimeout(show, 3000);
})();
