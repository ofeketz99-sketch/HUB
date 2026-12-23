/* Progressive navigation: the old page stays visible while the next product loads.
   A single content fade and a background dissolve leave the live header untouched. */
(() => {
 const nav = document.querySelector('.hub-tabs');
 const home = document.querySelector('.hub-name');
 if (!nav || !home || !window.fetch || !window.history.pushState) return;
 const links = [...nav.querySelectorAll('a'), home];
 const urls = new Map(links.map(a => [a, new URL(a.href)]));
 const cache = new Map(), images = new Map();
 const key = u => u.origin + u.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
 const motion = () => !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches && typeof Element.prototype.animate === 'function';
 let current = key(new URL(location.href)), sequence = 0, contentAnimation, backgroundAnimation, outgoingBackground;
 const ease = 'cubic-bezier(.22,.8,.24,1)';
 urls.forEach((u,a) => { a.href = u.href; });
 document.querySelectorAll('head link[href],head script[src]').forEach(el => {
   const attr = el.hasAttribute('href') ? 'href' : 'src';
   const value = el.getAttribute(attr);
   if (value && !/^[a-z]+:/i.test(value)) el.setAttribute(attr,new URL(value,location.href).href);
 });
 function absolute(node,base) {
   node.querySelectorAll('[href],[src],[poster]').forEach(el => {
     for (const attr of ['href','src','poster']) {
       const value = el.getAttribute(attr);
       if (value && !value.startsWith('#')) el.setAttribute(attr,new URL(value,base).href);
     }
   });
 }
 function preload(src, priority = 'low') {
   if (!src) return Promise.resolve();
   if (!images.has(src)) {
     const img = new Image();
     img.fetchPriority = priority;
     const ready = new Promise(resolve => {
       img.onload = () => resolve();
       img.onerror = () => { images.delete(src); resolve(); };
     });
     img.src = src;
     const decoded = typeof img.decode === 'function' ? img.decode().catch(() => ready) : ready;
     images.set(src, {img, ready:decoded});
   }
   return images.get(src).ready;
 }
 function warmMedia(main) {
   for (const img of main.querySelectorAll('.demo-image')) preload(img.src);
   for (const video of main.querySelectorAll('video[poster]')) preload(video.poster);
 }
 function prepareIcons(main) {
   for (const img of main.querySelectorAll('.product-icon img, img.product-icon')) {
     if (img.complete && img.naturalWidth) continue;
     img.classList.add('hub-media-pending');
     const show = () => img.classList.remove('hub-media-pending');
     if (typeof img.decode === 'function') img.decode().then(show,show);
     else { img.addEventListener('load',show,{once:true}); img.addEventListener('error',show,{once:true}); }
   }
 }
 function snapshot(doc,base) {
   const main = doc.querySelector('main'), bg = doc.querySelector('.brand-background');
   if (!main || !bg || !doc.body.classList.contains('product-page')) throw Error('Invalid product page');
   absolute(main,base);
   main.querySelectorAll('video').forEach(v => {v.removeAttribute('autoplay');v.setAttribute('preload','none');});
   const icon = doc.querySelector('link[rel="icon"]');
   return {main:main.cloneNode(true),bg:bg.cloneNode(true),title:doc.title,bodyClass:doc.body.className,
     theme:doc.querySelector('meta[name="theme-color"]')?.content,
     icon:icon?new URL(icon.getAttribute('href'),base).href:null,
     iconType:icon?.getAttribute('type'),
     description:doc.querySelector('meta[name="description"]')?.content};
 }
 function load(url) {
   const id = key(url);
   if (!cache.has(id)) {
     const request = fetch(url.href,{credentials:'same-origin'}).then(async response => {
       if (!response.ok) throw Error('Page unavailable');
       const doc = new DOMParser().parseFromString(await response.text(),'text/html');
       const page = snapshot(doc,response.url || url.href);
       // Give icons priority, then warm still images/posters without fetching videos.
       const icons = [...page.main.querySelectorAll('.product-icon img, img.product-icon')];
       const ready = Promise.all(icons.map(img => preload(img.src,'high')));
       ready.then(() => warmMedia(page.main));
       // Keep the current page in place while decoding; never trap the user on slow networks.
       let timer;
       try { await Promise.race([ready,new Promise(resolve => {timer=setTimeout(resolve,1000);})]); }
       finally { clearTimeout(timer); }
       return page;
     }).catch(error => {cache.delete(id);throw error;});
     cache.set(id,request);
   }
   return cache.get(id);
 }
 function active(url) {
   const isHome = key(urls.get(home)) === key(url);
   if (isHome) home.setAttribute('aria-current','page'); else home.removeAttribute('aria-current');
   nav.querySelectorAll('a').forEach(a => {
     const selected = key(urls.get(a)) === key(url);
     a.classList.toggle('active',selected);
     if (selected) a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
   });
 }
 function settle() {
   contentAnimation?.cancel(); contentAnimation=undefined;
   backgroundAnimation?.cancel(); backgroundAnimation=undefined;
   outgoingBackground?.remove(); outgoingBackground=undefined;
 }
 async function go(url,push) {
   const ticket = ++sequence;
   settle();
   if (key(url) === current) {
     if (push) window.scrollTo({top:0,behavior:'instant'});
     return;
   }
   try {
     const page = await load(url);
     if (ticket !== sequence) return;
     const oldMain=document.querySelector('main');
     const oldBg=document.querySelector('.brand-background');
     const animate=motion();
     document.documentElement.classList.add('hub-navigated');
     if (animate) {
       const out=oldMain.animate([{opacity:1},{opacity:0}],{duration:115,easing:'ease-out',fill:'forwards'});
       contentAnimation=out;
       await out.finished.catch(()=>{});
       if (ticket !== sequence) return;
     }
     // Keep the outgoing background's inherited colours when the body theme changes.
     if (animate) {
       const style=getComputedStyle(oldBg);
       for (const token of ['--accent','--aurora']) oldBg.style.setProperty(token,style.getPropertyValue(token));
       oldBg.classList.add('hub-outgoing');
       outgoingBackground=oldBg;
     }
     oldMain.querySelectorAll('video').forEach(v=>v.pause());
     if (push) history.pushState(null,'',url.href);
     document.body.className=page.bodyClass;
     document.title=page.title;
     for (const [name,value] of [['theme-color',page.theme],['description',page.description]]) {
       if (value != null) document.querySelector('meta[name="'+name+'"]')?.setAttribute('content',value);
     }
     const nextBg=document.importNode(page.bg,true), nextMain=document.importNode(page.main,true);
     if (animate) oldBg.after(nextBg); else oldBg.replaceWith(nextBg);
     oldMain.replaceWith(nextMain);
     contentAnimation?.cancel();contentAnimation=undefined;
     prepareIcons(nextMain);
     warmMedia(nextMain);
     if (page.icon) {
       const favicon = document.querySelector('link[rel="icon"]');
       if (favicon) {
         if (page.iconType) favicon.setAttribute('type',page.iconType); else favicon.removeAttribute('type');
         favicon.href=page.icon;
       }
     }
     active(url);current=key(url);
     window.scrollTo({top:0,behavior:'instant'});
     if (animate && motion()) {
       const bg=nextBg.animate([{opacity:0},{opacity:1}],{duration:320,easing:ease});
       backgroundAnimation=bg;
       bg.finished.catch(()=>{}).then(()=>{
         if (backgroundAnimation===bg) {outgoingBackground?.remove();outgoingBackground=undefined;backgroundAnimation=undefined;}
       });
       const incoming=nextMain.animate([{opacity:0},{opacity:1}],{duration:230,easing:ease});
       contentAnimation=incoming;
       incoming.finished.catch(()=>{}).then(()=>{if(contentAnimation===incoming)contentAnimation=undefined;});
     } else {outgoingBackground?.remove();outgoingBackground=undefined;}
     document.dispatchEvent(new CustomEvent('hub:pagechange'));
   } catch(error) {
     if (ticket === sequence) {settle();if(push)location.assign(url.href);else location.reload();}
   }
 }
 // Save the initial page before the interaction scripts attach transient UI state.
 const initial=snapshot(document,location.href);
 cache.set(current,Promise.resolve(initial));
 absolute(document.querySelector('main'),location.href);
 prepareIcons(document.querySelector('main'));
 links.forEach(a => {
   const url=urls.get(a);
   a.addEventListener('click',event => {
     if(event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
     event.preventDefault();go(url,true);
   });
   a.addEventListener('pointerenter',()=>load(url).catch(()=>{}),{passive:true});
   a.addEventListener('focus',()=>load(url).catch(()=>{}));
 });
 // Cards that lead to another HUB page change it the same way as the tabs.
 document.addEventListener('click',event => {
   const a=event.target.closest?.('main a[href]');
   if(!a || a.hasAttribute('download') || a.target || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
   const url=new URL(a.href);
   if(url.hash || ![...urls.values()].some(u=>key(u)===key(url)))return;
   event.preventDefault();go(url,true);
 });
 addEventListener('popstate',()=>{
   const url=new URL(location.href);
   if([...urls.values()].some(u=>key(u)===key(url)))go(url,false);else location.reload();
 });
 function warm(){
   warmMedia(initial.main);
   if (navigator.connection?.saveData) return;
   for(const href of new Set([...urls.values()].map(u=>u.href)))load(new URL(href)).catch(()=>{});
 }
 // Don't wait for all page media to finish downloading before warming the next product.
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',warm,{once:true});else warm();
})();
