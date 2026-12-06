/* SafeBand watchdog: watches the page for errors and self-checks it after load.
   - Visitors see nothing. Open the site with ?debug at the end of the address
     (for example https://tyreze-rix.github.io/safebandwebsite/?debug) to see a report panel.
   - Results are always available in the browser console and in window.__safebandWatchdog. */
(function () {
  'use strict';
  var issues = [];
  var seen = {};
  var wd = (window.__safebandWatchdog = { issues: issues, checkedAt: null, ok: null });

  function debugOn() {
    try { return /[?&]debug(=|&|$)/.test(location.search); } catch (e) { return false; }
  }

  function add(type, msg) {
    var key = type + '|' + msg;
    if (seen[key]) return;
    seen[key] = 1;
    issues.push({ type: type, message: String(msg).slice(0, 300), time: new Date().toISOString() });
    try { console.warn('[SafeBand watchdog] ' + type + ': ' + msg); } catch (e) {}
    render();
  }

  // 1. Runtime errors, failed images/fonts/scripts, unhandled promise errors
  window.addEventListener('error', function (e) {
    var t = e && e.target;
    if (t && t !== window && t.tagName) {
      add('resource', t.tagName.toLowerCase() + ' failed to load: ' + String(t.currentSrc || t.src || t.href || '').slice(0, 120));
    } else {
      add('script-error', (e.message || 'Unknown error') + (e.filename ? ' (' + String(e.filename).split('/').pop() + ':' + e.lineno + ')' : ''));
    }
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    add('promise', (r && (r.message || r)) || 'Unhandled promise rejection');
  });

  // 2. Content checks after the page has finished loading
  function visibleText() {
    var t = (document.body && document.body.innerText) || '';
    var panel = document.getElementById('safeband-watchdog-panel');
    return panel ? t.replace(panel.innerText, '') : t; // don't read our own report panel
  }

  function check() {
    var text = visibleText();

    var ph = text.match(/\[[A-Z][A-Z0-9_ ]{1,20}\]|\{\{[^}]*\}\}|lorem ipsum|\bundefined\b|\bNaN\b|\bnull\b/i);
    if (ph) add('placeholder', 'Unfinished text found on the page: "' + ph[0] + '"');

    Array.prototype.forEach.call(document.images, function (img) {
      if (img.offsetParent === null && !img.getClientRects().length) return; // hidden copy
      if (img.complete && img.naturalWidth === 0) add('image', 'Broken image: ' + String(img.currentSrc || img.src).slice(0, 100));
      if (!img.getAttribute('alt')) add('accessibility', 'Image has no alt text: ' + String(img.src).slice(0, 80));
    });

    Array.prototype.forEach.call(document.querySelectorAll('a[href^="#"]'), function (a) {
      var id = a.getAttribute('href').slice(1);
      if (id && !document.getElementById(id)) add('link', 'Link points to a missing section: #' + id);
    });

    Array.prototype.forEach.call(document.querySelectorAll('a[href]'), function (a) {
      var h = a.getAttribute('href');
      if (!h || h === '#' || /^\s*javascript:/i.test(h)) add('link', 'Empty or dead link: "' + (a.textContent || '').trim().slice(0, 40) + '"');
    });

    var de = document.documentElement;
    if (de.scrollWidth > de.clientWidth + 2) add('layout', 'Page scrolls sideways: content is wider than the screen (' + de.scrollWidth + 'px vs ' + de.clientWidth + 'px)');

    Array.prototype.forEach.call(document.querySelectorAll('form'), function (f) {
      if (f.offsetParent === null && !f.getClientRects().length) return;
      if (!f.getAttribute('action') && !f.hasAttribute('data-handled')) add('form', 'Form has no action: submissions will go nowhere');
    });


    // Search and sharing checks
    var q = function (s) { return document.querySelector(s); };
    var ttl = (document.title || '').trim();
    if (!ttl) add('seo', 'Page has no title');
    else if (ttl.length > 65) add('seo', 'Title is ' + ttl.length + ' characters; Google will cut it off after about 60');
    var md = q('meta[name="description"]');
    if (!md || !md.content) add('seo', 'Missing meta description');
    else if (md.content.length < 70 || md.content.length > 165) add('seo', 'Meta description is ' + md.content.length + ' characters; aim for 70 to 160');
    if (!q('link[rel="canonical"]')) add('seo', 'Missing canonical link');
    if (!q('meta[name="viewport"]')) add('seo', 'Missing viewport tag (page will look zoomed out on phones)');
    if (!q('meta[property="og:image"]')) add('seo', 'Missing social share image (og:image)');
    if (!document.documentElement.lang) add('seo', 'Missing lang attribute on <html>');
    var h1s = document.querySelectorAll('h1').length;
    if (h1s !== 1) add('seo', 'Page should have exactly one H1 heading, found ' + h1s);
    Array.prototype.forEach.call(document.querySelectorAll('script[type="application/ld+json"]'), function (s) {
      try { JSON.parse(s.textContent); } catch (e) { add('seo', 'Structured data (JSON-LD) is not valid JSON'); }
    });
    if (document.getElementById('waitlist-form' ) && !window.SAFEBAND_WAITLIST_URL) add('form', 'Waitlist is not connected: SAFEBAND_WAITLIST_URL is empty in site-config.js');

    wd.checkedAt = new Date().toISOString();
    wd.ok = issues.length === 0;
    try {
      if (wd.ok) console.info('[SafeBand watchdog] all checks passed');
      else console.warn('[SafeBand watchdog] ' + issues.length + ' issue(s) found', issues);
    } catch (e) {}
    render();
  }

  // 3. Optional on-screen report (only with ?debug in the address)
  function render() {
    if (!debugOn() || !document.body) return;
    var p = document.getElementById('safeband-watchdog-panel');
    if (!p) {
      p = document.createElement('div');
      p.id = 'safeband-watchdog-panel';
      p.style.cssText = 'position:fixed;right:12px;bottom:12px;max-width:min(420px,calc(100vw - 24px));max-height:50vh;overflow:auto;z-index:2147483647;font:12px/1.45 ui-monospace,Menlo,monospace;border-radius:10px;padding:10px 12px;box-shadow:0 6px 24px rgba(0,0,0,.35)';
      document.body.appendChild(p);
    }
    var bad = issues.length > 0;
    p.style.background = bad ? '#2a1215' : '#0f2a1c';
    p.style.color = bad ? '#ff9a90' : '#7ee2a8';
    p.style.border = '1px solid ' + (bad ? '#5c2b2e' : '#1f5c3a');
    var head = wd.checkedAt === null ? 'Watchdog: checking...' : bad ? 'Watchdog: ' + issues.length + ' issue(s)' : 'Watchdog: all checks passed';
    p.textContent = '';
    var h = document.createElement('div'); h.style.fontWeight = '700'; h.textContent = head; p.appendChild(h);
    issues.forEach(function (i) {
      var d = document.createElement('div'); d.style.marginTop = '4px'; d.textContent = '- [' + i.type + '] ' + i.message; p.appendChild(d);
    });
  }

  if (document.readyState === 'complete') setTimeout(check, 800);
  else window.addEventListener('load', function () { setTimeout(check, 800); });
  // Re-check once more after late content (fonts, runtime rendering) settles
  window.addEventListener('load', function () { setTimeout(check, 3000); });
})();
