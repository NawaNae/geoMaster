// ================================================================
// 2. APPLICATION STATE (With Device ID Session, Spectator View & IME Flags)
// ================================================================
function computeHardwareFingerprint() {
  const parts = [
    navigator.userAgent || "",
    navigator.language || "",
    `${screen.width || 0}x${screen.height || 0}x${screen.colorDepth || 0}`,
    String(navigator.hardwareConcurrency || ""),
    String(navigator.deviceMemory || ""),
    (Intl && Intl.DateTimeFormat ? Intl.DateTimeFormat().resolvedOptions().timeZone : "") || ""
  ];
  try {
    const cvs = document.createElement("canvas");
    cvs.width = 120;
    cvs.height = 32;
    const gl = cvs.getContext("webgl") || cvs.getContext("experimental-webgl");
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        parts.push(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || "");
        parts.push(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
      }
    } else {
      const ctx = cvs.getContext("2d");
      if (ctx) {
        ctx.textBaseline = "top";
        ctx.font = "13px sans-serif";
        ctx.fillStyle = "#0ea5e9";
        ctx.fillRect(4, 2, 54, 18);
        ctx.fillStyle = "#f8fafc";
        ctx.fillText("TW-GeoMaster", 6, 8);
        parts.push(cvs.toDataURL().slice(-48));
      }
    }
  } catch (_) {}

  let h = 0x811c9dc5;
  const raw = parts.join("|");
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function getOrCreateStableDeviceId() {
  try {
    const params = new URLSearchParams(window.location.search);
    const devOverride = params.get("dev_id") || params.get("device");
    if (devOverride && devOverride.trim()) {
      return "dev_" + devOverride.trim().replace(/[^a-zA-Z0-9_-]/g, "");
    }
  } catch (_) {}

  const fp = computeHardwareFingerprint();
  let uuid = "";
  try {
    uuid = localStorage.getItem("tw_geomaster_device_uuid") || "";
    if (!uuid) {
      uuid =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID().replace(/-/g, "").slice(0, 10)
          : Math.random().toString(36).slice(2, 10);
      localStorage.setItem("tw_geomaster_device_uuid", uuid);
    }
  } catch (_) {
    uuid = fp;
  }
  return `dev_${fp}_${uuid}`;
}

const STABLE_DEVICE_ID = getOrCreateStableDeviceId();

function getOrCreateTabInstanceId(baseDeviceId) {
  try {
    let tabId = sessionStorage.getItem("tw_geomaster_tab_instance_id") || "";
    if (!tabId) {
      tabId = baseDeviceId + "_" + Math.random().toString(36).slice(2, 6);
      sessionStorage.setItem("tw_geomaster_tab_instance_id", tabId);
    }
    return tabId;
  } catch (_) {
    return baseDeviceId;
  }
}

const TAB_INSTANCE_ID = getOrCreateTabInstanceId(STABLE_DEVICE_ID);

const state = {
  uiLocale: typeof detectInitialUiLocale === "function" ? detectInitialUiLocale() : "zh-TW",
  activeMapPackId: typeof DEFAULT_MAP_PACK_ID !== "undefined" ? DEFAULT_MAP_PACK_ID : "tw_modern",
  activeMapPackIds: [typeof DEFAULT_MAP_PACK_ID !== "undefined" ? DEFAULT_MAP_PACK_ID : "tw_modern"],
  packOptions: {
    worldIncludeMicrostates: true,
    worldNameLocale: "all",       // 'all' | 'tw' | 'cn' | 'hk' (or comma-separated subset like 'tw,hk')
    worldStrictFullName: false,   // true = disallow abbreviations/short aliases (e.g. 大馬, 聖多美)
    cnAllowSingleCharAlias: false,
    rocTerritoryVariant: "begonia_full",
    includeMunicipalities: true,
    showDisputedBorders: true,
    showDisputedBordersInNoBorderMode: false
  },
  difficulty: "casual",       // 'casual' | 'county_only' | 'hard_suffix' | 'hard_full' | 'master_hierarchy'
  packLevels: {
    tw_modern: ["town"],          // subset of ['country', 'province', 'county', 'town']
    jp_pref: ["sub1"],            // subset of ['country', 'sub1']
    cn_prov: ["sub1"],            // subset of ['country', 'sub1']
    roc_1949: ["sub1"],           // subset of ['country', 'sub1']
    world_countries: ["country"]  // ['country']
  },
  packDifficultyMode: "unified",  // 'unified' | 'max_per_pack' | 'custom'
  packDifficulties: {
    tw_modern: "casual",
    jp_pref: "casual",
    cn_prov: "casual",
    roc_1949: "casual",
    world_countries: "casual"
  },
  playMode: "free",           // 'free' | 'target_random' | 'target_click' | 'satellite_quiz' | 'pin_drop' | 'study'
  preStudyPlayMode: "free",   // Remembered quiz playMode to restore when exiting study mode
  targetQuestionLimit: 0,     // 0 = all/unlimited; >0 = N questions per round (target_random / satellite_quiz)
  allowPass: true,            // Allow Pass/Skip in target_random / satellite_quiz
  hideGuessedOthers: false,   // Hide already-guessed other regions/stations/POIs (defaults to true when N-question limit > 0)
  questionCountdownEnabled: false, // 啟用每題倒數 (target_random / satellite_quiz / pin_drop)
  questionCountdownMode: "rush",   // 'normal' (一般每題倒數, 超時0分Pass) | 'rush' (搶答倒數: 先答對滿分, 慢答對仍可加分)
  questionCountdownSec: 15,        // Per-question countdown duration in seconds (5 | 10 | 15 | 20 | 30)
  rushGraceSec: 5,                 // Multiplayer rush grace window (seconds) after first player answers correctly
  pinDropCountdownBonus: true,     // 標點模式倒數計分加成 (default ON in rush mode; awards speed bonus)
  rushScore: 0,                    // Cumulative per-question countdown/rush score in name-quiz modes
  rushQuestionHistory: [],         // Per-question score records [{ questionIndex, targetKey, score, passed, isFirstSolver }]
  mpQuestionSync: {
    questionIndex: 0,
    targetKey: "",
    firstSolverId: null,
    firstSolverName: "",
    firstSolvedAt: 0,
    graceTriggered: false,
    localAnswered: false,
    localScore: 0,
    localPassed: false,
    answersByPlayer: {}
  },
  questionTimer: {
    active: false,
    totalMs: 15000,
    remainingMs: 15000,
    startedAt: 0,
    deadlineAt: 0,
    intervalId: null,
    autoNextTimerId: null,
    lastBeepSec: null
  },
  targetQueue: [],            // Synchronized/ordered queue of { kind, id } for N-question or synced PK rounds
  targetQueueIndex: 0,
  passedTargetKeys: new Set(),
  satelliteStyle: "day",      // 'day' | 'night' | 'hybrid'
  satelliteLockViewport: true,
  satelliteWrongPenaltyEnabled: false,   // 允許輸入錯誤扣分（可單獨開啟）
  satelliteWrongPenaltyPoints: 100,      // 每次答錯扣分（預設 100 分）
  satelliteAttemptLimitEnabled: true,    // 單題輸入上限限制（預設開啟）
  satelliteAttemptLimit: 5,              // 單題輸入上限次數（預設 5 次）
  satelliteDisableAutoMatch: true,       // 預設開啟不自動匹配（都要按 Enter 送出）
  satelliteCurrentAttempts: 0,           // 目前此題已輸入錯誤次數（切題/重開時歸零）
  satellitePenaltyTotal: 0,              // 本局衛星模式累計錯誤扣分
  satelliteScore: 0,                     // 本局衛星模式累計分數
  _savedAutoSubmitChecked: null,         // 離開衛星模式或重新開啟自動匹配時還原用
  satelliteOutlineRevealed: false,
  satelliteActiveQuestionStyle: "day",
  satelliteSavedBaseLayer: null,
  satelliteSavedDistrictBorders: null,
  satelliteViewportLocked: false,
  satelliteTargetPoint: null,
  pinDropRounds: 10,          // 5 | 10 | 20 | 0 (0 = endless)
  pinDropBaseLayer: "satellite", // 'satellite' | 'terrain' | 'vector'
  pinDropLockBaseLayer: false,
  pinDropShowTargetOutline: false, // 預設關閉：勾選後才在題目旁顯示目標形狀輪廓（不含座標位置）
  pinDropShowBorders: false,  // 預設關閉：不顯示所有行政區區塊邊界
  pinDropHideGuessed: true,   // 預設開啟：隱藏先前已猜過的地區與地標
  pinDropHideCounty: false,   // 困難模式：隱藏縣市只顯示鄉鎮市區（重名自動指定縣市）
  pinDropSavedBaseLayer: null,
  pinDropSavedDistrictBorders: null,
  pinDrop: {
    active: false,
    totalRounds: 10,
    currentRound: 0,
    phase: "idle",            // 'idle' | 'placing' | 'revealed' | 'finished'
    queue: [],
    currentTarget: null,
    guessLatLng: null,
    lastReveal: null,
    history: [],
    totalScore: 0
  },
  mapLayer: "vector",         // 'vector' | 'terrain' | 'street' | 'satellite' | 'satellite_night' | 'satellite_hybrid'
  showRailOverlay: false,     // Default OFF
  transportMode: "off",       // 'off' | 'rail_only' | 'lines_and_stations' | 'stations_only'
  showDistrictBorders: true,  // Toggleable administrative boundaries (區界開關)
  showStationNames: false,    // Hidden by default so station names don't spoil answers
  openRailLoaded: false,      // True when OpenRailwayMap tiles successfully load in browser
  hideMrtLinesOnOpenRail: false, // User toggle: hide MRT lines on openrail loaded, keep colored dots
  p2pLayerRule: "free",       // 'free' | 'locked'
  p2pForcedLayer: "vector",
  p2pRailRule: "free", // 'free' | 'ban_roads_only' | 'ban_rail' | 'force_lines' | 'force_rail_only'
  p2pBorderRule: "free", // 'free' | 'force_off'
  leaderLineMode: "smart",    // 'smart' | 'all_callout' | 'inline_only'
  // Performance & Label Display Settings (Local only, never synced in P2P; persisted per device)
  dragSyncMode: "realtime_raf",// 'hide_on_move' (高效能移動時隱藏) | 'realtime_raf' (即時同步跟隨)
  maxVisibleCallouts: 30,     // Max callout labels on screen
  minPolygonPixelSize: 22,    // Hide labels for polygons smaller than this when zoomed out
  perfLiteMode: true,         // Disable heavy CSS blurs by default for 60FPS
  mapFontScale: 1.0,          // Global map label font scale multiplier (0.7 - 2.0)
  floatingLabelGapScale: 1.0, // Zoom-adaptive distance multiplier between dot and floating label (0.0 - 2.0)
  floatingLabelOverlapMode: "auto", // 'auto' | 'offset_hide' | 'shrink_only' | 'show_all'
  pinDropDoubleClickSubmit: false, // Personal pref: default OFF (double-click zooms instead of submitting in pin_drop)
  isImeComposing: false,      // Tracks Windows Bopomofo / IME dotted-underline state!
  selectedCounties: new Set((typeof getActiveGroups === "function" ? getActiveGroups() : TAIWAN_ADMIN_DATA).map((c) => c.name)),
  selectedTownIds: new Set((typeof getActiveItems === "function" ? getActiveItems() : ALL_TOWNS).map((t) => t.id)),
  unlockedTowns: new Set(),
  unlockedCounties: new Set(),
  unlockedProvinces: new Set(),
  missedTowns: new Set(),
  unlockedStations: new Set(),
  missedStations: new Set(),
  targetStationKey: null,
  unlockedPois: new Set(),
  missedPois: new Set(),
  targetPoiId: null,
  regionQuizEnabled: true,
  stationQuizEnabled: false,
  airportQuizEnabled: false,
  portQuizEnabled: false,
  reservoirQuizEnabled: false,
  lakeQuizEnabled: false,
  settlementQuizEnabled: false,
  capitalQuizEnabled: false,
  landmarkQuizEnabled: false,
  airportSubTypes: new Set(["intl", "domestic", "military"]),
  portSubTypes: new Set(["intl_commercial", "intl_aux", "fishery_cat1"]),
  reservoirSubTypes: new Set(["res_major"]),
  lakeSubTypes: new Set(["lake_scenic"]),
  settlementSubTypes: new Set(["signage_major"]),
  quizTargetMode: "region", // Derived legacy mode: 'region' | 'station' | 'mixed'
  settingsTab: "simple",    // 'simple' | 'advanced' (Default 'simple' per user spec)
  showRawOpenRailwayTile: false,
  showStationTerminusHints: false,
  allowTargetHints: false,         // 指定/隨機模式下預設關閉提示 (可於設定開啟或由房主禁用)
  filterStationsByRegion: false,   // 混合模式下：僅猜所選行政區域內的鐵道車站 // 軌道猜謎下預設不顯示路線頭尾端點站提示 (防劇透, 可手動開啟)
  useAlgorithmicCleanRailTile: false,
  quizStationLines: new Set(),
  isGameOver: false,
  targetId: null,
  lastTargetLat: 23.75,
  lastTargetLng: 120.95,
  hintLevel: 0,
  timerMode: "up",
  countdownTotalSec: 300,
  elapsedSec: 0,
  timerRunning: false,
  timerInterval: null,
  soundEnabled: false,
  enableLegacyStationOnlyMode: false,
  deviceId: STABLE_DEVICE_ID,
  localInstanceId: TAB_INSTANCE_ID,
  nickname: (function () {
    try {
      return localStorage.getItem("tw_geomaster_nickname") || "GeoMasterTW";
    } catch (_) {
      return "GeoMasterTW";
    }
  })(),
  hubEntryTab: "solo",        // 'solo' | 'host' | 'join'
  p2pPanelExpanded: false,    // Legacy flag kept for compatibility
  roomCode: "",
  roomPassword: "",
  roomHasPassword: false,     // Whether target room requires a password (checked on link entry)
  bannedDevices: new Set(),   // Host-side banned deviceIds for this game room
  pendingJoinRoomCode: "",    // Room code being joined via URL or client entry modal
  pendingJoinRole: "spectator",
  peer: null,
  conn: null,
  peers: new Map(),           // Host-side: senderId -> DataConnection (prevents multi-player overwrite)
  players: {},                // Roster: senderId -> { id, deviceId, name, role, isReady, finished, ... }
  bcChannel: null,
  isHost: false,
  role: "solo",               // 'solo' | 'host' | 'player' | 'spectator'
  spectatingPlayerId: null,   // Player ID currently being watched on map & sidebar
  spectatorLayerInitialized: false,
  _configToastTimer: null,    // Auto-dismiss timer for lightweight room setting change toast
  _readyJustClearedByHost: false,
  _lastBroadcastConfigJson: "",
  matchInProgress: false,
  promptedLastPlayer: false,
  isReady: false,
  finished: false,
  finalStats: null,
  stats: {
    totalAttempts: 0,
    correctAttempts: 0,
    wrongAttempts: 0,
    streak: 0,
    maxStreak: 0
  },
  opponent: {
    name: "對手",
    score: 0,
    total: 368,
    stationScore: 0,
    stationTotal: 0,
    macroProgress: {},
    lastUnlocked: "尚無動態",
    connected: false,
    isReady: false,
    finished: false,
    finalStats: null
  },
  aiRivalActive: false,
  aiRivalTimer: null
};

// Device-local Display & Performance Preferences Persistence (Never synced in P2P)
const DISPLAY_PREFS_STORAGE_KEY = "tw_geomaster_display_prefs_v1";

function clampMapFontScale(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1.0;
  return Math.round(Math.max(0.7, Math.min(2.0, n)) * 10) / 10;
}

function clampFloatingLabelGapScale(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1.0;
  return Math.round(Math.max(0.0, Math.min(2.0, n)) * 10) / 10;
}

function saveDeviceDisplayPrefs() {
  try {
    if (typeof localStorage === "undefined" || !localStorage || typeof localStorage.setItem !== "function") return;
    const payload = {
      mapFontScale: clampMapFontScale(state.mapFontScale),
      floatingLabelGapScale: clampFloatingLabelGapScale(state.floatingLabelGapScale),
      floatingLabelOverlapMode: ["auto", "offset_hide", "shrink_only", "show_all"].includes(state.floatingLabelOverlapMode)
        ? state.floatingLabelOverlapMode
        : "auto",
      dragSyncMode: state.dragSyncMode === "hide_on_move" ? "hide_on_move" : "realtime_raf",
      maxVisibleCallouts: Math.max(0, Math.min(100, parseInt(state.maxVisibleCallouts, 10) || 0)),
      minPolygonPixelSize: Math.max(8, Math.min(48, parseInt(state.minPolygonPixelSize, 10) || 22)),
      perfLiteMode: Boolean(state.perfLiteMode),
      leaderLineMode: ["smart", "all_callout", "inline_only"].includes(state.leaderLineMode) ? state.leaderLineMode : "smart",
      showDistrictBorders: Boolean(state.showDistrictBorders),
      showStationNames: Boolean(state.showStationNames),
      hideMrtLinesOnOpenRail: Boolean(state.hideMrtLinesOnOpenRail),
      showRawOpenRailwayTile: Boolean(state.showRawOpenRailwayTile),
      soundEnabled: Boolean(state.soundEnabled),
      pinDropDoubleClickSubmit: Boolean(state.pinDropDoubleClickSubmit)
    };
    localStorage.setItem(DISPLAY_PREFS_STORAGE_KEY, JSON.stringify(payload));
  } catch (_) {}
}

function loadDeviceDisplayPrefs() {
  try {
    if (typeof localStorage === "undefined" || !localStorage || typeof localStorage.getItem !== "function") return false;
    const raw = localStorage.getItem(DISPLAY_PREFS_STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return false;
    if (saved.mapFontScale !== undefined) state.mapFontScale = clampMapFontScale(saved.mapFontScale);
    if (saved.floatingLabelGapScale !== undefined) {
      state.floatingLabelGapScale = clampFloatingLabelGapScale(saved.floatingLabelGapScale);
    }
    if (["auto", "offset_hide", "shrink_only", "show_all"].includes(saved.floatingLabelOverlapMode)) {
      state.floatingLabelOverlapMode = saved.floatingLabelOverlapMode;
    }
    if (saved.dragSyncMode === "hide_on_move" || saved.dragSyncMode === "realtime_raf") {
      state.dragSyncMode = saved.dragSyncMode;
    }
    if (Number.isFinite(Number(saved.maxVisibleCallouts))) {
      state.maxVisibleCallouts = Math.max(0, Math.min(100, parseInt(saved.maxVisibleCallouts, 10)));
    }
    if (Number.isFinite(Number(saved.minPolygonPixelSize))) {
      state.minPolygonPixelSize = Math.max(8, Math.min(48, parseInt(saved.minPolygonPixelSize, 10)));
    }
    if (typeof saved.perfLiteMode === "boolean") state.perfLiteMode = saved.perfLiteMode;
    if (["smart", "all_callout", "inline_only"].includes(saved.leaderLineMode)) {
      state.leaderLineMode = saved.leaderLineMode;
    }
    if (typeof saved.showDistrictBorders === "boolean") state.showDistrictBorders = saved.showDistrictBorders;
    if (typeof saved.showStationNames === "boolean") state.showStationNames = saved.showStationNames;
    if (typeof saved.hideMrtLinesOnOpenRail === "boolean") state.hideMrtLinesOnOpenRail = saved.hideMrtLinesOnOpenRail;
    if (typeof saved.showRawOpenRailwayTile === "boolean") state.showRawOpenRailwayTile = saved.showRawOpenRailwayTile;
    if (typeof saved.soundEnabled === "boolean") state.soundEnabled = saved.soundEnabled;
    if (typeof saved.pinDropDoubleClickSubmit === "boolean") state.pinDropDoubleClickSubmit = saved.pinDropDoubleClickSubmit;
    return true;
  } catch (_) {
    return false;
  }
}

loadDeviceDisplayPrefs();

// Initialize default selected transport lines from data/transport-data.js
state.selectedTransportLines = new Set(TAIWAN_SELECTABLE_LINES.map((l) => l.id));

function isTargetQuizPlayMode(pm = state.playMode) {
  return pm === "target_random" || pm === "target_click" || pm === "satellite_quiz";
}

function isRandomTargetPlayMode(pm = state.playMode) {
  return pm === "target_random" || pm === "satellite_quiz";
}

// Keeps legacy state.quizTargetMode synchronized with multi-select topic toggles
function syncLegacyQuizTargetMode() {
  const hasR = Boolean(state.regionQuizEnabled);
  const hasS = Boolean(state.stationQuizEnabled && state.quizStationLines && state.quizStationLines.size > 0);
  const hasA = Boolean(state.airportQuizEnabled && state.airportSubTypes && state.airportSubTypes.size > 0);
  const hasP = Boolean(state.portQuizEnabled && state.portSubTypes && state.portSubTypes.size > 0);
  const hasRes = Boolean(state.reservoirQuizEnabled && state.reservoirSubTypes && state.reservoirSubTypes.size > 0);
  const hasLk = Boolean(state.lakeQuizEnabled && state.lakeSubTypes && state.lakeSubTypes.size > 0);
  const hasStl = Boolean(state.settlementQuizEnabled && state.settlementSubTypes && state.settlementSubTypes.size > 0);
  const hasCap = Boolean(state.capitalQuizEnabled);
  const hasLm = Boolean(state.landmarkQuizEnabled);
  const activeCount = (hasR ? 1 : 0) + (hasS ? 1 : 0) + (hasA ? 1 : 0) + (hasP ? 1 : 0) + (hasRes ? 1 : 0) + (hasLk ? 1 : 0) + (hasStl ? 1 : 0) + (hasCap ? 1 : 0) + (hasLm ? 1 : 0);
  if (activeCount === 1 && hasR) {
    state.quizTargetMode = "region";
  } else if (activeCount === 1 && hasS) {
    state.quizTargetMode = "station";
  } else {
    state.quizTargetMode = "mixed";
  }
  return state.quizTargetMode;
}

// Returns whether local user is allowed to change game difficulty/scope/rules
// In Solo mode: true (local only, never broadcast). In Multiplayer room: ONLY Host!
function canLocalModifyGameConfig() {
  if (!state.roomCode && !state.aiRivalActive) return true;
  return Boolean(state.isHost);
}

// Returns the active view state for map polygons, stations, labels, and sidebar progress.
// When in Spectator mode (or finished & watching another player), returns that player's live map state.
function getActiveViewState() {
  const canSpectateOther =
    Boolean(state.roomCode || state.aiRivalActive) &&
    (state.role === "spectator" || state.finished) &&
    state.spectatingPlayerId &&
    state.spectatingPlayerId !== state.localInstanceId &&
    state.players &&
    state.players[state.spectatingPlayerId];

  if (!canSpectateOther) {
    return state;
  }

  const p = state.players[state.spectatingPlayerId];
  if (!p._viewSets) {
    p._viewSets = {
      unlockedTowns: new Set(Array.isArray(p.unlockedTowns) ? p.unlockedTowns : []),
      unlockedCounties: new Set(Array.isArray(p.unlockedCounties) ? p.unlockedCounties : []),
      unlockedProvinces: new Set(Array.isArray(p.unlockedProvinces) ? p.unlockedProvinces : []),
      missedTowns: new Set(Array.isArray(p.missedTowns) ? p.missedTowns : []),
      unlockedStations: new Set(Array.isArray(p.unlockedStations) ? p.unlockedStations : []),
      missedStations: new Set(Array.isArray(p.missedStations) ? p.missedStations : []),
      unlockedPois: new Set(Array.isArray(p.unlockedPois) ? p.unlockedPois : []),
      missedPois: new Set(Array.isArray(p.missedPois) ? p.missedPois : [])
    };
  }

  return {
    unlockedTowns: p._viewSets.unlockedTowns,
    unlockedCounties: p._viewSets.unlockedCounties,
    unlockedProvinces: p._viewSets.unlockedProvinces,
    missedTowns: p._viewSets.unlockedTowns && p._viewSets.missedTowns ? p._viewSets.missedTowns : new Set(),
    unlockedStations: p._viewSets.unlockedStations,
    missedStations: p._viewSets.missedStations,
    unlockedPois: p._viewSets.unlockedPois || new Set(),
    missedPois: p._viewSets.missedPois || new Set(),
    targetId: p.targetId || null,
    targetStationKey: p.targetStationKey || null,
    targetPoiId: p.targetPoiId || null,
    isGameOver: Boolean(p.finished),
    spectatingPlayer: p
  };
}

// ================================================================
// 3. WEB AUDIO SYNTHESIZER
// ================================================================
let audioCtx = null;
function playTone(type) {
  if (!state.soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === "unlock") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.14);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === "tier") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(880, now + 0.16);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (type === "error") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(140, now + 0.15);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    }
  } catch (e) {}
}

function isHideGuessedOthersActive(vState = state) {
  return Boolean(
    state.hideGuessedOthers &&
      !(vState && vState.isGameOver) &&
      (state.playMode === "target_random" ||
        state.playMode === "satellite_quiz" ||
        state.playMode === "pin_drop")
  );
}

function isLimitedQuestionRoundActive() {
  return Boolean(
    (state.playMode === "target_random" || state.playMode === "satellite_quiz") &&
      Math.max(0, parseInt(state.targetQuestionLimit, 10) || 0) > 0 &&
      Array.isArray(state.targetQueue) &&
      state.targetQueue.length > 0
  );
}

function isStudyModeActive() {
  return state.playMode === "study";
}

function canUseHistoricalBasemap() {
  const pack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  const supportsHist = Boolean(pack && pack.features && pack.features.supportsHistoricalBasemap);
  if (!supportsHist) return false;
  const vState = typeof getActiveViewState === "function" ? getActiveViewState() : state;
  return Boolean(state.isGameOver || state.playMode === "study" || (vState && vState.isGameOver));
}
