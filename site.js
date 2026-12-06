/* Waitlist form: sends the email to your Google Sheet through the Apps Script web app. */
(function () {
  var form = document.getElementById('waitlist-form');
  if (!form) return;
  var status = document.getElementById('waitlist-status');
  var btn = form.querySelector('button[type="submit"]');
  function say(msg) { if (status) status.textContent = msg; }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var email = (form.elements.email.value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { say('Please enter a valid email address.'); form.elements.email.focus(); return; }
    if (form.elements.website && form.elements.website.value) { say('Thanks, you are on the list.'); return; } // spam trap
    var url = window.SAFEBAND_WAITLIST_URL;
    if (!url) { say('Sign-up is not switched on yet. Please try again soon.'); try { console.error('[SafeBand] SAFEBAND_WAITLIST_URL is empty in site-config.js'); } catch (e) {} return; }
    btn.disabled = true; say('Sending...');
    var body = new URLSearchParams({ email: email, source: location.href, page: document.title });
    fetch(url, { method: 'POST', mode: 'no-cors', body: body })
      .then(function () { say('Thanks! You are on the SafeBand waitlist.'); form.reset(); })
      .catch(function () { say('Sorry, that did not go through. Please check your connection and try again.'); })
      .then(function () { btn.disabled = false; });
  });
})();
