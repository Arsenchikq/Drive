// Dorozhny Zachet — Main Application Logic
(function() {
  const LS_USERS = 'dz_users_v1';
  const LS_SESSION = 'dz_session_v1';
  const LS_STATE = 'dz_state_v1';

  const DEFAULT_SETTINGS = {
    lang: 'ru',
    category: 'B',
    soundMaster: 0.75,
    soundEngine: true,
    soundUi: true,
    ctrlScheme: 'wheel', // wheel | arrows | gyro
    ctrlSens: 1.0,
    ctrlCam: 'chase',    // chase | hood
    ctrlTraffic: 'med',  // low | med | high
    carModel: 'cls63_white', // cls63_white | cls63_black | g63
    strictExam: false,
    haptics: true,
    reminders: true
  };

  let state = {
    user: null, // { name, email }
    activeTab: 'home',
    authMode: 'login', // login | register
    serviceCategory: 'B',
    readChapters: [],
    examsPassed: 0,
    examsTotal: 0,
    best3dScore: 0,
    best3dKm: 0,
    mistakes: [], // [{ cat, qIdx }]
    settings: { ...DEFAULT_SETTINGS },
    exam: null, // active exam session
    signFilter: 'all'
  };

  window.APP_SETTINGS = state.settings;

  // UI Click Sound & Haptics
  let uiAudioCtx = null;
  function playUiClick() {
    if (!state.settings.soundUi) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!uiAudioCtx) uiAudioCtx = new AC();
      if (uiAudioCtx.state === 'suspended') uiAudioCtx.resume();
      const o = uiAudioCtx.createOscillator();
      const g = uiAudioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = 620;
      g.gain.value = 0.04 * state.settings.soundMaster;
      o.connect(g); g.connect(uiAudioCtx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.001, uiAudioCtx.currentTime + 0.045);
      o.stop(uiAudioCtx.currentTime + 0.045);
    } catch(e) {}
  }

  window.vibrateDevice = function(pattern) {
    if (state.settings.haptics && navigator.vibrate) {
      try { navigator.vibrate(pattern || 18); } catch(e) {}
    }
  };

  function t(key) {
    const dict = (window.I18N && window.I18N[state.settings.lang]) || window.I18N.ru;
    return dict[key] || window.I18N.ru[key] || key;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }


  // Render SVG diagram, official road sign, or road marking inside chapters & exam questions
  function renderVisualTag(tag) {
    if (!tag) return '';
    if (tag.startsWith('illus:')) {
      const key = tag.slice(6);
      const svg = window.PDD_ILLUS && window.PDD_ILLUS[key];
      return svg ? `<div class="pdd-illus-box">${svg}</div>` : '';
    }
    if (tag.startsWith('sign:')) {
      const code = tag.slice(5);
      const sign = (window.ROAD_SIGNS_RK || []).find(s => s.code === code);
      return sign ? `<div class="pdd-illus-box sign-only">${sign.svg}<div class="pdd-illus-caption">Знак ${sign.code} ПДД РК</div></div>` : '';
    }
    if (tag.startsWith('mark:')) {
      const code = tag.slice(5);
      const mk = (window.ROAD_MARKINGS_RK || []).find(m => m.code === code);
      return mk ? `<div class="pdd-illus-box"><div style="width:100%;">${mk.svg}</div><div class="pdd-illus-caption">Разметка ${mk.code} ПДД РК</div></div>` : '';
    }
    return '';
  }

  // Persistence
  function loadStorage() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_STATE) || 'null');
      if (saved) {
        state.readChapters = saved.readChapters || [];
        state.examsPassed = saved.examsPassed || 0;
        state.examsTotal = saved.examsTotal || 0;
        state.best3dScore = saved.best3dScore || 0;
        state.best3dKm = saved.best3dKm || 0;
        state.mistakes = saved.mistakes || [];
        state.settings = { ...DEFAULT_SETTINGS, ...(saved.settings || {}) };
        state.serviceCategory = state.settings.category || 'B';
      }
      const sess = JSON.parse(localStorage.getItem(LS_SESSION) || 'null');
      if (sess && sess.email) state.user = sess;
    } catch(e) {}
    window.APP_SETTINGS = state.settings;
  }

  function saveStorage() {
    window.APP_SETTINGS = state.settings;
    try {
      localStorage.setItem(LS_STATE, JSON.stringify({
        readChapters: state.readChapters,
        examsPassed: state.examsPassed,
        examsTotal: state.examsTotal,
        best3dScore: state.best3dScore,
        best3dKm: state.best3dKm,
        mistakes: state.mistakes,
        settings: state.settings
      }));
      if (state.user) localStorage.setItem(LS_SESSION, JSON.stringify(state.user));
      else localStorage.removeItem(LS_SESSION);
    } catch(e) {}
  }

  function getUsers() {
    try { return JSON.parse(localStorage.getItem(LS_USERS) || '[]'); }
    catch(e) { return []; }
  }
  function saveUsers(users) {
    try { localStorage.setItem(LS_USERS, JSON.stringify(users)); } catch(e) {}
  }

  // STRICT VALIDATION RULES (Requirement #4)
  // Name: Cyrillic Russian only, starts with uppercase Russian letter, no dots/commas/spaces/digits
  const REGEX_NAME = /^[А-ЯЁ][а-яё]{1,29}$/;
  // Email: valid format ending strictly with @gmail.com
  const REGEX_GMAIL = /^[a-zA-Z0-9._%+-]+@gmail\.com$/;
  // Password: 8-32 chars, contains lowercase, uppercase, and digit
  function checkPasswordRules(pwd) {
    return {
      len: pwd.length >= 8 && pwd.length <= 32,
      upper: /[A-ZА-ЯЁ]/.test(pwd),
      lower: /[a-zа-яё]/.test(pwd),
      digit: /[0-9]/.test(pwd)
    };
  }
  function isPasswordValid(pwd) {
    const r = checkPasswordRules(pwd);
    return r.len && r.upper && r.lower && r.digit;
  }

  // Compute Overall Readiness %
  function calcReadiness() {
    const totalChapters = Object.values(window.PDD_CHAPTERS).reduce((a, b) => a + b.length, 0);
    const chPart = Math.min(45, Math.round((state.readChapters.length / Math.max(1, totalChapters)) * 45));
    const exPart = Math.min(35, state.examsPassed * 18);
    const simPart = Math.min(20, Math.round((state.best3dScore / 500) * 20));
    return Math.min(100, chPart + exPart + simPart);
  }

  function getRankTitle(pct) {
    if (pct >= 80) return '🏆 Мастер ПДД РК';
    if (pct >= 45) return '🔥 Уверенный водитель';
    if (pct >= 15) return '🚗 Курсант автошколы';
    return '⭐ Новичок';
  }

  // Navigation
  function switchTab(tab) {
    playUiClick();
    window.vibrateDevice(14);
    if (!state.user && tab !== 'home') {
      showToast('🔒 ' + t('lockedToast'));
      window.vibrateDevice([30, 30, 30]);
      return;
    }
    if (state.activeTab === 'trainer' && tab !== 'trainer' && window.DriveSim3D.active) {
      exit3DMode();
    }
    state.activeTab = tab;
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const target = document.getElementById('screen-' + tab);
    if (target) target.classList.add('active');
    updateNavUI();
    renderActiveScreen();
  }

  function updateNavUI() {
    document.querySelectorAll('.nav-item').forEach(btn => {
      const tab = btn.dataset.tab;
      btn.classList.toggle('active', tab === state.activeTab);
      btn.classList.toggle('locked', !state.user && tab !== 'home');
    });
    document.getElementById('nav-lbl-home').textContent = t('navHome');
    document.getElementById('nav-lbl-services').textContent = t('navServices');
    document.getElementById('nav-lbl-trainer').textContent = t('navTrainer');
    document.getElementById('nav-lbl-profile').textContent = t('navProfile');
  }

  function renderActiveScreen() {
    if (state.activeTab === 'home') renderHome();
    else if (state.activeTab === 'services') renderServices();
    else if (state.activeTab === 'trainer') renderTrainerLobby();
    else if (state.activeTab === 'profile') renderProfile();
  }

  // HOME SCREEN (Guest vs Logged In)
  function renderHome() {
    const el = document.getElementById('screen-home');
    if (!state.user) {
      // Requirement #2: Top goals & progress + empty body with centered Login/Register button
      el.innerHTML = `
        <div class="ambient-glow"></div>
        <div class="top-header">
          <div class="brand-pill">
            <img src="icon.svg" alt="logo">
            <span>${t('appName')}</span>
          </div>
          <span class="rank-badge">🔒 Гость</span>
        </div>

        <div class="card card-gradient-hero">
          <div class="hero-progress-row">
            <div>
              <div style="font-size:12px;color:#FF8E53;font-weight:800;text-transform:uppercase;letter-spacing:0.6px;">🎯 ${t('guestGoalTitle')}</div>
              <div style="font-size:20px;font-weight:800;margin-top:4px;">0% ${t('readiness')}</div>
              <div style="font-size:12.5px;color:var(--text-sec);margin-top:4px;">${t('guestGoalSub')}</div>
            </div>
            <div class="ring-wrap">
              <svg viewBox="0 0 82 82">
                <defs>
                  <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#FF7A45"/>
                    <stop offset="50%" stop-color="#FF3D77"/>
                    <stop offset="100%" stop-color="#A838FF"/>
                  </linearGradient>
                </defs>
                <circle class="ring-bg" cx="41" cy="41" r="34"></circle>
                <circle class="ring-fg" cx="41" cy="41" r="34" stroke-dasharray="213.6" stroke-dashoffset="208"></circle>
              </svg>
              <div class="ring-center">0%</div>
            </div>
          </div>
          <div class="metric-strip">
            <div class="metric-tile"><div class="metric-val">0/51</div><div class="metric-lbl">${t('topicsRead')}</div></div>
            <div class="metric-tile"><div class="metric-val green">0</div><div class="metric-lbl">${t('examsPassed')}</div></div>
            <div class="metric-tile"><div class="metric-val cyan">0</div><div class="metric-lbl">${t('best3d')}</div></div>
          </div>
        </div>

        <div class="guest-center-box">
          <div class="lock-orb">🔐</div>
          <div style="font-size:21px;font-weight:800;">${t('guestLockedTitle')}</div>
          <div style="font-size:13.5px;color:var(--text-sec);line-height:1.5;max-width:300px;">${t('guestLockedDesc')}</div>
          <button class="btn-primary" id="btn-open-auth" style="margin-top:10px;max-width:290px;">
            <span>✨ ${t('btnLoginReg')}</span>
          </button>
        </div>
      `;
      document.getElementById('btn-open-auth').onclick = () => openAuthModal('login');
      return;
    }

    // Logged-In Home Screen (Requirement #6)
    const pct = calcReadiness();
    const dashOffset = 213.6 - (213.6 * pct / 100);
    const cat = state.settings.category || 'B';
    const chapters = window.PDD_CHAPTERS[cat] || window.PDD_CHAPTERS.B;
    const catReadCount = chapters.filter(c => state.readChapters.includes(c.id)).length;
    const dailyPct = Math.min(100, Math.round(((catReadCount > 0 ? 1 : 0) + (state.examsTotal > 0 ? 1 : 0) + (state.best3dScore > 120 ? 1 : 0)) / 3 * 100));

    el.innerHTML = `
      <div class="ambient-glow"></div>
      <div class="top-header">
        <div>
          <div class="page-title">${t('hello')}, ${state.user.name} 👋</div>
          <div class="page-sub">${t('appName')} • Категория ${cat}</div>
        </div>
        <span class="rank-badge">${getRankTitle(pct)}</span>
      </div>

      <div class="card card-gradient-hero">
        <div class="hero-progress-row">
          <div style="flex:1;">
            <div style="font-size:11.5px;color:#FF8E53;font-weight:800;text-transform:uppercase;letter-spacing:0.6px;">🎯 ${t('readiness')}</div>
            <div style="font-size:21px;font-weight:800;margin-top:4px;">${pct}% к сдаче прав</div>
            <div style="font-size:12px;color:var(--text-sec);margin-top:6px;">${t('dailyGoal')}: ${dailyPct}%</div>
            <div class="prog-track"><div class="prog-fill" style="width:${dailyPct}%;"></div></div>
          </div>
          <div class="ring-wrap">
            <svg viewBox="0 0 82 82">
              <defs>
                <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#FF7A45"/>
                  <stop offset="50%" stop-color="#FF3D77"/>
                  <stop offset="100%" stop-color="#A838FF"/>
                </linearGradient>
              </defs>
              <circle class="ring-bg" cx="41" cy="41" r="34"></circle>
              <circle class="ring-fg" cx="41" cy="41" r="34" stroke-dasharray="213.6" stroke-dashoffset="${dashOffset.toFixed(1)}"></circle>
            </svg>
            <div class="ring-center">${pct}%</div>
          </div>
        </div>

        <div class="metric-strip">
          <div class="metric-tile">
            <div class="metric-val">${state.readChapters.length}</div>
            <div class="metric-lbl">${t('topicsRead')}</div>
          </div>
          <div class="metric-tile">
            <div class="metric-val green">${state.examsPassed}</div>
            <div class="metric-lbl">${t('examsPassed')}</div>
          </div>
          <div class="metric-tile">
            <div class="metric-val cyan">${state.best3dScore}</div>
            <div class="metric-lbl">${t('best3d')}</div>
          </div>
        </div>
      </div>

      <div class="section-head">
        <div>
          <div class="section-title">📚 ${t('mustReadTitle')}</div>
          <div class="section-sub">${t('mustReadSub')} (${cat})</div>
        </div>
        <span style="font-size:12px;font-weight:800;color:#FF8E53;">${catReadCount}/${chapters.length}</span>
      </div>

      <div class="lesson-list">
        ${chapters.map(ch => {
          const done = state.readChapters.includes(ch.id);
          return `
            <div class="lesson-item ${done ? 'done' : ''}" data-chapter-id="${ch.id}" data-cat="${cat}">
              <div class="lesson-icon">${done ? '✅' : ch.icon}</div>
              <div class="lesson-info">
                <div class="lesson-name">${ch.title}</div>
                <div class="lesson-meta">${ch.meta}</div>
              </div>
              <span class="pill-tag ${done ? 'done' : ''}">${done ? t('doneBadge') : t('readBtn')}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;

    el.querySelectorAll('.lesson-item').forEach(item => {
      item.onclick = () => {
        playUiClick();
        openChapterReader(item.dataset.cat, item.dataset.chapterId);
      };
    });
  }

  // SERVICES SCREEN (Requirement #7: Category B, A, C, D strictly separated + PDD + 40-Q Exam)
  function renderServices() {
    const el = document.getElementById('screen-services');
    const cat = state.serviceCategory;
    const qCount = (window.QUESTIONS_DB[cat] || []).length;
    const chCount = (window.PDD_CHAPTERS[cat] || []).length;
    const catMistakes = state.mistakes.filter(m => m.cat === cat).length;

    const catLabels = { B: 'Легковые авто (B)', A: 'Мототранспорт (A)', C: 'Грузовые авто (C)', D: 'Автобусы (D)' };

    el.innerHTML = `
      <div class="ambient-glow"></div>
      <div class="page-title">${t('servicesTitle')}</div>
      <div class="page-sub">${t('servicesSub')}: <strong style="color:#FF8E53;">${catLabels[cat]}</strong></div>

      <div class="cat-tabs">
        <button class="cat-tab ${cat==='B'?'active':''}" data-cat="B"><span class="cat-ico">🚗</span><span>${t('catB')}</span></button>
        <button class="cat-tab ${cat==='A'?'active':''}" data-cat="A"><span class="cat-ico">🏍️</span><span>${t('catA')}</span></button>
        <button class="cat-tab ${cat==='C'?'active':''}" data-cat="C"><span class="cat-ico">🚛</span><span>${t('catC')}</span></button>
        <button class="cat-tab ${cat==='D'?'active':''}" data-cat="D"><span class="cat-ico">🚌</span><span>${t('catD')}</span></button>
      </div>

      <div class="services-grid">
        <div class="service-card featured" id="srv-exam">
          <div class="srv-badge-icon" style="background:var(--grad-primary);">📝</div>
          <div style="flex:1;">
            <div class="srv-title">${t('srvExam')} • ${cat}</div>
            <div class="srv-desc">${t('srvExamDesc')} • База: ${qCount} уникальных вопросов только для ${cat}</div>
          </div>
          <div style="font-size:20px;color:#FF8E53;font-weight:800;">›</div>
        </div>

        <div class="service-card" id="srv-learn">
          <div class="srv-badge-icon" style="background:rgba(168,56,255,0.2);">📖</div>
          <div>
            <div class="srv-title">${t('srvLearn')} (${cat})</div>
            <div class="srv-desc">${t('srvLearnDesc')} (${chCount} глав)</div>
          </div>
        </div>

        <div class="service-card" id="srv-signs">
          <div class="srv-badge-icon" style="background:rgba(255,142,83,0.2);">🛑</div>
          <div>
            <div class="srv-title">${t('srvSigns')}</div>
            <div class="srv-desc">${t('srvSignsDesc')}</div>
          </div>
        </div>

        <div class="service-card" id="srv-markings">
          <div class="srv-badge-icon" style="background:rgba(255,209,102,0.2);">🛣️</div>
          <div>
            <div class="srv-title">${t('srvMarkings')}</div>
            <div class="srv-desc">${t('srvMarkingsDesc')}</div>
          </div>
        </div>

        <div class="service-card" id="srv-fines">
          <div class="srv-badge-icon" style="background:rgba(255,77,109,0.2);">⚖️</div>
          <div>
            <div class="srv-title">${t('srvFines')}</div>
            <div class="srv-desc">${t('srvFinesDesc')}</div>
          </div>
        </div>

        <div class="service-card" id="srv-mistakes">
          <div class="srv-badge-icon" style="background:rgba(0,227,150,0.18);">🎯</div>
          <div>
            <div class="srv-title">${t('srvMistakes')}</div>
            <div class="srv-desc">${catMistakes > 0 ? 'Вопросов к повтору: ' + catMistakes : t('srvMistakesDesc')}</div>
          </div>
        </div>

        <div class="service-card featured" id="srv-officer" style="min-height:92px;background:var(--bg-card);border-color:var(--border-subtle);">
          <div class="srv-badge-icon" style="background:rgba(0,198,255,0.18);width:48px;height:48px;font-size:24px;">👮‍♂️</div>
          <div style="flex:1;">
            <div class="srv-title">${t('srvOfficer')}</div>
            <div class="srv-desc">${t('srvOfficerDesc')}</div>
          </div>
          <div style="font-size:20px;color:var(--text-sec);">›</div>
        </div>
      </div>
    `;

    el.querySelectorAll('.cat-tab').forEach(btn => {
      btn.onclick = () => {
        playUiClick();
        state.serviceCategory = btn.dataset.cat;
        renderServices();
      };
    });

    document.getElementById('srv-learn').onclick = () => { playUiClick(); openPddBookList(cat); };
    document.getElementById('srv-exam').onclick = () => { playUiClick(); startRandomExam(cat); };
    document.getElementById('srv-signs').onclick = () => { playUiClick(); openSignsSubpage(); };
    document.getElementById('srv-markings').onclick = () => { playUiClick(); openMarkingsSubpage(); };
    document.getElementById('srv-fines').onclick = () => { playUiClick(); openFinesSubpage(); };
    document.getElementById('srv-mistakes').onclick = () => { playUiClick(); openMistakesExam(cat); };
    document.getElementById('srv-officer').onclick = () => { playUiClick(); openOfficerSubpage(); };
  }

  // SUBPAGE OVERLAY HELPERS
  function openSubpage(title, bodyHtml) {
    document.getElementById('subpage-title').textContent = title;
    document.getElementById('subpage-body').innerHTML = bodyHtml;
    document.getElementById('subpage-overlay').classList.add('open');
  }
  function closeSubpage() {
    playUiClick();
    if (state.exam && state.exam.timerId) clearInterval(state.exam.timerId);
    state.exam = null;
    document.getElementById('subpage-overlay').classList.remove('open');
    renderActiveScreen();
  }

  // PDD BOOK LIST & CHAPTER READER
  function openPddBookList(cat) {
    const chapters = window.PDD_CHAPTERS[cat] || [];
    const html = `
      <div style="font-size:13px;color:var(--text-sec);margin-bottom:14px;">
        Полные правила дорожного движения РК для категории <strong style="color:#FF8E53;">${cat}</strong>. Нажмите на главу для подробного изучения.
      </div>
      <div class="lesson-list">
        ${chapters.map(ch => {
          const done = state.readChapters.includes(ch.id);
          return `
            <div class="lesson-item ${done ? 'done' : ''}" data-open-ch="${ch.id}">
              <div class="lesson-icon">${done ? '✅' : ch.icon}</div>
              <div class="lesson-info">
                <div class="lesson-name">${ch.title}</div>
                <div class="lesson-meta">${ch.meta}</div>
              </div>
              <span class="pill-tag ${done ? 'done' : ''}">${done ? t('doneBadge') : t('readBtn')}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
    openSubpage(`ПДД РК • Категория ${cat}`, html);
    document.querySelectorAll('[data-open-ch]').forEach(node => {
      node.onclick = () => { playUiClick(); openChapterReader(cat, node.dataset.openCh); };
    });
  }

  function openChapterReader(cat, chId) {
    const chapters = window.PDD_CHAPTERS[cat] || [];
    const ch = chapters.find(c => c.id === chId);
    if (!ch) return;
    const isRead = state.readChapters.includes(ch.id);
    const html = `
      <div class="card reader-article" style="margin-bottom:16px;">
        <div style="font-size:28px;margin-bottom:6px;">${ch.icon}</div>
        <div style="font-size:19px;font-weight:800;margin-bottom:4px;">${ch.title}</div>
        <div style="font-size:12px;color:var(--text-sec);margin-bottom:14px;">${ch.meta}</div>
        ${ch.illus ? renderVisualTag("illus:" + ch.illus) : ""}
        ${ch.html}
      </div>
      <button class="btn-primary ${isRead ? 'btn-emerald' : ''}" id="btn-mark-read">
        ${isRead ? t('alreadyRead') : t('markRead')}
      </button>
    `;
    openSubpage(ch.title, html);
    document.getElementById('btn-mark-read').onclick = () => {
      playUiClick();
      if (!state.readChapters.includes(ch.id)) {
        state.readChapters.push(ch.id);
        saveStorage();
        showToast('✅ Тема отмечена как изученная!');
        openChapterReader(cat, chId);
      }
    };
  }

  // ROAD SIGNS ENCYCLOPEDIA
  function openSignsSubpage() {
    const groups = [
      { id: 'all', name: 'Все' },
      { id: 'warn', name: '1. Предупр.' },
      { id: 'prio', name: '2. Приоритет' },
      { id: 'ban', name: '3. Запрещ.' },
      { id: 'mand', name: '4. Предпис.' },
      { id: 'info', name: '5. Информ.' },
      { id: 'serv', name: '6. Сервис' },
      { id: 'tab', name: '7. Таблички' },
      { id: 'id', name: '8. Опознав.' }
    ];
    const renderList = () => {
      const allId = (window.ID_SIGNS_RK || []).map(x => ({ ...x, group: 'id' }));
      const combined = [...window.ROAD_SIGNS_RK, ...allId];
      const filtered = state.signFilter === 'all'
        ? combined
        : combined.filter(s => s.group === state.signFilter);
      const html = `
        <div class="filter-row">
          ${groups.map(g => `<button class="filter-chip ${state.signFilter===g.id?'active':''}" data-sg="${g.id}">${g.name}</button>`).join('')}
        </div>
        <div class="signs-grid">
          ${filtered.map(s => `
            <div class="sign-card">
              <div class="sign-svg-box">${s.svg}</div>
              <span class="sign-code">${s.code}</span>
              <div class="sign-name">${s.name}</div>
              <div class="sign-desc">${s.desc}</div>
            </div>
          `).join('')}
        </div>
      `;
      openSubpage(t('srvSigns'), html);
      document.querySelectorAll('[data-sg]').forEach(btn => {
        btn.onclick = () => { playUiClick(); state.signFilter = btn.dataset.sg; renderList(); };
      });
    };
    renderList();
  }


  function openMarkingsSubpage() {
    const horiz = (window.ROAD_MARKINGS_RK || []).filter(m => m.kind !== 'vert');
    const vert = (window.ROAD_MARKINGS_RK || []).filter(m => m.kind === 'vert');
    const renderCard = m => `
      <div class="marking-card">
        <div class="marking-svg-wrap">${m.svg}</div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px;">
          <span class="sign-code">${m.code}</span>
          <span style="font-size:14.5px;font-weight:800;">${m.name}</span>
        </div>
        <div style="font-size:12.5px;color:var(--text-sec);line-height:1.45;">${m.desc}</div>
      </div>
    `;
    const html = `
      <div class="section-title" style="margin:4px 0 10px;">Горизонтальная разметка (${horiz.length})</div>
      ${horiz.map(renderCard).join('')}
      <div class="section-title" style="margin:18px 0 10px;">Вертикальная разметка (${vert.length})</div>
      ${vert.map(renderCard).join('')}
    `;
    openSubpage(t('srvMarkings'), html);
  }

  // FINES & OFFICER SUBPAGES
  function openFinesSubpage() {
    const html = window.FINES_RK.map(f => `
      <div class="card" style="margin-bottom:10px;padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
          <span style="font-size:11px;font-weight:800;color:#FF8E53;">${f.art} КоАП РК</span>
          <span style="font-size:12px;font-weight:800;padding:4px 9px;border-radius:99px;background:rgba(255,77,109,0.18);color:#FF6B85;">${f.fine}</span>
        </div>
        <div style="font-size:14.5px;font-weight:700;margin-bottom:4px;">${f.title}</div>
        <div style="font-size:12px;color:var(--text-sec);">${f.note}</div>
      </div>
    `).join('');
    openSubpage(t('srvFines'), html);
  }

  function openOfficerSubpage() {
    const html = window.OFFICER_SIGNALS.map(o => `
      <div class="card" style="margin-bottom:12px;">
        <div style="font-size:34px;margin-bottom:6px;">${o.icon}</div>
        <div style="font-size:16px;font-weight:800;margin-bottom:6px;color:#FF8E53;">${o.title}</div>
        ${o.illus ? renderVisualTag("illus:" + o.illus) : ""}
        <div style="font-size:13.5px;line-height:1.55;color:#DCE0F2;">${o.rule}</div>
      </div>
    `).join('');
    openSubpage(t('srvOfficer'), html);
  }

  // 40-QUESTION RANDOMIZED EXAM ENGINE (Pass >= 37/40, Strictly Category Isolated)
  function shuffleArr(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startRandomExam(cat, customIndices) {
    const bank = window.QUESTIONS_DB[cat] || [];
    let indices = customIndices ? customIndices.slice() : shuffleArr(bank.map((_, i) => i)).slice(0, 40);
    const items = indices.map(origIdx => {
      const raw = bank[origIdx];
      const optObjs = raw[1].map((txt, oi) => ({ txt, isCorrect: oi === raw[2] }));
      const shuffledOpts = shuffleArr(optObjs);
      return {
        origIdx,
        q: raw[0],
        opts: shuffledOpts,
        exp: raw[3],
        vis: raw[4] || null,
        chosen: null
      };
    });

    state.exam = {
      cat,
      isMistakes: !!customIndices,
      items,
      current: 0,
      secondsLeft: 40 * 60,
      finished: false,
      timerId: null
    };

    state.exam.timerId = setInterval(() => {
      if (!state.exam || state.exam.finished) return;
      state.exam.secondsLeft -= 1;
      const tEl = document.getElementById('exam-timer-txt');
      if (tEl) tEl.textContent = formatTime(state.exam.secondsLeft);
      if (state.exam.secondsLeft <= 0) finishExam();
    }, 1000);

    renderExamView();
  }

  function openMistakesExam(cat) {
    const list = state.mistakes.filter(m => m.cat === cat).map(m => m.qIdx);
    if (!list.length) {
      showToast('✨ ' + t('noMistakes'));
      return;
    }
    startRandomExam(cat, list);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }

  function renderExamView() {
    const ex = state.exam;
    if (!ex) return;
    if (ex.finished) {
      renderExamResult();
      return;
    }
    const item = ex.items[ex.current];
    const strict = state.settings.strictExam;
    const total = ex.items.length;
    const answeredCount = ex.items.filter(x => x.chosen !== null).length;

    const pillsHtml = ex.items.map((it, idx) => {
      let cls = 'q-pill';
      if (idx === ex.current) cls += ' current';
      else if (it.chosen !== null) {
        if (strict) cls += ' answered';
        else cls += it.opts[it.chosen].isCorrect ? ' correct' : ' wrong';
      }
      return `<div class="${cls}" data-qidx="${idx}">${idx + 1}</div>`;
    }).join('');

    const letters = ['A', 'B', 'C', 'D'];
    const optsHtml = item.opts.map((opt, oi) => {
      let cls = 'exam-opt';
      if (item.chosen !== null) {
        if (strict) {
          if (item.chosen === oi) cls += ' selected';
        } else {
          if (opt.isCorrect) cls += ' correct';
          else if (item.chosen === oi) cls += ' wrong';
        }
      }
      return `
        <button class="${cls}" data-opt="${oi}" ${item.chosen !== null && !strict ? 'disabled' : ''}>
          <span class="opt-letter">${letters[oi]}</span>
          <span>${opt.txt}</span>
        </button>
      `;
    }).join('');

    const expHtml = (!strict && item.chosen !== null) ? `
      <div class="rule-callout" style="margin-top:10px;">
        <strong>Пояснение ПДД РК:</strong> ${item.exp}
      </div>
    ` : '';

    const html = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:12.5px;color:var(--text-sec);font-weight:700;">
        <span>Вопрос ${ex.current + 1} из ${total} • Кат. ${ex.cat}</span>
        <span style="color:#FF8E53;">⏱ <span id="exam-timer-txt">${formatTime(ex.secondsLeft)}</span></span>
      </div>
      <div class="exam-pills">${pillsHtml}</div>
      <div class="exam-q-card">
        ${item.vis ? renderVisualTag(item.vis) : ''}
        <div class="exam-q-text">${item.q}</div>
      </div>
      <div>${optsHtml}</div>
      ${expHtml}
      <div style="display:flex;gap:10px;margin-top:16px;">
        ${ex.current < total - 1
          ? `<button class="btn-primary" id="btn-next-q">${t('nextQ')} →</button>`
          : `<button class="btn-primary btn-emerald" id="btn-fin-exam">${t('finishExam')} (${answeredCount}/${total})</button>`
        }
      </div>
      ${answeredCount === total && ex.current < total - 1
        ? `<button class="btn-secondary" id="btn-fin-early" style="margin-top:10px;">${t('finishExam')}</button>`
        : ''
      }
    `;

    openSubpage(ex.isMistakes ? `Ошибки • ${ex.cat}` : `Экзамен ПДД РК • ${ex.cat}`, html);

    document.querySelectorAll('[data-qidx]').forEach(p => {
      p.onclick = () => { playUiClick(); ex.current = parseInt(p.dataset.qidx, 10); renderExamView(); };
    });

    document.querySelectorAll('[data-opt]').forEach(btn => {
      btn.onclick = () => {
        playUiClick();
        const oi = parseInt(btn.dataset.opt, 10);
        item.chosen = oi;
        if (!item.opts[oi].isCorrect) {
          window.vibrateDevice([40, 25, 40]);
          if (!state.mistakes.some(m => m.cat === ex.cat && m.qIdx === item.origIdx)) {
            state.mistakes.push({ cat: ex.cat, qIdx: item.origIdx });
          }
        } else {
          // Remove from mistakes if answered right
          state.mistakes = state.mistakes.filter(m => !(m.cat === ex.cat && m.qIdx === item.origIdx));
        }
        saveStorage();
        renderExamView();
      };
    });

    const btnNext = document.getElementById('btn-next-q');
    if (btnNext) btnNext.onclick = () => { playUiClick(); ex.current += 1; renderExamView(); };
    const btnFin = document.getElementById('btn-fin-exam');
    if (btnFin) btnFin.onclick = () => { playUiClick(); finishExam(); };
    const btnEarly = document.getElementById('btn-fin-early');
    if (btnEarly) btnEarly.onclick = () => { playUiClick(); finishExam(); };
  }

  function finishExam() {
    const ex = state.exam;
    if (!ex) return;
    if (ex.timerId) clearInterval(ex.timerId);
    ex.finished = true;
    const correct = ex.items.filter(it => it.chosen !== null && it.opts[it.chosen].isCorrect).length;
    const total = ex.items.length;
    const passed = ex.isMistakes ? (correct === total) : (correct >= 37);

    if (!ex.isMistakes) {
      state.examsTotal += 1;
      if (passed) state.examsPassed += 1;
      saveStorage();
    }
    renderExamResult(correct, total, passed);
  }

  function renderExamResult(correct, total, passed) {
    const ex = state.exam;
    if (typeof correct === 'undefined') {
      correct = ex.items.filter(it => it.chosen !== null && it.opts[it.chosen].isCorrect).length;
      total = ex.items.length;
      passed = ex.isMistakes ? (correct === total) : (correct >= 37);
    }
    const wrongItems = ex.items.filter(it => it.chosen === null || !it.opts[it.chosen].isCorrect);

    const html = `
      <div class="card card-gradient-hero" style="text-align:center;padding:24px 18px;margin-bottom:16px;">
        <div style="font-size:48px;margin-bottom:8px;">${passed ? '🏆' : '❌'}</div>
        <div style="font-size:21px;font-weight:900;color:${passed ? '#00E396' : '#FF5B6B'};">
          ${passed ? t('examPassedTitle') : t('examFailedTitle')}
        </div>
        <div style="font-size:36px;font-weight:900;margin:10px 0;">${correct} / ${total}</div>
        <div style="font-size:13px;color:var(--text-sec);">${t('examNeed37')}</div>
      </div>

      <button class="btn-primary" id="btn-retry-exam" style="margin-bottom:12px;">🔄 ${t('retryExam')}</button>

      ${wrongItems.length ? `
        <div class="section-title" style="margin:14px 0 10px;">Разбор ошибок (${wrongItems.length})</div>
        ${wrongItems.map(w => `
          <div class="card" style="margin-bottom:10px;padding:14px;">
            <div style="font-size:14px;font-weight:700;margin-bottom:6px;">${w.q}</div>
            <div style="font-size:12.5px;color:#00E396;font-weight:700;margin-bottom:4px;">✓ Верно: ${w.opts.find(o=>o.isCorrect).txt}</div>
            <div style="font-size:12px;color:var(--text-sec);">${w.exp}</div>
          </div>
        `).join('')}
      ` : '<div class="card" style="text-align:center;color:#00E396;font-weight:700;">🌟 Идеально! Ни одной ошибки!</div>'}
    `;

    openSubpage(`Результат • Кат. ${ex.cat}`, html);
    document.getElementById('btn-retry-exam').onclick = () => {
      playUiClick();
      startRandomExam(ex.cat);
    };
  }

  // 3D TRAINER TAB (Requirement #8)
  function renderTrainerLobby() {
    const lobby = document.getElementById('trainer-lobby');
    const gameWrap = document.getElementById('game3d-wrapper');
    if (window.DriveSim3D.active) {
      lobby.style.display = 'none';
      gameWrap.style.display = 'block';
      return;
    }
    lobby.style.display = 'block';
    gameWrap.style.display = 'none';

    lobby.innerHTML = `
      <div class="ambient-glow"></div>
      <div class="page-title">${t('trainerTitle')}</div>
      <div class="page-sub">${t('trainerSub')}</div>

      <div class="card card-gradient-hero" style="margin-top:16px;padding:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <span class="rank-badge" style="background:rgba(255,142,83,0.18);color:#FF8E53;border-color:rgba(255,142,83,0.4);">HD 3D Закат • Тени</span>
          <span style="font-size:12px;color:var(--text-sec);font-weight:700;">Рекорд: ${state.best3dScore} очк.</span>
        </div>
        <div style="font-size:18px;font-weight:800;margin-bottom:6px;">Выберите автомобиль</div>
        <div style="font-size:12px;color:var(--text-sec);margin-bottom:12px;">Цельные 3D-кузова с лаком, пышные зелёные деревья с листьями, фонари, закат Астаны и Bloom-эффекты</div>
        <div class="car-picker-grid">
          <button type="button" class="car-pick-card ${(!state.settings.carModel || state.settings.carModel === 'cls63_white' || state.settings.carModel === 'cls63') ? 'active' : ''}" data-pick-car="cls63_white">
            <div style="font-size:19px;margin-bottom:4px;">🤍</div>
            <div style="font-size:12px;font-weight:800;">CLS 63 Белый</div>
            <div style="font-size:10px;color:var(--text-sec);">E999BM 01</div>
          </button>
          <button type="button" class="car-pick-card ${state.settings.carModel === 'cls63_black' ? 'active' : ''}" data-pick-car="cls63_black">
            <div style="font-size:19px;margin-bottom:4px;">🖤</div>
            <div style="font-size:12px;font-weight:800;">CLS 63 Чёрный</div>
            <div style="font-size:10px;color:var(--text-sec);">E999BM 01</div>
          </button>
          <button type="button" class="car-pick-card ${state.settings.carModel === 'g63' ? 'active' : ''}" data-pick-car="g63">
            <div style="font-size:19px;margin-bottom:4px;">🚙</div>
            <div style="font-size:12px;font-weight:800;">G 63 AMG</div>
            <div style="font-size:10px;color:var(--text-sec);">777AMG 01</div>
          </button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:18px;font-size:12px;font-weight:600;">
          <div style="background:rgba(255,255,255,0.05);padding:9px;border-radius:12px;">🚦 Светофоры и стоп-линии</div>
          <div style="background:rgba(255,255,255,0.05);padding:9px;border-radius:12px;">🛑 Знаки 40/60/80 и STOP</div>
          <div style="background:rgba(255,255,255,0.05);padding:9px;border-radius:12px;">🚧 Сужение и ремонт дороги</div>
          <div style="background:rgba(255,255,255,0.05);padding:9px;border-radius:12px;">🛞 Колесо на трассе и боты</div>
        </div>
        <button class="btn-primary" id="btn-launch-3d">🏎️ ${t('btnStart3d')}</button>
      </div>

      <div class="card" style="margin-top:14px;">
        <div style="font-size:14px;font-weight:800;margin-bottom:6px;">🎮 Управление</div>
        <div style="font-size:12.5px;color:var(--text-sec);line-height:1.5;">
          <strong>На телефоне:</strong> Руль слева (или кнопки/гироскоп из Профиля), педали Тормоз и Газ справа.<br>
          <strong>На ПК:</strong> Клавиши <code>W A S D</code> или стрелки, <code>Пробел</code> — тормоз, <code>C</code> — смена камеры, <code>H</code> — сигнал.
        </div>
      </div>
    `;

    lobby.querySelectorAll('[data-pick-car]').forEach(btn => {
      btn.onclick = () => {
        playUiClick();
        state.settings.carModel = btn.dataset.pickCar;
        saveStorage();
        renderTrainerLobby();
      };
    });
    document.getElementById('btn-launch-3d').onclick = () => {
      playUiClick();
      enter3DMode();
    };
  }

  function enter3DMode() {
    document.getElementById('trainer-lobby').style.display = 'none';
    document.getElementById('game3d-wrapper').style.display = 'block';
    document.getElementById('screen-trainer').classList.add('fullscreen-3d');
    document.getElementById('bottom-nav-wrap').classList.add('hidden');
    const sc = document.getElementById('screens-container'); if (sc) sc.classList.add('no-mask');
    window.DriveSim3D.start(state.settings.carModel === 'cls63' ? 'cls63_white' : (state.settings.carModel || 'cls63_white'));
  }

  function exit3DMode() {
    window.DriveSim3D.stop();
    document.getElementById('game3d-wrapper').style.display = 'none';
    document.getElementById('trainer-lobby').style.display = 'block';
    document.getElementById('screen-trainer').classList.remove('fullscreen-3d');
    document.getElementById('bottom-nav-wrap').classList.remove('hidden');
    const sc = document.getElementById('screens-container'); if (sc) sc.classList.remove('no-mask');
    renderTrainerLobby();
  }

  // PROFILE SCREEN (Requirement #9)
  function renderProfile() {
    const el = document.getElementById('screen-profile');
    const s = state.settings;
    const initials = (state.user.name || 'А').slice(0, 2).toUpperCase();
    const pct = calcReadiness();

    const achs = [
      { icon: '📖', name: 'Первый урок', ok: state.readChapters.length >= 1 },
      { icon: '🎓', name: 'Сдан зачёт 37+', ok: state.examsPassed >= 1 },
      { icon: '🏎️', name: 'Гонщик ПДД 300+', ok: state.best3dScore >= 300 },
      { icon: '👑', name: 'Профи РК 80%', ok: pct >= 80 }
    ];

    el.innerHTML = `
      <div class="ambient-glow"></div>
      <div class="page-title">${t('profileTitle')}</div>

      <div class="card card-gradient-hero" style="margin:14px 0 18px;display:flex;align-items:center;gap:14px;">
        <div style="width:58px;height:58px;border-radius:20px;background:var(--grad-primary);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:900;flex-shrink:0;">
          ${initials}
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:18px;font-weight:800;">${state.user.name}</div>
          <div style="font-size:12.5px;color:var(--text-sec);overflow:hidden;text-overflow:ellipsis;">${state.user.email}</div>
          <div style="font-size:11.5px;color:#00E396;font-weight:700;margin-top:3px;">${getRankTitle(pct)}</div>
        </div>
      </div>

      <div class="section-title" style="margin-bottom:8px;">🌐 ${t('secLang')}</div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-title">Язык / Тіл / Language</div>
          <div class="seg-control">
            <button class="seg-btn ${s.lang==='ru'?'active':''}" data-set-lang="ru">Рус</button>
            <button class="seg-btn ${s.lang==='kz'?'active':''}" data-set-lang="kz">Қаз</button>
            <button class="seg-btn ${s.lang==='en'?'active':''}" data-set-lang="en">Eng</button>
          </div>
        </div>
      </div>

      <div class="section-title" style="margin-bottom:8px;">🔊 ${t('secSound')}</div>
      <div class="settings-group">
        <div class="setting-row">
          <div><div class="setting-title">${t('soundMaster')}</div><div class="setting-sub">${Math.round(s.soundMaster*100)}%</div></div>
          <input type="range" min="0" max="1" step="0.05" value="${s.soundMaster}" id="rng-vol">
        </div>
        <div class="setting-row">
          <div class="setting-title">${t('soundEngine')}</div>
          <label class="ios-switch"><input type="checkbox" id="chk-eng" ${s.soundEngine?'checked':''}><span class="ios-slider"></span></label>
        </div>
        <div class="setting-row">
          <div class="setting-title">${t('soundUi')}</div>
          <label class="ios-switch"><input type="checkbox" id="chk-ui" ${s.soundUi?'checked':''}><span class="ios-slider"></span></label>
        </div>
      </div>

      <div class="section-title" style="margin-bottom:8px;">🎮 ${t('secControl')}</div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-title">${t('ctrlScheme')}</div>
          <div class="seg-control">
            <button class="seg-btn ${s.ctrlScheme==='wheel'?'active':''}" data-set-ctrl="wheel">${t('ctrlWheel')}</button>
            <button class="seg-btn ${s.ctrlScheme==='arrows'?'active':''}" data-set-ctrl="arrows">${t('ctrlArrows')}</button>
            <button class="seg-btn ${s.ctrlScheme==='gyro'?'active':''}" data-set-ctrl="gyro">${t('ctrlGyro')}</button>
          </div>
        </div>
        <div class="setting-row">
          <div><div class="setting-title">${t('ctrlSens')}</div><div class="setting-sub">${s.ctrlSens.toFixed(1)}x</div></div>
          <input type="range" min="0.5" max="1.6" step="0.1" value="${s.ctrlSens}" id="rng-sens">
        </div>
        <div class="setting-row">
          <div class="setting-title">${t('ctrlCam')}</div>
          <div class="seg-control">
            <button class="seg-btn ${s.ctrlCam==='chase'?'active':''}" data-set-cam="chase">${t('camChase')}</button>
            <button class="seg-btn ${s.ctrlCam==='hood'?'active':''}" data-set-cam="hood">${t('camHood')}</button>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-title">${t('ctrlTraffic')}</div>
          <div class="seg-control">
            <button class="seg-btn ${s.ctrlTraffic==='low'?'active':''}" data-set-tr="low">${t('trLow')}</button>
            <button class="seg-btn ${s.ctrlTraffic==='med'?'active':''}" data-set-tr="med">${t('trMed')}</button>
            <button class="seg-btn ${s.ctrlTraffic==='high'?'active':''}" data-set-tr="high">${t('trHigh')}</button>
          </div>
        </div>
      </div>

      <div class="section-title" style="margin-bottom:8px;">⚙️ ${t('secApp')}</div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-title">${t('mainCat')}</div>
          <div class="seg-control">
            ${['B','A','C','D'].map(c => `<button class="seg-btn ${s.category===c?'active':''}" data-set-mcat="${c}">${c}</button>`).join('')}
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-title" style="font-size:13px;">${t('strictExam')}</div>
          <label class="ios-switch"><input type="checkbox" id="chk-strict" ${s.strictExam?'checked':''}><span class="ios-slider"></span></label>
        </div>
        <div class="setting-row">
          <div class="setting-title">${t('haptics')}</div>
          <label class="ios-switch"><input type="checkbox" id="chk-hap" ${s.haptics?'checked':''}><span class="ios-slider"></span></label>
        </div>
        <div class="setting-row">
          <div class="setting-title">${t('reminders')}</div>
          <label class="ios-switch"><input type="checkbox" id="chk-rem" ${s.reminders?'checked':''}><span class="ios-slider"></span></label>
        </div>
      </div>

      <div class="section-title" style="margin-bottom:8px;">🏅 ${t('achievements')}</div>
      <div class="ach-grid" style="margin-bottom:18px;">
        ${achs.map(a => `
          <div class="ach-chip ${a.ok?'unlocked':''}">
            <span style="font-size:20px;">${a.icon}</span>
            <span style="font-size:12px;font-weight:700;">${a.name}</span>
          </div>
        `).join('')}
      </div>

      <div style="display:flex;flex-direction:column;gap:10px;">
        <button class="btn-secondary" id="btn-reset-prog">🔄 ${t('btnReset')}</button>
        <button class="btn-secondary btn-danger" id="btn-logout">🚪 ${t('btnLogout')}</button>
      </div>
    `;

    // Bind Settings
    el.querySelectorAll('[data-set-lang]').forEach(b => b.onclick = () => {
      state.settings.lang = b.dataset.setLang; saveStorage(); updateNavUI(); renderProfile(); playUiClick();
    });
    el.querySelectorAll('[data-set-ctrl]').forEach(b => b.onclick = () => {
      state.settings.ctrlScheme = b.dataset.setCtrl; saveStorage(); renderProfile(); playUiClick();
    });
    el.querySelectorAll('[data-set-cam]').forEach(b => b.onclick = () => {
      state.settings.ctrlCam = b.dataset.setCam; saveStorage(); renderProfile(); playUiClick();
    });
    el.querySelectorAll('[data-set-tr]').forEach(b => b.onclick = () => {
      state.settings.ctrlTraffic = b.dataset.setTr; saveStorage(); renderProfile(); playUiClick();
    });
    el.querySelectorAll('[data-set-mcat]').forEach(b => b.onclick = () => {
      state.settings.category = b.dataset.setMcat; state.serviceCategory = b.dataset.setMcat; saveStorage(); renderProfile(); playUiClick();
    });

    document.getElementById('rng-vol').oninput = e => { state.settings.soundMaster = parseFloat(e.target.value); saveStorage(); };
    document.getElementById('rng-sens').oninput = e => { state.settings.ctrlSens = parseFloat(e.target.value); saveStorage(); };
    document.getElementById('chk-eng').onchange = e => { state.settings.soundEngine = e.target.checked; saveStorage(); };
    document.getElementById('chk-ui').onchange = e => { state.settings.soundUi = e.target.checked; saveStorage(); };
    document.getElementById('chk-strict').onchange = e => { state.settings.strictExam = e.target.checked; saveStorage(); };
    document.getElementById('chk-hap').onchange = e => { state.settings.haptics = e.target.checked; saveStorage(); };
    document.getElementById('chk-rem').onchange = e => { state.settings.reminders = e.target.checked; saveStorage(); showToast(e.target.checked ? '🔔 Напоминания включены' : '🔕 Напоминания выключены'); };

    document.getElementById('btn-reset-prog').onclick = () => {
      if (confirm('Сбросить весь прогресс обучения, экзаменов и 3D-рекордов?')) {
        state.readChapters = []; state.examsPassed = 0; state.examsTotal = 0;
        state.best3dScore = 0; state.best3dKm = 0; state.mistakes = [];
        saveStorage(); renderProfile(); showToast('Прогресс сброшен');
      }
    };
    document.getElementById('btn-logout').onclick = () => {
      state.user = null;
      saveStorage();
      switchTab('home');
      showToast('Вы вышли из аккаунта');
    };
  }

  // AUTH MODAL (Requirements #3 & #4)
  function openAuthModal(mode) {
    playUiClick();
    state.authMode = mode || 'login';
    renderAuthModal();
    document.getElementById('auth-modal').classList.add('open');
  }
  function closeAuthModal() {
    playUiClick();
    document.getElementById('auth-modal').classList.remove('open');
  }

  function renderAuthModal() {
    const isReg = state.authMode === 'register';
    const box = document.getElementById('auth-modal-body');

    box.innerHTML = `
      <div style="text-align:center;margin-bottom:22px;">
        <img src="icon.svg" style="width:68px;height:68px;border-radius:18px;box-shadow:var(--shadow-glow);margin-bottom:10px;">
        <div class="page-title">${isReg ? t('regTitle') : t('loginTitle')}</div>
        <div class="page-sub">${isReg ? t('regSub') : t('loginSub')}</div>
      </div>

      <form id="auth-form" novalidate>
        ${isReg ? `
          <div class="form-group">
            <label class="form-label">${t('labelName')}</label>
            <input type="text" class="form-input" id="inp-name" placeholder="${t('placeholderName')}" autocomplete="given-name">
            <div class="form-error" id="err-name"></div>
          </div>
        ` : ''}

        <div class="form-group">
          <label class="form-label">${t('labelEmail')}</label>
          <input type="email" class="form-input" id="inp-email" placeholder="${t('placeholderEmail')}" autocomplete="email">
          <div class="form-error" id="err-email"></div>
        </div>

        <div class="form-group">
          <label class="form-label">${t('labelPass')}</label>
          <input type="password" class="form-input" id="inp-pass" placeholder="${t('placeholderPass')}" maxlength="32">
          <div class="form-error" id="err-pass"></div>
          ${isReg ? `
            <div class="pass-checklist">
              <div class="pass-check-item" id="pc-len">○ ${t('passRuleLen')}</div>
              <div class="pass-check-item" id="pc-upper">○ ${t('passRuleUpper')}</div>
              <div class="pass-check-item" id="pc-lower">○ ${t('passRuleLower')}</div>
              <div class="pass-check-item" id="pc-digit">○ ${t('passRuleDigit')}</div>
            </div>
          ` : ''}
        </div>

        <div class="form-error" id="err-global" style="text-align:center;margin-bottom:10px;"></div>

        <button type="submit" class="btn-primary">${isReg ? t('btnRegister') : t('btnLogin')}</button>
      </form>

      <div class="auth-switch">
        ${isReg ? t('hasAccount') : t('noAccount')}
        <button type="button" id="btn-toggle-auth-mode">${isReg ? t('goLogin') : t('goRegister')}</button>
      </div>
    `;

    document.getElementById('btn-toggle-auth-mode').onclick = () => {
      playUiClick();
      state.authMode = isReg ? 'login' : 'register';
      renderAuthModal();
    };

    const inpName = document.getElementById('inp-name');
    const inpEmail = document.getElementById('inp-email');
    const inpPass = document.getElementById('inp-pass');

    // Live feedback for Registration
    if (isReg && inpName) {
      inpName.addEventListener('input', () => {
        const v = inpName.value;
        const ok = REGEX_NAME.test(v);
        inpName.classList.toggle('valid', ok);
        inpName.classList.toggle('invalid', v.length > 0 && !ok);
        document.getElementById('err-name').textContent = (v.length > 0 && !ok) ? t('errNameRule') : '';
      });
    }
    inpEmail.addEventListener('input', () => {
      const v = inpEmail.value.trim();
      const ok = REGEX_GMAIL.test(v);
      inpEmail.classList.toggle('valid', ok);
      inpEmail.classList.toggle('invalid', v.length > 0 && !ok);
      document.getElementById('err-email').textContent = (v.length > 0 && !ok) ? t('errEmailRule') : '';
    });
    inpPass.addEventListener('input', () => {
      const v = inpPass.value;
      const r = checkPasswordRules(v);
      const ok = r.len && r.upper && r.lower && r.digit;
      inpPass.classList.toggle('valid', ok);
      inpPass.classList.toggle('invalid', v.length > 0 && !ok);
      if (isReg) {
        const upd = (id, pass, lbl) => {
          const el = document.getElementById(id);
          if (!el) return;
          el.classList.toggle('ok', pass);
          el.textContent = (pass ? '✓ ' : '○ ') + lbl;
        };
        upd('pc-len', r.len, t('passRuleLen'));
        upd('pc-upper', r.upper, t('passRuleUpper'));
        upd('pc-lower', r.lower, t('passRuleLower'));
        upd('pc-digit', r.digit, t('passRuleDigit'));
      }
      document.getElementById('err-pass').textContent = (v.length > 0 && !ok) ? t('errPassRule') : '';
    });

    document.getElementById('auth-form').onsubmit = e => {
      e.preventDefault();
      playUiClick();
      const email = inpEmail.value.trim().toLowerCase();
      const pass = inpPass.value;
      const errGlobal = document.getElementById('err-global');
      errGlobal.textContent = '';

      let hasErr = false;
      if (isReg) {
        const name = inpName.value;
        if (!name) {
          document.getElementById('err-name').textContent = t('errNameEmpty');
          hasErr = true;
        } else if (!REGEX_NAME.test(name)) {
          document.getElementById('err-name').textContent = t('errNameRule');
          hasErr = true;
        }
      }
      if (!REGEX_GMAIL.test(email)) {
        document.getElementById('err-email').textContent = t('errEmailRule');
        hasErr = true;
      }
      if (!isPasswordValid(pass)) {
        document.getElementById('err-pass').textContent = t('errPassRule');
        hasErr = true;
      }
      if (hasErr) {
        window.vibrateDevice([40, 30, 40]);
        return;
      }

      const users = getUsers();
      if (isReg) {
        if (users.some(u => u.email === email)) {
          errGlobal.textContent = t('errEmailExists');
          return;
        }
        const newUser = { name: inpName.value, email, pass };
        users.push(newUser);
        saveUsers(users);
        state.user = { name: newUser.name, email: newUser.email };
        saveStorage();
        closeAuthModal();
        updateNavUI();
        renderHome();
        showToast('🎉 Аккаунт создан! Добро пожаловать, ' + newUser.name);
      } else {
        const found = users.find(u => u.email === email);
        if (!found) {
          errGlobal.textContent = t('errNotFound');
          return;
        }
        if (found.pass !== pass) {
          errGlobal.textContent = t('errWrongPass');
          return;
        }
        state.user = { name: found.name, email: found.email };
        saveStorage();
        closeAuthModal();
        updateNavUI();
        renderHome();
        showToast('👋 С возвращением, ' + found.name + '!');
      }
    };
  }

  // BOOTSTRAP APP
  function initApp() {
    loadStorage();


    // Initialize 3D Simulator
    window.DriveSim3D.init(document.getElementById('game3d-canvas'), (score, km) => {
      if (score > state.best3dScore) state.best3dScore = score;
      if (km > state.best3dKm) state.best3dKm = km;
      saveStorage();
    });

    // Bottom Navigation Listeners
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });

    // Overlay close buttons
    document.getElementById('btn-close-auth').onclick = closeAuthModal;
    document.getElementById('btn-close-subpage').onclick = closeSubpage;

    // 3D HUD Buttons
    document.getElementById('btn-3d-exit').onclick = () => { playUiClick(); exit3DMode(); };
    document.getElementById('btn-3d-pause').onclick = () => { playUiClick(); window.DriveSim3D.togglePause(); };
    document.getElementById('btn-3d-cam').onclick = () => { playUiClick(); window.DriveSim3D.toggleCamera(); };
    document.getElementById('btn-3d-horn').onclick = () => { window.DriveSim3D.honk(); };

    updateNavUI();
    renderHome();

    // Requirement #1: 3-second white Splash Screen with logo and name
    setTimeout(() => {
      const splash = document.getElementById('splash-screen');
      if (splash) splash.classList.add('hide');
    }, 3000);
  }

  window.addEventListener('DOMContentLoaded', initApp);
})();
