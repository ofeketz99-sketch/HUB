/* Tali download: points the button at the newest GitHub release, so a release needs no HUB edit.
   The link in the HTML is the fallback (no JavaScript, offline, or the API limit was reached).
   navigation.js swaps <main>, so it is applied again after each page change. */
(() => {
 const KEY = 'hub.tali-release.v1', MAX_AGE = 30 * 60 * 1000;
 const API = 'https://api.github.com/repos/ofeketz99-sketch/Tali/releases/latest';
 const DOWNLOADS = 'https://github.com/ofeketz99-sketch/Tali/releases/download/';
 let pending;
 const parts = v => v.split('.').map(Number);
 function newer(a, b) {
   const x = parts(a), y = parts(b);
   for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
   return false;
 }
 function valid(r) {
   return !!r && /^\d+(\.\d+){1,2}$/.test(r.version) && typeof r.url === 'string' && r.url.startsWith(DOWNLOADS) && r.url.endsWith('.exe');
 }
 function cached() {
   try { const c = JSON.parse(localStorage.getItem(KEY)); return valid(c) && Date.now() - c.at < MAX_AGE ? c : null; } catch { return null; }
 }
 async function latest() {
   const saved = cached();
   if (saved) return saved;
   const response = await fetch(API, {headers: {Accept: 'application/vnd.github+json'}});
   if (!response.ok) throw Error('release unavailable');
   const data = await response.json();
   const setup = (data.assets || []).find(a => /^Tali-Setup-[\d.]+\.exe$/.test(a.name));
   const release = {version: String(data.tag_name || '').replace(/^v/, ''), url: setup?.browser_download_url, at: Date.now()};
   if (!valid(release)) throw Error('unexpected release');
   try { localStorage.setItem(KEY, JSON.stringify(release)); } catch {}
   return release;
 }
 async function apply() {
   if (!document.querySelector('[data-tali-download]')) return;
   try {
     const release = await (pending ||= latest());
     const link = document.querySelector('[data-tali-download]'), label = document.querySelector('[data-tali-version]');
     if (!link || !label || !newer(release.version, label.textContent.trim())) return;
     link.href = release.url;
     label.textContent = release.version;
   } catch { pending = undefined; }
 }
 document.addEventListener('hub:pagechange', apply);
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply, {once: true}); else apply();
})();

/* NOAM's stable GitHub URL always redirects to the newest published ZIP.
   Never replace it with a cached, version-specific URL. The API is only for the label. */
(() => {
 const API = 'https://api.github.com/repos/ofeketz99-sketch/NoamCalculator/releases/latest';
 const DOWNLOAD = 'https://github.com/ofeketz99-sketch/NoamCalculator/releases/latest/download/Noam-Windows.zip';
 let sequence = 0, knownVersion = '', checkedAt = 0, request;
 async function apply() {
   const link = document.querySelector('[data-noam-download]');
   const label = document.querySelector('[data-noam-version]');
   if (!link || !label) return;
   link.href = DOWNLOAD;
   const ticket = ++sequence;
   if (knownVersion) label.textContent = knownVersion;
   if (knownVersion && Date.now() - checkedAt < 60000) return;
   try {
     request ||= fetch(API, {cache: 'no-store', headers: {Accept: 'application/vnd.github+json'}}).finally(() => { request = undefined; });
     const response = (await request).clone();
     if (!response.ok) throw Error('release unavailable');
     const data = await response.json();
     const version = String(data.tag_name || '').replace(/^v/, '');
     const asset = (data.assets || []).find(a => a.name === 'Noam-Windows.zip' && a.size > 0);
     if (!/^\d+\.\d+\.\d+$/.test(version) || !asset || data.draft || data.prerelease) throw Error('unexpected release');
     knownVersion = version; checkedAt = Date.now();
     if (ticket === sequence && label.isConnected) label.textContent = version;
   } catch { /* The stable link still works if the API is unavailable. */ }
 }
 document.addEventListener('hub:pagechange', apply);
 document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') apply(); });
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply, {once: true}); else apply();
})();
