/* =====================================================================
 * 중계초등학교 · 우리 반 디벗 활용 약속 — 동작 스크립트 (app.js)
 * - 순수 HTML/CSS/JS, 빌드 불필요, 서버·AI API·외부 저장소 일체 미사용
 * - 이름·서명·진행 상황은 브라우저 메모리에만 유지되며 어디에도 저장·전송되지 않습니다.
 * ===================================================================== */
(function () {
  "use strict";

  var DATA = window.APP_DATA;
  if (!DATA || !Array.isArray(DATA.values)) {
    return;
  }

  var STEP_META = [
    { key: "comic", label: "만화" },
    { key: "description", label: "설명" },
    { key: "mission", label: "미션" },
    { key: "promises", label: "약속" }
  ];

  // 메모리에만 보관하는 앱 상태 (저장/전송 없음)
  var state = {
    currentScreen: "start",
    earnedIds: {},          // { [valueId]: true }
    checkedPromises: {},    // { [valueId]: [bool, bool, bool] }
    activeValueId: null,
    activeStepKey: "description",
    missionSolved: {},      // { [valueId]: true }
    missionOrderProgress: {}, // { [valueId]: number } (완료된 순서 개수)
    missionProgressMap: {},   // { [valueId]: object } (나머지 4종 미션 진행 상태)
    missionFeedback: "",
    missionSelectedIdx: null,
    missionShakeIdx: null,
    missionShakeTimer: null,
    playerPos: { x: DATA.values[0].mapPos.x + 8, y: DATA.values[0].mapPos.y + 4 },
    isMoving: false,
    hasSignature: false,
    confettiTimer: null,
    lastHudEarnedCount: 0,
    progressTimer: null,
    comicPanelIdx: 0,
    comicTimer: null,
    comicProgressTimer: null,
    comicTypeTimer: null,
    comicAudio: null,
    missionIntroTimers: [],
    missionIntroActiveKey: "",
    soundEnabled: true,
    fontScale: "normal",
    boardMode: false,
    comicGalleryMode: false,
    missionGalleryMode: false,
    certPreviewMode: false,
    certCelebratedOnce: false,
    certConfettiTimer: null,
    missionWrongCounts: {},
    revealedIds: {},
    avatar: {
      hat: "none",
      shirt: "#2BCBFF"
    },
    previewAvatar: {
      hat: "crown",
      shirt: "#2BCBFF"
    },
    galleryMission: {
      solved: {},
      orderProgress: {},
      progressMap: {},
      wrongCounts: {}
    }
  };

  var AVATAR_HATS = [
    { id: "crown", label: "황금 왕관" },
    { id: "star", label: "별 머리띠" },
    { id: "cap", label: "모험가 모자" },
    { id: "ribbon", label: "무지개 머리" }
  ];

  var AVATAR_SHIRTS = [
    { color: "#2BCBFF", dark: "#0E74C9", label: "하늘 후드티" },
    { color: "#FF595E", dark: "#C81E2B", label: "빨강 후드티" },
    { color: "#43C66E", dark: "#1B8A43", label: "초록 후드티" },
    { color: "#9B5DE5", dark: "#6B2FB3", label: "보라 후드티" },
    { color: "#FF924C", dark: "#D05A14", label: "주황 후드티" }
  ];

  var sfxAudioCtx = null;
  var activeDragCleanup = null;

  function getShirtPalette(color) {
    for (var i = 0; i < AVATAR_SHIRTS.length; i++) {
      if (AVATAR_SHIRTS[i].color === color) return AVATAR_SHIRTS[i];
    }
    return AVATAR_SHIRTS[0];
  }

  var DEFAULT_AVATAR = { hat: "none", shirt: "#2BCBFF" };

  function getActiveCertAvatar() {
    return state.certPreviewMode ? state.previewAvatar : state.avatar;
  }

  function getPlayAvatar() {
    return getEarnedCount() >= DATA.values.length ? state.avatar : DEFAULT_AVATAR;
  }

  function el(id) {
    return document.getElementById(id);
  }

  function formatKoreanDate(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "년 " + m + "월 " + day + "일";
  }

  function getEarnedCount() {
    var count = 0;
    for (var i = 0; i < DATA.values.length; i++) {
      if (state.earnedIds[DATA.values[i].id]) count++;
    }
    return count;
  }

  function getValueById(id) {
    for (var i = 0; i < DATA.values.length; i++) {
      if (DATA.values[i].id === id) return DATA.values[i];
    }
    return null;
  }

  function isValueRevealed(value) {
    if (!value) return false;
    return !!(state.earnedIds[value.id] || state.revealedIds[value.id]);
  }

  function getValueDisplayName(value, earned) {
    if (!value) return "";
    if (earned) return value.name;
    return value.chosungName || value.name;
  }

  function getBadgeDisplayLabel(value, earned) {
    if (!value) return "";
    if (earned) return (value.badge && value.badge.label) || value.name;
    return value.chosungName || (value.badge && value.badge.label) || value.name;
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function splitPromiseSource(raw) {
    var str = String(raw || "");
    var match = str.match(/\s*\((활용\s*(?:전|중|후)[^)]*)\)\s*$/);
    if (!match) {
      return { text: str, source: "" };
    }
    return {
      text: str.slice(0, match.index).trim(),
      source: match[1].trim()
    };
  }

  function appendAiCredit(parent, customText) {
    var credit = document.createElement("span");
    credit.className = "ai-credit";
    credit.textContent = customText || DATA.aiCreditLabel || "생성형 AI로 제작";
    parent.appendChild(credit);
  }

  // ===== 화면 전환 =====
  function stopComicAudio() {
    if (state.comicAudio) {
      try {
        state.comicAudio.onended = null;
        state.comicAudio.onerror = null;
        state.comicAudio.pause();
        state.comicAudio.src = "";
      } catch (e) {}
      state.comicAudio = null;
    }
  }

  function stopComicTimers() {
    if (state.comicTimer !== null) {
      window.clearTimeout(state.comicTimer);
      state.comicTimer = null;
    }
    if (state.comicProgressTimer !== null) {
      window.clearInterval(state.comicProgressTimer);
      state.comicProgressTimer = null;
    }
    if (state.comicTypeTimer !== null) {
      window.clearInterval(state.comicTypeTimer);
      state.comicTypeTimer = null;
    }
    stopComicAudio();
  }

  function stopMissionIntroTimers() {
    if (Array.isArray(state.missionIntroTimers)) {
      for (var i = 0; i < state.missionIntroTimers.length; i++) {
        window.clearTimeout(state.missionIntroTimers[i]);
      }
    }
    state.missionIntroTimers = [];
  }

  function updateSoundToggleUI() {
    var btn = el("btn-sound-toggle");
    if (!btn) return;
    btn.setAttribute("aria-pressed", state.soundEnabled ? "true" : "false");
    btn.classList.toggle("is-muted", !state.soundEnabled);
    btn.textContent = state.soundEnabled ? "🔊 소리 켜짐" : "🔇 소리 꺼짐";
  }

  var FONT_SCALE_ORDER = ["normal", "large", "xlarge"];
  var FONT_SCALE_LABELS = {
    normal: "보통",
    large: "크게",
    xlarge: "아주 크게"
  };

  function applyFontScale() {
    var stage = el("stage");
    if (stage) {
      stage.setAttribute("data-font-scale", state.fontScale);
    }
    var btn = el("btn-font-scale");
    if (btn) {
      var label = FONT_SCALE_LABELS[state.fontScale] || "보통";
      btn.textContent = "가 " + label;
      btn.classList.toggle("is-active", state.fontScale !== "normal");
      btn.setAttribute("aria-label", "글자 크기 조절 (현재: " + label + ")");
    }
  }

  function cycleFontScale() {
    var idx = FONT_SCALE_ORDER.indexOf(state.fontScale);
    state.fontScale = FONT_SCALE_ORDER[(idx + 1) % FONT_SCALE_ORDER.length];
    applyFontScale();
  }

  function applyBoardMode() {
    if (document.body && document.body.classList) {
      document.body.classList.toggle("board-mode", state.boardMode);
    }
    var btn = el("btn-board-mode");
    if (btn) {
      btn.classList.toggle("is-active", state.boardMode);
      btn.setAttribute("aria-pressed", state.boardMode ? "true" : "false");
      btn.setAttribute("aria-label", state.boardMode ? "전자칠판 모드 끄기" : "전자칠판 모드 켜기");
      btn.textContent = state.boardMode ? "📺 기본 화면" : "📺 전자칠판";
    }
  }

  function toggleBoardMode() {
    state.boardMode = !state.boardMode;
    applyBoardMode();
    try {
      var docEl = document.documentElement;
      if (state.boardMode) {
        if (!document.fullscreenElement && docEl && typeof docEl.requestFullscreen === "function") {
          var p = docEl.requestFullscreen();
          if (p && typeof p.catch === "function") p.catch(function () {});
        }
      } else if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
        var ep = document.exitFullscreen();
        if (ep && typeof ep.catch === "function") ep.catch(function () {});
      }
    } catch (_err) {
      // 일부 브라우저/미리보기 창에서는 전체화면이 제한될 수 있으므로 창 꽉 채우기 모드만 유지
    }
  }

  function playSfx(kind) {
    if (!state.soundEnabled) return;
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!sfxAudioCtx) sfxAudioCtx = new AudioCtx();
      if (sfxAudioCtx.state === "suspended" && typeof sfxAudioCtx.resume === "function") {
        sfxAudioCtx.resume();
      }
      var now = sfxAudioCtx.currentTime;
      var notes;
      if (kind === "click") {
        notes = [{ f: 560, t: 0, d: 0.06, type: "triangle", v: 0.07 }];
      } else if (kind === "step") {
        notes = [
          { f: 340, t: 0, d: 0.055, type: "sine", v: 0.07 },
          { f: 420, t: 0.08, d: 0.055, type: "sine", v: 0.07 }
        ];
      } else if (kind === "ok") {
        notes = [
          { f: 523.25, t: 0, d: 0.09, type: "triangle", v: 0.09 },
          { f: 659.25, t: 0.08, d: 0.14, type: "triangle", v: 0.09 }
        ];
      } else if (kind === "wrong") {
        notes = [
          { f: 240, t: 0, d: 0.1, type: "sawtooth", v: 0.05 },
          { f: 185, t: 0.09, d: 0.14, type: "sawtooth", v: 0.05 }
        ];
      } else if (kind === "badge") {
        notes = [
          { f: 523.25, t: 0, d: 0.1, type: "triangle", v: 0.1 },
          { f: 659.25, t: 0.09, d: 0.1, type: "triangle", v: 0.1 },
          { f: 783.99, t: 0.18, d: 0.12, type: "triangle", v: 0.1 },
          { f: 1046.5, t: 0.28, d: 0.28, type: "triangle", v: 0.11 }
        ];
      } else if (kind === "ding1") {
        notes = [
          { f: 783.99, t: 0, d: 0.14, type: "sine", v: 0.1 },
          { f: 1567.98, t: 0, d: 0.09, type: "triangle", v: 0.04 }
        ];
      } else if (kind === "ding2") {
        notes = [
          { f: 987.77, t: 0, d: 0.15, type: "sine", v: 0.1 },
          { f: 1975.53, t: 0, d: 0.09, type: "triangle", v: 0.04 }
        ];
      } else if (kind === "missionReady") {
        notes = [
          { f: 659.25, t: 0, d: 0.09, type: "triangle", v: 0.085 },
          { f: 1046.5, t: 0.07, d: 0.18, type: "triangle", v: 0.1 }
        ];
      } else if (kind === "cert") {
        notes = [
          { f: 587.33, t: 0, d: 0.12, type: "triangle", v: 0.09 },
          { f: 739.99, t: 0.08, d: 0.12, type: "triangle", v: 0.09 },
          { f: 880, t: 0.16, d: 0.22, type: "triangle", v: 0.1 }
        ];
      } else {
        return;
      }
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        var osc = sfxAudioCtx.createOscillator();
        var gain = sfxAudioCtx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.001, now + n.t);
        gain.gain.linearRampToValueAtTime(n.v, now + n.t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(sfxAudioCtx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.02);
      }
    } catch (_e) {
      // 일부 제한 환경에서는 효과음을 조용히 건너뜀
    }
  }

  function buildRainbowBackHairSvg() {
    // 양갈래 무지개 머리 뒷부분 (얼굴·눈을 전혀 가리지 않도록 양옆 뒤로 자연스럽게 흐름)
    return (
      // 왼쪽 양갈래
      '<path d="M30 14 C16 10 5 24 9 43 C11 51 17 57 24 56 C19 49 20 35 28 24 Z" fill="#FF7AC3" stroke="#1E2B4D" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M28 16 C17 15 11 27 14 43 C16 49 20 53 23 53 C20 46 21 34 28 24 Z" fill="#FFE46B"/>' +
      '<path d="M28 18 C20 19 15 30 18 44 C19 48 21 51 23 52 C21 44 22 33 28 24 Z" fill="#6BE5B8"/>' +
      '<path d="M28 20 C22 23 19 32 21 43 C22 46 23 48 24 49 C22 41 24 31 29 24 Z" fill="#62C8FF"/>' +
      '<path d="M30 14 C16 10 5 24 9 43 C11 51 17 57 24 56 C19 49 20 35 28 24 Z" fill="none" stroke="#1E2B4D" stroke-width="2.5" stroke-linejoin="round"/>' +
      // 오른쪽 양갈래
      '<path d="M70 14 C84 10 95 24 91 43 C89 51 83 57 76 56 C81 49 80 35 72 24 Z" fill="#FF7AC3" stroke="#1E2B4D" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M72 16 C83 15 89 27 86 43 C84 49 80 53 77 53 C80 46 79 34 72 24 Z" fill="#FFE46B"/>' +
      '<path d="M72 18 C80 19 85 30 82 44 C81 48 79 51 77 52 C79 44 78 33 72 24 Z" fill="#6BE5B8"/>' +
      '<path d="M72 20 C78 23 81 32 79 43 C78 46 77 48 76 49 C78 41 76 31 71 24 Z" fill="#62C8FF"/>' +
      '<path d="M70 14 C84 10 95 24 91 43 C89 51 83 57 76 56 C81 49 80 35 72 24 Z" fill="none" stroke="#1E2B4D" stroke-width="2.5" stroke-linejoin="round"/>'
    );
  }

  function buildAvatarHatSvg(hatId, prefix) {
    var goldId = prefix + "-gold";
    if (!hatId || hatId === "none") {
      return "";
    }
    if (hatId === "star") {
      return (
        // 대형 별 머리띠 (눈 위 y<=19 유지)
        '<path d="M29 20 C28 -3 72 -3 71 20" fill="none" stroke="#1E2B4D" stroke-width="6.8" stroke-linecap="round"/>' +
        '<path d="M29 20 C28 -2 72 -2 71 20" fill="none" stroke="#38BDF8" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M34 10 C43 1 57 1 66 10" fill="none" stroke="#E0F2FE" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/>' +
        '<path d="M24 18 L32 14 L32 27 L25 28 Z" fill="#A855F7" stroke="#1E2B4D" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<path d="M76 18 L68 14 L68 27 L75 28 Z" fill="#A855F7" stroke="#1E2B4D" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<circle cx="28.5" cy="21" r="2.8" fill="#FFF08A" stroke="#1E2B4D" stroke-width="1.3"/>' +
        '<circle cx="71.5" cy="21" r="2.8" fill="#FFF08A" stroke="#1E2B4D" stroke-width="1.3"/>' +
        // 좌우 미니 별
        '<polygon points="24,-3 26,1.2 30.8,1.8 27,4.9 28.1,9.5 24,6.9 19.9,9.5 21,4.9 17.2,1.8 22,1.2" fill="#7DD3FC" stroke="#1E2B4D" stroke-width="1.7" stroke-linejoin="round"/>' +
        '<polygon points="76,-3 78,1.2 82.8,1.8 79,4.9 80.1,9.5 76,6.9 71.9,9.5 73,4.9 69.2,1.8 74,1.2" fill="#FDE047" stroke="#1E2B4D" stroke-width="1.7" stroke-linejoin="round"/>' +
        // 중앙 대형 입체 황금 별 (하단 끝 y=14, 눈 완전히 보임)
        '<polygon points="50,-15 54.8,-5.2 65.6,-3.7 57.8,3.9 59.6,14.6 50,9.5 40.4,14.6 42.2,3.9 34.4,-3.7 45.2,-5.2" fill="url(#' + goldId + ')" stroke="#1E2B4D" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<polygon points="50,-10 53,-3.8 59.8,-2.8 54.9,2 56,8.7 50,5.5 44,8.7 45.1,2 40.2,-2.8 47,-3.8" fill="#FFF59D" opacity="0.65"/>' +
        '<circle cx="48" cy="-1.5" r="2.3" fill="#FFFFFF" opacity="0.82"/>'
      );
    }
    if (hatId === "cap") {
      // 챙 넓은 입체 탐험가 모자 (챙 하단 y<=20.5, 눈 완전히 보임)
      return (
        // 깃털 장식
        '<path d="M67 6 C76 -8 88 -11 86 1 C83 9 74 11 67 11 Z" fill="#10B981" stroke="#1E2B4D" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M69 8 C75 0 81 -4 84 -3" fill="none" stroke="#A7F3D0" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M69 2 C74 -11 80 -14 82 -5 C80 1 74 5 69 7 Z" fill="#FBBF24" stroke="#1E2B4D" stroke-width="2" stroke-linejoin="round"/>' +
        // 넓은 곡선 챙
        '<path d="M12 16 Q50 24 88 16 Q90 9 76 8 Q50 15 24 8 Q10 9 12 16 Z" fill="#6D4424" stroke="#1E2B4D" stroke-width="2.7" stroke-linejoin="round"/>' +
        '<path d="M16 14.5 Q50 21.5 84 14.5" fill="none" stroke="#A47148" stroke-width="1.8" stroke-linecap="round"/>' +
        // 높은 탐험가 크라운
        '<path d="M27 13 L30 -6 Q40 -12 50 -7 Q60 -12 70 -6 L73 13 Q50 19 27 13 Z" fill="#B57A42" stroke="#1E2B4D" stroke-width="2.7" stroke-linejoin="round"/>' +
        '<path d="M32 -4 Q40 -8 47 -4 L45 11 L31 10 Z" fill="#D49A62" opacity="0.58"/>' +
        // 황금 버클 띠
        '<path d="M28 8 Q50 14 72 8 L73 14 Q50 20 27 14 Z" fill="#D97706" stroke="#1E2B4D" stroke-width="2.1" stroke-linejoin="round"/>' +
        '<path d="M28 8.5 Q50 14 72 8.5" fill="none" stroke="#FDE047" stroke-width="1.5" stroke-linecap="round"/>' +
        // 앞면 황금 나침반 별 배지
        '<circle cx="50" cy="9" r="7.2" fill="url(#' + goldId + ')" stroke="#1E2B4D" stroke-width="2.1"/>' +
        '<polygon points="50,3.2 51.7,7.2 55.8,9 51.7,10.8 50,14.8 48.3,10.8 44.2,9 48.3,7.2" fill="#2563EB" stroke="#1E2B4D" stroke-width="1.3" stroke-linejoin="round"/>' +
        '<circle cx="50" cy="9" r="1.4" fill="#FFFFFF"/>'
      );
    }
    if (hatId === "ribbon") {
      // 무지개 머리 앞부분 (핑크·무지개 줄무늬 둥근 앞머리 + 보라 머리끈, 눈 y=28.5 위 y<=22.5 유지!)
      return (
        // 정수리~앞머리 볼륨 돔
        '<path d="M30 22 C28 3 43 -4 50 -2 C57 -4 72 3 70 22 C63 17 57 17 50 21 C43 17 37 17 30 22 Z" fill="#FF7AC3" stroke="#1E2B4D" stroke-width="2.5" stroke-linejoin="round"/>' +
        // 무지개 브릿지 포인트 가닥 (왼쪽 하늘·민트·연보라 / 오른쪽 노랑·하늘·연보라)
        '<path d="M34 19 C34 9 39 2 45 0 L47 1 C42 5 39 11 39 18 Z" fill="#62C8FF"/>' +
        '<path d="M39 18 C39 9 43 3 47 0.5 L49 1.5 C45 6 43 11 43 18 Z" fill="#6BE5B8"/>' +
        '<path d="M56 18 C56 11 54 6 51 1 L54 0 C59 3 62 10 62 18 Z" fill="#FFE46B"/>' +
        '<path d="M62 18 C62 10 59 4 55 1 L58 2 C63 6 66 12 66 20 Z" fill="#B59CFF"/>' +
        // 앞머리 윤곽선 + 광택 하이라이트
        '<path d="M30 22 C28 3 43 -4 50 -2 C57 -4 72 3 70 22 C63 17 57 17 50 21 C43 17 37 17 30 22 Z" fill="none" stroke="#1E2B4D" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M40 5 Q50 1 60 5" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.65"/>' +
        // 보라색 양갈래 방울 머리끈 (좌·우)
        '<g transform="rotate(-24 30 13)">' +
        '<ellipse cx="28" cy="11" rx="3.4" ry="4.5" fill="#7C3AED" stroke="#1E2B4D" stroke-width="2"/>' +
        '<ellipse cx="32.5" cy="13.5" rx="3.2" ry="4.2" fill="#8B5CF6" stroke="#1E2B4D" stroke-width="2"/>' +
        '</g>' +
        '<g transform="rotate(24 70 13)">' +
        '<ellipse cx="72" cy="11" rx="3.4" ry="4.5" fill="#7C3AED" stroke="#1E2B4D" stroke-width="2"/>' +
        '<ellipse cx="67.5" cy="13.5" rx="3.2" ry="4.2" fill="#8B5CF6" stroke="#1E2B4D" stroke-width="2"/>' +
        '</g>'
      );
    }
    // 화려한 대형 5봉 로열 황금 왕관 (하단 y<=20, 눈 완전히 보임)
    return (
      '<path d="M30 16 C29 -1 42 -6 50 -3 C58 -6 71 -1 70 16 Z" fill="#9F1239" stroke="#1E2B4D" stroke-width="2.3" stroke-linejoin="round"/>' +
      '<path d="M26 17 L22 -3 L34 6 L38 -7 L46 3 L50 -12 L54 3 L62 -7 L66 6 L78 -3 L74 17 Q50 22 26 17 Z" fill="url(#' + goldId + ')" stroke="#1E2B4D" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M29 14.5 L26 1 L35 9 L39 -2 L44 7 L48 -7 L49 14.5 Z" fill="#FFFFFF" opacity="0.34"/>' +
      '<circle cx="22" cy="-3" r="3.2" fill="#FFF08A" stroke="#1E2B4D" stroke-width="1.8"/>' +
      '<circle cx="38" cy="-7" r="3" fill="#7DD3FC" stroke="#1E2B4D" stroke-width="1.7"/>' +
      '<circle cx="50" cy="-12" r="3.9" fill="#FF595E" stroke="#1E2B4D" stroke-width="1.9"/>' +
      '<circle cx="62" cy="-7" r="3" fill="#7DD3FC" stroke="#1E2B4D" stroke-width="1.7"/>' +
      '<circle cx="78" cy="-3" r="3.2" fill="#FFF08A" stroke="#1E2B4D" stroke-width="1.8"/>' +
      '<path d="M26 14 Q50 19 74 14 L73 19 Q50 24 27 19 Z" fill="#F59E0B" stroke="#1E2B4D" stroke-width="2.1" stroke-linejoin="round"/>' +
      '<polygon points="50,6.5 54.6,12 50,17.5 45.4,12" fill="#38BDF8" stroke="#1E2B4D" stroke-width="1.7" stroke-linejoin="round"/>' +
      '<polygon points="48.5,9.5 50,8 51.5,9.5 50,12" fill="#E0F2FE" opacity="0.85"/>' +
      '<circle cx="36" cy="14.5" r="2.8" fill="#FF595E" stroke="#1E2B4D" stroke-width="1.5"/>' +
      '<circle cx="64" cy="14.5" r="2.8" fill="#34D399" stroke="#1E2B4D" stroke-width="1.5"/>' +
      '<path d="M16 -9 L17.4 -5.4 L21 -4 L17.4 -2.6 L16 1 L14.6 -2.6 L11 -4 L14.6 -5.4 Z" fill="#FFF08A" stroke="#1E2B4D" stroke-width="1"/>' +
      '<path d="M84 -8 L85.2 -5 L88.2 -3.8 L85.2 -2.6 L84 0.4 L82.8 -2.6 L79.8 -3.8 L82.8 -5 Z" fill="#FFF08A" stroke="#1E2B4D" stroke-width="1"/>'
    );
  }

  function buildAvatarSvgMarkup(prefix, portraitOnly, avatarData) {
    var chosen = avatarData || getActiveCertAvatar();
    var shirt = getShirtPalette(chosen && chosen.shirt);
    var hatId = (chosen && chosen.hat) || "none";
    var viewBox = portraitOnly ? "0 -16 100 96" : "-4 -16 108 140";
    var sizeAttrs = portraitOnly ? 'width="100%" height="100%"' : 'width="78" height="104"';
    var skinId = prefix + "-skin";
    var hoodId = prefix + "-hood";
    var jeansId = prefix + "-jeans";
    var goldId = prefix + "-gold";
    var hairId = prefix + "-hair";

    return (
      '<svg viewBox="' + viewBox + '" ' + sizeAttrs + ' aria-hidden="true">' +
      "<defs>" +
      '<linearGradient id="' + skinId + '" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="#FFE896"/><stop offset="55%" stop-color="#F8C24E"/><stop offset="100%" stop-color="#DC9523"/>' +
      "</linearGradient>" +
      '<linearGradient id="' + hoodId + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="' + shirt.color + '"/><stop offset="100%" stop-color="' + shirt.dark + '"/>' +
      "</linearGradient>" +
      '<linearGradient id="' + jeansId + '" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="#4B7BEC"/><stop offset="55%" stop-color="#2B59C3"/><stop offset="100%" stop-color="#1D3E8A"/>' +
      "</linearGradient>" +
      '<linearGradient id="' + goldId + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#FFF08A"/><stop offset="55%" stop-color="#FFD93D"/><stop offset="100%" stop-color="#F59E0B"/>' +
      "</linearGradient>" +
      '<linearGradient id="' + hairId + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#8B5A2B"/><stop offset="100%" stop-color="#4A2C11"/>' +
      "</linearGradient>" +
      "</defs>" +
      (portraitOnly
        ? ""
        : '<ellipse cx="50" cy="116" rx="30" ry="7" fill="#1E2B4D" opacity="0.32"/>' +
          // 3D 블록 청바지 + 운동화
          '<rect x="31" y="83" width="18" height="29" rx="3.5" fill="url(#' + jeansId + ')" stroke="#1E2B4D" stroke-width="3"/>' +
          '<rect x="51" y="83" width="18" height="29" rx="3.5" fill="url(#' + jeansId + ')" stroke="#1E2B4D" stroke-width="3"/>' +
          '<rect x="34" y="86" width="4.5" height="16" rx="2" fill="#FFFFFF" opacity="0.22"/>' +
          '<rect x="54" y="86" width="4.5" height="16" rx="2" fill="#FFFFFF" opacity="0.22"/>' +
          '<rect x="30" y="106" width="20" height="8" rx="3" fill="#FFFFFF" stroke="#1E2B4D" stroke-width="2.6"/>' +
          '<rect x="50" y="106" width="20" height="8" rx="3" fill="#FFFFFF" stroke="#1E2B4D" stroke-width="2.6"/>' +
          '<rect x="31" y="110.5" width="18" height="3" rx="1.5" fill="' + shirt.color + '"/>' +
          '<rect x="51" y="110.5" width="18" height="3" rx="1.5" fill="' + shirt.color + '"/>') +
      // 자신감 있는 영웅 포즈의 각진 3D 블록 팔 (후드티 소매 + 시보리 + 손)
      '<g transform="rotate(10 24 55)">' +
      '<rect x="13.5" y="48" width="16.5" height="31" rx="4.5" fill="url(#' + hoodId + ')" stroke="#1E2B4D" stroke-width="3"/>' +
      '<rect x="16" y="51" width="4.5" height="18" rx="2" fill="#FFFFFF" opacity="0.28"/>' +
      '<rect x="13.5" y="70" width="16.5" height="4.5" rx="1.5" fill="' + shirt.dark + '" stroke="#1E2B4D" stroke-width="1.8"/>' +
      '<rect x="14.5" y="74.5" width="14.5" height="10" rx="3.2" fill="url(#' + skinId + ')" stroke="#1E2B4D" stroke-width="2.6"/>' +
      "</g>" +
      '<g transform="rotate(-10 76 55)">' +
      '<rect x="70" y="48" width="16.5" height="31" rx="4.5" fill="url(#' + hoodId + ')" stroke="#1E2B4D" stroke-width="3"/>' +
      '<rect x="72.5" y="51" width="4.5" height="18" rx="2" fill="#FFFFFF" opacity="0.28"/>' +
      '<rect x="70" y="70" width="16.5" height="4.5" rx="1.5" fill="' + shirt.dark + '" stroke="#1E2B4D" stroke-width="1.8"/>' +
      '<rect x="71" y="74.5" width="14.5" height="10" rx="3.2" fill="url(#' + skinId + ')" stroke="#1E2B4D" stroke-width="2.6"/>' +
      "</g>" +
      // 참고 그림 스타일: 이너 티셔츠 + 오픈 집업 후드티
      '<rect x="29" y="47" width="42" height="37" rx="5.5" fill="url(#' + hoodId + ')" stroke="#1E2B4D" stroke-width="3.2"/>' +
      // 후드티 어깨·가슴 광택
      '<path d="M32 50 L43 50 L43 79 L32 79 Z" fill="#FFFFFF" opacity="0.16"/>' +
      // 안쪽 밝은 티셔츠 V라인 + 지퍼
      '<polygon points="40,47 60,47 50,62" fill="#FFFFFF" stroke="#1E2B4D" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<polygon points="44,47 56,47 50,55" fill="#FF595E" opacity="0.9"/>' +
      '<line x1="50" y1="62" x2="50" y2="83.5" stroke="#1E2B4D" stroke-width="2.4"/>' +
      '<rect x="47.8" y="61" width="4.4" height="5" rx="1" fill="#E2E8F0" stroke="#1E2B4D" stroke-width="1.4"/>' +
      // 캥거루 포켓 + 밑단 시보리
      '<path d="M33 69 L45 69 L45 77.5 L33 77.5 Z" fill="' + shirt.dark + '" opacity="0.32" stroke="#1E2B4D" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M55 69 L67 69 L67 77.5 L55 77.5 Z" fill="' + shirt.dark + '" opacity="0.32" stroke="#1E2B4D" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<rect x="30.5" y="79" width="39" height="4.5" rx="1.5" fill="' + shirt.dark + '"/>' +
      // 후드 카라 끈
      '<line x1="42" y1="53" x2="42" y2="63" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>' +
      '<line x1="58" y1="53" x2="58" y2="63" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>' +
      // 목 그림자
      '<ellipse cx="50" cy="46.5" rx="9.5" ry="3" fill="#B47214" opacity="0.45"/>' +
      // 무지개 양갈래 머리 선택 시 양옆 뒷머리 먼저 배치 (얼굴·눈을 전혀 가리지 않음)
      (hatId === "ribbon" ? buildRainbowBackHairSvg() : "") +
      // 클래식 로블록스/레고 스타일의 매끈한 3D 원통형 기본 머리 (머리카락 없음)
      '<rect x="32" y="13.5" width="36" height="32" rx="11" fill="url(#' + skinId + ')" stroke="#1E2B4D" stroke-width="3.2"/>' +
      // 입체 원통 하이라이트
      '<rect x="36" y="17" width="8.5" height="24" rx="4" fill="#FFFFFF" opacity="0.32"/>' +
      // 표정: 큰 세로 타원 눈 + 반짝 하이라이트 + 볼터치 + 활짝 미소
      '<ellipse cx="42.5" cy="28.5" rx="2.7" ry="4.4" fill="#1E2B4D"/>' +
      '<ellipse cx="57.5" cy="28.5" rx="2.7" ry="4.4" fill="#1E2B4D"/>' +
      '<circle cx="43.4" cy="26.8" r="1.2" fill="#FFFFFF"/>' +
      '<circle cx="58.4" cy="26.8" r="1.2" fill="#FFFFFF"/>' +
      '<ellipse cx="38" cy="34.5" rx="3.4" ry="1.9" fill="#FF6B7A" opacity="0.36"/>' +
      '<ellipse cx="62" cy="34.5" rx="3.4" ry="1.9" fill="#FF6B7A" opacity="0.36"/>' +
      '<path d="M41.5 35 Q50.5 42 60 33.8" fill="none" stroke="#1E2B4D" stroke-width="2.8" stroke-linecap="round"/>' +
      buildAvatarHatSvg(hatId, prefix) +
      "</svg>"
    );
  }

  function buildTeacherSvgMarkup() {
    return (
      '<svg viewBox="-4 -16 108 140" width="132" height="176" aria-hidden="true">' +
      "<defs>" +
      '<linearGradient id="tchr-skin" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="#FFE896"/><stop offset="55%" stop-color="#F8C24E"/><stop offset="100%" stop-color="#DC9523"/>' +
      "</linearGradient>" +
      '<linearGradient id="tchr-vest" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#2DD4BF"/><stop offset="100%" stop-color="#0F766E"/>' +
      "</linearGradient>" +
      '<linearGradient id="tchr-pants" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="#64748B"/><stop offset="100%" stop-color="#334155"/>' +
      "</linearGradient>" +
      '<linearGradient id="tchr-cap" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#3D5A8F"/><stop offset="55%" stop-color="#25385F"/><stop offset="100%" stop-color="#1A2642"/>' +
      "</linearGradient>" +
      '<linearGradient id="tchr-gold" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#FFF3A1"/><stop offset="55%" stop-color="#FFD93D"/><stop offset="100%" stop-color="#E09F1F"/>' +
      "</linearGradient>" +
      "</defs>" +
      '<ellipse cx="50" cy="116" rx="30" ry="7" fill="#1E2B4D" opacity="0.32"/>' +
      // 중성적 슬랙스 + 크림 스니커즈
      '<rect x="31" y="83" width="18" height="29" rx="3.5" fill="url(#tchr-pants)" stroke="#1E2B4D" stroke-width="3"/>' +
      '<rect x="51" y="83" width="18" height="29" rx="3.5" fill="url(#tchr-pants)" stroke="#1E2B4D" stroke-width="3"/>' +
      '<rect x="34" y="86" width="4.5" height="16" rx="2" fill="#FFFFFF" opacity="0.2"/>' +
      '<rect x="54" y="86" width="4.5" height="16" rx="2" fill="#FFFFFF" opacity="0.2"/>' +
      '<rect x="30" y="106" width="20" height="8" rx="3" fill="#FFFBEB" stroke="#1E2B4D" stroke-width="2.4"/>' +
      '<rect x="50" y="106" width="20" height="8" rx="3" fill="#FFFBEB" stroke="#1E2B4D" stroke-width="2.4"/>' +
      '<rect x="31" y="110.5" width="18" height="2.8" rx="1.4" fill="#14B8A6"/>' +
      '<rect x="51" y="110.5" width="18" height="2.8" rx="1.4" fill="#14B8A6"/>' +
      // 왼팔 (체크리스트 클립보드)
      '<g transform="rotate(11 24 55)">' +
      '<rect x="13.5" y="48" width="16.5" height="31" rx="4.5" fill="#F8FAFC" stroke="#1E2B4D" stroke-width="3"/>' +
      '<rect x="13.5" y="48" width="16.5" height="12" rx="4" fill="url(#tchr-vest)" stroke="#1E2B4D" stroke-width="2.2"/>' +
      '<rect x="14.5" y="74.5" width="14.5" height="10" rx="3.2" fill="url(#tchr-skin)" stroke="#1E2B4D" stroke-width="2.6"/>' +
      '<rect x="4" y="66" width="18" height="22" rx="3" fill="#FFF7D6" stroke="#1E2B4D" stroke-width="2.4"/>' +
      '<rect x="8.5" y="63.5" width="9" height="4.5" rx="1.4" fill="#FFD93D" stroke="#1E2B4D" stroke-width="1.6"/>' +
      '<line x1="7.5" y1="73" x2="18.5" y2="73" stroke="#1E2B4D" stroke-width="1.6" stroke-linecap="round"/>' +
      '<line x1="7.5" y1="77.5" x2="16" y2="77.5" stroke="#1E2B4D" stroke-width="1.6" stroke-linecap="round"/>' +
      '<line x1="7.5" y1="82" x2="18" y2="82" stroke="#10B981" stroke-width="2.2" stroke-linecap="round"/>' +
      "</g>" +
      // 오른팔 (환영하는 손인사 포즈)
      '<g transform="rotate(-14 76 55)">' +
      '<rect x="70" y="48" width="16.5" height="31" rx="4.5" fill="#F8FAFC" stroke="#1E2B4D" stroke-width="3"/>' +
      '<rect x="70" y="48" width="16.5" height="12" rx="4" fill="url(#tchr-vest)" stroke="#1E2B4D" stroke-width="2.2"/>' +
      '<rect x="71" y="74.5" width="14.5" height="10" rx="3.2" fill="url(#tchr-skin)" stroke="#1E2B4D" stroke-width="2.6"/>' +
      "</g>" +
      // 중성적 민트·틸 니트 조끼 + 흰 셔츠 카라 + 나무 단추 + 별 배지
      '<rect x="29" y="47" width="42" height="37" rx="5.5" fill="url(#tchr-vest)" stroke="#1E2B4D" stroke-width="3.2"/>' +
      '<path d="M32 50 L42 50 L42 79 L32 79 Z" fill="#FFFFFF" opacity="0.16"/>' +
      '<polygon points="39,47 61,47 50,62" fill="#FFFFFF" stroke="#1E2B4D" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<polygon points="39,47 50,55 44,58 37,51" fill="#F1F5F9" stroke="#1E2B4D" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<polygon points="61,47 50,55 56,58 63,51" fill="#F1F5F9" stroke="#1E2B4D" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="50" cy="67" r="2.1" fill="#FDE68A" stroke="#1E2B4D" stroke-width="1.3"/>' +
      '<circle cx="50" cy="75" r="2.1" fill="#FDE68A" stroke="#1E2B4D" stroke-width="1.3"/>' +
      '<rect x="30.5" y="79" width="39" height="4.5" rx="1.5" fill="#0D5C56"/>' +
      '<polygon points="61,59 62.6,62.3 66.2,62.8 63.6,65.2 64.2,68.8 61,67 57.8,68.8 58.4,65.2 55.8,62.8 59.4,62.3" fill="#FFD93D" stroke="#1E2B4D" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<ellipse cx="50" cy="46.5" rx="9.5" ry="3" fill="#B47214" opacity="0.45"/>' +
      // 클래식 로블록스/레고 스타일의 매끈한 3D 원통형 얼굴
      '<rect x="32" y="13.5" width="36" height="32" rx="11" fill="url(#tchr-skin)" stroke="#1E2B4D" stroke-width="3.2"/>' +
      '<rect x="36" y="17" width="8.5" height="24" rx="4" fill="#FFFFFF" opacity="0.32"/>' +
      // 모던한 중성 라운드-스퀘어 안경 + 따뜻한 눈·볼터치·미소
      '<rect x="35.5" y="23.5" width="12.5" height="9.2" rx="4" fill="rgba(255,255,255,0.42)" stroke="#1E2B4D" stroke-width="2.4"/>' +
      '<rect x="52" y="23.5" width="12.5" height="9.2" rx="4" fill="rgba(255,255,255,0.42)" stroke="#1E2B4D" stroke-width="2.4"/>' +
      '<line x1="48" y1="27.5" x2="52" y2="27.5" stroke="#1E2B4D" stroke-width="2.4"/>' +
      '<line x1="38.2" y1="25.5" x2="41.2" y2="30.2" stroke="#FFFFFF" stroke-width="1.6" opacity="0.78" stroke-linecap="round"/>' +
      '<line x1="54.7" y1="25.5" x2="57.7" y2="30.2" stroke="#FFFFFF" stroke-width="1.6" opacity="0.78" stroke-linecap="round"/>' +
      '<ellipse cx="42" cy="28.2" rx="2.1" ry="3" fill="#1E2B4D"/>' +
      '<ellipse cx="58" cy="28.2" rx="2.1" ry="3" fill="#1E2B4D"/>' +
      '<ellipse cx="37.5" cy="35.5" rx="3" ry="1.7" fill="#FF6B7A" opacity="0.34"/>' +
      '<ellipse cx="62.5" cy="35.5" rx="3" ry="1.7" fill="#FF6B7A" opacity="0.34"/>' +
      '<path d="M43 36.8 Q50 42.2 57 36.8" fill="none" stroke="#1E2B4D" stroke-width="2.6" stroke-linecap="round"/>' +
      // 중성적 선생님 학사모 (민트 포인트 밴드 + 금색 술)
      '<path d="M30.5 16.5 C30.5 8.5 39 5.5 50 5.5 C61 5.5 69.5 8.5 69.5 16.5 Q50 19.6 30.5 16.5 Z" fill="url(#tchr-cap)" stroke="#1E2B4D" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M30.8 14 Q50 17.2 69.2 14 L69.5 17.2 Q50 20.4 30.5 17.2 Z" fill="#2DD4BF" stroke="#1E2B4D" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<polygon points="50,-6.5 81,4.5 50,14.5 19,4.5" fill="url(#tchr-cap)" stroke="#1E2B4D" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<polygon points="50,-3.2 73,4.5 50,11.6 27,4.5" fill="#FFFFFF" opacity="0.1"/>' +
      '<path d="M50 4.5 Q69 5.5 76.5 9.5 L77.2 21.5" fill="none" stroke="url(#tchr-gold)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="77.2" cy="21" r="2.2" fill="#FFD93D" stroke="#1E2B4D" stroke-width="1.3"/>' +
      '<path d="M74.4 22.5 L80 22.5 L81.2 28.5 Q77.2 29.8 73.2 28.5 Z" fill="url(#tchr-gold)" stroke="#1E2B4D" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<circle cx="50" cy="4.5" r="3" fill="url(#tchr-gold)" stroke="#1E2B4D" stroke-width="1.6"/>' +
      "</svg>"
    );
  }

  function syncAvatarVisuals() {
    var playAvatar = getPlayAvatar();
    var certAvatar = getActiveCertAvatar();
    var mapPlayer = el("map-player");
    if (mapPlayer) {
      mapPlayer.innerHTML = buildAvatarSvgMarkup("rbx-map", false, playAvatar);
    }
    var certSlot = el("cert-avatar-slot");
    if (certSlot) {
      certSlot.innerHTML = buildAvatarSvgMarkup("rbx-cert", true, certAvatar);
    }
    var modalPreview = el("avatar-modal-preview");
    if (modalPreview) {
      modalPreview.innerHTML = buildAvatarSvgMarkup("rbx-modal", true, certAvatar);
    }
    var startStudent = el("start-student-avatar");
    if (startStudent) {
      startStudent.innerHTML = buildAvatarSvgMarkup("rbx-start", false, playAvatar);
    }
    var startTeacher = el("start-teacher-avatar");
    if (startTeacher && !startTeacher.innerHTML) {
      startTeacher.innerHTML = buildTeacherSvgMarkup();
    }
  }

  function renderAvatarModal() {
    var activeAvatar = getActiveCertAvatar();
    var hatWrap = el("avatar-hat-options");
    if (hatWrap) {
      hatWrap.innerHTML = "";
      for (var h = 0; h < AVATAR_HATS.length; h++) {
        (function (hat) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "avatar-hat-btn" + (activeAvatar.hat === hat.id ? " is-selected" : "");
          btn.setAttribute("aria-pressed", activeAvatar.hat === hat.id ? "true" : "false");
          btn.textContent = hat.label;
          btn.addEventListener("click", function () {
            getActiveCertAvatar().hat = hat.id;
            playSfx("click");
            renderAvatarModal();
            syncAvatarVisuals();
          });
          hatWrap.appendChild(btn);
        })(AVATAR_HATS[h]);
      }
    }

    var shirtWrap = el("avatar-cape-options");
    if (shirtWrap) {
      shirtWrap.innerHTML = "";
      for (var c = 0; c < AVATAR_SHIRTS.length; c++) {
        (function (shirt) {
          var btn = document.createElement("button");
          btn.type = "button";
          var selected = activeAvatar.shirt === shirt.color;
          btn.className = "avatar-cape-btn" + (selected ? " is-selected" : "");
          btn.style.background = shirt.color;
          btn.setAttribute("aria-label", shirt.label);
          btn.setAttribute("title", shirt.label);
          btn.setAttribute("aria-pressed", selected ? "true" : "false");
          btn.textContent = selected ? "✓" : "";
          btn.addEventListener("click", function () {
            getActiveCertAvatar().shirt = shirt.color;
            playSfx("click");
            renderAvatarModal();
            syncAvatarVisuals();
          });
          shirtWrap.appendChild(btn);
        })(AVATAR_SHIRTS[c]);
      }
    }

    syncAvatarVisuals();
  }

  function openAvatarModal() {
    var modal = el("avatar-modal");
    if (!modal) return;
    renderAvatarModal();
    modal.hidden = false;
    var doneBtn = el("btn-avatar-done");
    if (doneBtn && typeof doneBtn.focus === "function") {
      doneBtn.focus();
    }
  }

  function closeAvatarModal() {
    var modal = el("avatar-modal");
    if (modal) modal.hidden = true;
  }

  function closeTeacherMenu() {
    var pop = el("teacher-menu-popover");
    var trigger = el("btn-teacher-menu");
    if (pop) pop.hidden = true;
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }

  function toggleTeacherMenu() {
    var pop = el("teacher-menu-popover");
    var trigger = el("btn-teacher-menu");
    if (!pop || !trigger) return;
    var nextOpen = !!pop.hidden;
    pop.hidden = !nextOpen;
    trigger.setAttribute("aria-expanded", nextOpen ? "true" : "false");
    playSfx("click");
  }

  function drawAvatarPortraitOnCanvas(ctx, x, y, size) {
    var activeAvatar = getActiveCertAvatar();
    var shirt = getShirtPalette(activeAvatar && activeAvatar.shirt);
    var hatId = (activeAvatar && activeAvatar.hat) || "none";

    ctx.save();
    roundRectPath(ctx, x, y, size, size, 20);
    ctx.fillStyle = "#EEF7FF";
    ctx.fill();
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.clip();

    // 100x96 좌표계 (0..100, -16..80)를 박스 안에 비례 배치 (무지개 양갈래 머리 여백 확보)
    var pad = 4;
    var inner = size - pad * 2;
    var scale = inner / 100;
    ctx.translate(x + pad, y + pad + (inner - 96 * scale) / 2 + 16 * scale);
    ctx.scale(scale, scale);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    var skinGrad = ctx.createLinearGradient(32, 0, 68, 0);
    skinGrad.addColorStop(0, "#FFE896");
    skinGrad.addColorStop(0.55, "#F8C24E");
    skinGrad.addColorStop(1, "#DC9523");

    var hoodGrad = ctx.createLinearGradient(29, 47, 71, 84);
    hoodGrad.addColorStop(0, shirt.color);
    hoodGrad.addColorStop(1, shirt.dark);

    var goldGrad = ctx.createLinearGradient(0, 4, 0, 22);
    goldGrad.addColorStop(0, "#FFF08A");
    goldGrad.addColorStop(0.55, "#FFD93D");
    goldGrad.addColorStop(1, "#F59E0B");

    // 왼팔 (회전 포즈)
    ctx.save();
    ctx.translate(24, 55);
    ctx.rotate((10 * Math.PI) / 180);
    ctx.translate(-24, -55);
    roundRectPath(ctx, 13.5, 48, 16.5, 31, 4.5);
    ctx.fillStyle = hoodGrad;
    ctx.fill();
    ctx.strokeStyle = "#1E2B4D";
    ctx.lineWidth = 3;
    ctx.stroke();
    roundRectPath(ctx, 13.5, 70, 16.5, 4.5, 1.5);
    ctx.fillStyle = shirt.dark;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();
    roundRectPath(ctx, 14.5, 74.5, 14.5, 10, 3.2);
    ctx.fillStyle = skinGrad;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    // 오른팔 (회전 포즈)
    ctx.save();
    ctx.translate(76, 55);
    ctx.rotate((-10 * Math.PI) / 180);
    ctx.translate(-76, -55);
    roundRectPath(ctx, 70, 48, 16.5, 31, 4.5);
    ctx.fillStyle = hoodGrad;
    ctx.fill();
    ctx.strokeStyle = "#1E2B4D";
    ctx.lineWidth = 3;
    ctx.stroke();
    roundRectPath(ctx, 70, 70, 16.5, 4.5, 1.5);
    ctx.fillStyle = shirt.dark;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.stroke();
    roundRectPath(ctx, 71, 74.5, 14.5, 10, 3.2);
    ctx.fillStyle = skinGrad;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    // 오픈 집업 후드티 몸통
    roundRectPath(ctx, 29, 47, 42, 37, 5.5);
    ctx.fillStyle = hoodGrad;
    ctx.fill();
    ctx.strokeStyle = "#1E2B4D";
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 이너 티셔츠 V라인 + 지퍼
    ctx.beginPath();
    ctx.moveTo(40, 47);
    ctx.lineTo(60, 47);
    ctx.lineTo(50, 62);
    ctx.closePath();
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(44, 47);
    ctx.lineTo(56, 47);
    ctx.lineTo(50, 55);
    ctx.closePath();
    ctx.fillStyle = "#FF595E";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(50, 62);
    ctx.lineTo(50, 83.5);
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 후드 끈
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(42, 53);
    ctx.lineTo(42, 63);
    ctx.moveTo(58, 53);
    ctx.lineTo(58, 63);
    ctx.stroke();

    // 무지개 양갈래 머리 뒷부분 (얼굴·눈을 가리지 않도록 머리 뒤에 먼저 그림)
    if (hatId === "ribbon") {
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = "#1E2B4D";
      ctx.beginPath();
      ctx.moveTo(30, 14);
      ctx.bezierCurveTo(16, 10, 5, 24, 9, 43);
      ctx.bezierCurveTo(11, 51, 17, 57, 24, 56);
      ctx.bezierCurveTo(19, 49, 20, 35, 28, 24);
      ctx.closePath();
      ctx.fillStyle = "#FF7AC3";
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(28, 16);
      ctx.bezierCurveTo(17, 15, 11, 27, 14, 43);
      ctx.bezierCurveTo(16, 49, 20, 53, 23, 53);
      ctx.bezierCurveTo(20, 46, 21, 34, 28, 24);
      ctx.closePath();
      ctx.fillStyle = "#FFE46B";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(28, 18);
      ctx.bezierCurveTo(20, 19, 15, 30, 18, 44);
      ctx.bezierCurveTo(19, 48, 21, 51, 23, 52);
      ctx.bezierCurveTo(21, 44, 22, 33, 28, 24);
      ctx.closePath();
      ctx.fillStyle = "#6BE5B8";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(70, 14);
      ctx.bezierCurveTo(84, 10, 95, 24, 91, 43);
      ctx.bezierCurveTo(89, 51, 83, 57, 76, 56);
      ctx.bezierCurveTo(81, 49, 80, 35, 72, 24);
      ctx.closePath();
      ctx.fillStyle = "#FF7AC3";
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(72, 16);
      ctx.bezierCurveTo(83, 15, 89, 27, 86, 43);
      ctx.bezierCurveTo(84, 49, 80, 53, 77, 53);
      ctx.bezierCurveTo(80, 46, 79, 34, 72, 24);
      ctx.closePath();
      ctx.fillStyle = "#FFE46B";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(72, 18);
      ctx.bezierCurveTo(80, 19, 85, 30, 82, 44);
      ctx.bezierCurveTo(81, 48, 79, 51, 77, 52);
      ctx.bezierCurveTo(79, 44, 78, 33, 72, 24);
      ctx.closePath();
      ctx.fillStyle = "#6BE5B8";
      ctx.fill();
    }

    // 머리 (기본: 매끈한 로블록스/레고형 원통 머리, 머리카락 없음)
    roundRectPath(ctx, 32, 13.5, 36, 32, 11);
    ctx.fillStyle = skinGrad;
    ctx.fill();
    ctx.strokeStyle = "#1E2B4D";
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 하이라이트
    ctx.fillStyle = "rgba(255,255,255,0.32)";
    roundRectPath(ctx, 36, 17, 8.5, 24, 4);
    ctx.fill();

    // 눈 + 반짝임 + 볼터치 + 미소
    ctx.fillStyle = "#1E2B4D";
    ctx.beginPath();
    ctx.ellipse(42.5, 28.5, 2.7, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(57.5, 28.5, 2.7, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(43.4, 26.8, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(58.4, 26.8, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,107,122,0.36)";
    ctx.beginPath();
    ctx.ellipse(38, 34.5, 3.4, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(62, 34.5, 3.4, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(41.5, 35);
    ctx.quadraticCurveTo(50.5, 42, 60, 33.8);
    ctx.strokeStyle = "#1E2B4D";
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // 모자·장식 (없음일 때는 그리지 않음, 모든 아이템이 눈 위 y<=22 유지)
    ctx.strokeStyle = "#1E2B4D";
    if (!hatId || hatId === "none") {
      // 기본 캐릭터: 모자/왕관/머리카락 없음
    } else if (hatId === "star") {
      ctx.beginPath();
      ctx.moveTo(29, 20);
      ctx.bezierCurveTo(28, -3, 72, -3, 71, 20);
      ctx.lineWidth = 6.8;
      ctx.stroke();
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.strokeStyle = "#1E2B4D";
      ctx.fillStyle = "#A855F7";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(24, 18);
      ctx.lineTo(32, 14);
      ctx.lineTo(32, 27);
      ctx.lineTo(25, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(76, 18);
      ctx.lineTo(68, 14);
      ctx.lineTo(68, 27);
      ctx.lineTo(75, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      var drawCanvasStar = function (cx, cy, outerR, innerR, fillColor, strokeW) {
        ctx.beginPath();
        for (var sp = 0; sp < 10; sp++) {
          var rad = -Math.PI / 2 + (sp * Math.PI) / 5;
          var r = sp % 2 === 0 ? outerR : innerR;
          var px = cx + Math.cos(rad) * r;
          var py = cy + Math.sin(rad) * r;
          if (sp === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = fillColor;
        ctx.fill();
        ctx.lineWidth = strokeW;
        ctx.stroke();
      };
      drawCanvasStar(24, 3.5, 6.8, 2.9, "#7DD3FC", 1.7);
      drawCanvasStar(76, 3.5, 6.8, 2.9, "#FDE047", 1.7);
      drawCanvasStar(50, 0.5, 15.5, 6.9, goldGrad, 2.6);
    } else if (hatId === "cap") {
      ctx.fillStyle = "#10B981";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(67, 6);
      ctx.bezierCurveTo(76, -8, 88, -11, 86, 1);
      ctx.bezierCurveTo(83, 9, 74, 11, 67, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#6D4424";
      ctx.lineWidth = 2.7;
      ctx.beginPath();
      ctx.moveTo(12, 16);
      ctx.quadraticCurveTo(50, 24, 88, 16);
      ctx.quadraticCurveTo(90, 9, 76, 8);
      ctx.quadraticCurveTo(50, 15, 24, 8);
      ctx.quadraticCurveTo(10, 9, 12, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#B57A42";
      ctx.beginPath();
      ctx.moveTo(27, 13);
      ctx.lineTo(30, -6);
      ctx.quadraticCurveTo(40, -12, 50, -7);
      ctx.quadraticCurveTo(60, -12, 70, -6);
      ctx.lineTo(73, 13);
      ctx.quadraticCurveTo(50, 19, 27, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#D97706";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(28, 8);
      ctx.quadraticCurveTo(50, 14, 72, 8);
      ctx.lineTo(73, 14);
      ctx.quadraticCurveTo(50, 20, 27, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(50, 9, 7.2, 0, Math.PI * 2);
      ctx.fillStyle = goldGrad;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#2563EB";
      ctx.beginPath();
      ctx.moveTo(50, 3.2);
      ctx.lineTo(51.7, 7.2);
      ctx.lineTo(55.8, 9);
      ctx.lineTo(51.7, 10.8);
      ctx.lineTo(50, 14.8);
      ctx.lineTo(48.3, 10.8);
      ctx.lineTo(44.2, 9);
      ctx.lineTo(48.3, 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.stroke();
    } else if (hatId === "ribbon") {
      // 무지개 머리 앞머리 + 보라 머리끈 (눈 y=28.5 위 y<=22!)
      ctx.beginPath();
      ctx.moveTo(30, 22);
      ctx.bezierCurveTo(28, 3, 43, -4, 50, -2);
      ctx.bezierCurveTo(57, -4, 72, 3, 70, 22);
      ctx.bezierCurveTo(63, 17, 57, 17, 50, 21);
      ctx.bezierCurveTo(43, 17, 37, 17, 30, 22);
      ctx.closePath();
      ctx.fillStyle = "#FF7AC3";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(34, 19);
      ctx.bezierCurveTo(34, 9, 39, 2, 45, 0);
      ctx.lineTo(47, 1);
      ctx.bezierCurveTo(42, 5, 39, 11, 39, 18);
      ctx.closePath();
      ctx.fillStyle = "#62C8FF";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(39, 18);
      ctx.bezierCurveTo(39, 9, 43, 3, 47, 0.5);
      ctx.lineTo(49, 1.5);
      ctx.bezierCurveTo(45, 6, 43, 11, 43, 18);
      ctx.closePath();
      ctx.fillStyle = "#6BE5B8";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(56, 18);
      ctx.bezierCurveTo(56, 11, 54, 6, 51, 1);
      ctx.lineTo(54, 0);
      ctx.bezierCurveTo(59, 3, 62, 10, 62, 18);
      ctx.closePath();
      ctx.fillStyle = "#FFE46B";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(62, 18);
      ctx.bezierCurveTo(62, 10, 59, 4, 55, 1);
      ctx.lineTo(58, 2);
      ctx.bezierCurveTo(63, 6, 66, 12, 66, 20);
      ctx.closePath();
      ctx.fillStyle = "#B59CFF";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(30, 22);
      ctx.bezierCurveTo(28, 3, 43, -4, 50, -2);
      ctx.bezierCurveTo(57, -4, 72, 3, 70, 22);
      ctx.bezierCurveTo(63, 17, 57, 17, 50, 21);
      ctx.bezierCurveTo(43, 17, 37, 17, 30, 22);
      ctx.closePath();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#1E2B4D";
      ctx.stroke();

      ctx.fillStyle = "#7C3AED";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(28, 12, 3.4, 4.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#8B5CF6";
      ctx.beginPath();
      ctx.ellipse(72, 12, 3.4, 4.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hatId === "crown") {
      ctx.fillStyle = "#9F1239";
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(30, 16);
      ctx.bezierCurveTo(29, -1, 42, -6, 50, -3);
      ctx.bezierCurveTo(58, -6, 71, -1, 70, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(26, 17);
      ctx.lineTo(22, -3);
      ctx.lineTo(34, 6);
      ctx.lineTo(38, -7);
      ctx.lineTo(46, 3);
      ctx.lineTo(50, -12);
      ctx.lineTo(54, 3);
      ctx.lineTo(62, -7);
      ctx.lineTo(66, 6);
      ctx.lineTo(78, -3);
      ctx.lineTo(74, 17);
      ctx.quadraticCurveTo(50, 22, 26, 17);
      ctx.closePath();
      ctx.fillStyle = goldGrad;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.stroke();

      var tips = [
        [22, -3, 3.2, "#FFF08A"],
        [38, -7, 3, "#7DD3FC"],
        [50, -12, 3.9, "#FF595E"],
        [62, -7, 3, "#7DD3FC"],
        [78, -3, 3.2, "#FFF08A"]
      ];
      for (var ti = 0; ti < tips.length; ti++) {
        ctx.beginPath();
        ctx.arc(tips[ti][0], tips[ti][1], tips[ti][2], 0, Math.PI * 2);
        ctx.fillStyle = tips[ti][3];
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      ctx.fillStyle = "#F59E0B";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(26, 14);
      ctx.quadraticCurveTo(50, 19, 74, 14);
      ctx.lineTo(73, 19);
      ctx.quadraticCurveTo(50, 24, 27, 19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#38BDF8";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(50, 6.5);
      ctx.lineTo(54.6, 12);
      ctx.lineTo(50, 17.5);
      ctx.lineTo(45.4, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(36, 14.5, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = "#FF595E";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(64, 14.5, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = "#34D399";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  }

  function showScreen(name) {
    state.currentScreen = name;
    var screens = document.querySelectorAll(".screen");
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.remove("is-active");
    }
    var target = el("screen-" + name);
    if (target) {
      target.classList.add("is-active");
    }
    if (name !== "badge") {
      stopConfetti();
    }
    if (name !== "value") {
      stopComicTimers();
      stopMissionIntroTimers();
      state.missionIntroActiveKey = "";
      if (typeof activeDragCleanup === "function") {
        activeDragCleanup();
        activeDragCleanup = null;
      }
      if (state.missionShakeTimer !== null) {
        window.clearTimeout(state.missionShakeTimer);
        state.missionShakeTimer = null;
      }
      state.missionShakeIdx = null;
      state.comicGalleryMode = false;
      state.missionGalleryMode = false;
      var sv = el("screen-value");
      if (sv) {
        sv.classList.remove("is-comic-step");
        sv.classList.remove("is-gallery-comic");
        sv.classList.remove("is-situation-mission");
      }
    }
  }

  // ===== 교표 자리 생성 =====
  function createEmblemElement(extraWrapClass) {
    var wrap = document.createElement("div");
    wrap.className = "emblem-wrap" + (extraWrapClass ? " " + extraWrapClass : "");

    var box = document.createElement("div");
    box.className = "emblem-box";

    if (DATA.emblem && DATA.emblem.image) {
      box.classList.add("has-emblem-img");
      var img = document.createElement("img");
      img.src = DATA.emblem.image;
      img.alt = DATA.schoolName + " " + (DATA.emblem.label || "교표");
      img.onerror = function () {
        box.classList.remove("has-emblem-img");
        box.textContent = DATA.emblem.label || "교표";
      };
      box.appendChild(img);
    } else {
      box.textContent = (DATA.emblem && DATA.emblem.label) || "교표";
    }

    wrap.appendChild(box);
    if (DATA.emblem && DATA.emblem.image && DATA.emblem.isAiGenerated) {
      appendAiCredit(wrap);
    }
    return wrap;
  }

  // ===== 배지 자리 생성 (미획득: 흑백 / 획득: 가치 원색 + 체크) =====
  function createBadgeElement(value, sizeClass, earned, showAiCredit, labelEarnedOverride) {
    var labelEarned = typeof labelEarnedOverride === "boolean" ? labelEarnedOverride : earned;
    var displayLabel = getBadgeDisplayLabel(value, labelEarned);

    var outer = document.createElement("div");
    outer.style.display = "inline-flex";
    outer.style.flexDirection = "column";
    outer.style.alignItems = "center";

    var badge = document.createElement("div");
    badge.className = "badge-slot " + sizeClass + (earned ? " is-earned" : " is-unearned");
    badge.style.setProperty("--badge-color", value.color);
    badge.style.setProperty("--badge-text", value.textOnColor || "#111111");
    badge.setAttribute("aria-label", displayLabel + " 배지 " + (earned ? "획득" : "미획득"));

    if (value.badge && value.badge.image) {
      badge.classList.add("has-badge-img");
      var img = document.createElement("img");
      img.src = value.badge.image;
      img.alt = displayLabel + " 배지";
      img.onerror = function () {
        badge.classList.remove("has-badge-img");
        badge.textContent = displayLabel;
      };
      badge.appendChild(img);
    } else {
      var text = document.createElement("span");
      text.textContent = displayLabel;
      badge.appendChild(text);
    }

    if (earned) {
      var check = document.createElement("span");
      check.className = "badge-check-mark";
      check.textContent = "✓";
      check.setAttribute("aria-hidden", "true");
      badge.appendChild(check);
    }

    outer.appendChild(badge);
    if (showAiCredit && value.badge && value.badge.image && value.badge.isAiGenerated) {
      appendAiCredit(outer, DATA.aiBadgeCreditLabel || "배지 그림: 생성형 AI로 제작");
    }
    return outer;
  }

  // ===== 나쁜 디벗 사용 습관 몬스터 인라인 SVG (손으로 그린 도형, AI 생성물 아님) =====
  var monsterSvgSeq = 0;
  function getMonsterSvgMarkup(type, color) {
    var ink = "#1E2B4D";
    monsterSvgSeq += 1;
    var gid = "rbx-m-" + type + "-" + monsterSvgSeq;

    if (type === "agency") {
      // 레드 파이어 블록 임프 (Roblox Blocky Ember Imp)
      return (
        '<svg class="zone-monster-svg" viewBox="0 0 130 124" aria-hidden="true">' +
        '<defs>' +
        '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#FF8C8C"/>' +
        '<stop offset="50%" stop-color="' + color + '"/>' +
        '<stop offset="100%" stop-color="#C92A37"/>' +
        '</linearGradient>' +
        '</defs>' +
        '<ellipse cx="65" cy="112" rx="34" ry="7" fill="#1E2B4D" opacity="0.28"/>' +
        // 블록 불티
        '<rect x="14" y="34" width="9" height="9" rx="2" transform="rotate(14 18 38)" fill="#FFD93D" stroke="' + ink + '" stroke-width="2"/>' +
        '<rect x="107" y="42" width="8" height="8" rx="2" transform="rotate(-18 111 46)" fill="#FF9E80" stroke="' + ink + '" stroke-width="2"/>' +
        // 블록 팔
        '<rect x="16" y="48" width="16" height="32" rx="4" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3"/>' +
        '<rect x="98" y="48" width="16" height="32" rx="4" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3"/>' +
        // 블록 다리
        '<rect x="38" y="88" width="21" height="22" rx="4" fill="#9F1D2C" stroke="' + ink + '" stroke-width="3"/>' +
        '<rect x="71" y="88" width="21" height="22" rx="4" fill="#9F1D2C" stroke="' + ink + '" stroke-width="3"/>' +
        // 황금 뿔 블록
        '<polygon points="32,34 40,10 52,30" fill="#FFD93D" stroke="' + ink + '" stroke-width="2.8" stroke-linejoin="round"/>' +
        '<polygon points="98,34 90,10 78,30" fill="#FFD93D" stroke="' + ink + '" stroke-width="2.8" stroke-linejoin="round"/>' +
        // 로블록스 블록 몸통
        '<rect x="30" y="28" width="70" height="64" rx="9" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3.2"/>' +
        '<rect x="35" y="33" width="24" height="8" rx="3" fill="#FFFFFF" opacity="0.4"/>' +
        // 장난꾸러기 로블록스 얼굴
        '<rect x="42" y="48" width="14" height="14" rx="3" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.4"/>' +
        '<rect x="74" y="48" width="14" height="14" rx="3" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.4"/>' +
        '<rect x="47" y="53" width="6" height="6" rx="1.5" fill="' + ink + '"/>' +
        '<rect x="79" y="53" width="6" height="6" rx="1.5" fill="' + ink + '"/>' +
        '<path d="M40 43 L58 47" stroke="' + ink + '" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M90 43 L72 47" stroke="' + ink + '" stroke-width="3.5" stroke-linecap="round"/>' +
        '<rect x="45" y="72" width="40" height="10" rx="3" fill="' + ink + '"/>' +
        '<rect x="51" y="72" width="7" height="5" fill="#FFFFFF"/>' +
        '<rect x="72" y="72" width="7" height="5" fill="#FFFFFF"/>' +
        '</svg>'
      );
    }
    if (type === "purpose") {
      // 골드 스핀 블록 봇 (Roblox Distraction Spin-Bot)
      return (
        '<svg class="zone-monster-svg" viewBox="0 0 130 124" aria-hidden="true">' +
        '<defs>' +
        '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#FFF080"/>' +
        '<stop offset="55%" stop-color="' + color + '"/>' +
        '<stop offset="100%" stop-color="#E58D00"/>' +
        '</linearGradient>' +
        '</defs>' +
        '<ellipse cx="65" cy="112" rx="34" ry="7" fill="#1E2B4D" opacity="0.26"/>' +
        // 안테나
        '<rect x="61" y="8" width="8" height="22" rx="2" fill="#25B7FF" stroke="' + ink + '" stroke-width="2.6"/>' +
        '<rect x="56" y="4" width="18" height="12" rx="4" fill="#FF595E" stroke="' + ink + '" stroke-width="2.6"/>' +
        // 블록 다리 & 팔
        '<rect x="40" y="90" width="19" height="20" rx="4" fill="#D97706" stroke="' + ink + '" stroke-width="3"/>' +
        '<rect x="71" y="90" width="19" height="20" rx="4" fill="#D97706" stroke="' + ink + '" stroke-width="3"/>' +
        '<rect x="14" y="44" width="16" height="30" rx="4" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3"/>' +
        '<rect x="100" y="44" width="16" height="30" rx="4" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3"/>' +
        // 블록 몸통
        '<rect x="29" y="28" width="72" height="64" rx="10" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3.2"/>' +
        '<rect x="34" y="33" width="26" height="8" rx="3" fill="#FFFFFF" opacity="0.5"/>' +
        // 스크린 바이저
        '<rect x="38" y="45" width="54" height="24" rx="6" fill="#1E2B4D" stroke="#FFFFFF" stroke-width="2"/>' +
        // 빙글 딴짓 눈
        '<circle cx="53" cy="57" r="7" fill="none" stroke="#38BDF8" stroke-width="2.8"/>' +
        '<circle cx="53" cy="57" r="2.5" fill="#FFD93D"/>' +
        '<circle cx="77" cy="57" r="7" fill="none" stroke="#38BDF8" stroke-width="2.8"/>' +
        '<circle cx="77" cy="57" r="2.5" fill="#FFD93D"/>' +
        // 물결 입
        '<path d="M51 79 Q58 74 65 79 Q72 84 79 79" fill="none" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>' +
        '</svg>'
      );
    }
    if (type === "inclusion") {
      // 민트 슬라임 펫 큐브 (Roblox Pet Simulator Style Cube)
      return (
        '<svg class="zone-monster-svg" viewBox="0 0 130 124" aria-hidden="true">' +
        '<defs>' +
        '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#86EFAC"/>' +
        '<stop offset="50%" stop-color="' + color + '"/>' +
        '<stop offset="100%" stop-color="#15803D"/>' +
        '</linearGradient>' +
        '</defs>' +
        '<ellipse cx="65" cy="112" rx="36" ry="7" fill="#1E2B4D" opacity="0.26"/>' +
        // 새싹 블록
        '<rect x="61" y="18" width="8" height="16" rx="2" fill="#16A34A" stroke="' + ink + '" stroke-width="2.4"/>' +
        '<rect x="44" y="12" width="19" height="12" rx="5" fill="#86EFAC" stroke="' + ink + '" stroke-width="2.4"/>' +
        '<rect x="67" y="12" width="19" height="12" rx="5" fill="#4ADE80" stroke="' + ink + '" stroke-width="2.4"/>' +
        // 펫 큐브 몸체
        '<rect x="24" y="32" width="82" height="72" rx="18" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3.2"/>' +
        '<rect x="33" y="40" width="24" height="10" rx="5" fill="#FFFFFF" opacity="0.5"/>' +
        '<circle cx="64" cy="44" r="3" fill="#FFFFFF" opacity="0.5"/>' +
        // 토라진 큰 블록 눈
        '<rect x="39" y="54" width="18" height="18" rx="6" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.6"/>' +
        '<rect x="73" y="54" width="18" height="18" rx="6" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.6"/>' +
        '<circle cx="49" cy="64" r="4.8" fill="' + ink + '"/>' +
        '<circle cx="81" cy="64" r="4.8" fill="' + ink + '"/>' +
        '<circle cx="47" cy="61" r="1.8" fill="#FFFFFF"/>' +
        '<circle cx="79" cy="61" r="1.8" fill="#FFFFFF"/>' +
        // 볼터치 & 삐죽 입
        '<ellipse cx="34" cy="78" rx="5" ry="3" fill="#FF9EB5" opacity="0.7"/>' +
        '<ellipse cx="96" cy="78" rx="5" ry="3" fill="#FF9EB5" opacity="0.7"/>' +
        '<path d="M55 86 Q65 78 75 86" fill="none" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>' +
        '</svg>'
      );
    }
    if (type === "safety") {
      // 블루 가디언 기사 블록 (Roblox Shield Knight Block)
      return (
        '<svg class="zone-monster-svg" viewBox="0 0 130 124" aria-hidden="true">' +
        '<defs>' +
        '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#60A5FA"/>' +
        '<stop offset="50%" stop-color="' + color + '"/>' +
        '<stop offset="100%" stop-color="#1E40AF"/>' +
        '</linearGradient>' +
        '</defs>' +
        '<ellipse cx="65" cy="112" rx="34" ry="7" fill="#1E2B4D" opacity="0.28"/>' +
        // 황금 깃털 크레스트
        '<polygon points="65,6 76,24 54,24" fill="#FFD93D" stroke="' + ink + '" stroke-width="2.6" stroke-linejoin="round"/>' +
        // 어깨 블록 갑옷
        '<rect x="12" y="38" width="20" height="32" rx="5" fill="#60A5FA" stroke="' + ink + '" stroke-width="3"/>' +
        '<rect x="98" y="38" width="20" height="32" rx="5" fill="#60A5FA" stroke="' + ink + '" stroke-width="3"/>' +
        // 다리
        '<rect x="38" y="89" width="20" height="21" rx="4" fill="#1E3A8A" stroke="' + ink + '" stroke-width="3"/>' +
        '<rect x="72" y="89" width="20" height="21" rx="4" fill="#1E3A8A" stroke="' + ink + '" stroke-width="3"/>' +
        // 기사 몸통 블록
        '<rect x="28" y="24" width="74" height="68" rx="9" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3.2"/>' +
        '<rect x="34" y="29" width="26" height="8" rx="3" fill="#FFFFFF" opacity="0.4"/>' +
        // 사이버 쉴드 바이저
        '<rect x="38" y="42" width="54" height="22" rx="5" fill="#1E2B4D" stroke="#93C5FD" stroke-width="2.2"/>' +
        '<rect x="46" y="48" width="12" height="10" rx="2.5" fill="#38BDF8"/>' +
        '<rect x="72" y="48" width="12" height="10" rx="2.5" fill="#38BDF8"/>' +
        // 지그재그 가드 입
        '<path d="M44 77 L54 71 L65 77 L76 71 L86 77" fill="none" stroke="#DBEAFE" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>' +
        '</svg>'
      );
    }
    // transparency: 퍼플 위저드 블록 유령 (Roblox Mirage Wizard)
    return (
      '<svg class="zone-monster-svg" viewBox="0 0 130 124" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#C084FC"/>' +
      '<stop offset="50%" stop-color="' + color + '"/>' +
      '<stop offset="100%" stop-color="#581C87"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<ellipse cx="65" cy="112" rx="34" ry="7" fill="#1E2B4D" opacity="0.26"/>' +
      // 떠 있는 마법 큐브
      '<rect x="100" y="54" width="18" height="18" rx="4" transform="rotate(20 109 63)" fill="#FFD93D" stroke="' + ink + '" stroke-width="2.4"/>' +
      // 블록 몸체 (아래 물결)
      '<path d="M30 40 Q30 30 42 30 L88 30 Q100 30 100 40 L100 96 L84 86 L72 98 L60 86 L48 98 L30 88 Z" fill="url(#' + gid + ')" stroke="' + ink + '" stroke-width="3.2" stroke-linejoin="round"/>' +
      '<rect x="36" y="36" width="22" height="7" rx="3" fill="#FFFFFF" opacity="0.4"/>' +
      // 마법사 모자
      '<ellipse cx="65" cy="30" rx="42" ry="9" fill="#581C87" stroke="' + ink + '" stroke-width="2.8"/>' +
      '<polygon points="44,28 66,4 86,28" fill="#7E22CE" stroke="' + ink + '" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<polygon points="64,12 66.5,17 72,17.5 67.8,21 69,26 64,23 59,26 60.2,21 56,17.5 61.5,17" fill="#FFD93D" stroke="' + ink + '" stroke-width="1.4" stroke-linejoin="round"/>' +
      // 장난 눈 & 오~ 입
      '<rect x="44" y="50" width="14" height="16" rx="5" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.4"/>' +
      '<rect x="72" y="50" width="14" height="16" rx="5" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.4"/>' +
      '<circle cx="51" cy="59" r="3.8" fill="' + ink + '"/>' +
      '<circle cx="79" cy="59" r="3.8" fill="' + ink + '"/>' +
      '<ellipse cx="65" cy="76" rx="6" ry="6" fill="' + ink + '"/>' +
      '</svg>'
    );
  }

  function createMonsterVisual(value) {
    var wrap = document.createElement("div");
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.alignItems = "center";

    if (value.monster && value.monster.image) {
      var isValRevealed = isValueRevealed(value);
      var img = document.createElement("img");
      img.src = value.monster.image;
      img.alt = getValueDisplayName(value, isValRevealed) + " 몬스터";
      img.className = "zone-monster-img";
      img.onerror = function () {
        wrap.innerHTML = getMonsterSvgMarkup(value.monsterType, value.color);
      };
      wrap.appendChild(img);
      if (value.monster.isAiGenerated) {
        appendAiCredit(wrap);
      }
    } else {
      wrap.innerHTML = getMonsterSvgMarkup(value.monsterType, value.color);
    }
    return wrap;
  }

  // ===== 1. 시작 화면 렌더링 =====
  function animateBadgeCountUp(targetEl, fromCount, toCount, formatText) {
    if (!targetEl) return;
    if (state.progressTimer !== null) {
      window.clearTimeout(state.progressTimer);
      state.progressTimer = null;
    }
    var safeFrom = Math.max(0, Math.min(fromCount, toCount));
    if (prefersReducedMotion() || safeFrom === toCount) {
      targetEl.textContent = formatText(toCount);
      return;
    }
    var current = safeFrom;
    targetEl.textContent = formatText(current);
    targetEl.classList.remove("is-counting");

    function step() {
      current += 1;
      targetEl.textContent = formatText(current);
      targetEl.classList.remove("is-counting");
      void targetEl.offsetWidth;
      targetEl.classList.add("is-counting");
      if (current < toCount) {
        state.progressTimer = window.setTimeout(step, 180);
      } else {
        state.progressTimer = null;
      }
    }
    state.progressTimer = window.setTimeout(step, 140);
  }

  function createMysteryBadgeElement(value, displayLabel) {
    var outer = document.createElement("div");
    outer.style.display = "inline-flex";
    outer.style.flexDirection = "column";
    outer.style.alignItems = "center";

    var badge = document.createElement("div");
    badge.className = "badge-slot badge-slot-preview has-badge-img is-mystery";
    badge.setAttribute("aria-label", displayLabel + " 숨겨진 배지");

    if (value.badge && value.badge.maskImage) {
      var img = document.createElement("img");
      img.src = value.badge.maskImage;
      img.alt = "";
      badge.appendChild(img);
    }

    var q = document.createElement("span");
    var shapeClass = "";
    if (value.id === "agency") shapeClass = " is-star";
    else if (value.id === "inclusion") shapeClass = " is-heart";
    else if (value.id === "safety") shapeClass = " is-shield";
    q.className = "badge-mystery-overlay" + shapeClass;
    q.textContent = "???";
    badge.appendChild(q);

    outer.appendChild(badge);
    var pvLabel = document.createElement("span");
    pvLabel.className = "badge-preview-label";
    pvLabel.textContent = displayLabel;
    outer.appendChild(pvLabel);
    return outer;
  }

  function renderStartScreen() {
    el("start-guideline-notice").textContent = DATA.guidelineNotice;
    el("start-school-name").textContent = DATA.schoolName;
    var startTitleEl = el("start-title");
    startTitleEl.innerHTML = "";
    startTitleEl.setAttribute("data-text", DATA.promiseTitle);
    var startTitleGrad = document.createElement("span");
    startTitleGrad.className = "start-title-grad";
    startTitleGrad.textContent = DATA.promiseTitle;
    startTitleEl.appendChild(startTitleGrad);
    el("start-subtitle").textContent = DATA.startSubtitle;

    if (DATA.backgroundImage && DATA.backgroundImage.image) {
      var bgImgs = document.querySelectorAll(".bg-photo");
      for (var bgIdx = 0; bgIdx < bgImgs.length; bgIdx++) {
        bgImgs[bgIdx].src = DATA.backgroundImage.image;
      }
      var creditEl = el("start-bg-credit");
      if (creditEl) {
        creditEl.hidden = !DATA.backgroundImage.isAiGenerated;
        creditEl.textContent = DATA.backgroundImage.creditText || "배경 그림: " + (DATA.aiCreditLabel || "생성형 AI로 제작");
      }
    }

    var emblemSlot = el("start-emblem-slot");
    emblemSlot.innerHTML = "";
    emblemSlot.appendChild(createEmblemElement(""));

    var preview = el("start-badge-preview");
    preview.innerHTML = "";
    var hasRevealedAiBadge = false;
    for (var i = 0; i < DATA.values.length; i++) {
      var pv = DATA.values[i];
      var isPvEarned = !!state.earnedIds[pv.id];
      var isPvRevealed = isValueRevealed(pv);
      var pvLabelText = getBadgeDisplayLabel(pv, isPvRevealed);
      if (!isPvEarned && pv.badge && pv.badge.maskImage) {
        preview.appendChild(createMysteryBadgeElement(pv, pvLabelText));
      } else {
        var badgeWrap = createBadgeElement(pv, "badge-slot-preview", true, false, isPvRevealed);
        if (pv.badge && pv.badge.image) {
          if (pv.badge.isAiGenerated) hasRevealedAiBadge = true;
          var pvLabel = document.createElement("span");
          pvLabel.className = "badge-preview-label";
          pvLabel.textContent = pvLabelText;
          badgeWrap.appendChild(pvLabel);
        }
        preview.appendChild(badgeWrap);
      }
    }
    var startBadgeCredit = el("start-badge-credit");
    if (startBadgeCredit) {
      startBadgeCredit.textContent = DATA.aiBadgeCreditLabel || "배지 그림: 생성형 AI로 제작";
      startBadgeCredit.hidden = !hasRevealedAiBadge;
    }
  }

  // ===== 2. 마을 월드 맵 렌더링 =====
  function renderMapScreen() {
    var hudEmblem = el("hud-emblem-slot");
    hudEmblem.innerHTML = "";
    hudEmblem.appendChild(createEmblemElement("emblem-wrap-sm"));
    el("hud-title").textContent = DATA.promiseTitle;

    var hudBadges = el("hud-badges");
    hudBadges.innerHTML = "";
    for (var i = 0; i < DATA.values.length; i++) {
      var v = DATA.values[i];
      var earned = !!state.earnedIds[v.id];
      hudBadges.appendChild(createBadgeElement(v, "badge-slot-hud", earned, false));
    }

    var earnedCount = getEarnedCount();
    var prevCount = state.lastHudEarnedCount;
    var progressEl = el("hud-progress-text");
    animateBadgeCountUp(progressEl, prevCount, earnedCount, function (n) {
      return n + " / " + DATA.values.length;
    });
    state.lastHudEarnedCount = earnedCount;

    var certBtn = el("btn-open-cert");
    var allDone = earnedCount === DATA.values.length;
    certBtn.disabled = !allDone;
    certBtn.textContent = allDone ? "다짐서 완성!" : "다짐서";
    certBtn.classList.toggle("is-ready-glow", allDone);

    var guideText = el("map-guide-text");
    if (allDone) {
      guideText.textContent = "모든 몬스터를 물리쳤어요! 오른쪽 위 '다짐서 완성!' 버튼을 눌러 보세요.";
    } else {
      guideText.textContent = "몬스터를 눌러 약속을 지키고 배지 " + DATA.values.length + "개를 모두 모아 보세요!";
    }

    // 5개 구역을 잇는 모험길 (점선 + 깬 구역까지 황금색 점등)
    var trailSvg = el("map-trail-svg");
    if (trailSvg) {
      var trailParts = [];
      for (var t = 0; t < DATA.values.length - 1; t++) {
        var a = DATA.values[t].mapPos;
        var b = DATA.values[t + 1].mapPos;
        var mx = (a.x + b.x) / 2;
        var my = (a.y + b.y) / 2 + (t % 2 === 0 ? -5 : 5);
        var dStr = "M " + a.x + " " + (a.y + 3) + " Q " + mx + " " + (my + 3) + " " + b.x + " " + (b.y + 3);
        trailParts.push('<path class="map-trail-outline" d="' + dStr + '"/>');
        trailParts.push('<path class="map-trail-base" d="' + dStr + '"/>');
        if (state.earnedIds[DATA.values[t].id]) {
          trailParts.push('<path class="map-trail-lit" d="' + dStr + '"/>');
        }
      }
      trailSvg.innerHTML = trailParts.join("");
    }

    // 5개 구역(몬스터 or 배지 깃발)
    var zones = el("map-zones");
    zones.innerHTML = "";
    for (var j = 0; j < DATA.values.length; j++) {
      (function (val) {
        var isEarned = !!state.earnedIds[val.id];
        var displayName = getValueDisplayName(val, isValueRevealed(val));
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "map-zone-btn" + (isEarned ? " is-cleared" : "");
        btn.style.left = val.mapPos.x + "%";
        btn.style.top = val.mapPos.y + "%";
        btn.setAttribute(
          "aria-label",
          val.order + "번 " + displayName + (isEarned ? " 완료, 다시 보기" : " 도전하기")
        );

        var stage = document.createElement("div");
        stage.className = "zone-monster-stage";
        if (isEarned) {
          var flag = document.createElement("div");
          flag.className = "zone-flag-pole";
          flag.appendChild(createBadgeElement(val, "badge-slot-flag", true, false));
          var stick = document.createElement("div");
          stick.className = "zone-pole-stick";
          flag.appendChild(stick);
          stage.appendChild(flag);
        } else {
          stage.appendChild(createMonsterVisual(val));
          var alertDot = document.createElement("span");
          alertDot.className = "zone-alert-badge";
          alertDot.setAttribute("aria-hidden", "true");
          alertDot.textContent = "!";
          stage.appendChild(alertDot);
        }

        var plate = document.createElement("div");
        plate.className = "zone-plate";

        var plateTop = document.createElement("div");
        plateTop.className = "zone-plate-top";

        var swatch = document.createElement("span");
        swatch.className = "zone-color-swatch";
        swatch.style.background = isEarned ? val.color : "#C9CFD8";

        var label = document.createElement("span");
        label.textContent = val.order + ". " + displayName;

        plateTop.appendChild(swatch);
        plateTop.appendChild(label);

        var plateSub = document.createElement("span");
        plateSub.className = "zone-plate-sub";
        plateSub.textContent = isEarned ? "배지 획득 · 다시 보기" : "눌러서 도전하기";

        plate.appendChild(plateTop);
        plate.appendChild(plateSub);

        btn.appendChild(stage);
        btn.appendChild(plate);

        btn.addEventListener("click", function () {
          handleZoneClick(val);
        });

        zones.appendChild(btn);
      })(DATA.values[j]);
    }

    var player = el("map-player");
    player.style.left = state.playerPos.x + "%";
    player.style.top = state.playerPos.y + "%";
  }

  function handleZoneClick(val) {
    if (state.isMoving) return;
    state.isMoving = true;
    playSfx("step");

    var dust = el("map-dust-puff");
    if (dust && !prefersReducedMotion()) {
      dust.style.left = state.playerPos.x + "%";
      dust.style.top = state.playerPos.y + "%";
      dust.classList.remove("is-puffing");
      void dust.offsetWidth;
      dust.classList.add("is-puffing");
    }

    var offsetX = val.mapPos.x > 60 ? -8 : 8;
    state.playerPos = { x: val.mapPos.x + offsetX, y: val.mapPos.y + 4 };
    var player = el("map-player");
    player.style.left = state.playerPos.x + "%";
    player.style.top = state.playerPos.y + "%";
    if (!prefersReducedMotion()) {
      player.classList.remove("is-jumping");
      void player.offsetWidth;
      player.classList.add("is-jumping");
    }

    var delay = prefersReducedMotion() ? 0 : 340;
    window.setTimeout(function () {
      state.isMoving = false;
      if (player) player.classList.remove("is-jumping");
      openValueFlow(val.id);
    }, delay);
  }

  // ===== 3. 가치 학습 화면 (만화 → 설명 → 미션 → 약속) =====
  function isSituationMissionType(mission) {
    if (!mission) return false;
    return (
      mission.type === "order" ||
      mission.type === "app-select" ||
      mission.type === "rewrite" ||
      mission.type === "spot-mask" ||
      mission.type === "drag-match"
    );
  }

  function hasMissionData(val) {
    if (!val || !val.mission) return false;
    if (isSituationMissionType(val.mission)) {
      return true;
    }
    return Array.isArray(val.mission.choices) && val.mission.choices.length > 0;
  }

  function getAvailableSteps(val) {
    var list = [];
    if (Array.isArray(val.comic) && val.comic.length > 0) {
      list.push("comic");
    }
    list.push("description");
    if (hasMissionData(val)) {
      list.push("mission");
    }
    list.push("promises");
    return list;
  }

  function openValueFlow(valueId) {
    var val = getValueById(valueId);
    if (!val) return;
    state.activeValueId = valueId;
    var available = getAvailableSteps(val);
    state.activeStepKey = available[0]; // 만화가 비어 있으면 'description'부터 시작
    state.missionFeedback = "";
    state.missionSelectedIdx = null;
    if (state.missionShakeTimer !== null) {
      window.clearTimeout(state.missionShakeTimer);
      state.missionShakeTimer = null;
    }
    state.missionShakeIdx = null;
    if (!state.checkedPromises[valueId]) {
      state.checkedPromises[valueId] = val.promises.map(function () {
        return false;
      });
    }
    renderValueScreen();
    showScreen("value");
  }

  function renderValueScreen() {
    var val = getValueById(state.activeValueId);
    if (!val) return;

    var available = getAvailableSteps(val);
    var curIdx = available.indexOf(state.activeStepKey);
    if (curIdx < 0) {
      curIdx = 0;
      state.activeStepKey = available[0];
    }

    var screenValue = el("screen-value");
    if (screenValue) {
      screenValue.style.setProperty("--value-accent", val.color);
      screenValue.style.setProperty("--value-accent-text", val.textOnColor || "#111111");
      screenValue.style.setProperty("--value-light-bg", val.lightBg || "#F5F9FF");
    }

    var isValRevealed = isValueRevealed(val);
    var isAnyGallery = !!(state.comicGalleryMode || state.missionGalleryMode);
    var displayValName = getValueDisplayName(val, isValRevealed);
    if (state.comicGalleryMode) {
      el("value-header-title").textContent = val.order + ". " + displayValName + " 만화";
    } else if (state.missionGalleryMode) {
      el("value-header-title").textContent = val.order + ". " + displayValName + " 미션";
    } else {
      el("value-header-title").textContent = val.order + ". " + displayValName;
    }

    var backMapBtn = el("btn-value-back-map");
    if (backMapBtn) {
      backMapBtn.textContent = isAnyGallery ? "← 모아보기" : "← 맵으로";
    }

    // 상단 진행 단계 표시 (만화/미션 모아보기에서는 숨김)
    var track = el("value-step-track");
    track.innerHTML = "";
    track.hidden = isAnyGallery;
    for (var i = 0; i < STEP_META.length; i++) {
      var meta = STEP_META[i];
      var node = document.createElement("span");
      node.className = "step-node";
      var availIdx = available.indexOf(meta.key);
      if (availIdx === -1) {
        node.classList.add("is-skipped");
        node.textContent = meta.label + " (준비 중)";
      } else if (availIdx < curIdx) {
        node.classList.add("is-done");
        node.textContent = meta.label + " ✓";
      } else if (availIdx === curIdx) {
        node.classList.add("is-current");
        node.textContent = meta.label;
      } else {
        node.textContent = meta.label;
      }
      track.appendChild(node);

      if (i < STEP_META.length - 1) {
        var arrow = document.createElement("span");
        arrow.className = "step-arrow";
        arrow.textContent = "→";
        arrow.setAttribute("aria-hidden", "true");
        track.appendChild(arrow);
      }
    }

    var body = el("value-body");
    body.innerHTML = "";

    var prevBtn = el("btn-value-prev");
    var nextBtn = el("btn-value-next");
    var hint = el("value-footer-hint");

    prevBtn.textContent = state.missionGalleryMode ? "← 모아보기" : (curIdx === 0 ? "← 맵으로" : "이전");
    nextBtn.disabled = false;
    nextBtn.classList.remove("is-bounce-hint");

    stopComicTimers();
    if (state.activeStepKey !== "mission") {
      stopMissionIntroTimers();
      state.missionIntroActiveKey = "";
    }
    if (typeof activeDragCleanup === "function") {
      activeDragCleanup();
      activeDragCleanup = null;
    }
    var isSituationMission = state.activeStepKey === "mission" && isSituationMissionType(val.mission);
    var screenValueEl = el("screen-value");
    if (screenValueEl) {
      screenValueEl.classList.toggle("is-comic-step", state.activeStepKey === "comic");
      screenValueEl.classList.toggle("is-gallery-comic", !!state.comicGalleryMode);
      screenValueEl.classList.toggle("is-situation-mission", !!isSituationMission);
    }

    if (state.activeStepKey === "comic") {
      state.comicPanelIdx = 0;
      renderComicBody(body, val);
    } else if (state.activeStepKey === "description") {
      renderDescriptionBody(body, val);
      nextBtn.textContent = available.indexOf("mission") !== -1 ? "미션 도전 →" : "약속 체크 →";
      hint.textContent = "내용을 잘 읽고 다음 버튼을 눌러 주세요.";
    } else if (state.activeStepKey === "mission") {
      renderMissionBody(body, val);
      var mCtx = getMissionCtx();
      var solved = !!mCtx.solved[val.id];
      nextBtn.textContent = "약속 체크 →";
      nextBtn.disabled = !solved;
      if (state.missionGalleryMode) {
        hint.textContent = "모아보기에서는 배지 진행에 영향을 주지 않아요.";
      } else if (isSituationMission) {
        hint.textContent = solved ? "미션 완료! 아래 '약속 보러 가기'를 눌러 주세요." : "화면을 보고 알맞은 행동을 직접 해 보세요.";
      } else {
        hint.textContent = solved ? "미션 성공! 약속 체크로 넘어가세요." : "알맞은 답을 골라 몬스터를 물리쳐 주세요.";
      }
    } else if (state.activeStepKey === "promises") {
      renderPromisesBody(body, val);
      var checks = state.checkedPromises[val.id] || [];
      var checkedCount = checks.filter(Boolean).length;
      var allChecked = checks.length > 0 && checkedCount === checks.length;
      nextBtn.textContent = state.earnedIds[val.id] ? "배지 다시 보기" : "배지 받기!";
      nextBtn.disabled = !allChecked;
      hint.textContent = allChecked
        ? "모든 약속에 체크했어요! 배지를 받아 보세요."
        : "약속 " + checks.length + "개에 모두 체크해 주세요. (" + checkedCount + " / " + checks.length + ")";
    }
  }

  function renderComicBody(body, val) {
    stopComicTimers();
    var panels = val.comic || [];
    if (panels.length === 0) {
      if (state.comicGalleryMode) {
        renderComicHubScreen();
        showScreen("comic-hub");
      } else {
        state.activeStepKey = "description";
        renderValueScreen();
      }
      return;
    }

    var SILENT_DURATION_MS = 6000;
    var viewer = document.createElement("div");
    viewer.className = "comic-viewer";

    var stageSlot = document.createElement("div");
    stageSlot.className = "comic-stage-slot";
    var stageFrame = document.createElement("div");
    stageFrame.className = "comic-stage-frame";
    var img = document.createElement("img");
    img.className = "comic-stage-img";
    img.alt = "핵심 가치 만화";
    stageFrame.appendChild(img);
    stageSlot.appendChild(stageFrame);

    var dialogBox = document.createElement("div");
    dialogBox.className = "comic-dialogue-box";
    var speakerEl = document.createElement("div");
    speakerEl.className = "comic-dialogue-speaker";
    var textEl = document.createElement("div");
    textEl.className = "comic-dialogue-text";
    dialogBox.appendChild(speakerEl);
    dialogBox.appendChild(textEl);

    var progressTrack = document.createElement("div");
    progressTrack.className = "comic-progress-track";
    progressTrack.setAttribute("aria-label", "만화 진행 바");
    var progressFill = document.createElement("div");
    progressFill.className = "comic-progress-fill";
    progressTrack.appendChild(progressFill);

    var controls = document.createElement("div");
    controls.className = "comic-controls";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "만화 재생 조작");

    var pauseBtn = document.createElement("button");
    pauseBtn.type = "button";
    pauseBtn.className = "nb-btn nb-btn-sm nb-btn-white comic-ctrl-btn";
    pauseBtn.setAttribute("aria-pressed", "false");
    pauseBtn.textContent = "⏸ 일시정지";

    var counterEl = document.createElement("span");
    counterEl.className = "comic-panel-counter";
    counterEl.textContent = "1 / " + panels.length;

    controls.appendChild(pauseBtn);
    controls.appendChild(counterEl);

    var creditEl = document.createElement("p");
    creditEl.className = "comic-ai-credit";
    creditEl.textContent = DATA.aiComicCreditLabel || "그림·목소리: 생성형 AI로 제작";

    viewer.appendChild(stageSlot);
    viewer.appendChild(dialogBox);
    viewer.appendChild(progressTrack);
    viewer.appendChild(controls);
    viewer.appendChild(creditEl);
    body.appendChild(viewer);

    var isPaused = false;
    var silentElapsedMs = 0;

    function updateControlUI() {
      var idx = state.comicPanelIdx;
      counterEl.textContent = (idx + 1) + " / " + panels.length;
      pauseBtn.classList.toggle("is-paused", isPaused);
      pauseBtn.setAttribute("aria-pressed", isPaused ? "true" : "false");
      pauseBtn.textContent = isPaused ? "▶ 재생" : "⏸ 일시정지";
    }

    function clearStepTimersOnly() {
      if (state.comicTimer !== null) {
        window.clearTimeout(state.comicTimer);
        state.comicTimer = null;
      }
      if (state.comicProgressTimer !== null) {
        window.clearInterval(state.comicProgressTimer);
        state.comicProgressTimer = null;
      }
    }

    function finishComic() {
      isPaused = false;
      stopComicTimers();
      if (state.currentScreen !== "value" || state.activeStepKey !== "comic") return;
      if (state.comicGalleryMode) {
        renderComicHubScreen();
        showScreen("comic-hub");
      } else {
        state.activeStepKey = "description";
        renderValueScreen();
      }
    }

    function advanceAfterPanel(idx) {
      if (state.currentScreen !== "value" || state.activeStepKey !== "comic") {
        stopComicTimers();
        return;
      }
      if (idx + 1 < panels.length) {
        showPanel(idx + 1);
      } else {
        finishComic();
      }
    }

    function startSilentAdvance(idx, basePct, stepPct, alreadyElapsedMs) {
      clearStepTimersOnly();
      silentElapsedMs = Math.max(0, alreadyElapsedMs || 0);
      var remaining = Math.max(120, SILENT_DURATION_MS - silentElapsedMs);
      var startedAt = Date.now() - silentElapsedMs;
      state.comicProgressTimer = window.setInterval(function () {
        if (isPaused) return;
        silentElapsedMs = Math.min(SILENT_DURATION_MS, Date.now() - startedAt);
        var ratio = Math.min(1, silentElapsedMs / SILENT_DURATION_MS);
        progressFill.style.width = (basePct + stepPct * ratio) + "%";
      }, 80);
      state.comicTimer = window.setTimeout(function () {
        if (!isPaused) advanceAfterPanel(idx);
      }, remaining);
    }

    function startAudioAdvance(idx, item, basePct, stepPct) {
      stopComicAudio();
      clearStepTimersOnly();
      var audio = new Audio(item.audio);
      state.comicAudio = audio;
      var finished = false;
      var startedAt = Date.now();

      function fallbackToSilent() {
        if (finished || state.comicAudio !== audio) return;
        stopComicAudio();
        if (!isPaused) startSilentAdvance(idx, basePct, stepPct, 0);
      }

      audio.onerror = fallbackToSilent;
      audio.onended = function () {
        if (finished || state.comicAudio !== audio) return;
        finished = true;
        progressFill.style.width = (basePct + stepPct) + "%";
        if (state.comicProgressTimer !== null) {
          window.clearInterval(state.comicProgressTimer);
          state.comicProgressTimer = null;
        }
        if (!isPaused) {
          state.comicTimer = window.setTimeout(function () {
            if (!isPaused) advanceAfterPanel(idx);
          }, 420);
        }
      };

      state.comicProgressTimer = window.setInterval(function () {
        if (isPaused || state.comicAudio !== audio) return;
        var ratio = 0;
        if (audio.duration && isFinite(audio.duration) && audio.duration > 0) {
          ratio = Math.min(1, audio.currentTime / audio.duration);
        } else {
          ratio = Math.min(0.95, (Date.now() - startedAt) / 3500);
        }
        progressFill.style.width = (basePct + stepPct * ratio) + "%";
      }, 80);

      if (!isPaused) {
        var playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(fallbackToSilent);
        }
      }
    }

    pauseBtn.addEventListener("click", function () {
      var idx = state.comicPanelIdx;
      var item = panels[idx];
      if (!item) return;
      var basePct = (idx / panels.length) * 100;
      var stepPct = (1 / panels.length) * 100;
      isPaused = !isPaused;
      if (isPaused) {
        clearStepTimersOnly();
        if (state.comicAudio && typeof state.comicAudio.pause === "function") {
          try { state.comicAudio.pause(); } catch (_err) {}
        }
        if (state.comicTypeTimer !== null) {
          window.clearInterval(state.comicTypeTimer);
          state.comicTypeTimer = null;
        }
        textEl.textContent = String(item.line || item.caption || "");
      } else {
        if (state.soundEnabled && state.comicAudio && item.audio) {
          try {
            var rp = state.comicAudio.play();
            if (rp && typeof rp.catch === "function") {
              rp.catch(function () {
                startSilentAdvance(idx, basePct, stepPct, silentElapsedMs);
              });
            }
          } catch (_err) {
            startSilentAdvance(idx, basePct, stepPct, silentElapsedMs);
          }
          var audioRef = state.comicAudio;
          state.comicProgressTimer = window.setInterval(function () {
            if (isPaused || state.comicAudio !== audioRef) return;
            if (audioRef.duration && isFinite(audioRef.duration) && audioRef.duration > 0) {
              progressFill.style.width = (basePct + stepPct * Math.min(1, audioRef.currentTime / audioRef.duration)) + "%";
            }
          }, 80);
        } else if (state.soundEnabled && item.audio) {
          startAudioAdvance(idx, item, basePct, stepPct);
        } else {
          startSilentAdvance(idx, basePct, stepPct, silentElapsedMs);
        }
      }
      updateControlUI();
    });

    state.switchComicSoundMode = function () {
      if (state.currentScreen !== "value" || state.activeStepKey !== "comic") return;
      var idx = state.comicPanelIdx;
      var item = panels[idx];
      if (!item) return;
      var basePct = (idx / panels.length) * 100;
      var stepPct = (1 / panels.length) * 100;
      if (isPaused) {
        if (!state.soundEnabled) stopComicAudio();
        return;
      }
      if (state.soundEnabled && item.audio) {
        startAudioAdvance(idx, item, basePct, stepPct);
      } else {
        stopComicAudio();
        startSilentAdvance(idx, basePct, stepPct, 0);
      }
    };

    function showPanel(idx) {
      stopComicTimers();
      isPaused = false;
      silentElapsedMs = 0;
      state.comicPanelIdx = idx;
      var item = panels[idx];
      if (!item) {
        finishComic();
        return;
      }

      if (item.image) {
        img.src = item.image;
      }
      creditEl.hidden = !item.isAiGenerated;
      creditEl.textContent = item.audio
        ? (DATA.aiComicCreditLabel || "그림·목소리: 생성형 AI로 제작")
        : ("그림: " + (DATA.aiCreditLabel || "생성형 AI로 제작"));

      speakerEl.textContent = item.speaker || "";
      speakerEl.hidden = !item.speaker;

      var fullLine = String(item.line || item.caption || "");
      textEl.textContent = "";
      var charIdx = 0;
      if (prefersReducedMotion() || fullLine.length === 0) {
        textEl.textContent = fullLine;
      } else {
        state.comicTypeTimer = window.setInterval(function () {
          charIdx += 1;
          textEl.textContent = fullLine.slice(0, charIdx);
          if (charIdx >= fullLine.length) {
            window.clearInterval(state.comicTypeTimer);
            state.comicTypeTimer = null;
          }
        }, 62);
      }

      var basePct = (idx / panels.length) * 100;
      var stepPct = (1 / panels.length) * 100;
      progressFill.style.width = basePct + "%";

      updateControlUI();

      if (state.soundEnabled && item.audio) {
        startAudioAdvance(idx, item, basePct, stepPct);
      } else {
        startSilentAdvance(idx, basePct, stepPct, 0);
      }
      var nextBtnRef = el("btn-value-next");
      if (nextBtnRef && !state.comicGalleryMode) {
        nextBtnRef.classList.toggle("is-bounce-hint", idx === panels.length - 1);
      }
    }

    showPanel(0);
  }

  function renderDescriptionBody(body, val) {
    var layout = document.createElement("div");
    layout.className = "desc-layout";

    var side = document.createElement("div");
    side.className = "desc-side";
    side.style.background = val.lightBg || "#F5F9FF";

    var mWrap = document.createElement("div");
    mWrap.className = "desc-side-monster";
    mWrap.appendChild(createMonsterVisual(val));

    var isEarned = !!state.earnedIds[val.id];
    var isRevealed = isValueRevealed(val);
    var displayName = getValueDisplayName(val, isRevealed);

    var mName = document.createElement("p");
    mName.className = "desc-side-name";
    mName.textContent = isRevealed ? (val.monsterName || val.name + " 몬스터") : displayName + " 몬스터";

    side.appendChild(mWrap);
    side.appendChild(mName);
    side.appendChild(createBadgeElement(val, "badge-slot-hud", isEarned, true, isRevealed));

    var content = document.createElement("div");
    content.className = "desc-content";

    var kicker = document.createElement("p");
    kicker.className = "desc-kicker";
    kicker.textContent = "핵심 가치 " + val.order + " / " + DATA.values.length + " · 설명";

    var headingRow = document.createElement("div");
    headingRow.className = "desc-heading-row";
    var heading = document.createElement("h2");
    heading.className = "desc-heading" + (isRevealed ? " is-revealed" : "");
    heading.textContent = displayName;
    headingRow.appendChild(heading);

    if (isRevealed) {
      var revealedTag = document.createElement("span");
      revealedTag.className = "desc-revealed-tag";
      revealedTag.textContent = isEarned ? "배지 획득 완료 ✓" : "정답 공개! 🎉";
      headingRow.appendChild(revealedTag);
    }

    var box = document.createElement("div");
    box.className = "desc-box";
    box.style.background = val.lightBg || "#F8FAFC";
    box.textContent = val.description || "(설명 자리)";

    content.appendChild(kicker);
    content.appendChild(headingRow);
    content.appendChild(box);

    if (!isRevealed) {
      var revealBox = document.createElement("div");
      revealBox.className = "desc-reveal-box";

      var revealText = document.createElement("p");
      revealText.className = "desc-reveal-text";
      revealText.textContent =
        "💡 설명을 읽고 '" + (val.chosungName || val.name) + "'이 어떤 핵심 가치인지 먼저 맞혀 보세요!";

      var revealBtn = document.createElement("button");
      revealBtn.type = "button";
      revealBtn.id = "btn-reveal-value";
      revealBtn.className = "nb-btn nb-btn-accent desc-reveal-btn";
      revealBtn.textContent = "정답 확인하기";
      revealBtn.addEventListener("click", function () {
        state.revealedIds[val.id] = true;
        playSfx("correct");
        renderValueScreen();
        renderMapScreen();
        var headingEl = document.querySelector(".desc-heading");
        if (headingEl) {
          headingEl.classList.remove("is-snap-pop");
          void headingEl.offsetWidth;
          headingEl.classList.add("is-snap-pop");
        }
      });

      revealBox.appendChild(revealText);
      revealBox.appendChild(revealBtn);
      content.appendChild(revealBox);
    }

    layout.appendChild(side);
    layout.appendChild(content);
    body.appendChild(layout);
  }

  function getMissionCtx() {
    if (state.missionGalleryMode) {
      return {
        solved: state.galleryMission.solved,
        orderProgress: state.galleryMission.orderProgress,
        progressMap: state.galleryMission.progressMap
      };
    }
    return {
      solved: state.missionSolved,
      orderProgress: state.missionOrderProgress,
      progressMap: state.missionProgressMap
    };
  }

  function getWrongMap() {
    if (state.missionGalleryMode) {
      if (!state.galleryMission.wrongCounts) state.galleryMission.wrongCounts = {};
      return state.galleryMission.wrongCounts;
    }
    return state.missionWrongCounts;
  }

  function triggerSnapPop(selector, index) {
    window.requestAnimationFrame(function () {
      var nodes = document.querySelectorAll(selector);
      var target = nodes[index];
      if (!target) return;
      target.classList.remove("is-snap-pop");
      void target.offsetWidth;
      target.classList.add("is-snap-pop");
      window.setTimeout(function () {
        target.classList.remove("is-snap-pop");
      }, 380);
    });
  }

  function triggerMissionShake(selector, index, hintText) {
    playSfx("wrong");
    if (state.activeValueId) {
      var wMap = getWrongMap();
      wMap[state.activeValueId] = (wMap[state.activeValueId] || 0) + 1;
    }
    if (state.missionShakeTimer !== null) {
      window.clearTimeout(state.missionShakeTimer);
      state.missionShakeTimer = null;
    }
    state.missionShakeIdx = null;
    state.missionFeedback = hintText || "";
    renderValueScreen();
    window.requestAnimationFrame(function () {
      state.missionShakeIdx = index;
      var nodes = document.querySelectorAll(selector);
      var target = nodes[index];
      if (target) {
        target.classList.remove("is-shake");
        void target.offsetWidth;
        target.classList.add("is-shake");
        state.missionShakeTimer = window.setTimeout(function () {
          state.missionShakeTimer = null;
          state.missionShakeIdx = null;
          target.classList.remove("is-shake");
        }, 420);
      }
    });
  }

  function createSituationShell(val, barIcon, pipNodes, isComplete, idleText) {
    var m = val.mission;
    var layout = document.createElement("div");
    layout.className = "sm-layout";

    // 1. '미션' 꼬리표와 제목
    var headRow = document.createElement("div");
    headRow.className = "sm-head-row";
    var kicker = document.createElement("span");
    kicker.className = "mission-kicker sm-kicker";
    kicker.textContent = m.kicker || "미션";
    var titleEl = document.createElement("h2");
    titleEl.className = "sm-title";
    titleEl.textContent = m.title || "";
    headRow.appendChild(kicker);
    headRow.appendChild(titleEl);
    layout.appendChild(headRow);

    // 2. 상황 한 문장 + 지시 한 문장(굵고 크게)
    var promptBox = document.createElement("div");
    promptBox.className = "sm-prompt-box";
    var sitEl = document.createElement("p");
    sitEl.className = "sm-situation";
    sitEl.textContent = m.situation || "";
    var instEl = document.createElement("p");
    instEl.className = "sm-instruction";
    instEl.textContent = m.instruction || "";
    promptBox.appendChild(sitEl);
    promptBox.appendChild(instEl);
    layout.appendChild(promptBox);

    // 3. 조작 화면: 진짜 디벗 화면처럼 보이는 카드 하나
    var divotFrame = document.createElement("div");
    divotFrame.className = "sm-divot-card";

    var divotBar = document.createElement("div");
    divotBar.className = "sm-divot-bar";

    var divotTitle = document.createElement("div");
    divotTitle.className = "sm-divot-title";
    divotTitle.textContent = (barIcon || "💻") + " " + (m.screenTitle || "디벗 화면");

    var stepPips = document.createElement("div");
    stepPips.className = "sm-step-pips";
    for (var p = 0; p < pipNodes.length; p++) {
      stepPips.appendChild(pipNodes[p]);
    }

    divotBar.appendChild(divotTitle);
    divotBar.appendChild(stepPips);
    divotFrame.appendChild(divotBar);
    layout.appendChild(divotFrame);

    // 4. 결과 칸
    var resultBox = document.createElement("div");
    resultBox.className = "sm-result-box";

    if (isComplete) {
      resultBox.classList.add("is-complete");
      var resTextWrap = document.createElement("div");
      resTextWrap.className = "sm-result-text-wrap";

      var doneTag = document.createElement("span");
      doneTag.className = "sm-done-tag";
      doneTag.textContent = "미션 완료!";

      var learnedEl = document.createElement("p");
      learnedEl.className = "sm-learned-text";
      learnedEl.textContent = m.learned || "";

      var doneHead = document.createElement("div");
      doneHead.style.display = "flex";
      doneHead.style.alignItems = "center";
      doneHead.style.flexWrap = "wrap";
      doneHead.appendChild(doneTag);
      if (!getWrongMap()[val.id]) {
        var firstTry = document.createElement("span");
        firstTry.className = "sm-first-try-badge";
        firstTry.textContent = "⭐ 한 번에 성공!";
        doneHead.appendChild(firstTry);
      }

      resTextWrap.appendChild(doneHead);
      resTextWrap.appendChild(learnedEl);

      var goBtn = document.createElement("button");
      goBtn.type = "button";
      goBtn.className = "nb-btn nb-btn-primary sm-go-btn";
      if (state.missionGalleryMode) {
        goBtn.textContent = "← 미션 모아보기";
        goBtn.addEventListener("click", function () {
          renderMissionHubScreen();
          showScreen("mission-hub");
        });
      } else {
        goBtn.textContent = "약속 보러 가기";
        goBtn.addEventListener("click", function () {
          state.activeStepKey = "promises";
          renderValueScreen();
        });
      }

      resultBox.appendChild(resTextWrap);
      resultBox.appendChild(goBtn);
    } else if (state.missionFeedback) {
      resultBox.classList.add("is-hint");
      var hintLine = document.createElement("p");
      hintLine.className = "sm-hint-text";
      hintLine.textContent = "💡 " + state.missionFeedback;
      resultBox.appendChild(hintLine);
    } else {
      resultBox.classList.add("is-idle");
      var idleLine = document.createElement("p");
      idleLine.className = "sm-idle-text";
      idleLine.textContent = idleText || "";
      resultBox.appendChild(idleLine);
    }

    layout.appendChild(resultBox);

    var introKey = val.id + "|" + (state.missionGalleryMode ? "g" : "m");
    var shouldPlayIntro = !isComplete && !prefersReducedMotion() && state.missionIntroActiveKey !== introKey;
    if (shouldPlayIntro) {
      stopMissionIntroTimers();
      state.missionIntroActiveKey = introKey;
      layout.classList.add("is-intro-pending");
      sitEl.classList.add("sm-intro-item");
      instEl.classList.add("sm-intro-item");
      divotFrame.classList.add("sm-intro-item", "sm-intro-board");
      resultBox.classList.add("sm-intro-item");

      state.missionIntroTimers.push(window.setTimeout(function () {
        if (state.currentScreen !== "value" || state.activeStepKey !== "mission" || state.missionIntroActiveKey !== introKey) return;
        sitEl.classList.add("is-intro-visible");
        playSfx("ding1");
      }, 150));

      state.missionIntroTimers.push(window.setTimeout(function () {
        if (state.currentScreen !== "value" || state.activeStepKey !== "mission" || state.missionIntroActiveKey !== introKey) return;
        instEl.classList.add("is-intro-visible");
        playSfx("ding2");
      }, 1250));

      state.missionIntroTimers.push(window.setTimeout(function () {
        if (state.currentScreen !== "value" || state.activeStepKey !== "mission" || state.missionIntroActiveKey !== introKey) return;
        divotFrame.classList.add("is-intro-visible");
        resultBox.classList.add("is-intro-visible");
        layout.classList.remove("is-intro-pending");
        playSfx("missionReady");
      }, 2350));
    }

    return {
      layout: layout,
      divotFrame: divotFrame
    };
  }

  function renderOrderMissionBody(body, val) {
    var m = val.mission;
    var ctx = getMissionCtx();
    var steps = m.steps || [];
    var total = steps.length;
    var progress = ctx.solved[val.id] ? total : (ctx.orderProgress[val.id] || 0);
    var isComplete = progress >= total;
    if (isComplete) {
      ctx.solved[val.id] = true;
    }

    var pips = [];
    for (var s = 1; s <= total; s++) {
      var pip = document.createElement("span");
      pip.className = "sm-step-pip";
      if (s <= progress) {
        pip.classList.add("is-done");
        pip.textContent = s + "✓";
      } else if (s === progress + 1) {
        pip.classList.add("is-next");
        pip.textContent = s + "번 차례";
      } else {
        pip.textContent = String(s);
      }
      pips.push(pip);
    }

    var shell = createSituationShell(
      val,
      "💻",
      pips,
      isComplete,
      "지금 " + (progress + 1) + "번에 들어갈 카드를 디벗 화면에서 눌러 보세요!"
    );

    var orderMap = {};
    for (var idxMap = 0; idxMap < steps.length; idxMap++) {
      orderMap[steps[idxMap].order] = steps[idxMap];
    }
    var displaySeq = Array.isArray(m.displayOrder) && m.displayOrder.length === steps.length
      ? m.displayOrder
      : steps.map(function (item) { return item.order; });

    var cardsGrid = document.createElement("div");
    cardsGrid.className = "sm-order-grid";

    for (var i = 0; i < displaySeq.length; i++) {
      (function (ordNum, slotIndex) {
        var stepObj = orderMap[ordNum];
        if (!stepObj) return;
        var isMatched = stepObj.order <= progress;

        var cardBtn = document.createElement("button");
        cardBtn.type = "button";
        cardBtn.className = "sm-order-btn";
        if (slotIndex === displaySeq.length - 1 && displaySeq.length % 2 === 1) {
          cardBtn.classList.add("is-wide");
        }
        if (isMatched) {
          cardBtn.classList.add("is-matched");
          cardBtn.disabled = true;
        }

        var badgeSpan = document.createElement("span");
        badgeSpan.className = "sm-order-badge";
        badgeSpan.textContent = isMatched ? String(stepObj.order) + "✓" : "?";

        var emojiSpan = document.createElement("span");
        emojiSpan.className = "sm-order-emoji";
        emojiSpan.setAttribute("aria-hidden", "true");
        emojiSpan.textContent = stepObj.emoji || "📌";

        var textSpan = document.createElement("span");
        textSpan.className = "sm-order-text";
        textSpan.textContent = stepObj.text;

        cardBtn.appendChild(badgeSpan);
        cardBtn.appendChild(emojiSpan);
        cardBtn.appendChild(textSpan);

        cardBtn.addEventListener("click", function () {
          if (isMatched || isComplete) return;
          var expected = progress + 1;
          if (stepObj.order === expected) {
            ctx.orderProgress[val.id] = expected;
            state.missionShakeIdx = null;
            state.missionFeedback = "";
            playSfx("ok");
            if (expected >= total) {
              ctx.solved[val.id] = true;
            }
            renderValueScreen();
            triggerSnapPop(".sm-order-btn", slotIndex);
          } else {
            triggerMissionShake(".sm-order-btn", slotIndex, m.hint || "");
          }
        });

        cardsGrid.appendChild(cardBtn);
      })(displaySeq[i], i);
    }

    shell.divotFrame.appendChild(cardsGrid);
    body.appendChild(shell.layout);
  }

  function renderAppSelectMissionBody(body, val) {
    var m = val.mission;
    var ctx = getMissionCtx();
    var items = m.items || [];
    var prog = ctx.progressMap[val.id] || { selected: {} };
    ctx.progressMap[val.id] = prog;

    var totalNeed = items.filter(function (it) { return !!it.isCorrect; }).length;
    var openedCount = 0;
    for (var k = 0; k < items.length; k++) {
      if (items[k].isCorrect && (ctx.solved[val.id] || prog.selected[items[k].id])) {
        openedCount++;
      }
    }
    var isComplete = openedCount >= totalNeed && totalNeed > 0;
    if (isComplete) {
      ctx.solved[val.id] = true;
    }

    var pip = document.createElement("span");
    pip.className = "sm-step-pip " + (isComplete ? "is-done" : "is-next");
    pip.textContent = isComplete ? openedCount + " / " + totalNeed + " ✓" : openedCount + " / " + totalNeed + " 열림";

    var shell = createSituationShell(
      val,
      "📱",
      [pip],
      isComplete,
      "오늘 수업 목표에 맞는 앱 " + (totalNeed - openedCount) + "개를 눌러 켜 보세요!"
    );

    var seq = Array.isArray(m.displayOrder) && m.displayOrder.length === items.length
      ? m.displayOrder
      : items.map(function (_, idx) { return idx; });

    var grid = document.createElement("div");
    grid.className = "sm-order-grid";

    for (var i = 0; i < seq.length; i++) {
      (function (itemIdx, slotIndex) {
        var item = items[itemIdx];
        if (!item) return;
        var isOpened = !!item.isCorrect && (ctx.solved[val.id] || !!prog.selected[item.id]);

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sm-order-btn";
        if (slotIndex === seq.length - 1 && seq.length % 2 === 1) {
          btn.classList.add("is-wide");
        }
        if (isOpened) {
          btn.classList.add("is-matched");
          btn.disabled = true;
        }

        var badge = document.createElement("span");
        badge.className = "sm-order-badge sm-status-badge";
        badge.textContent = isOpened ? "열림✓" : "앱";

        var emoji = document.createElement("span");
        emoji.className = "sm-order-emoji";
        emoji.setAttribute("aria-hidden", "true");
        emoji.textContent = item.emoji || "📱";

        var textWrap = document.createElement("span");
        textWrap.className = "sm-item-text-wrap";
        var nameEl = document.createElement("span");
        nameEl.className = "sm-order-text";
        nameEl.textContent = item.name;
        var descEl = document.createElement("span");
        descEl.className = "sm-item-sub";
        descEl.textContent = item.desc;
        textWrap.appendChild(nameEl);
        textWrap.appendChild(descEl);

        btn.appendChild(badge);
        btn.appendChild(emoji);
        btn.appendChild(textWrap);

        btn.addEventListener("click", function () {
          if (isOpened || isComplete) return;
          if (item.isCorrect) {
            prog.selected[item.id] = true;
            state.missionShakeIdx = null;
            state.missionFeedback = "";
            playSfx("ok");
            var nowOpened = 0;
            for (var c = 0; c < items.length; c++) {
              if (items[c].isCorrect && prog.selected[items[c].id]) nowOpened++;
            }
            if (nowOpened >= totalNeed) {
              ctx.solved[val.id] = true;
            }
            renderValueScreen();
            triggerSnapPop(".sm-order-btn", slotIndex);
          } else {
            triggerMissionShake(".sm-order-btn", slotIndex, m.hint || "");
          }
        });

        grid.appendChild(btn);
      })(seq[i], i);
    }

    shell.divotFrame.appendChild(grid);
    body.appendChild(shell.layout);
  }

  function renderRewriteMissionBody(body, val) {
    var m = val.mission;
    var ctx = getMissionCtx();
    var items = m.items || [];
    var isComplete = !!ctx.solved[val.id];

    var kindItem = null;
    for (var k = 0; k < items.length; k++) {
      if (items[k].isCorrect) kindItem = items[k];
    }

    var pip = document.createElement("span");
    pip.className = "sm-step-pip " + (isComplete ? "is-done" : "is-next");
    pip.textContent = isComplete ? "고침 완료 ✓" : "말 고쳐 쓰기";

    var shell = createSituationShell(
      val,
      "💬",
      [pip],
      isComplete,
      "아래 보기 중 보보와 함께 배우는 따뜻한 말을 눌러 입력 창을 고쳐 써 보세요!"
    );

    var wrap = document.createElement("div");
    wrap.className = "sm-rewrite-wrap";

    // 입력 창 미리보기 (보내기 버튼 위 글 입력 창)
    var inputRow = document.createElement("div");
    inputRow.className = "sm-input-bar" + (isComplete ? " is-fixed" : "");

    var inputBtn = document.createElement("button");
    inputBtn.type = "button";
    inputBtn.className = "sm-input-preview";

    var inputTag = document.createElement("span");
    inputTag.className = "sm-input-tag";
    inputTag.textContent = isComplete ? "고친 말 ✓" : "입력 창";

    var inputText = document.createElement("span");
    inputText.className = "sm-input-text";
    inputText.textContent = isComplete && kindItem ? kindItem.text : (m.draftText || "");

    inputBtn.appendChild(inputTag);
    inputBtn.appendChild(inputText);

    var sendTag = document.createElement("span");
    sendTag.className = "sm-send-pill" + (isComplete ? " is-ready" : "");
    sendTag.textContent = isComplete ? "보내기 ✓" : "보내기";

    inputBtn.addEventListener("click", function () {
      if (isComplete) return;
      state.missionFeedback = "아래 4가지 보기에서 보보에게 할 알맞은 따뜻한 말을 눌러 고쳐 보세요!";
      renderValueScreen();
    });

    inputRow.appendChild(inputBtn);
    inputRow.appendChild(sendTag);
    wrap.appendChild(inputRow);

    var seq = Array.isArray(m.displayOrder) && m.displayOrder.length === items.length
      ? m.displayOrder
      : items.map(function (_, idx) { return idx; });

    var grid = document.createElement("div");
    grid.className = "sm-order-grid sm-rewrite-grid";

    for (var i = 0; i < seq.length; i++) {
      (function (itemIdx, slotIndex) {
        var item = items[itemIdx];
        if (!item) return;
        var isPickedRight = isComplete && !!item.isCorrect;

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sm-order-btn sm-rewrite-btn";
        if (isPickedRight) {
          btn.classList.add("is-matched");
          btn.disabled = true;
        } else if (isComplete) {
          btn.disabled = true;
        }

        var badge = document.createElement("span");
        badge.className = "sm-order-badge";
        badge.textContent = isPickedRight ? "✓" : String(slotIndex + 1);

        var emoji = document.createElement("span");
        emoji.className = "sm-order-emoji";
        emoji.setAttribute("aria-hidden", "true");
        emoji.textContent = item.emoji || "💬";

        var textEl = document.createElement("span");
        textEl.className = "sm-order-text";
        textEl.textContent = item.text;

        btn.appendChild(badge);
        btn.appendChild(emoji);
        btn.appendChild(textEl);

        btn.addEventListener("click", function () {
          if (isComplete) return;
          if (item.isCorrect) {
            ctx.solved[val.id] = true;
            state.missionShakeIdx = null;
            state.missionFeedback = "";
            playSfx("ok");
            renderValueScreen();
            triggerSnapPop(".sm-order-btn", slotIndex);
          } else {
            triggerMissionShake(".sm-order-btn", slotIndex, m.hint || "");
          }
        });

        grid.appendChild(btn);
      })(seq[i], i);
    }

    wrap.appendChild(grid);
    shell.divotFrame.appendChild(wrap);
    body.appendChild(shell.layout);
  }

  function renderSpotMaskMissionBody(body, val) {
    var m = val.mission;
    var ctx = getMissionCtx();
    var items = m.items || [];
    var prog = ctx.progressMap[val.id] || { masked: {} };
    ctx.progressMap[val.id] = prog;

    var totalNeed = items.filter(function (it) { return !!it.isCorrect; }).length;
    var maskedCount = 0;
    for (var k = 0; k < items.length; k++) {
      if (items[k].isCorrect && (ctx.solved[val.id] || prog.masked[items[k].id])) {
        maskedCount++;
      }
    }
    var isComplete = maskedCount >= totalNeed && totalNeed > 0;
    if (isComplete) {
      ctx.solved[val.id] = true;
    }

    var pip = document.createElement("span");
    pip.className = "sm-step-pip " + (isComplete ? "is-done" : "is-next");
    pip.textContent = isComplete ? maskedCount + " / " + totalNeed + " ✓" : maskedCount + " / " + totalNeed + " 가림";

    var shell = createSituationShell(
      val,
      "📷",
      [pip],
      isComplete,
      "사진에서 가려야 할 개인정보 " + (totalNeed - maskedCount) + "곳을 더 찾아 눌러 보세요!"
    );

    var photoFrame = document.createElement("div");
    photoFrame.className = "sm-photo-frame";

    var seq = Array.isArray(m.displayOrder) && m.displayOrder.length === items.length
      ? m.displayOrder
      : items.map(function (_, idx) { return idx; });

    var grid = document.createElement("div");
    grid.className = "sm-order-grid sm-photo-grid";

    for (var i = 0; i < seq.length; i++) {
      (function (itemIdx, slotIndex) {
        var item = items[itemIdx];
        if (!item) return;
        var isMasked = !!item.isCorrect && (ctx.solved[val.id] || !!prog.masked[item.id]);

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sm-order-btn";
        if (slotIndex === seq.length - 1 && seq.length % 2 === 1) {
          btn.classList.add("is-wide");
        }
        if (isMasked) {
          btn.classList.add("is-matched");
          btn.disabled = true;
        }

        var badge = document.createElement("span");
        badge.className = "sm-order-badge sm-status-badge";
        badge.textContent = isMasked ? "가림✓" : "확인";

        var emoji = document.createElement("span");
        emoji.className = "sm-order-emoji";
        emoji.setAttribute("aria-hidden", "true");
        emoji.textContent = isMasked ? "🙈" : (item.emoji || "📷");

        var textWrap = document.createElement("span");
        textWrap.className = "sm-item-text-wrap";
        var nameEl = document.createElement("span");
        nameEl.className = "sm-order-text";
        nameEl.textContent = item.name;
        var detailEl = document.createElement("span");
        detailEl.className = "sm-item-sub";
        detailEl.textContent = isMasked ? "가림 스티커로 안전하게 가렸어요!" : item.detail;
        textWrap.appendChild(nameEl);
        textWrap.appendChild(detailEl);

        btn.appendChild(badge);
        btn.appendChild(emoji);
        btn.appendChild(textWrap);

        btn.addEventListener("click", function () {
          if (isMasked || isComplete) return;
          if (item.isCorrect) {
            prog.masked[item.id] = true;
            state.missionShakeIdx = null;
            state.missionFeedback = "";
            playSfx("ok");
            var nowMasked = 0;
            for (var c = 0; c < items.length; c++) {
              if (items[c].isCorrect && prog.masked[items[c].id]) nowMasked++;
            }
            if (nowMasked >= totalNeed) {
              ctx.solved[val.id] = true;
            }
            renderValueScreen();
            triggerSnapPop(".sm-order-btn", slotIndex);
          } else {
            triggerMissionShake(".sm-order-btn", slotIndex, m.hint || "");
          }
        });

        grid.appendChild(btn);
      })(seq[i], i);
    }

    photoFrame.appendChild(grid);
    shell.divotFrame.appendChild(photoFrame);
    body.appendChild(shell.layout);
  }

  function renderDragMatchMissionBody(body, val) {
    var m = val.mission;
    var ctx = getMissionCtx();
    var slots = m.slots || [];
    var tags = m.tags || [];
    var prog = ctx.progressMap[val.id] || { matched: {}, pickedTagId: null };
    ctx.progressMap[val.id] = prog;

    var tagById = {};
    for (var t = 0; t < tags.length; t++) {
      tagById[tags[t].id] = tags[t];
    }

    if (ctx.solved[val.id]) {
      for (var fs = 0; fs < tags.length; fs++) {
        if (tags[fs].targetSlot) {
          prog.matched[tags[fs].targetSlot] = tags[fs].id;
        }
      }
    }

    var matchedCount = 0;
    for (var s = 0; s < slots.length; s++) {
      if (prog.matched[slots[s].id]) matchedCount++;
    }
    var isComplete = matchedCount >= slots.length && slots.length > 0;
    if (isComplete) {
      ctx.solved[val.id] = true;
      prog.pickedTagId = null;
    }

    var pip = document.createElement("span");
    pip.className = "sm-step-pip " + (isComplete ? "is-done" : "is-next");
    pip.textContent = isComplete ? matchedCount + " / " + slots.length + " ✓" : matchedCount + " / " + slots.length + " 붙임";

    var shell = createSituationShell(
      val,
      "📊",
      [pip],
      isComplete,
      "오른쪽 딱지를 왼쪽 칸으로 끌어다 놓거나, 딱지를 누른 뒤 칸을 눌러 붙여 보세요!"
    );

    var board = document.createElement("div");
    board.className = "sm-drag-board";

    var slideCol = document.createElement("div");
    slideCol.className = "sm-slide-col";
    var slideHead = document.createElement("div");
    slideHead.className = "sm-col-head";
    slideHead.textContent = "발표 자료 칸 (4칸)";
    slideCol.appendChild(slideHead);

    var trayCol = document.createElement("div");
    trayCol.className = "sm-tray-col";
    var trayHead = document.createElement("div");
    trayHead.className = "sm-col-head";
    trayHead.textContent = "출처 딱지 (끌거나 눌러서 놓기)";
    trayCol.appendChild(trayHead);

    function attemptPlaceTag(tagId, slotId, slotDomIdx) {
      var tag = tagById[tagId];
      if (!tag || isComplete || prog.matched[slotId]) return;
      prog.pickedTagId = null;
      if (tag.targetSlot === slotId) {
        prog.matched[slotId] = tag.id;
        state.missionShakeIdx = null;
        state.missionFeedback = "";
        playSfx("ok");
        var nowMatched = 0;
        for (var checkIdx = 0; checkIdx < slots.length; checkIdx++) {
          if (prog.matched[slots[checkIdx].id]) nowMatched++;
        }
        if (nowMatched >= slots.length) {
          ctx.solved[val.id] = true;
        }
        renderValueScreen();
        triggerSnapPop(".sm-drop-slot", slotDomIdx);
      } else {
        triggerMissionShake(".sm-drop-slot", slotDomIdx, m.hint || "");
      }
    }

    // 왼쪽: 발표 자료 슬라이드 4칸
    for (var si = 0; si < slots.length; si++) {
      (function (slotObj, slotDomIdx) {
        var matchedTagId = prog.matched[slotObj.id];
        var matchedTag = matchedTagId ? tagById[matchedTagId] : null;

        var slotBtn = document.createElement("button");
        slotBtn.type = "button";
        slotBtn.className = "sm-drop-slot";
        slotBtn.setAttribute("data-slot-id", slotObj.id);
        slotBtn.setAttribute("data-slot-idx", String(slotDomIdx));
        if (matchedTag) {
          slotBtn.classList.add("is-matched");
          slotBtn.disabled = true;
        } else if (prog.pickedTagId) {
          slotBtn.classList.add("is-ready");
        }

        var slotEmoji = document.createElement("span");
        slotEmoji.className = "sm-slot-emoji";
        slotEmoji.setAttribute("aria-hidden", "true");
        slotEmoji.textContent = slotObj.emoji;

        var slotContent = document.createElement("span");
        slotContent.className = "sm-slot-content";

        var slotLabel = document.createElement("span");
        slotLabel.className = "sm-slot-label";
        slotLabel.textContent = slotObj.label;

        var slotZone = document.createElement("span");
        slotZone.className = "sm-slot-zone";
        slotZone.textContent = matchedTag
          ? matchedTag.emoji + " " + matchedTag.label + " ✓"
          : (prog.pickedTagId ? "여기를 눌러 딱지 붙이기" : "여기에 딱지 놓기");

        slotContent.appendChild(slotLabel);
        slotContent.appendChild(slotZone);
        slotBtn.appendChild(slotEmoji);
        slotBtn.appendChild(slotContent);

        slotBtn.addEventListener("click", function () {
          if (matchedTag || isComplete) return;
          if (prog.pickedTagId) {
            attemptPlaceTag(prog.pickedTagId, slotObj.id, slotDomIdx);
          } else {
            state.missionFeedback = "먼저 오른쪽에서 붙일 딱지를 끌어오거나 한 번 눌러 골라 주세요!";
            renderValueScreen();
          }
        });

        slideCol.appendChild(slotBtn);
      })(slots[si], si);
    }

    // 오른쪽: 끌어다 놓을 딱지 5개 (손가락/마우스 Pointer Events 드래그 + 터치/클릭 선택 모두 지원)
    var usedTagIds = {};
    for (var uk in prog.matched) {
      if (prog.matched[uk]) usedTagIds[prog.matched[uk]] = true;
    }

    var tagSeq = Array.isArray(m.displayOrder) && m.displayOrder.length === tags.length
      ? m.displayOrder
      : tags.map(function (_, idx) { return idx; });

    for (var ti = 0; ti < tagSeq.length; ti++) {
      (function (tagIdx) {
        var tagObj = tags[tagIdx];
        if (!tagObj) return;
        var isUsed = !!usedTagIds[tagObj.id];
        var isPicked = prog.pickedTagId === tagObj.id;

        var tagBtn = document.createElement("button");
        tagBtn.type = "button";
        tagBtn.className = "sm-drag-tag";
        if (isUsed) {
          tagBtn.classList.add("is-used");
          tagBtn.disabled = true;
        }
        if (isPicked) {
          tagBtn.classList.add("is-picked");
        }

        var tEmoji = document.createElement("span");
        tEmoji.className = "sm-tag-emoji";
        tEmoji.setAttribute("aria-hidden", "true");
        tEmoji.textContent = tagObj.emoji;

        var tLabel = document.createElement("span");
        tLabel.className = "sm-tag-label";
        tLabel.textContent = isUsed ? tagObj.label + " (완료)" : tagObj.label;

        tagBtn.appendChild(tEmoji);
        tagBtn.appendChild(tLabel);

        tagBtn.addEventListener("pointerdown", function (ev) {
          if (isUsed || isComplete || (ev.button && ev.button !== 0)) return;
          ev.preventDefault();

          var pointerId = ev.pointerId;
          var startX = ev.clientX;
          var startY = ev.clientY;
          var isDragging = false;
          var ghost = null;
          var hoveredSlot = null;

          function clearHover() {
            if (hoveredSlot) {
              hoveredSlot.classList.remove("is-drop-hover");
              hoveredSlot = null;
            }
          }

          function findDropSlot(cx, cy) {
            if (ghost) ghost.style.display = "none";
            var hit = document.elementFromPoint(cx, cy);
            if (ghost) ghost.style.display = "";
            if (!hit || !hit.closest) return null;
            var slotEl = hit.closest(".sm-drop-slot");
            if (!slotEl || slotEl.disabled) return null;
            return slotEl;
          }

          function cleanup() {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
            tagBtn.classList.remove("is-dragging");
            clearHover();
            if (ghost && ghost.parentNode) {
              ghost.parentNode.removeChild(ghost);
            }
            ghost = null;
            activeDragCleanup = null;
          }

          if (typeof activeDragCleanup === "function") {
            activeDragCleanup();
          }
          activeDragCleanup = cleanup;

          function onMove(moveEv) {
            if (moveEv.pointerId !== pointerId) return;
            var dx = moveEv.clientX - startX;
            var dy = moveEv.clientY - startY;
            if (!isDragging && (dx * dx + dy * dy) >= 36) {
              isDragging = true;
              tagBtn.classList.add("is-dragging");
              ghost = document.createElement("div");
              ghost.className = "sm-drag-ghost";
              ghost.textContent = tagObj.emoji + " " + tagObj.label;
              document.body.appendChild(ghost);
            }
            if (isDragging && ghost) {
              ghost.style.left = moveEv.clientX + "px";
              ghost.style.top = moveEv.clientY + "px";
              var nextSlot = findDropSlot(moveEv.clientX, moveEv.clientY);
              if (nextSlot !== hoveredSlot) {
                clearHover();
                hoveredSlot = nextSlot;
                if (hoveredSlot) hoveredSlot.classList.add("is-drop-hover");
              }
            }
          }

          function onUp(upEv) {
            if (upEv.pointerId !== pointerId) return;
            var droppedSlot = isDragging ? findDropSlot(upEv.clientX, upEv.clientY) : null;
            var didDrag = isDragging;
            cleanup();

            if (!didDrag) {
              prog.pickedTagId = prog.pickedTagId === tagObj.id ? null : tagObj.id;
              state.missionFeedback = "";
              renderValueScreen();
            } else if (droppedSlot) {
              var sId = droppedSlot.getAttribute("data-slot-id");
              var sIdx = parseInt(droppedSlot.getAttribute("data-slot-idx") || "0", 10);
              attemptPlaceTag(tagObj.id, sId, sIdx);
            }
          }

          function onCancel(cancelEv) {
            if (cancelEv.pointerId !== pointerId) return;
            cleanup();
          }

          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onCancel);
        });

        trayCol.appendChild(tagBtn);
      })(tagSeq[ti]);
    }

    board.appendChild(slideCol);
    board.appendChild(trayCol);
    shell.divotFrame.appendChild(board);
    body.appendChild(shell.layout);
  }

  function renderMissionBody(body, val) {
    var type = val.mission && val.mission.type;
    if (type === "order") {
      renderOrderMissionBody(body, val);
      return;
    }
    if (type === "app-select") {
      renderAppSelectMissionBody(body, val);
      return;
    }
    if (type === "rewrite") {
      renderRewriteMissionBody(body, val);
      return;
    }
    if (type === "spot-mask") {
      renderSpotMaskMissionBody(body, val);
      return;
    }
    if (type === "drag-match") {
      renderDragMatchMissionBody(body, val);
      return;
    }

    var layout = document.createElement("div");
    layout.className = "mission-layout";

    var kicker = document.createElement("span");
    kicker.className = "mission-kicker";
    kicker.textContent = "핵심 가치 퀴즈";
    layout.appendChild(kicker);

    var prompt = document.createElement("p");
    prompt.className = "mission-prompt";
    prompt.textContent = val.mission.prompt || "";
    layout.appendChild(prompt);

    if (val.mission.image) {
      var imgWrap = document.createElement("div");
      imgWrap.style.textAlign = "center";
      var img = document.createElement("img");
      img.src = val.mission.image;
      img.alt = getValueDisplayName(val, isValueRevealed(val)) + " 미션 그림";
      img.style.maxHeight = "180px";
      img.style.border = "4px solid #111111";
      img.style.borderRadius = "12px";
      imgWrap.appendChild(img);
      if (val.mission.isAiGenerated) {
        appendAiCredit(imgWrap);
      }
      layout.appendChild(imgWrap);
    }

    if (val.mission.audio) {
      var audioWrap = document.createElement("div");
      audioWrap.style.textAlign = "center";
      var audio = document.createElement("audio");
      audio.controls = true;
      audio.src = val.mission.audio;
      audioWrap.appendChild(audio);
      if (val.mission.isAiGenerated) {
        appendAiCredit(audioWrap);
      }
      layout.appendChild(audioWrap);
    }

    var choicesDiv = document.createElement("div");
    choicesDiv.className = "mission-choices";
    var selectedChoice = null;
    for (var i = 0; i < val.mission.choices.length; i++) {
      (function (choice, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mission-choice-btn";

        var numSpan = document.createElement("span");
        numSpan.className = "mission-choice-num";
        numSpan.textContent = String(idx + 1);

        var textSpan = document.createElement("span");
        textSpan.textContent = choice.text;

        btn.appendChild(numSpan);
        btn.appendChild(textSpan);

        if (state.missionSelectedIdx === idx) {
          selectedChoice = choice;
          btn.classList.add(choice.isCorrect ? "is-correct" : "is-wrong");
        }
        btn.addEventListener("click", function () {
          state.missionSelectedIdx = idx;
          state.missionFeedback = choice.feedback || (choice.isCorrect ? "정답이에요!" : "다시 생각해 볼까요?");
          if (choice.isCorrect) {
            state.missionSolved[val.id] = true;
          }
          renderValueScreen();
        });
        choicesDiv.appendChild(btn);
      })(val.mission.choices[i], i);
    }
    layout.appendChild(choicesDiv);

    var feedback = document.createElement("p");
    feedback.className = "mission-feedback";
    if (selectedChoice) {
      feedback.classList.add(selectedChoice.isCorrect ? "is-correct" : "is-wrong");
    }
    feedback.textContent = state.missionFeedback;
    layout.appendChild(feedback);

    body.appendChild(layout);
  }

  function renderPromisesBody(body, val) {
    var layout = document.createElement("div");
    layout.className = "promises-layout";

    var heading = document.createElement("h2");
    heading.className = "promises-heading";
    heading.textContent = getValueDisplayName(val, isValueRevealed(val)) + " 약속 " + val.promises.length + "가지를 읽고 체크해 보세요!";
    layout.appendChild(heading);

    var list = document.createElement("div");
    list.className = "promise-list";
    var checks = state.checkedPromises[val.id];

    for (var i = 0; i < val.promises.length; i++) {
      (function (promiseText, idx) {
        var isChecked = !!checks[idx];
        var label = document.createElement("label");
        label.className = "promise-item" + (isChecked ? " is-checked" : "");
        label.style.setProperty("--checked-bg", val.lightBg || "#DCF9E6");

        var input = document.createElement("input");
        input.type = "checkbox";
        input.checked = isChecked;
        input.addEventListener("change", function () {
          checks[idx] = input.checked;
          if (input.checked) playSfx("ok");
          renderValueScreen();
        });

        var box = document.createElement("span");
        box.className = "promise-checkbox-ui";
        box.setAttribute("aria-hidden", "true");
        box.textContent = isChecked ? "✓" : "";

        var num = document.createElement("span");
        num.className = "promise-num";
        num.textContent = (idx + 1) + ".";

        var parsed = splitPromiseSource(promiseText);
        var textGroup = document.createElement("span");
        textGroup.className = "promise-text-group";

        var text = document.createElement("span");
        text.className = "promise-text";
        text.textContent = parsed.text;
        textGroup.appendChild(text);

        if (parsed.source) {
          var src = document.createElement("span");
          src.className = "promise-source";
          src.textContent = parsed.source;
          textGroup.appendChild(src);
        }

        label.appendChild(input);
        label.appendChild(box);
        label.appendChild(num);
        label.appendChild(textGroup);
        list.appendChild(label);
      })(val.promises[i], i);
    }

    layout.appendChild(list);
    body.appendChild(layout);
  }

  // ===== 4. 배지 획득 연출 (몬스터 격퇴 + 색종이 폭죽 + 배지 도장) =====
  function openBadgeCelebration(valueId) {
    var val = getValueById(valueId);
    if (!val) return;

    var wasAlreadyEarned = !!state.earnedIds[val.id];
    var prevEarnedCount = getEarnedCount();
    state.earnedIds[val.id] = true;
    var earnedCount = getEarnedCount();
    var allDone = earnedCount === DATA.values.length;

    var monsterWrap = el("celebration-monster-wrap");
    monsterWrap.classList.remove("is-defeated");
    monsterWrap.innerHTML = "";
    monsterWrap.appendChild(createMonsterVisual(val));

    var badgeSlot = el("celebration-badge-slot");
    badgeSlot.className = "badge-slot badge-slot-xl is-earned";
    badgeSlot.style.setProperty("--badge-color", val.color);
    badgeSlot.style.setProperty("--badge-text", val.textOnColor || "#111111");
    badgeSlot.innerHTML = "";
    if (val.badge && val.badge.image) {
      badgeSlot.classList.add("has-badge-img");
      var img = document.createElement("img");
      img.src = val.badge.image;
      img.alt = val.name + " 배지";
      img.onerror = function () {
        badgeSlot.classList.remove("has-badge-img");
        badgeSlot.textContent = (val.badge && val.badge.label) || val.name;
      };
      badgeSlot.appendChild(img);
    } else {
      badgeSlot.textContent = (val.badge && val.badge.label) || val.name;
    }
    var check = document.createElement("span");
    check.className = "badge-check-mark";
    check.textContent = "✓";
    badgeSlot.appendChild(check);

    var celebBadgeCredit = el("celebration-badge-credit");
    if (celebBadgeCredit) {
      celebBadgeCredit.textContent = DATA.aiBadgeCreditLabel || "배지 그림: 생성형 AI로 제작";
      celebBadgeCredit.hidden = !(val.badge && val.badge.image && val.badge.isAiGenerated);
    }

    var stamp = el("celebration-stamp");
    stamp.classList.remove("is-slam");

    el("celebration-title").textContent = val.name + " 몬스터 격퇴!";
    var descEl = el("celebration-desc");
    descEl.innerHTML = "";
    var numSpan = document.createElement("span");
    numSpan.className = "hud-progress-text";
    numSpan.style.fontSize = "inherit";
    if (allDone) {
      descEl.appendChild(document.createTextNode("축하합니다! 배지 "));
      descEl.appendChild(numSpan);
      descEl.appendChild(document.createTextNode("개를 모두 모았어요. 이제 디벗 활용 다짐서를 함께 읽고 완성해 보세요!"));
    } else {
      descEl.appendChild(document.createTextNode("현재 배지 "));
      descEl.appendChild(numSpan);
      descEl.appendChild(document.createTextNode(" / " + DATA.values.length + "개 수집 완료! 맵에 배지 깃발이 세워졌어요."));
    }
    var countFrom = wasAlreadyEarned ? earnedCount : prevEarnedCount;
    animateBadgeCountUp(numSpan, countFrom, earnedCount, function (n) {
      return String(n);
    });

    var certBtn = el("btn-celeb-cert");
    certBtn.hidden = !allDone;

    showScreen("badge");

    // reflow로 애니메이션 재시작
    void monsterWrap.offsetWidth;
    void stamp.offsetWidth;
    monsterWrap.classList.add("is-defeated");
    stamp.classList.add("is-slam");

    playSfx("badge");
    if (!prefersReducedMotion()) {
      startConfetti();
    }
  }

  function launchConfettiOn(canvasId, timerProp) {
    var canvas = el(canvasId);
    if (!canvas || prefersReducedMotion()) return;
    if (state[timerProp] !== null) {
      window.cancelAnimationFrame(state[timerProp]);
      state[timerProp] = null;
    }
    var stage = el("stage");
    canvas.width = stage.clientWidth || 1280;
    canvas.height = stage.clientHeight || 720;
    var ctx = canvas.getContext("2d");
    var colors = ["#FF595E", "#FF924C", "#FFCA3A", "#43C66E", "#3A86FF", "#9B5DE5", "#FFFFFF"];
    var pieces = [];
    for (var i = 0; i < 88; i++) {
      pieces.push({
        x: canvas.width * 0.5 + (Math.random() - 0.5) * 180,
        y: canvas.height * 0.42 + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 16,
        vy: -Math.random() * 14 - 4,
        size: 10 + Math.random() * 10,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
        life: 110 + Math.random() * 45
      });
    }

    function frame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var alive = false;
      for (var i = 0; i < pieces.length; i++) {
        var p = pieces[i];
        if (p.life <= 0) continue;
        alive = true;
        p.life -= 1;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.vx *= 0.99;
        p.rot += p.vrot;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = 2;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        ctx.strokeRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        ctx.restore();
      }
      if (alive) {
        state[timerProp] = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        state[timerProp] = null;
      }
    }
    state[timerProp] = window.requestAnimationFrame(frame);
  }

  function startConfetti() {
    launchConfettiOn("confetti-canvas", "confettiTimer");
  }

  function startCertConfetti() {
    launchConfettiOn("cert-confetti-canvas", "certConfettiTimer");
  }

  function maybeCelebrateCertComplete() {
    if (state.currentScreen !== "certificate" || state.certCelebratedOnce) return;
    var nameInput = el("cert-name-input");
    var hasName = nameInput && String(nameInput.value || "").trim().length > 0;
    if (hasName && state.hasSignature) {
      state.certCelebratedOnce = true;
      playSfx("badge");
      startCertConfetti();
    }
  }

  function stopConfetti() {
    if (state.confettiTimer !== null) {
      window.cancelAnimationFrame(state.confettiTimer);
      state.confettiTimer = null;
    }
    var canvas = el("confetti-canvas");
    if (canvas) {
      var ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (state.certConfettiTimer !== null) {
      window.cancelAnimationFrame(state.certConfettiTimer);
      state.certConfettiTimer = null;
    }
    var certCanvas = el("cert-confetti-canvas");
    if (certCanvas) {
      var cctx = certCanvas.getContext("2d");
      if (cctx) cctx.clearRect(0, 0, certCanvas.width, certCanvas.height);
    }
  }

  // ===== 5. 디벗 활용 다짐서 =====
  function renderCertificateScreen() {
    var emblemSlot = el("cert-emblem-slot");
    emblemSlot.innerHTML = "";
    emblemSlot.appendChild(createEmblemElement("emblem-wrap-cert"));

    el("cert-school-name").textContent = DATA.schoolName;
    el("cert-title").textContent = DATA.certificate.title;
    el("cert-date").textContent = formatKoreanDate(new Date());
    el("cert-pledge-text").textContent = DATA.certificate.pledgeText;
    el("cert-name-label").textContent = DATA.certificate.nameLabel || "이름";
    el("cert-name-input").placeholder = DATA.certificate.namePlaceholder || "이름 입력";
    el("cert-sign-label").textContent = DATA.certificate.signatureLabel || "서명";
    el("sign-hint").textContent = DATA.certificate.signatureHint || "마우스나 손가락으로 서명";
    el("btn-download-png").textContent = DATA.certificate.downloadButton || "PNG로 내려받기";

    var isPreview = !!state.certPreviewMode;
    var certBackBtn = el("btn-cert-back-map");
    if (certBackBtn) {
      certBackBtn.textContent = isPreview ? "← 처음 화면" : "← 맵으로";
    }

    var certBadges = el("cert-badges");
    certBadges.innerHTML = "";
    var certHasAiBadge = false;
    for (var i = 0; i < DATA.values.length; i++) {
      var v = DATA.values[i];
      if (v.badge && v.badge.image && v.badge.isAiGenerated) certHasAiBadge = true;
      certBadges.appendChild(createBadgeElement(v, "badge-slot-cert", isPreview || !!state.earnedIds[v.id], false));
    }
    var certBadgeCredit = el("cert-badge-credit");
    if (certBadgeCredit) {
      certBadgeCredit.textContent = DATA.aiBadgeCreditLabel || "배지 그림: 생성형 AI로 제작";
      certBadgeCredit.hidden = !certHasAiBadge;
    }

    var grid = el("cert-promises-grid");
    grid.innerHTML = "";
    for (var c = 0; c < DATA.values.length; c++) {
      var val = DATA.values[c];
      var col = document.createElement("div");
      col.className = "cert-value-col";

      var head = document.createElement("div");
      head.className = "cert-value-head";
      head.style.background = val.color;
      head.style.color = val.textOnColor || "#111111";
      head.textContent = val.order + ". " + getValueDisplayName(val, isPreview || !!state.earnedIds[val.id]);
      col.appendChild(head);

      var ul = document.createElement("ul");
      ul.className = "cert-value-list";
      for (var p = 0; p < val.promises.length; p++) {
        var li = document.createElement("li");
        li.className = "cert-value-item";
        var num = document.createElement("span");
        num.className = "cert-item-num";
        num.textContent = (p + 1) + ".";
        var txt = document.createElement("span");
        txt.textContent = splitPromiseSource(val.promises[p]).text;
        li.appendChild(num);
        li.appendChild(txt);
        ul.appendChild(li);
      }
      col.appendChild(ul);
      grid.appendChild(col);
    }

    syncAvatarVisuals();
    resizeSignatureCanvas();
  }

  // ===== 서명 패드 (포인터 이벤트: 마우스/터치/펜 지원) =====
  var isDrawing = false;
  var lastPoint = null;

  function resizeSignatureCanvas() {
    var canvas = el("sign-canvas");
    var hint = el("sign-hint");
    hint.classList.toggle("is-hidden", state.hasSignature);
    // 고정 논리 해상도를 유지해 PNG 복사 시 선명하게 보존
    if (!canvas.dataset.ready) {
      canvas.width = 480;
      canvas.height = 140;
      canvas.dataset.ready = "1";
    }
  }

  function getCanvasPoint(canvas, evt) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * canvas.width,
      y: ((evt.clientY - rect.top) / rect.height) * canvas.height
    };
  }

  function initSignaturePad() {
    var canvas = el("sign-canvas");
    var ctx = canvas.getContext("2d");

    canvas.addEventListener("pointerdown", function (evt) {
      evt.preventDefault();
      isDrawing = true;
      canvas.setPointerCapture(evt.pointerId);
      lastPoint = getCanvasPoint(canvas, evt);
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(lastPoint.x + 0.1, lastPoint.y + 0.1);
      ctx.stroke();
      state.hasSignature = true;
      el("sign-hint").classList.add("is-hidden");
    });

    canvas.addEventListener("pointermove", function (evt) {
      if (!isDrawing) return;
      evt.preventDefault();
      var pt = getCanvasPoint(canvas, evt);
      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastPoint = pt;
    });

    function endDraw() {
      isDrawing = false;
      lastPoint = null;
      maybeCelebrateCertComplete();
    }

    canvas.addEventListener("pointerup", endDraw);
    canvas.addEventListener("pointercancel", endDraw);
  }

  function clearSignature() {
    var canvas = el("sign-canvas");
    var ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    state.hasSignature = false;
    el("sign-hint").classList.remove("is-hidden");
  }

  // ===== PNG 내려받기 (외부 라이브러리 없이 Canvas 2D로 1920x1080 직접 생성) =====
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var words = String(text || "").split(" ");
    var lines = [];
    var current = "";

    for (var i = 0; i < words.length; i++) {
      var word = words[i];
      var test = current ? current + " " + word : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width > maxWidth) {
          var chunk = "";
          for (var c = 0; c < word.length; c++) {
            var nextChunk = chunk + word[c];
            if (ctx.measureText(nextChunk).width <= maxWidth) {
              chunk = nextChunk;
            } else {
              if (chunk) lines.push(chunk);
              chunk = word[c];
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);

    var limit = maxLines ? Math.min(lines.length, maxLines) : lines.length;
    for (var j = 0; j < limit; j++) {
      ctx.fillText(lines[j], x, y + j * lineHeight);
    }
  }

  function loadImageOptional(src) {
    return new Promise(function (resolve) {
      if (!src) {
        resolve(null);
        return;
      }
      var img = new Image();
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        resolve(null);
      };
      img.src = src;
    });
  }

  function downloadCertificatePng() {
    var btn = el("btn-download-png");
    var prevLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = "이미지 만드는 중...";

    var loadTasks = [loadImageOptional(DATA.emblem && DATA.emblem.image)];
    for (var b = 0; b < DATA.values.length; b++) {
      loadTasks.push(loadImageOptional(DATA.values[b].badge && DATA.values[b].badge.image));
    }

    Promise.all(loadTasks).then(function (imgs) {
      var emblemImg = imgs[0];
      var badgeImgs = imgs.slice(1);

      var W = 1920;
      var H = 1080;
      var canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext("2d");

      // 로블록스 판타지 하늘 배경
      var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, "#27B9FF");
      bgGrad.addColorStop(0.58, "#0F76DF");
      bgGrad.addColorStop(1, "#153973");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // 상단 반짝이 하이라이트 띠
      var topGrad = ctx.createLinearGradient(0, 0, W, 0);
      topGrad.addColorStop(0, "#FF595E");
      topGrad.addColorStop(0.25, "#FFCA3A");
      topGrad.addColorStop(0.5, "#00D65B");
      topGrad.addColorStop(0.75, "#25B7FF");
      topGrad.addColorStop(1, "#8E54E9");
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, W, 16);

      // 입체 화이트/네이비 게임 카드
      var cx = 56;
      var cy = 54;
      var cw = W - 112;
      var ch = H - 108;

      ctx.fillStyle = "#1E2B4D";
      roundRectPath(ctx, cx, cy + 12, cw, ch, 34);
      ctx.fill();

      var cardGrad = ctx.createLinearGradient(0, cy, 0, cy + ch);
      cardGrad.addColorStop(0, "#FFFFFF");
      cardGrad.addColorStop(1, "#EEF7FF");
      ctx.fillStyle = cardGrad;
      ctx.strokeStyle = "#1E2B4D";
      ctx.lineWidth = 8;
      roundRectPath(ctx, cx, cy, cw, ch, 34);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 4;
      roundRectPath(ctx, cx + 10, cy + 10, cw - 20, ch - 20, 26);
      ctx.stroke();

      // 헤더 교표 자리
      var ex = cx + 44;
      var ey = cy + 36;
      var es = 104;
      if (emblemImg) {
        ctx.drawImage(emblemImg, ex, ey, es, es);
      } else {
        ctx.fillStyle = "#E1F2FF";
        ctx.strokeStyle = "#1E2B4D";
        ctx.lineWidth = 4;
        roundRectPath(ctx, ex, ey, es, es, 18);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#1E2B4D";
        ctx.font = "900 28px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText((DATA.emblem && DATA.emblem.label) || "교표", ex + es / 2, ey + es / 2);
      }

      // 학교명 & 제목
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "#0B6EC7";
      ctx.font = "900 28px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      ctx.fillText(DATA.schoolName, ex + es + 26, ey + 8);

      ctx.fillStyle = "#1E2B4D";
      ctx.font = "normal 56px 'DungGeunMo', 'Noto Sans KR', sans-serif";
      ctx.fillText(DATA.certificate.title, ex + es + 24, ey + 44);

      // 날짜
      var dateText = formatKoreanDate(new Date());
      ctx.textAlign = "right";
      ctx.fillStyle = "#111111";
      ctx.font = "900 26px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      ctx.fillText(dateText, cx + cw - 44, ey - 2);

      // 배지 5개
      var hasAnyBadgeImg = false;
      var hasAnyAiBadge = false;
      for (var bi = 0; bi < DATA.values.length; bi++) {
        if (badgeImgs[bi]) hasAnyBadgeImg = true;
        if (DATA.values[bi].badge && DATA.values[bi].badge.image && DATA.values[bi].badge.isAiGenerated) {
          hasAnyAiBadge = true;
        }
      }
      var bw = hasAnyBadgeImg ? 70 : 128;
      var bh = hasAnyBadgeImg ? 70 : 62;
      var bgap = hasAnyBadgeImg ? 16 : 12;
      var badgeRowW = bw * 5 + bgap * 4;
      var startBx = cx + cw - 44 - badgeRowW;
      var by = ey + (hasAnyBadgeImg ? 32 : 44);
      for (var i = 0; i < DATA.values.length; i++) {
        var val = DATA.values[i];
        var earned = !!state.certPreviewMode || !!state.earnedIds[val.id];
        var bx = startBx + i * (bw + bgap);

        if (badgeImgs[i]) {
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          if (!earned) ctx.filter = "grayscale(100%)";
          ctx.drawImage(badgeImgs[i], bx, by, bw, bh);
          ctx.restore();
          if (earned) {
            ctx.fillStyle = "#111111";
            ctx.beginPath();
            ctx.arc(bx + bw - 9, by + 9, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#FFFFFF";
            ctx.font = "900 13px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("✓", bx + bw - 9, by + 10);
          }
        } else {
          ctx.fillStyle = "#111111";
          roundRectPath(ctx, bx + 4, by + 4, bw, bh, 12);
          ctx.fill();

          ctx.fillStyle = earned ? val.color : "#E1E5EB";
          ctx.strokeStyle = earned ? "#111111" : "#4B5563";
          ctx.lineWidth = 4;
          roundRectPath(ctx, bx, by, bw, bh, 12);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = earned ? (val.textOnColor || "#111111") : "#6B7280";
          ctx.font = "900 22px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(getBadgeDisplayLabel(val, earned), bx + bw / 2, by + bh / 2);

          if (earned) {
            ctx.fillStyle = "#111111";
            ctx.fillRect(bx + bw - 26, by, 26, 22);
            ctx.fillStyle = "#FFFFFF";
            ctx.font = "900 15px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("✓", bx + bw - 13, by + 11);
          }
        }
      }
      if (hasAnyAiBadge) {
        ctx.fillStyle = "#6B7280";
        ctx.font = "700 14px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText(DATA.aiBadgeCreditLabel || "배지 그림: 생성형 AI로 제작", cx + cw - 44, by + bh + 6);
      }

      // 구분선
      var divY = ey + es + 28;
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx + 44, divY);
      ctx.lineTo(cx + cw - 44, divY);
      ctx.stroke();

      // 약속 15개 5열 그리드
      var gx = cx + 44;
      var gy = divY + 26;
      var gw = cw - 88;
      var gh = 516;
      var colGap = 18;
      var colW = (gw - colGap * 4) / 5;

      for (var c = 0; c < DATA.values.length; c++) {
        var vCol = DATA.values[c];
        var colX = gx + c * (colW + colGap);

        ctx.fillStyle = "#F8FAFC";
        ctx.strokeStyle = "#111111";
        ctx.lineWidth = 5;
        roundRectPath(ctx, colX, gy, colW, gh, 20);
        ctx.fill();
        ctx.stroke();

        // 컬럼 헤더
        ctx.save();
        roundRectPath(ctx, colX, gy, colW, 74, 20);
        ctx.clip();
        ctx.fillStyle = vCol.color;
        ctx.fillRect(colX, gy, colW, 74);
        ctx.restore();

        ctx.strokeStyle = "#111111";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(colX, gy + 74);
        ctx.lineTo(colX + colW, gy + 74);
        ctx.stroke();

        ctx.fillStyle = vCol.textOnColor || "#111111";
        ctx.font = "normal 30px 'DungGeunMo', 'Noto Sans KR', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(vCol.order + ". " + getValueDisplayName(vCol, !!state.certPreviewMode || !!state.earnedIds[vCol.id]), colX + colW / 2, gy + 38);

        // 3개 약속 박스
        var itemGap = 14;
        var itemH = (gh - 74 - 32 - itemGap * 2) / 3;
        for (var p = 0; p < vCol.promises.length; p++) {
          var ix = colX + 14;
          var iy = gy + 74 + 16 + p * (itemH + itemGap);
          var iw = colW - 28;

          ctx.fillStyle = "#FFFFFF";
          ctx.strokeStyle = "#111111";
          ctx.lineWidth = 3.5;
          roundRectPath(ctx, ix, iy, iw, itemH, 12);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#111111";
          ctx.font = "700 17px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          drawWrappedText(ctx, (p + 1) + ". " + splitPromiseSource(vCol.promises[p]).text, ix + 13, iy + 11, iw - 26, 22, 5);
        }
      }

      // 하단 프로필 / 다짐 / 이름 / 서명
      var fy = gy + gh + 26;
      var fh = 190;
      var fg = 20;
      var avatarW = 190;
      var restW = gw - fg * 3 - avatarW;
      var pledgeW = restW * 0.44;
      var nameW = restW * 0.23;
      var signW = restW * 0.33;

      // 내 캐릭터 프로필
      drawAvatarPortraitOnCanvas(ctx, gx, fy, avatarW);

      // 다짐 문구
      var px = gx + avatarW + fg;
      ctx.fillStyle = "#FFF7D6";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 5;
      roundRectPath(ctx, px, fy, pledgeW, fh, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#111111";
      ctx.font = "900 22px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      drawWrappedText(ctx, DATA.certificate.pledgeText, px + 24, fy + 26, pledgeW - 48, 34, 4);

      // 이름
      var nx = px + pledgeW + fg;
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 5;
      roundRectPath(ctx, nx, fy, nameW, fh, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#374151";
      ctx.font = "900 24px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      ctx.fillText(DATA.certificate.nameLabel || "이름", nx + 24, fy + 20);

      var userName = (el("cert-name-input").value || "").trim() || "(이름)";
      ctx.fillStyle = "#111111";
      ctx.font = "900 38px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      drawWrappedText(ctx, userName, nx + nameW / 2, fy + 114, nameW - 32, 42, 1);

      // 서명
      var sx = nx + nameW + fg;
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 5;
      roundRectPath(ctx, sx, fy, signW, fh, 20);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "#374151";
      ctx.font = "900 24px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      ctx.fillText(DATA.certificate.signatureLabel || "서명", sx + 24, fy + 20);

      ctx.fillStyle = "#F8FAFC";
      ctx.strokeStyle = "#6B7280";
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      roundRectPath(ctx, sx + 20, fy + 58, signW - 40, 110, 12);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      var signCanvas = el("sign-canvas");
      if (state.hasSignature && signCanvas) {
        ctx.drawImage(signCanvas, sx + 24, fy + 62, signW - 48, 102);
      }

      // PNG 파일 다운로드
      var fileName = (DATA.certificate.fileNamePrefix || "디벗_활용_다짐서") + ".png";
      var link = document.createElement("a");
      link.download = fileName;
      link.href = canvas.toDataURL("image/png");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      btn.disabled = false;
      btn.textContent = "내려받기 완료!";
      window.setTimeout(function () {
        btn.textContent = prevLabel;
      }, 1800);
    });
  }

  // ===== 전체 초기화 (메모리 상태만 초기화) =====
  function resetAll() {
    if (state.progressTimer !== null) {
      window.clearTimeout(state.progressTimer);
      state.progressTimer = null;
    }
    state.earnedIds = {};
    state.lastHudEarnedCount = 0;
    state.checkedPromises = {};
    state.activeValueId = null;
    state.missionSolved = {};
    state.missionOrderProgress = {};
    state.missionProgressMap = {};
    state.missionWrongCounts = {};
    state.revealedIds = {};
    state.certPreviewMode = false;
    state.certCelebratedOnce = false;
    state.avatar = { hat: "none", shirt: "#2BCBFF" };
    state.previewAvatar = { hat: "crown", shirt: "#2BCBFF" };
    state.galleryMission = { solved: {}, orderProgress: {}, progressMap: {}, wrongCounts: {} };
    state.missionFeedback = "";
    state.missionSelectedIdx = null;
    if (state.missionShakeTimer !== null) {
      window.clearTimeout(state.missionShakeTimer);
      state.missionShakeTimer = null;
    }
    stopMissionIntroTimers();
    state.missionIntroActiveKey = "";
    state.missionShakeIdx = null;
    state.playerPos = { x: DATA.values[0].mapPos.x + 8, y: DATA.values[0].mapPos.y + 4 };
    el("cert-name-input").value = "";
    clearSignature();
    closeTeacherMenu();
    closeRestartModal();
    closeAvatarModal();
    closeRewardLockModal();
    closeSamplePledgeModal();
    syncAvatarVisuals();
    renderStartScreen();
    renderMapScreen();
    showScreen("start");
  }

  function openRestartModal() {
    var modal = el("restart-modal");
    if (!modal) {
      resetAll();
      return;
    }
    modal.hidden = false;
    var cancelBtn = el("btn-restart-cancel");
    if (cancelBtn && typeof cancelBtn.focus === "function") {
      cancelBtn.focus();
    }
  }

  function closeRestartModal() {
    var modal = el("restart-modal");
    if (modal) modal.hidden = true;
  }

  // ===== 다짐서 예시 미리보기 창 (초성·미획득 배지 유지, 진행 영향 없음) =====
  function renderSamplePledgeModal() {
    var emblemSlot = el("sample-emblem-slot");
    if (emblemSlot) {
      emblemSlot.innerHTML = "";
      emblemSlot.appendChild(createEmblemElement("emblem-wrap-cert"));
    }
    var schoolName = el("sample-school-name");
    if (schoolName) schoolName.textContent = DATA.schoolName || "";
    var titleEl = el("sample-pledge-title");
    if (titleEl) titleEl.textContent = (DATA.certificate && DATA.certificate.title) || "디벗 활용 다짐서";
    var dateEl = el("sample-date");
    if (dateEl) dateEl.textContent = formatKoreanDate(new Date());
    var pledgeTextEl = el("sample-pledge-text");
    if (pledgeTextEl) pledgeTextEl.textContent = (DATA.certificate && DATA.certificate.pledgeText) || "";

    var badgesWrap = el("sample-badges");
    if (badgesWrap) {
      badgesWrap.innerHTML = "";
      for (var i = 0; i < DATA.values.length; i++) {
        badgesWrap.appendChild(createBadgeElement(DATA.values[i], "badge-slot-cert", true, false, false));
      }
    }

    var grid = el("sample-promises-grid");
    if (grid) {
      grid.innerHTML = "";
      for (var j = 0; j < DATA.values.length; j++) {
        var val = DATA.values[j];
        var col = document.createElement("div");
        col.className = "cert-value-col";

        var head = document.createElement("div");
        head.className = "cert-value-head";
        head.style.background = val.color;
        head.style.color = val.textOnColor || "#111111";
        head.textContent = val.order + ". " + (val.chosungName || val.name);
        col.appendChild(head);

        var list = document.createElement("ul");
        list.className = "cert-value-list";
        var promises = Array.isArray(val.promises) ? val.promises : [];
        for (var k = 0; k < promises.length; k++) {
          var li = document.createElement("li");
          li.className = "cert-value-item";
          var numSpan = document.createElement("span");
          numSpan.className = "cert-item-num";
          numSpan.textContent = (k + 1) + ".";
          var txtSpan = document.createElement("span");
          txtSpan.textContent = splitPromiseSource(promises[k]).text;
          li.appendChild(numSpan);
          li.appendChild(txtSpan);
          list.appendChild(li);
        }
        col.appendChild(list);
        grid.appendChild(col);
      }
    }

    var avatarSlot = el("sample-avatar-slot");
    if (avatarSlot) {
      avatarSlot.innerHTML = buildAvatarSvgMarkup("rbx-sample", true, state.previewAvatar);
    }
  }

  function openSamplePledgeModal() {
    renderSamplePledgeModal();
    var modal = el("sample-pledge-modal");
    if (modal) {
      modal.hidden = false;
      var closeBtn = el("btn-sample-close");
      if (closeBtn && typeof closeBtn.focus === "function") closeBtn.focus();
    }
  }

  function closeSamplePledgeModal() {
    var modal = el("sample-pledge-modal");
    if (modal) modal.hidden = true;
  }

  function openRewardLockModal() {
    var modal = el("reward-lock-modal");
    if (modal) {
      modal.hidden = false;
      var okBtn = el("btn-reward-lock-ok");
      if (okBtn && typeof okBtn.focus === "function") okBtn.focus();
    }
  }

  function closeRewardLockModal() {
    var modal = el("reward-lock-modal");
    if (modal) modal.hidden = true;
  }

  // ===== 6. 만화 모아보기 (학생 진행·배지에 영향 없음) =====
  function renderComicHubScreen() {
    var grid = el("comic-hub-grid");
    if (!grid) return;
    grid.innerHTML = "";
    for (var i = 0; i < DATA.values.length; i++) {
      (function (val) {
        var card = document.createElement("button");
        card.type = "button";
        card.className = "comic-hub-card";
        card.style.setProperty("--card-accent", val.color);
        card.style.setProperty("--card-accent-text", val.textOnColor || "#111111");

        var displayName = getValueDisplayName(val, isValueRevealed(val));
        var head = document.createElement("div");
        head.className = "comic-hub-card-head";
        head.textContent = val.order + ". " + displayName;

        var thumbWrap = document.createElement("div");
        thumbWrap.className = "comic-hub-thumb-wrap";
        var firstPanel = Array.isArray(val.comic) && val.comic[0];
        if (firstPanel && firstPanel.image) {
          var img = document.createElement("img");
          img.src = firstPanel.image;
          img.alt = displayName + " 만화 미리보기";
          img.className = "comic-hub-thumb";
          thumbWrap.appendChild(img);
        }

        var footer = document.createElement("div");
        footer.className = "comic-hub-card-foot";
        footer.textContent = "4컷 만화 보기 ▶";

        card.appendChild(head);
        card.appendChild(thumbWrap);
        card.appendChild(footer);
        card.addEventListener("click", function () {
          state.activeValueId = val.id;
          state.activeStepKey = "comic";
          state.comicGalleryMode = true;
          renderValueScreen();
          showScreen("value");
        });
        grid.appendChild(card);
      })(DATA.values[i]);
    }
    var credit = el("comic-hub-credit");
    if (credit) {
      credit.textContent = DATA.aiComicCreditLabel || "그림·목소리: 생성형 AI로 제작";
    }
  }

  // ===== 6-2. 미션 모아보기 (학생 진행·배지에 영향 없음) =====
  var MISSION_HUB_EMOJIS = {
    order: "💭",
    "app-select": "🗺️",
    rewrite: "🤝",
    "spot-mask": "🔐",
    "drag-match": "🏷️"
  };

  function renderMissionHubScreen() {
    var grid = el("mission-hub-grid");
    if (!grid) return;
    grid.innerHTML = "";
    for (var i = 0; i < DATA.values.length; i++) {
      (function (val) {
        var m = val.mission || {};
        var card = document.createElement("button");
        card.type = "button";
        card.className = "comic-hub-card";
        card.style.setProperty("--card-accent", val.color);
        card.style.setProperty("--card-accent-text", val.textOnColor || "#111111");

        var displayName = getValueDisplayName(val, isValueRevealed(val));
        var head = document.createElement("div");
        head.className = "comic-hub-card-head";
        head.textContent = val.order + ". " + displayName;

        var preview = document.createElement("div");
        preview.className = "mission-hub-preview";
        var emojiEl = document.createElement("span");
        emojiEl.className = "mission-hub-emoji";
        emojiEl.setAttribute("aria-hidden", "true");
        emojiEl.textContent = MISSION_HUB_EMOJIS[m.type] || "🎯";
        var titleEl = document.createElement("span");
        titleEl.className = "mission-hub-mtitle";
        titleEl.textContent = m.title || (displayName + " 미션");
        preview.appendChild(emojiEl);
        preview.appendChild(titleEl);

        var footer = document.createElement("div");
        footer.className = "comic-hub-card-foot";
        footer.textContent = "미션 해 보기 ▶";

        card.appendChild(head);
        card.appendChild(preview);
        card.appendChild(footer);
        card.addEventListener("click", function () {
          delete state.galleryMission.solved[val.id];
          delete state.galleryMission.orderProgress[val.id];
          delete state.galleryMission.progressMap[val.id];
          state.missionFeedback = "";
          state.missionShakeIdx = null;
          state.activeValueId = val.id;
          state.activeStepKey = "mission";
          state.comicGalleryMode = false;
          state.missionGalleryMode = true;
          renderValueScreen();
          showScreen("value");
        });
        grid.appendChild(card);
      })(DATA.values[i]);
    }
  }

  // ===== 7. 인쇄용 스티커 2종 (디벗 부착용 이름표 + 실천 점검용 스티커 A4 시트) =====
  var STICKER_ROWS = 7;

  function renderStickersScreen() {
    var nameplate = el("sticker-sheet-nameplate");
    if (nameplate) {
      nameplate.innerHTML = "";

      var npTop = document.createElement("div");
      npTop.className = "np-top-row";

      var npBrand = document.createElement("div");
      npBrand.className = "np-brand";
      if (DATA.emblem && DATA.emblem.image) {
        var em = document.createElement("img");
        em.src = DATA.emblem.image;
        em.alt = DATA.schoolName + " 교표";
        em.className = "np-emblem";
        npBrand.appendChild(em);
      }
      var npTitles = document.createElement("div");
      npTitles.className = "np-titles";
      var npSchool = document.createElement("span");
      npSchool.className = "np-school";
      npSchool.textContent = DATA.schoolName;
      var npPromise = document.createElement("span");
      npPromise.className = "np-promise";
      npPromise.textContent = DATA.promiseTitle;
      npTitles.appendChild(npSchool);
      npTitles.appendChild(npPromise);
      npBrand.appendChild(npTitles);

      var npBlanks = document.createElement("div");
      npBlanks.className = "np-blanks";
      npBlanks.innerHTML =
        '<span class="np-blank-group"><span class="np-line np-line-sm"></span>학년</span>' +
        '<span class="np-blank-group"><span class="np-line np-line-sm"></span>반</span>' +
        '<span class="np-blank-group"><span class="np-line np-line-sm"></span>번</span>' +
        '<span class="np-blank-group">이름<span class="np-line np-line-lg"></span></span>';

      npTop.appendChild(npBrand);
      npTop.appendChild(npBlanks);

      var npBadges = document.createElement("div");
      npBadges.className = "np-badges-row";
      for (var i = 0; i < DATA.values.length; i++) {
        var val = DATA.values[i];
        var item = document.createElement("div");
        item.className = "np-badge-item";

        var bImg = document.createElement("img");
        bImg.src = val.badge && val.badge.image ? val.badge.image : "";
        bImg.alt = val.name + " 배지";
        bImg.className = "np-badge-img";

        var bLabel = document.createElement("span");
        bLabel.className = "np-badge-label";
        bLabel.style.background = val.color;
        bLabel.style.color = val.textOnColor || "#111111";
        bLabel.textContent = val.name;

        item.appendChild(bImg);
        item.appendChild(bLabel);
        npBadges.appendChild(item);
      }

      nameplate.appendChild(npTop);
      nameplate.appendChild(npBadges);
    }

    var checksheet = el("sticker-sheet-checksheet");
    if (checksheet) {
      checksheet.innerHTML = "";

      var csHead = document.createElement("div");
      csHead.className = "cs-header";
      csHead.textContent = DATA.schoolName + " · 실천 점검용 스티커";

      var csGrid = document.createElement("div");
      csGrid.className = "cs-grid";
      for (var r = 0; r < STICKER_ROWS; r++) {
        for (var c = 0; c < DATA.values.length; c++) {
          var vCol = DATA.values[c];
          var cell = document.createElement("div");
          cell.className = "cs-cell";
          var sImg = document.createElement("img");
          sImg.src = vCol.badge && vCol.badge.image ? vCol.badge.image : "";
          sImg.alt = vCol.name + " 스티커";
          sImg.className = "cs-badge-img";
          cell.appendChild(sImg);
          csGrid.appendChild(cell);
        }
      }

      var csCredit = document.createElement("p");
      csCredit.className = "cs-credit";
      csCredit.textContent = DATA.aiBadgeCreditLabel || "배지 그림: 생성형 AI로 제작";

      checksheet.appendChild(csHead);
      checksheet.appendChild(csGrid);
      checksheet.appendChild(csCredit);
    }
  }

  function triggerDataUrlDownload(dataUrl, fileName) {
    var link = document.createElement("a");
    link.download = fileName;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function downloadStickersPng() {
    var btn = el("btn-download-stickers");
    var prevLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = "PNG 만드는 중...";

    var tasks = [loadImageOptional(DATA.emblem && DATA.emblem.image)];
    for (var i = 0; i < DATA.values.length; i++) {
      tasks.push(loadImageOptional(DATA.values[i].badge && DATA.values[i].badge.image));
    }

    Promise.all(tasks).then(function (imgs) {
      var emblemImg = imgs[0];
      var badgeImgs = imgs.slice(1);

      // 1) 디벗 부착용 이름표 PNG (가로형 2000 x 620)
      var c1 = document.createElement("canvas");
      c1.width = 2000;
      c1.height = 620;
      var g1 = c1.getContext("2d");

      g1.fillStyle = "#FFFFFF";
      g1.fillRect(0, 0, c1.width, c1.height);

      // 외곽 흰 여백 + 점선 칼선 안내
      g1.strokeStyle = "#9CA3AF";
      g1.lineWidth = 4;
      g1.setLineDash([16, 12]);
      roundRectPath(g1, 20, 20, 1960, 580, 34);
      g1.stroke();
      g1.setLineDash([]);

      // 진남색 스티커 테두리
      g1.fillStyle = "#F8FBFF";
      g1.strokeStyle = "#1E2B4D";
      g1.lineWidth = 10;
      roundRectPath(g1, 40, 40, 1920, 540, 26);
      g1.fill();
      g1.stroke();

      // 상단 바
      g1.fillStyle = "#EAF4FF";
      roundRectPath(g1, 45, 45, 1910, 178, 22);
      g1.fill();
      g1.strokeStyle = "#1E2B4D";
      g1.lineWidth = 5;
      g1.beginPath();
      g1.moveTo(40, 223);
      g1.lineTo(1960, 223);
      g1.stroke();

      // 교표 + 학교명 + 약속 이름
      if (emblemImg) {
        g1.drawImage(emblemImg, 84, 72, 122, 122);
      }
      g1.textAlign = "left";
      g1.textBaseline = "top";
      g1.fillStyle = "#0B6EC7";
      g1.font = "900 38px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      g1.fillText(DATA.schoolName, 234, 82);
      g1.fillStyle = "#1E2B4D";
      g1.font = "900 54px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      g1.fillText(DATA.promiseTitle, 234, 128);

      // 손으로 쓸 빈칸: __학년 __반 __번 이름______
      var lx = 1055;
      var ly = 148;
      g1.fillStyle = "#1E2B4D";
      g1.font = "900 40px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      g1.textBaseline = "alphabetic";
      g1.strokeStyle = "#1E2B4D";
      g1.lineWidth = 5;

      function drawBlank(lineW, suffix) {
        g1.beginPath();
        g1.moveTo(lx, ly + 8);
        g1.lineTo(lx + lineW, ly + 8);
        g1.stroke();
        lx += lineW + 6;
        g1.fillText(suffix, lx, ly);
        lx += g1.measureText(suffix).width + 20;
      }
      drawBlank(92, "학년");
      drawBlank(92, "반");
      drawBlank(92, "번");
      g1.fillText("이름", lx, ly);
      lx += g1.measureText("이름").width + 10;
      g1.beginPath();
      g1.moveTo(lx, ly + 8);
      g1.lineTo(lx + 240, ly + 8);
      g1.stroke();

      // 아래 줄: 배지 5개 + 가치 이름
      var slotW = 1800 / 5;
      for (var k = 0; k < DATA.values.length; k++) {
        var vItem = DATA.values[k];
        var centerX = 100 + slotW * k + slotW / 2;
        if (badgeImgs[k]) {
          g1.save();
          g1.imageSmoothingEnabled = false;
          g1.drawImage(badgeImgs[k], centerX - 108, 250, 216, 216);
          g1.restore();
        }
        // 가치 이름 라벨
        g1.fillStyle = vItem.color;
        g1.strokeStyle = "#1E2B4D";
        g1.lineWidth = 5;
        roundRectPath(g1, centerX - 110, 480, 220, 66, 33);
        g1.fill();
        g1.stroke();
        g1.fillStyle = vItem.textOnColor || "#111111";
        g1.font = "900 36px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
        g1.textAlign = "center";
        g1.textBaseline = "middle";
        g1.fillText(vItem.name, centerX, 514);
      }

      // 2) 실천 점검용 스티커 A4 시트 PNG (1240 x 1754, 연한 회색 배경으로 흰 칼선 강조)
      var c2 = document.createElement("canvas");
      c2.width = 1240;
      c2.height = 1754;
      var g2 = c2.getContext("2d");

      g2.fillStyle = "#ECEFF4";
      g2.fillRect(0, 0, c2.width, c2.height);

      g2.fillStyle = "#1E2B4D";
      g2.font = "900 40px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      g2.textAlign = "center";
      g2.textBaseline = "middle";
      g2.fillText(DATA.schoolName + " · 실천 점검용 스티커", c2.width / 2, 74);

      var padX = 56;
      var topY = 126;
      var botY = 1660;
      var cols = DATA.values.length;
      var cellW = (c2.width - padX * 2) / cols;
      var cellH = (botY - topY) / STICKER_ROWS;
      var drawSize = Math.min(cellW, cellH) - 18;

      for (var row = 0; row < STICKER_ROWS; row++) {
        for (var col = 0; col < cols; col++) {
          var bImg = badgeImgs[col];
          if (!bImg) continue;
          var cx2 = padX + col * cellW + cellW / 2;
          var cy2 = topY + row * cellH + cellH / 2;
          g2.save();
          g2.imageSmoothingEnabled = false;
          g2.drawImage(bImg, cx2 - drawSize / 2, cy2 - drawSize / 2, drawSize, drawSize);
          g2.restore();
        }
      }

      g2.fillStyle = "#6B7280";
      g2.font = "700 24px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      g2.textAlign = "center";
      g2.textBaseline = "middle";
      g2.fillText(DATA.aiBadgeCreditLabel || "배지 그림: 생성형 AI로 제작", c2.width / 2, 1708);

      var url1 = c1.toDataURL("image/png");
      var url2 = c2.toDataURL("image/png");
      triggerDataUrlDownload(url1, DATA.schoolName + "_디벗_부착용_이름표.png");
      window.setTimeout(function () {
        triggerDataUrlDownload(url2, DATA.schoolName + "_실천_점검용_스티커.png");
        btn.disabled = false;
        btn.textContent = "2종 저장 완료!";
        window.setTimeout(function () {
          btn.textContent = prevLabel;
        }, 1800);
      }, 360);
    });
  }

  // ===== 이벤트 연결 =====
  function bindEvents() {
    var soundBtn = el("btn-sound-toggle");
    if (soundBtn) {
      soundBtn.addEventListener("click", function () {
        state.soundEnabled = !state.soundEnabled;
        updateSoundToggleUI();
        if (typeof state.switchComicSoundMode === "function") {
          state.switchComicSoundMode();
        }
      });
    }

    var fontScaleBtn = el("btn-font-scale");
    if (fontScaleBtn) {
      fontScaleBtn.addEventListener("click", function () {
        playSfx("click");
        cycleFontScale();
      });
    }

    var boardModeBtn = el("btn-board-mode");
    if (boardModeBtn) {
      boardModeBtn.addEventListener("click", function () {
        playSfx("click");
        toggleBoardMode();
      });
    }

    var globalRestartBtn = el("btn-global-restart");
    if (globalRestartBtn) {
      globalRestartBtn.addEventListener("click", function () {
        closeTeacherMenu();
        playSfx("click");
        openRestartModal();
      });
    }

    var openSampleBtn = el("btn-open-sample-pledge");
    if (openSampleBtn) {
      openSampleBtn.addEventListener("click", function () {
        closeTeacherMenu();
        playSfx("click");
        openSamplePledgeModal();
      });
    }

    el("btn-start").addEventListener("click", function () {
      closeTeacherMenu();
      playSfx("click");
      renderMapScreen();
      showScreen("map");
    });

    el("btn-open-comics").addEventListener("click", function () {
      closeTeacherMenu();
      playSfx("click");
      renderComicHubScreen();
      showScreen("comic-hub");
    });

    el("btn-comic-hub-back").addEventListener("click", function () {
      playSfx("click");
      renderStartScreen();
      showScreen("start");
    });

    el("btn-open-missions").addEventListener("click", function () {
      closeTeacherMenu();
      playSfx("click");
      renderMissionHubScreen();
      showScreen("mission-hub");
    });

    el("btn-mission-hub-back").addEventListener("click", function () {
      playSfx("click");
      renderStartScreen();
      showScreen("start");
    });

    el("btn-open-stickers").addEventListener("click", function () {
      closeTeacherMenu();
      playSfx("click");
      renderStickersScreen();
      showScreen("stickers");
    });

    el("btn-open-cert-preview").addEventListener("click", function () {
      closeTeacherMenu();
      playSfx("cert");
      state.certPreviewMode = true;
      state.certCelebratedOnce = false;
      syncAvatarVisuals();
      renderCertificateScreen();
      showScreen("certificate");
      startCertConfetti();
    });

    var teacherMenuBtn = el("btn-teacher-menu");
    if (teacherMenuBtn) {
      teacherMenuBtn.addEventListener("click", function (evt) {
        evt.stopPropagation();
        toggleTeacherMenu();
      });
    }
    document.addEventListener("click", function (evt) {
      var pop = el("teacher-menu-popover");
      var trig = el("btn-teacher-menu");
      if (!pop || pop.hidden) return;
      if (evt.target && ((pop.contains && pop.contains(evt.target)) || (trig && trig.contains && trig.contains(evt.target)))) {
        return;
      }
      closeTeacherMenu();
    });

    el("btn-stickers-back").addEventListener("click", function () {
      playSfx("click");
      renderStartScreen();
      showScreen("start");
    });

    el("btn-print-stickers").addEventListener("click", function () {
      window.print();
    });

    el("btn-download-stickers").addEventListener("click", downloadStickersPng);

    el("btn-back-start").addEventListener("click", function () {
      playSfx("click");
      renderStartScreen();
      showScreen("start");
    });

    el("btn-open-cert").addEventListener("click", function () {
      if (getEarnedCount() === DATA.values.length) {
        state.certPreviewMode = false;
        state.certCelebratedOnce = false;
        syncAvatarVisuals();
        playSfx("cert");
        renderCertificateScreen();
        showScreen("certificate");
        startCertConfetti();
      }
    });

    el("btn-value-back-map").addEventListener("click", function () {
      if (state.comicGalleryMode) {
        renderComicHubScreen();
        showScreen("comic-hub");
      } else if (state.missionGalleryMode) {
        renderMissionHubScreen();
        showScreen("mission-hub");
      } else {
        renderMapScreen();
        showScreen("map");
      }
    });

    el("btn-value-prev").addEventListener("click", function () {
      if (state.missionGalleryMode) {
        renderMissionHubScreen();
        showScreen("mission-hub");
        return;
      }
      var val = getValueById(state.activeValueId);
      if (!val) return;
      var available = getAvailableSteps(val);
      var idx = available.indexOf(state.activeStepKey);
      if (idx <= 0) {
        renderMapScreen();
        showScreen("map");
      } else {
        state.activeStepKey = available[idx - 1];
        renderValueScreen();
      }
    });

    el("btn-value-next").addEventListener("click", function () {
      var val = getValueById(state.activeValueId);
      if (!val) return;
      var available = getAvailableSteps(val);
      var idx = available.indexOf(state.activeStepKey);
      if (idx < available.length - 1) {
        state.activeStepKey = available[idx + 1];
        renderValueScreen();
      } else {
        openBadgeCelebration(val.id);
      }
    });

    el("btn-celeb-map").addEventListener("click", function () {
      renderMapScreen();
      showScreen("map");
    });

    el("btn-celeb-cert").addEventListener("click", function () {
      state.certPreviewMode = false;
      state.certCelebratedOnce = false;
      syncAvatarVisuals();
      playSfx("cert");
      renderCertificateScreen();
      showScreen("certificate");
      startCertConfetti();
      openAvatarModal();
    });

    el("btn-cert-back-map").addEventListener("click", function () {
      playSfx("click");
      if (state.certPreviewMode) {
        state.certPreviewMode = false;
        syncAvatarVisuals();
        renderStartScreen();
        showScreen("start");
      } else {
        syncAvatarVisuals();
        renderMapScreen();
        showScreen("map");
      }
    });

    var certNameInput = el("cert-name-input");
    if (certNameInput) {
      certNameInput.addEventListener("change", maybeCelebrateCertComplete);
      certNameInput.addEventListener("blur", maybeCelebrateCertComplete);
    }

    el("btn-clear-sign").addEventListener("click", clearSignature);
    el("btn-download-png").addEventListener("click", downloadCertificatePng);
    document.addEventListener("fullscreenchange", function () {
      if (!document.fullscreenElement && state.boardMode) {
        state.boardMode = false;
        applyBoardMode();
      }
    });

    var openAvatarBtn = el("btn-open-avatar");
    if (openAvatarBtn) {
      openAvatarBtn.addEventListener("click", function () {
        playSfx("click");
        openAvatarModal();
      });
    }
    var certAvatarBtn = el("btn-cert-avatar");
    if (certAvatarBtn) {
      certAvatarBtn.addEventListener("click", function () {
        playSfx("click");
        openAvatarModal();
      });
    }
    var avatarDoneBtn = el("btn-avatar-done");
    if (avatarDoneBtn) {
      avatarDoneBtn.addEventListener("click", function () {
        playSfx("ok");
        closeAvatarModal();
      });
    }
    var avatarModal = el("avatar-modal");
    if (avatarModal) {
      avatarModal.addEventListener("click", function (evt) {
        if (evt.target === avatarModal) closeAvatarModal();
      });
    }

    var restartCancelBtn = el("btn-restart-cancel");
    if (restartCancelBtn) {
      restartCancelBtn.addEventListener("click", closeRestartModal);
    }
    var restartConfirmBtn = el("btn-restart-confirm");
    if (restartConfirmBtn) {
      restartConfirmBtn.addEventListener("click", resetAll);
    }
    var restartModal = el("restart-modal");
    if (restartModal) {
      restartModal.addEventListener("click", function (evt) {
        if (evt.target === restartModal) closeRestartModal();
      });
    }
    var sampleCloseBtn = el("btn-sample-close");
    if (sampleCloseBtn) {
      sampleCloseBtn.addEventListener("click", function () {
        playSfx("click");
        closeSamplePledgeModal();
      });
    }
    var sampleAvatarBtn = el("btn-sample-avatar");
    if (sampleAvatarBtn) {
      sampleAvatarBtn.addEventListener("click", function () {
        playSfx("wrong");
        openRewardLockModal();
      });
    }
    var sampleModal = el("sample-pledge-modal");
    if (sampleModal) {
      sampleModal.addEventListener("click", function (evt) {
        if (evt.target === sampleModal) closeSamplePledgeModal();
      });
    }
    var rewardOkBtn = el("btn-reward-lock-ok");
    if (rewardOkBtn) {
      rewardOkBtn.addEventListener("click", function () {
        playSfx("click");
        closeRewardLockModal();
      });
    }
    var rewardModal = el("reward-lock-modal");
    if (rewardModal) {
      rewardModal.addEventListener("click", function (evt) {
        if (evt.target === rewardModal) closeRewardLockModal();
      });
    }
    document.addEventListener("keydown", function (evt) {
      if (evt.key === "Escape") {
        var rwModal = el("reward-lock-modal");
        var rModal = el("restart-modal");
        var aModal = el("avatar-modal");
        var sModal = el("sample-pledge-modal");
        var tPop = el("teacher-menu-popover");
        if (rwModal && !rwModal.hidden) closeRewardLockModal();
        else if (rModal && !rModal.hidden) closeRestartModal();
        else if (aModal && !aModal.hidden) closeAvatarModal();
        else if (sModal && !sModal.hidden) closeSamplePledgeModal();
        else if (tPop && !tPop.hidden) closeTeacherMenu();
      }
    });
  }

  // ===== 부팅 =====
  updateSoundToggleUI();
  applyFontScale();
  applyBoardMode();
  syncAvatarVisuals();
  renderStartScreen();
  renderMapScreen();
  initSignaturePad();
  bindEvents();
  showScreen("start");
})();
