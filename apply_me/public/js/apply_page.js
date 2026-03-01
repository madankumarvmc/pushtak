(function () {
  'use strict';

  // ── State ─────────────────────────────────────────────────────────────────
  var S = {
    config: null,
    sessionId: ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, function (c) {
      return (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16);
    }),
    history: [],
    messageCount: 0,
    loading: false,
    currentStage: 0,
    expanded: false,
    contactOpen: false,
    done: false
  };

  var HOST = window.AM_DATA.host;
  var TOKEN = window.AM_DATA.token;
  var INITIALS = window.AM_DATA.initials;

  // ── DOM refs ──────────────────────────────────────────────────────────────
  var $ = function (id) { return document.getElementById(id); };
  var feed = $('am-feed');
  var chipsRow = $('am-chips-row');
  var input = $('am-input');
  var sendBtn = $('am-send-btn');
  var statusText = $('am-status-text');
  var remainingEl = $('am-remaining');
  var calBtn = $('am-cal-btn');
  var mobileCalBtn = $('am-mobile-cal');
  var expandBtn = $('am-expand-btn');
  var expandInline = $('am-expand-inline');
  var contactForm = $('am-contact-form');
  var contactToggle = $('am-contact-toggle');
  var mobileContactBtn = $('am-mobile-contact');
  var contactClose = $('am-contact-close');
  var fitBtn = $('am-fit-btn');
  var mobileFitBtn = $('am-mobile-fit');
  var fitPanel = $('am-fit-panel');
  var fitBody = $('am-fit-body');
  var fitClose = $('am-fit-close');
  var fitPrintBtn = $('am-fit-print-btn');
  var cfSubmit = $('am-cf-submit');
  var cfSuccess = $('am-cf-success');
  var inputBar = $('am-input-bar');
  var inputMeta = document.querySelector('.am-input-meta');
  var panel = document.querySelector('.am-convo');
  var leftPanel = document.querySelector('.am-left');
  var drawerBackdrop = $('am-drawer-backdrop');
  var leftClose = $('am-left-close');
  var mobileMenuBtn = $('am-mobile-menu');

  // ── Init ──────────────────────────────────────────────────────────────────
  function init() {
    fetch(HOST + '/api/method/apply_me.api.config.get_config?token=' + TOKEN)
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var cfg = d.message || d;
        S.config = cfg;

        if (calBtn && cfg.calendarLink) {
          calBtn.onclick = function () { window.open(cfg.calendarLink, '_blank'); };
          if (mobileCalBtn) mobileCalBtn.onclick = calBtn.onclick;
        } else {
          if (calBtn) calBtn.style.display = 'none';
          if (mobileCalBtn) mobileCalBtn.style.display = 'none';
        }

        updateRemaining(cfg.maxMessages);
        renderGreeting(cfg.greeting);
        renderChips(cfg.openingChips || []);
        enableInput();
      })
      .catch(function () {
        renderError('Could not load. Please refresh.');
      });
  }

  // ── Greeting ──────────────────────────────────────────────────────────────
  function renderGreeting(text) {
    var el = createAgentMessage();
    feed.appendChild(el);
    typewrite(el.querySelector('.am-msg-body'), text, function () {});
    scrollFeed();
  }

  // ── Message rendering ─────────────────────────────────────────────────────
  function createAgentMessage() {
    var wrap = document.createElement('div');
    wrap.className = 'am-msg am-msg-agent';
    wrap.innerHTML =
      '<div class="am-msg-meta">' +
        '<span class="am-mini-avatar">' + INITIALS + '</span>' +
        '<span class="am-msg-label">' + (S.config ? S.config.yourName : 'AI') + '</span>' +
      '</div>' +
      '<div class="am-msg-body"></div>';
    wrap.style.opacity = '0';
    wrap.style.transform = 'translateY(14px)';
    setTimeout(function () {
      wrap.style.transition = 'opacity 200ms ease, transform 200ms ease';
      wrap.style.opacity = '1';
      wrap.style.transform = 'translateY(0)';
    }, 20);
    return wrap;
  }

  function appendUserMessage(text) {
    var wrap = document.createElement('div');
    wrap.className = 'am-msg am-msg-user';
    wrap.innerHTML =
      '<div class="am-msg-meta am-msg-meta-user"><span class="am-msg-label-user">You</span></div>' +
      '<div class="am-user-pill">' + escHtml(text) + '</div>';
    wrap.style.opacity = '0';
    wrap.style.transform = 'translateX(16px)';
    feed.appendChild(wrap);
    setTimeout(function () {
      wrap.style.transition = 'opacity 180ms ease, transform 180ms ease';
      wrap.style.opacity = '1';
      wrap.style.transform = 'translateX(0)';
    }, 20);
    scrollFeed();
  }

  function showTypingIndicator() {
    var wrap = document.createElement('div');
    wrap.className = 'am-msg am-msg-agent';
    wrap.id = 'am-typing';
    wrap.innerHTML =
      '<div class="am-msg-meta">' +
        '<span class="am-mini-avatar">' + INITIALS + '</span>' +
        '<span class="am-msg-label">' + (S.config ? S.config.yourName : 'AI') + '</span>' +
      '</div>' +
      '<div class="am-typing-dot"></div>';
    feed.appendChild(wrap);
    scrollFeed();
    return wrap;
  }

  function removeTypingIndicator() {
    var el = $('am-typing');
    if (el) el.remove();
  }

  function renderError(msg) {
    var p = document.createElement('p');
    p.style.cssText = 'color:#ef4444;padding:16px 20px;font-size:14px;';
    p.textContent = msg;
    feed.appendChild(p);
  }

  // ── Chips ─────────────────────────────────────────────────────────────────
  function renderChips(chips) {
    chipsRow.innerHTML = '';
    if (!chips || !chips.length) return;
    chips.forEach(function (chip, i) {
      var btn = document.createElement('button');
      btn.className = 'am-chip';
      btn.innerHTML = '<span class="am-chip-icon">' + chip.icon + '</span>' +
                      '<span class="am-chip-text">' + escHtml(chip.text) + '</span>';
      btn.style.opacity = '0';
      btn.style.transform = 'translateY(10px)';
      btn.onclick = function () { sendMessage(chip.text, 'chip'); };
      chipsRow.appendChild(btn);
      setTimeout(function () {
        btn.style.transition = 'opacity 180ms ease, transform 180ms ease, box-shadow 150ms ease';
        btn.style.opacity = '1';
        btn.style.transform = 'translateY(0)';
      }, 60 + i * 60);
    });
  }

  // ── Send ──────────────────────────────────────────────────────────────────
  function sendMessage(text, source) {
    if (S.loading || S.done || !text.trim()) return;
    text = text.trim();
    S.loading = true;
    disableInput();
    chipsRow.innerHTML = '';
    input.value = '';
    input.style.height = 'auto';

    appendUserMessage(text);
    showTypingIndicator();
    setStatus(S.config.yourName + ' is responding\u2026', true);

    var history = S.history.slice(-12);
    S.history.push({ role: 'user', content: text });

    fetch(HOST + '/api/method/apply_me.api.chat.handle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Apply-Token': TOKEN },
      body: JSON.stringify({
        message: text,
        sessionId: S.sessionId,
        conversationHistory: history,
        messageCount: S.messageCount,
        source: source || 'typed'
      })
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var data = d.message || d;
        removeTypingIndicator();

        if (data.error === 'inactive') {
          renderError('This application is no longer active.');
          S.done = true;
          return;
        }

        var agentEl = createAgentMessage();
        feed.appendChild(agentEl);

        var meta = data.meta || {};
        S.history.push({ role: 'assistant', content: data.text || '' });
        S.messageCount += 2;
        S.loading = false;

        updateStage(S.messageCount);
        updateRemaining(meta.remainingMessages);
        var identity = S.config.yourCurrentTitle && S.config.yourCurrentCompany
          ? S.config.yourCurrentTitle + ' at ' + S.config.yourCurrentCompany
          : S.config.roleTitle + ' at ' + S.config.companyName;
        setStatus('Chat with ' + S.config.yourName + ' \u00b7 ' + identity, false);

        typewrite(agentEl.querySelector('.am-msg-body'), data.text || '', function () {
          scrollFeed();
          if (data.chips && data.chips.length) renderChips(data.chips);

          if (meta.showCalendarLink && S.config.calendarLink) pulseCalBtn();
          if (meta.showContactForm) openContact();
          if (meta.showResume && S.config.resumeUrl) showResumeCard(S.config.resumeUrl);
          if (meta.isGoodbye || meta.remainingMessages <= 0) showGoodbye();
          else enableInput();
        });

        scrollFeed();
      })
      .catch(function () {
        removeTypingIndicator();
        renderError('Something went wrong. Please try again.');
        S.loading = false;
        var errIdentity = S.config && S.config.yourCurrentTitle
          ? S.config.yourCurrentTitle + ' at ' + S.config.yourCurrentCompany
          : (S.config ? S.config.roleTitle : '');
        setStatus('Chat with ' + (S.config ? S.config.yourName : '') + ' \u00b7 ' + errIdentity, false);
        enableInput();
      });
  }

  // ── Typewriter ────────────────────────────────────────────────────────────
  function typewrite(el, html, done) {
    var chars = [];
    var temp = document.createElement('div');
    temp.innerHTML = html;
    flattenNodes(temp, chars);

    el.innerHTML = '';
    var i = 0;
    var rendered = '';
    function tick() {
      if (i >= chars.length) { el.innerHTML = html; done(); return; }
      var c = chars[i++];
      rendered += c;
      el.innerHTML = rendered.replace(/(<\/?p>|<br>|<\/br>)+$/g, '');
      scrollFeed();
      setTimeout(tick, c === '<' ? 0 : 14);
    }
    tick();
  }

  function flattenNodes(node, out) {
    node.childNodes.forEach(function (n) {
      if (n.nodeType === 3) {
        out.push.apply(out, n.textContent.split(''));
      } else {
        var open = '<' + n.nodeName.toLowerCase();
        for (var i = 0; i < n.attributes.length; i++) {
          open += ' ' + n.attributes[i].name + '="' + n.attributes[i].value + '"';
        }
        open += '>';
        out.push(open);
        flattenNodes(n, out);
        out.push('</' + n.nodeName.toLowerCase() + '>');
      }
    });
  }

  // ── Stage tracker ─────────────────────────────────────────────────────────
  var STAGE_THRESHOLDS = [0, 6, 10, 14];

  function updateStage(count) {
    var newStage = 0;
    STAGE_THRESHOLDS.forEach(function (t, i) { if (count >= t) newStage = i; });
    if (newStage === S.currentStage) return;
    S.currentStage = newStage;
    document.querySelectorAll('.am-journey-item').forEach(function (el, i) {
      el.classList.toggle('am-step-done', i < newStage);
      el.classList.toggle('am-step-active', i === newStage);
    });
    document.querySelectorAll('.am-journey-fill').forEach(function (fill, i) {
      fill.style.height = i < newStage ? '100%' : '0%';
    });
  }

  // ── Status bar ────────────────────────────────────────────────────────────
  function setStatus(text, pulsing) {
    statusText.textContent = text;
    statusText.classList.toggle('am-pulsing', !!pulsing);
  }

  // ── Remaining counter ─────────────────────────────────────────────────────
  function updateRemaining(n) {
    if (n === undefined || n === null) return;
    remainingEl.textContent = '\u00b7 ' + n + ' remaining';
    remainingEl.style.color = n <= 5 ? '#f59e0b' : 'rgba(255,255,255,0.25)';
  }

  // ── Input helpers ─────────────────────────────────────────────────────────
  function enableInput() {
    input.disabled = false;
    input.focus();
    sendBtn.disabled = !input.value.trim();
  }

  function disableInput() {
    sendBtn.disabled = true;
    input.disabled = true;
  }

  // ── Calendar pulse ────────────────────────────────────────────────────────
  function pulseCalBtn() {
    if (calBtn) calBtn.classList.add('am-cal-pulse');
    setTimeout(function () { if (calBtn) calBtn.classList.remove('am-cal-pulse'); }, 1200);
  }

  // ── Mobile drawer ─────────────────────────────────────────────────────────
  function openDrawer() {
    if (leftPanel) leftPanel.classList.add('am-drawer-open');
    if (drawerBackdrop) drawerBackdrop.classList.add('am-drawer-open');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    if (leftPanel) leftPanel.classList.remove('am-drawer-open');
    if (drawerBackdrop) drawerBackdrop.classList.remove('am-drawer-open');
    document.body.style.overflow = '';
  }

  if (mobileMenuBtn) mobileMenuBtn.onclick = openDrawer;
  if (leftClose) leftClose.onclick = closeDrawer;
  if (drawerBackdrop) drawerBackdrop.onclick = closeDrawer;

  // ── Contact form ──────────────────────────────────────────────────────────
  function openContact() {
    S.contactOpen = true;
    contactForm.classList.add('am-contact-open');
    panel.classList.add('am-has-contact');
  }

  function closeContact() {
    S.contactOpen = false;
    contactForm.classList.remove('am-contact-open');
    panel.classList.remove('am-has-contact');
  }

  if (contactToggle) contactToggle.onclick = openContact;
  if (mobileContactBtn) mobileContactBtn.onclick = openContact;
  if (contactClose) contactClose.onclick = closeContact;

  if (cfSubmit) {
    cfSubmit.onclick = function () {
      var name = $('am-cf-name').value.trim();
      var email = $('am-cf-email').value.trim();
      var msg = $('am-cf-msg').value.trim();
      if (!email) { $('am-cf-email').focus(); return; }
      cfSubmit.disabled = true;
      fetch(HOST + '/api/method/apply_me.api.lead.capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Apply-Token': TOKEN },
        body: JSON.stringify({ name: name, email: email, message: msg, sessionId: S.sessionId })
      }).then(function () {
        cfSuccess.style.display = 'block';
        setTimeout(function () { closeContact(); cfSuccess.style.display = 'none'; cfSubmit.disabled = false; }, 3000);
      }).catch(function () { cfSubmit.disabled = false; });
    };
  }

  // ── Fit Summary panel ─────────────────────────────────────────────────────
  var fitLoaded = false;

  function openFitPanel() {
    fitPanel.classList.add('am-fit-open');
    // Close contact form if open
    if (S.contactOpen) closeContact();
    if (!fitLoaded) generateFitSummary();
  }

  function closeFitPanel() {
    fitPanel.classList.remove('am-fit-open');
  }

  function generateFitSummary() {
    fitBody.innerHTML =
      '<div class="am-fit-loading">' +
        '<span class="am-fit-loading-dot"></span>' +
        '<span class="am-fit-loading-dot"></span>' +
        '<span class="am-fit-loading-dot"></span>' +
        '<div style="margin-top:14px">Analysing profile against JD\u2026</div>' +
      '</div>';

    var url = HOST + '/api/method/apply_me.api.match.generate?token=' + TOKEN;
    fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('API error ' + r.status);
        return r.json();
      })
      .then(function (d) {
        var data = d.message || d;
        fitLoaded = true;
        renderFitSummary(data);
      })
      .catch(function (err) {
        fitBody.innerHTML =
          '<div class="am-fit-error">Could not generate fit summary. Please try again.<br>' +
          '<button onclick="window.AM_FIT_RETRY && window.AM_FIT_RETRY()" ' +
          'style="margin-top:12px;padding:7px 14px;border-radius:7px;background:rgba(251,191,36,0.1);' +
          'border:1px solid rgba(251,191,36,0.25);color:#fcd34d;cursor:pointer;font-size:12px;">Retry</button></div>';
        window.AM_FIT_RETRY = function () { fitLoaded = false; generateFitSummary(); };
      });
  }

  function renderFitSummary(data) {
    var statusDotClass = {
      'strong':   'am-fit-dot-strong',
      'moderate': 'am-fit-dot-moderate',
      'gap':      'am-fit-dot-gap'
    };

    var sectionsHtml = '';
    if (Array.isArray(data.sections)) {
      data.sections.forEach(function (s) {
        var dotCls = statusDotClass[s.status] || 'am-fit-dot-moderate';
        sectionsHtml +=
          '<div class="am-fit-section">' +
            '<div class="am-fit-section-dot ' + dotCls + '"></div>' +
            '<div class="am-fit-section-content">' +
              '<div class="am-fit-section-label">' + _esc(s.label) + '</div>' +
              '<div class="am-fit-section-evidence">' + _esc(s.evidence) + '</div>' +
            '</div>' +
          '</div>';
      });
    }

    var gapHtml = data.gap
      ? '<div class="am-fit-gap-line">⚠ ' + _esc(data.gap) + '</div>'
      : '';

    fitBody.innerHTML =
      '<div class="am-fit-headline">' + _esc(data.headline || '') + '</div>' +
      '<div class="am-fit-summary">' + _esc(data.summary || '') + '</div>' +
      '<div class="am-fit-sections">' + sectionsHtml + '</div>' +
      gapHtml +
      '<div class="am-fit-bottom">' + _esc(data.bottom_line || '') + '</div>';
  }

  function _esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  if (fitBtn) fitBtn.onclick = openFitPanel;
  if (mobileFitBtn) mobileFitBtn.onclick = openFitPanel;
  if (fitClose) fitClose.onclick = closeFitPanel;
  if (fitPrintBtn) fitPrintBtn.onclick = function () { window.print(); };

  // ── Goodbye state ─────────────────────────────────────────────────────────
  function showGoodbye() {
    S.done = true;
    input.disabled = true;
    chipsRow.innerHTML = '';

    var goodbye = document.createElement('div');
    goodbye.className = 'am-goodbye';
    goodbye.innerHTML =
      '<p class="am-goodbye-text">Thanks for the conversation.</p>' +
      '<p class="am-goodbye-sub">Here\'s how to stay in touch with ' + (S.config ? S.config.yourName : '') + ':</p>' +
      '<div class="am-goodbye-actions">' +
        (S.config && S.config.calendarLink
          ? '<a href="' + S.config.calendarLink + '" target="_blank" class="am-goodbye-cal">📅 Book a Call</a>'
          : '') +
        '<button class="am-goodbye-contact" id="am-goodbye-contact">✉ Leave a Message</button>' +
      '</div>';
    inputBar.replaceWith(goodbye);
    inputMeta.style.display = 'none';

    var gb = $('am-goodbye-contact');
    if (gb) gb.onclick = openContact;
    scrollFeed();
  }

  // ── Expand toggle ─────────────────────────────────────────────────────────
  function toggleExpand() {
    S.expanded = !S.expanded;
    document.querySelector('.am-root').classList.toggle('am-expanded', S.expanded);
    var label = S.expanded ? '\u25eb Split' : '\u229e Expand';
    if (expandBtn) expandBtn.textContent = label;
    if (expandInline) expandInline.textContent = label;
  }
  if (expandBtn) expandBtn.onclick = toggleExpand;
  if (expandInline) expandInline.onclick = toggleExpand;

  // ── Input events ──────────────────────────────────────────────────────────
  input.addEventListener('input', function () {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    sendBtn.disabled = !this.value.trim() || S.loading;
  });

  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!sendBtn.disabled) sendMessage(this.value, 'typed');
    }
  });

  sendBtn.addEventListener('click', function () {
    sendMessage(input.value, 'typed');
  });

  // ── Scroll ────────────────────────────────────────────────────────────────
  var stuckToBottom = true;

  // Trackpad/wheel scroll up → user wants to read history, stop auto-scroll
  feed.addEventListener('wheel', function (e) {
    if (e.deltaY < 0) stuckToBottom = false;
  }, { passive: true });

  // Touch scroll (mobile) → always let user take control
  feed.addEventListener('touchstart', function () {
    stuckToBottom = false;
  }, { passive: true });

  // Re-engage auto-scroll only when user reaches the actual bottom
  feed.addEventListener('scroll', function () {
    if (feed.scrollTop + feed.clientHeight >= feed.scrollHeight - 5) {
      stuckToBottom = true;
    }
  });

  function scrollFeed() {
    if (stuckToBottom) feed.scrollTop = feed.scrollHeight;
  }

  // ── Resume card ────────────────────────────────────────────────────────────
  function showResumeCard(url) {
    var card = document.createElement('div');
    card.className = 'am-resume-card';
    card.innerHTML =
      '<div class="am-resume-label"><span>📄</span>Resume</div>' +
      '<div class="am-resume-actions">' +
        '<a class="am-resume-view" href="' + url + '" target="_blank" rel="noopener">View in Browser</a>' +
        '<a class="am-resume-dl" href="' + url + '" download target="_blank" rel="noopener">⬇ Download</a>' +
      '</div>';
    feed.appendChild(card);
    scrollFeed();
  }

  // ── Escape HTML ───────────────────────────────────────────────────────────
  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ── Boot ──────────────────────────────────────────────────────────────────
  init();

})();
