(function () {
  'use strict';

  // ── Config ──────────────────────────────────────────────────────────────
  function getScript() {
    return document.currentScript ||
      document.querySelector('script[data-token]');
  }

  var script = getScript();
  if (!script) return;

  var TOKEN = script.getAttribute('data-token') || '';
  var HOST = (script.getAttribute('data-host') || '').replace(/\/$/, '');
  var AUTO_OPEN = script.getAttribute('data-auto-open') === 'true';

  if (!TOKEN || !HOST) return;

  // ── State ────────────────────────────────────────────────────────────────
  var state = {
    open: false,
    loading: false,
    sessionId: uuid(),
    conversationHistory: [],
    messageCount: 0,
    currentChips: [],
    config: null,
    contactFormVisible: false,
    contactSubmitted: false
  };

  // ── Utilities ────────────────────────────────────────────────────────────
  function uuid() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── CSS ──────────────────────────────────────────────────────────────────
  var CSS = `
    .am-w *, .am-w *::before, .am-w *::after { box-sizing: border-box; }

    /* FAB */
    .am-fab {
      position: fixed; bottom: 24px; right: 24px; z-index: 10000;
      width: 56px; height: 56px; border-radius: 50%;
      background: linear-gradient(135deg, #4f46e5, #7c3aed);
      border: none; cursor: pointer; box-shadow: 0 4px 20px rgba(79,70,229,0.5);
      display: flex; align-items: center; justify-content: center;
      transition: transform 0.2s, box-shadow 0.2s;
      animation: am-pulse 2.5s ease-in-out infinite;
    }
    .am-fab:hover { transform: scale(1.08); box-shadow: 0 6px 28px rgba(79,70,229,0.65); }
    .am-fab svg { width: 24px; height: 24px; fill: white; }
    @keyframes am-pulse {
      0%, 100% { box-shadow: 0 4px 20px rgba(79,70,229,0.5); }
      50% { box-shadow: 0 4px 32px rgba(79,70,229,0.75); }
    }

    /* Panel */
    .am-panel {
      position: fixed; bottom: 92px; right: 24px; z-index: 9999;
      width: 420px; height: 580px; border-radius: 16px;
      background: #0f0f1a; border: 1px solid rgba(255,255,255,0.08);
      box-shadow: 0 20px 60px rgba(0,0,0,0.6);
      display: flex; flex-direction: column; overflow: hidden;
      transform: scale(0.92) translateY(16px); opacity: 0;
      transition: transform 0.22s cubic-bezier(0.34,1.56,0.64,1), opacity 0.18s ease;
      pointer-events: none;
    }
    .am-panel.am-open {
      transform: scale(1) translateY(0); opacity: 1; pointer-events: all;
    }

    /* Mobile */
    @media (max-width: 640px) {
      .am-panel { width: 100vw; height: 100dvh; bottom: 0; right: 0; border-radius: 0; }
      .am-fab { bottom: 16px; right: 16px; }
    }

    /* Header */
    .am-header {
      padding: 14px 16px 12px;
      background: rgba(255,255,255,0.03);
      border-bottom: 1px solid rgba(255,255,255,0.06);
      display: flex; align-items: flex-start; justify-content: space-between;
      flex-shrink: 0;
    }
    .am-header-info { flex: 1; min-width: 0; }
    .am-header-name {
      font-size: 14px; font-weight: 600; color: #f1f5f9;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .am-header-role {
      font-size: 11px; color: #64748b; margin-top: 2px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .am-header-actions { display: flex; gap: 6px; flex-shrink: 0; margin-left: 8px; }
    .am-btn-contact {
      padding: 5px 10px; border-radius: 6px; border: 1px solid rgba(79,70,229,0.4);
      background: rgba(79,70,229,0.12); color: #a78bfa;
      font-size: 11px; font-weight: 500; cursor: pointer;
      transition: background 0.15s; white-space: nowrap;
    }
    .am-btn-contact:hover { background: rgba(79,70,229,0.22); }
    .am-btn-close {
      width: 28px; height: 28px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.08);
      background: transparent; color: #64748b; font-size: 16px; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      transition: background 0.15s, color 0.15s;
    }
    .am-btn-close:hover { background: rgba(255,255,255,0.06); color: #f1f5f9; }

    /* Messages */
    .am-messages {
      flex: 1; overflow-y: auto; padding: 16px;
      display: flex; flex-direction: column; gap: 12px;
      scroll-behavior: smooth;
    }
    .am-messages::-webkit-scrollbar { width: 4px; }
    .am-messages::-webkit-scrollbar-track { background: transparent; }
    .am-messages::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }

    /* Bubbles */
    .am-bubble {
      max-width: 88%; line-height: 1.55; font-size: 14px; animation: am-fadein 0.2s ease;
    }
    .am-bubble-user {
      align-self: flex-end;
      background: linear-gradient(135deg, #4f46e5, #6d28d9);
      color: white; padding: 10px 14px; border-radius: 14px 14px 3px 14px;
    }
    .am-bubble-agent {
      align-self: flex-start; color: #e2e8f0;
      padding: 10px 14px; border-radius: 14px 14px 14px 3px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.07);
    }
    @keyframes am-fadein { from { opacity:0; transform: translateY(6px); } to { opacity:1; transform: translateY(0); } }

    /* Calendar CTA */
    .am-calendar-btn {
      display: inline-flex; align-items: center; gap: 7px;
      margin-top: 10px; padding: 9px 16px; border-radius: 8px;
      background: rgba(79,70,229,0.15); border: 1px solid rgba(79,70,229,0.35);
      color: #a78bfa; font-size: 13px; font-weight: 500; cursor: pointer;
      text-decoration: none; transition: background 0.15s;
    }
    .am-calendar-btn:hover { background: rgba(79,70,229,0.25); }

    /* Typing indicator */
    .am-typing {
      align-self: flex-start; padding: 10px 14px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.07);
      border-radius: 14px 14px 14px 3px; display: flex; gap: 5px; align-items: center;
    }
    .am-dot {
      width: 7px; height: 7px; border-radius: 50%; background: #64748b;
      animation: am-blink 1.2s ease-in-out infinite;
    }
    .am-dot:nth-child(2) { animation-delay: 0.2s; }
    .am-dot:nth-child(3) { animation-delay: 0.4s; }
    @keyframes am-blink { 0%,80%,100% { opacity:0.3; } 40% { opacity:1; } }

    /* Chips */
    .am-chips {
      padding: 8px 16px 4px; display: flex; flex-wrap: wrap; gap: 6px; flex-shrink: 0;
    }
    .am-chip {
      padding: 7px 12px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.1);
      background: rgba(255,255,255,0.04); color: #cbd5e1;
      font-size: 12px; cursor: pointer; transition: all 0.15s;
      display: flex; align-items: center; gap: 5px; white-space: nowrap;
      animation: am-fadein 0.2s ease both;
    }
    .am-chip:hover {
      border-color: rgba(79,70,229,0.5); background: rgba(79,70,229,0.1); color: #a78bfa;
    }

    /* Input area */
    .am-input-area {
      padding: 10px 12px 12px; border-top: 1px solid rgba(255,255,255,0.06);
      flex-shrink: 0;
    }
    .am-input-row { display: flex; gap: 8px; align-items: flex-end; }
    .am-input {
      flex: 1; padding: 10px 12px; border-radius: 10px;
      border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.05);
      color: #f1f5f9; font-size: 14px; resize: none; outline: none;
      font-family: inherit; line-height: 1.4; max-height: 100px; overflow-y: auto;
      transition: border-color 0.15s;
    }
    .am-input:focus { border-color: rgba(79,70,229,0.5); }
    .am-input::placeholder { color: #475569; }
    .am-send-btn {
      width: 38px; height: 38px; border-radius: 10px; border: none;
      background: linear-gradient(135deg, #4f46e5, #7c3aed);
      color: white; cursor: pointer; display: flex; align-items: center; justify-content: center;
      transition: opacity 0.15s, transform 0.15s; flex-shrink: 0;
    }
    .am-send-btn:hover { opacity: 0.9; transform: scale(1.05); }
    .am-send-btn:disabled { opacity: 0.35; cursor: not-allowed; transform: none; }
    .am-send-btn svg { width: 16px; height: 16px; fill: white; }
    .am-counter {
      text-align: right; font-size: 11px; color: #334155; margin-top: 4px;
    }

    /* Contact form */
    .am-contact-overlay {
      position: absolute; inset: 0; background: rgba(10,10,20,0.96);
      display: flex; flex-direction: column; padding: 20px;
      animation: am-fadein 0.18s ease;
    }
    .am-contact-overlay.am-hidden { display: none; }
    .am-contact-title {
      font-size: 16px; font-weight: 600; color: #f1f5f9; margin-bottom: 4px;
    }
    .am-contact-sub { font-size: 13px; color: #64748b; margin-bottom: 20px; }
    .am-field { margin-bottom: 12px; }
    .am-field label { display: block; font-size: 12px; color: #94a3b8; margin-bottom: 4px; }
    .am-field input, .am-field textarea {
      width: 100%; padding: 9px 12px; border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.05);
      color: #f1f5f9; font-size: 13px; font-family: inherit; outline: none;
      transition: border-color 0.15s;
    }
    .am-field input:focus, .am-field textarea:focus { border-color: rgba(79,70,229,0.5); }
    .am-field textarea { resize: none; height: 72px; }
    .am-contact-actions { display: flex; gap: 8px; margin-top: 4px; }
    .am-submit-btn {
      flex: 1; padding: 10px; border-radius: 8px; border: none;
      background: linear-gradient(135deg, #4f46e5, #7c3aed);
      color: white; font-size: 14px; font-weight: 500; cursor: pointer;
      transition: opacity 0.15s;
    }
    .am-submit-btn:hover { opacity: 0.9; }
    .am-submit-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .am-back-btn {
      padding: 10px 16px; border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.1); background: transparent;
      color: #64748b; font-size: 14px; cursor: pointer; transition: background 0.15s;
    }
    .am-back-btn:hover { background: rgba(255,255,255,0.05); }
    .am-success-msg {
      text-align: center; padding: 20px 0;
    }
    .am-success-msg .am-check { font-size: 40px; margin-bottom: 12px; }
    .am-success-msg p { color: #94a3b8; font-size: 14px; line-height: 1.6; }
  `;

  // ── DOM ──────────────────────────────────────────────────────────────────
  function inject() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    // FAB
    var fab = document.createElement('button');
    fab.className = 'am-fab';
    fab.setAttribute('aria-label', 'Chat');
    fab.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>';
    fab.addEventListener('click', togglePanel);
    document.body.appendChild(fab);

    // Panel
    var panel = document.createElement('div');
    panel.className = 'am-panel am-w';
    panel.innerHTML = `
      <div class="am-header">
        <div class="am-header-info">
          <div class="am-header-name" id="am-hname">Loading...</div>
          <div class="am-header-role" id="am-hrole"></div>
        </div>
        <div class="am-header-actions">
          <button class="am-btn-contact" id="am-contact-btn">✉ Contact</button>
          <button class="am-btn-close" id="am-close-btn">✕</button>
        </div>
      </div>

      <div class="am-messages" id="am-messages"></div>

      <div class="am-chips" id="am-chips"></div>

      <div class="am-input-area">
        <div class="am-input-row">
          <textarea
            class="am-input"
            id="am-input"
            placeholder="Type a question..."
            rows="1"
          ></textarea>
          <button class="am-send-btn" id="am-send" disabled>
            <svg viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
          </button>
        </div>
        <div class="am-counter" id="am-counter"></div>
      </div>

      <!-- Contact form overlay -->
      <div class="am-contact-overlay am-hidden" id="am-contact-overlay">
        <div id="am-contact-form-content">
          <div class="am-contact-title">Get in touch</div>
          <div class="am-contact-sub" id="am-contact-sub">Send a message directly</div>
          <div class="am-field">
            <label>Your Name</label>
            <input type="text" id="am-cf-name" placeholder="Jane Smith" />
          </div>
          <div class="am-field">
            <label>Email *</label>
            <input type="email" id="am-cf-email" placeholder="jane@company.com" />
          </div>
          <div class="am-field">
            <label>Message</label>
            <textarea id="am-cf-msg" placeholder="Happy to share more..."></textarea>
          </div>
          <div class="am-contact-actions">
            <button class="am-back-btn" id="am-cf-back">Back</button>
            <button class="am-submit-btn" id="am-cf-submit">Send message →</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(panel);

    // Bind
    document.getElementById('am-close-btn').addEventListener('click', closePanel);
    document.getElementById('am-contact-btn').addEventListener('click', showContactForm);
    document.getElementById('am-cf-back').addEventListener('click', hideContactForm);
    document.getElementById('am-cf-submit').addEventListener('click', submitContact);

    var input = document.getElementById('am-input');
    input.addEventListener('input', function () {
      document.getElementById('am-send').disabled = !this.value.trim() || state.loading;
      autoResize(this);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
    document.getElementById('am-send').addEventListener('click', sendMessage);

    loadConfig();
  }

  function autoResize(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 100) + 'px';
  }

  // ── Config load ──────────────────────────────────────────────────────────
  function loadConfig() {
    fetch(HOST + '/api/method/apply_me.api.config.get_config?token=' + TOKEN)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var cfg = data.message || data;
        state.config = cfg;

        document.getElementById('am-hname').textContent = 'Chat with ' + (cfg.yourName || '');
        document.getElementById('am-hrole').textContent = (cfg.roleTitle || '') + ' · ' + (cfg.companyName || '');
        document.getElementById('am-contact-sub').textContent =
          'Send a message to ' + (cfg.yourName || 'the candidate') + ' directly';

        if (cfg.isActive === false) {
          addMessage('agent', 'This application is no longer active.');
          disableInput();
          return;
        }

        // Show greeting
        addMessage('agent', cfg.greeting || 'Hi! Ask me anything.');

        // Show opening chips
        if (cfg.openingChips && cfg.openingChips.length) {
          state.currentChips = cfg.openingChips;
          renderChips(cfg.openingChips);
        }

        // Enable input
        document.getElementById('am-send').disabled = false;
        document.getElementById('am-input').disabled = false;

        // Update counter
        updateCounter(cfg.maxMessages || 20);

        if (AUTO_OPEN) openPanel();
      })
      .catch(function () {
        addMessage('agent', 'Unable to load. Please try refreshing the page.');
      });
  }

  // ── Panel ────────────────────────────────────────────────────────────────
  function togglePanel() {
    if (state.open) closePanel(); else openPanel();
  }

  function openPanel() {
    state.open = true;
    document.querySelector('.am-panel').classList.add('am-open');
    setTimeout(function () { scrollMessages(); }, 50);
  }

  function closePanel() {
    state.open = false;
    document.querySelector('.am-panel').classList.remove('am-open');
    if (state.contactFormVisible) hideContactForm();
  }

  // ── Messaging ────────────────────────────────────────────────────────────
  function sendMessage(chipText, isChip) {
    var input = document.getElementById('am-input');
    var text = chipText || input.value.trim();
    if (!text || state.loading) return;

    var source = isChip ? 'chip' : 'typed';

    // Clear input
    if (!chipText) {
      input.value = '';
      input.style.height = 'auto';
    }
    document.getElementById('am-send').disabled = true;

    // Clear chips immediately
    clearChips();

    // Add user bubble
    addMessage('user', esc(text));

    // Add to history
    state.conversationHistory.push({ role: 'user', content: text });

    // Show typing
    var typingId = showTyping();
    state.loading = true;

    fetch(HOST + '/api/method/apply_me.api.chat.handle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Apply-Token': TOKEN
      },
      body: JSON.stringify({
        message: text,
        sessionId: state.sessionId,
        conversationHistory: state.conversationHistory.slice(-12),
        messageCount: state.messageCount,
        source: source
      })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        removeTyping(typingId);
        state.loading = false;

        var payload = data.message || data;

        if (payload.error === 'inactive') {
          addMessage('agent', payload.text || 'This application is no longer active.');
          disableInput();
          return;
        }

        var responseText = payload.text || '';
        state.conversationHistory.push({ role: 'assistant', content: responseText });
        state.messageCount += 2;

        // Render response (typewriter)
        typewrite(responseText, function () {
          // After typewriter, show calendar CTA if flagged
          if (payload.meta && payload.meta.showCalendarLink && state.config && state.config.calendarLink) {
            addCalendarCTA(state.config.calendarLink, state.config.yourName);
          }
        });

        // Show contact form if flagged
        if (payload.meta && payload.meta.showContactForm) {
          setTimeout(showContactForm, 400);
        }

        // Update chips
        if (payload.chips && payload.chips.length) {
          state.currentChips = payload.chips;
          setTimeout(function () { renderChips(payload.chips); }, 300);
        }

        // Update counter
        var remaining = payload.meta && payload.meta.remainingMessages != null
          ? payload.meta.remainingMessages
          : (state.config ? state.config.maxMessages - state.messageCount : 0);
        updateCounter(remaining);

        if (payload.meta && payload.meta.isGoodbye) {
          disableInput();
        }

        // Re-enable input
        if (input.value.trim()) {
          document.getElementById('am-send').disabled = false;
        }
      })
      .catch(function () {
        removeTyping(typingId);
        state.loading = false;
        addMessage('agent', 'I stumbled a bit there. Please try again.');
        setTimeout(function () { renderChips(state.currentChips); }, 200);
        document.getElementById('am-send').disabled = false;
      });
  }

  function addMessage(role, html) {
    var msgs = document.getElementById('am-messages');
    var div = document.createElement('div');
    div.className = 'am-bubble am-bubble-' + role;
    if (role === 'agent') {
      div.innerHTML = html; // trust agent HTML (b, br only)
    } else {
      div.textContent = html;
    }
    msgs.appendChild(div);
    scrollMessages();
    return div;
  }

  function typewrite(html, onDone) {
    var msgs = document.getElementById('am-messages');
    var div = document.createElement('div');
    div.className = 'am-bubble am-bubble-agent';
    msgs.appendChild(div);
    scrollMessages();

    // Simple typewriter: process HTML tags instantly, type visible chars
    var i = 0;
    var raw = html || '';

    function tick() {
      if (i >= raw.length) {
        if (onDone) onDone();
        return;
      }

      // Skip past HTML tags instantly
      if (raw[i] === '<') {
        var close = raw.indexOf('>', i);
        if (close !== -1) {
          i = close + 1;
          div.innerHTML = raw.substring(0, i);
          scrollMessages();
          setTimeout(tick, 0);
          return;
        }
      }

      i++;
      div.innerHTML = raw.substring(0, i);
      scrollMessages();
      setTimeout(tick, 16);
    }

    tick();
  }

  function showTyping() {
    var id = 'am-typing-' + Date.now();
    var msgs = document.getElementById('am-messages');
    var div = document.createElement('div');
    div.className = 'am-typing';
    div.id = id;
    div.innerHTML = '<div class="am-dot"></div><div class="am-dot"></div><div class="am-dot"></div>';
    msgs.appendChild(div);
    scrollMessages();
    return id;
  }

  function removeTyping(id) {
    var el = document.getElementById(id);
    if (el) el.remove();
  }

  function scrollMessages() {
    var msgs = document.getElementById('am-messages');
    msgs.scrollTop = msgs.scrollHeight;
  }

  function addCalendarCTA(link, name) {
    var msgs = document.getElementById('am-messages');
    var a = document.createElement('a');
    a.className = 'am-calendar-btn';
    a.href = link;
    a.target = '_blank';
    a.rel = 'noopener';
    a.innerHTML = '📅 Book a call with ' + esc(name || 'me') + ' →';
    msgs.appendChild(a);
    scrollMessages();
  }

  // ── Chips ────────────────────────────────────────────────────────────────
  function renderChips(chips) {
    var container = document.getElementById('am-chips');
    container.innerHTML = '';
    (chips || []).forEach(function (chip, i) {
      var btn = document.createElement('button');
      btn.className = 'am-chip';
      btn.style.animationDelay = (i * 80) + 'ms';
      btn.innerHTML = '<span>' + esc(chip.icon || '') + '</span><span>' + esc(chip.text) + '</span>';
      btn.addEventListener('click', function () {
        sendMessage(chip.text, true);
      });
      container.appendChild(btn);
    });
  }

  function clearChips() {
    document.getElementById('am-chips').innerHTML = '';
  }

  // ── Counter ──────────────────────────────────────────────────────────────
  function updateCounter(remaining) {
    var max = state.config ? state.config.maxMessages : 20;
    var used = max - remaining;
    document.getElementById('am-counter').textContent = used + ' / ' + max;
  }

  function disableInput() {
    var input = document.getElementById('am-input');
    input.disabled = true;
    input.placeholder = 'Conversation ended';
    document.getElementById('am-send').disabled = true;
    clearChips();
  }

  // ── Contact form ─────────────────────────────────────────────────────────
  function showContactForm() {
    state.contactFormVisible = true;
    document.getElementById('am-contact-overlay').classList.remove('am-hidden');
    setTimeout(function () {
      var nameEl = document.getElementById('am-cf-name');
      if (nameEl) nameEl.focus();
    }, 100);
  }

  function hideContactForm() {
    state.contactFormVisible = false;
    document.getElementById('am-contact-overlay').classList.add('am-hidden');
  }

  function submitContact() {
    var name = (document.getElementById('am-cf-name').value || '').trim();
    var email = (document.getElementById('am-cf-email').value || '').trim();
    var msg = (document.getElementById('am-cf-msg').value || '').trim();

    if (!email) {
      document.getElementById('am-cf-email').focus();
      return;
    }

    var btn = document.getElementById('am-cf-submit');
    btn.disabled = true;
    btn.textContent = 'Sending...';

    fetch(HOST + '/api/method/apply_me.api.lead.capture', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Apply-Token': TOKEN
      },
      body: JSON.stringify({
        name: name,
        email: email,
        message: msg,
        sessionId: state.sessionId
      })
    })
      .then(function (r) { return r.json(); })
      .then(function () {
        document.getElementById('am-contact-form-content').innerHTML = `
          <div class="am-success-msg">
            <div class="am-check">✅</div>
            <div class="am-contact-title">Message sent!</div>
            <p>
              ${esc(state.config ? state.config.yourName : 'The candidate')} will be
              in touch with you soon.
            </p>
          </div>
        `;
        state.contactSubmitted = true;
        setTimeout(hideContactForm, 3000);
      })
      .catch(function () {
        btn.disabled = false;
        btn.textContent = 'Send message →';
        alert('Something went wrong. Please try again.');
      });
  }

  // ── Init ─────────────────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }

})();
