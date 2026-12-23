/* Page interactions shared by all HUB pages:
   - the mark that slides to the open tab
   - demo videos that play only while they are visible
   navigation.js replaces <main>, so the videos are set up again after each page change. */
(() => {
 const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

 /* Sliding tab mark */
 const nav = document.querySelector('.hub-tabs');
 let indicator;
 function placeIndicator() {
   if (!nav) return;
   const active = nav.querySelector('a.active');
   if (!indicator) {
     indicator = document.createElement('span');
     indicator.className = 'hub-tabs-indicator';
     indicator.setAttribute('aria-hidden', 'true');
     nav.prepend(indicator);
   }
   if (!active) { nav.classList.remove('has-indicator'); return; }
   indicator.style.setProperty('--x', active.offsetLeft + 'px');
   indicator.style.setProperty('--w', active.offsetWidth + 'px');
   nav.classList.add('has-indicator');
 }
 function readyIndicator() {
   placeIndicator();
   requestAnimationFrame(() => requestAnimationFrame(() => nav?.classList.add('is-ready')));
 }
 addEventListener('resize', placeIndicator, {passive: true});
 document.fonts?.ready.then(placeIndicator);

 /* Demo videos: with reduced motion they stay paused, with controls. */
 let demoObserver;
 function setupDemos() {
   demoObserver?.disconnect();
   const videos = [...document.querySelectorAll('main video.demo-video')];
   if (!videos.length) return;
   videos.forEach(v => {
     v.removeAttribute('autoplay');
     v.preload = 'none';
     // Keep the poster behind the video while its first frame is being buffered.
     if (v.poster) v.style.backgroundImage = 'url(' + JSON.stringify(v.poster) + ')';
   });
   if (!motionOK() || !('IntersectionObserver' in window)) {
     videos.forEach(v => { v.pause(); v.controls = true; });
     return;
   }
   demoObserver = new IntersectionObserver(entries => {
     for (const entry of entries) {
       const v = entry.target;
       if (entry.isIntersecting && !document.hidden) {
         v.play()?.catch(error => { if (v.isConnected && error.name !== 'AbortError') v.controls = true; });
       } else v.pause();
     }
   }, {threshold: 0.2});
   videos.forEach(v => demoObserver.observe(v));
 }
 document.addEventListener('visibilitychange', () => {
   if (document.hidden) document.querySelectorAll('main video').forEach(v => v.pause());
   else setupDemos();
 });
 document.addEventListener('hub:pagechange', () => { placeIndicator(); setupDemos(); });
 const init = () => { readyIndicator(); setupDemos(); };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true}); else init();
})();
