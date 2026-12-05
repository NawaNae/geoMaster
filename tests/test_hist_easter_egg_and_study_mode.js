#!/usr/bin/env node
"use strict";

/**
 * TDD Suite for:
 *  1. ROC 1945 Historical Scroll Easter Egg (歷史掛圖彩蛋): only available in answer-reveal / study mode
 *  2. Higher transparency (lower fillOpacity) for guessed (unlocked) and missed (red) polygons & hotspots on historical scroll
 *  3. Study Mode (背題模式): view all answers of selected scope immediately without playing, in normal colors
 * Run: node tests/test_hist_easter_egg_and_study_mode.js
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const readRepo = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

let passed = 0;
let failed = 0;
const failures = [];

function check(cond, group, msg) {
  if (cond) {
    passed++;
  } else {
    failed++;
    failures.push(`[${group}] ${msg}`);
  }
}

// =========================================================================
// 1. STATIC HTML CHECKS
// =========================================================================
const indexHtml = readRepo("index.html");
check(indexHtml.includes('id="btn-top-study"'), "1.HTML", "Top bar has btn-top-study");
check(indexHtml.includes('id="btn-playmode-study"'), "1.HTML", "Mode settings has btn-playmode-study");
check(indexHtml.includes('id="study-dock-bar"'), "1.HTML", "Bottom dock has study-dock-bar");
check(indexHtml.includes('id="btn-study-mode"'), "1.HTML", "Footer has btn-study-mode");
check(indexHtml.includes('id="btn-study-start-quiz"'), "1.HTML", "Study dock has btn-study-start-quiz");
check(indexHtml.includes('id="btn-study-open-scope"'), "1.HTML", "Study dock has btn-study-open-scope");
check(indexHtml.includes("看答案／背題專屬"), "1.HTML", "Historical scroll button tooltip states answer-reveal/study-only");

// =========================================================================
// 2. RUNTIME SANDBOX SETUP
// =========================================================================
function createMockEl(id = "", tag = "div") {
  const classes = new Set();
  if (String(id).startsWith("modal-") || id === "btn-layer-historical" || id === "study-dock-bar") {
    classes.add("hidden");
  }
  const attrs = new Map();
  if (id === "btn-layer-historical") attrs.set("data-layer", "historical");
  const children = [];
  const el = {
    id,
    tagName: tag.toUpperCase(),
    textContent: "",
    innerText: "",
    value: "",
    checked: false,
    disabled: false,
    options: [],
    selectedIndex: 0,
    style: { setProperty() {}, getPropertyValue: () => "", width: "" },
    dataset: {},
    children,
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      contains: (c) => classes.has(c),
      toggle: (c, force) => {
        if (force === undefined) classes.has(c) ? classes.delete(c) : classes.add(c);
        else if (force) classes.add(c);
        else classes.delete(c);
      }
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    addEventListener: () => {},
    appendChild: (ch) => { children.push(ch); return ch; },
    replaceChildren: (...chs) => { children.length = 0; children.push(...chs); },
    cloneNode: () => createMockEl(`${id}-clone`, tag),
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    focus: () => {},
    remove: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 40, width: 100, height: 40 })
  };
  el.content = { firstElementChild: el, cloneNode: () => createMockEl(`${id}-clone`, tag) };
  return el;
}

const domCache = {};
function getEl(id) {
  if (!domCache[id]) domCache[id] = createMockEl(id);
  return domCache[id];
}

const createdTileLayers = [];
const sandbox = {
  console,
  Math,
  Date,
  Set,
  Map,
  Array,
  Object,
  JSON,
  Number,
  String,
  Boolean,
  Promise,
  RegExp,
  Intl,
  URLSearchParams,
  Error,
  parseInt,
  parseFloat,
  isNaN,
  isFinite,
  setTimeout: () => 1,
  clearTimeout: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  requestAnimationFrame: (cb) => { if (typeof cb === "function") cb(); return 1; },
  cancelAnimationFrame: () => {},
  MutationObserver: class { observe() {} disconnect() {} },
  ResizeObserver: class { observe() {} disconnect() {} },
  navigator: { userAgent: "node-test", language: "zh-TW" },
  screen: { width: 1440, height: 900, colorDepth: 24 },
  addEventListener: () => {},
  removeEventListener: () => {},
  matchMedia: () => ({ matches: false, addEventListener: () => {} }),
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  location: { href: "file:///index.html", origin: "null", pathname: "/index.html", search: "", protocol: "file:" },
  history: { replaceState() {} },
  fetch: async () => ({ ok: false }),
  L: {
    canvas: () => ({}),
    map: () => ({
      getZoom: () => 5,
      setView() {},
      flyTo() {},
      flyToBounds() {},
      panTo() {},
      fitBounds() {},
      setMinZoom() {},
      setMaxZoom() {},
      setMaxBounds() {},
      getSize: () => ({ x: 800, y: 600, divideBy: () => ({ x: 400, y: 300 }) }),
      getCenter: () => ({ lat: 35, lng: 105 }),
      getBounds: () => ({
        isValid: () => true,
        pad: function () { return this; },
        contains: () => true,
        intersects: () => true,
        getCenter: () => ({ lat: 35, lng: 105 }),
        getSouthWest: () => ({ lat: 15, lng: 70 }),
        getNorthEast: () => ({ lat: 55, lng: 150 }),
        getNorthWest: () => ({ lat: 55, lng: 70 }),
        getSouthEast: () => ({ lat: 15, lng: 150 })
      }),
      latLngToContainerPoint: () => ({ x: 200, y: 200 }),
      project: () => ({ x: 0, y: 0 }),
      getZoomScale: () => 1,
      getPane: () => null,
      createPane: () => ({ style: {} }),
      addLayer() {},
      removeLayer() {},
      hasLayer: () => false,
      on() {},
      options: {},
      doubleClickZoom: { disable() {}, enable() {} }
    }),
    layerGroup: () => ({
      addTo: function () { return this; },
      clearLayers() {},
      removeLayer() {},
      addLayer() {}
    }),
    tileLayer: (url, opts) => {
      const tl = { url, opts, on: () => tl, addTo: function () { return this; } };
      createdTileLayers.push(tl);
      return tl;
    },
    polyline: (pts, opts) => ({ pts, opts, addTo: function () { return this; }, on() {}, setStyle() {}, bindTooltip() {} }),
    circleMarker: (ll, opts) => ({ ll, opts, addTo: function () { return this; }, setStyle() {}, bringToFront() {}, on() {}, bindTooltip() {} }),
    marker: (ll, opts) => ({ ll, opts, addTo: function () { return this; }, on() {}, setLatLng() {} }),
    divIcon: (opts) => opts,
    latLngBounds: (pts) => ({
      isValid: () => Array.isArray(pts) && pts.length > 0,
      pad: function () { return this; },
      getCenter: () => ({ lat: 35, lng: 105 }),
      getSouthWest: () => ({ lat: 30, lng: 100 }),
      getNorthEast: () => ({ lat: 40, lng: 110 }),
      getNorthWest: () => ({ lat: 40, lng: 100 }),
      getSouthEast: () => ({ lat: 30, lng: 110 }),
      intersects: () => true,
      contains: () => true,
      extend: function () { return this; }
    }),
    geoJSON: (geo, opts) => ({
      addTo: function () { return this; },
      setStyle() {},
      getBounds: () => ({
        isValid: () => true,
        getCenter: () => ({ lat: 35, lng: 105 }),
        getSouthWest: () => ({ lat: 30, lng: 100 }),
        getNorthEast: () => ({ lat: 40, lng: 110 }),
        getNorthWest: () => ({ lat: 40, lng: 100 }),
        getSouthEast: () => ({ lat: 30, lng: 110 }),
        intersects: () => true,
        pad: function () { return this; }
      }),
      eachLayer() {},
      on() {}
    }),
    DomEvent: { stopPropagation() {} }
  },
  document: {
    readyState: "loading",
    activeElement: null,
    body: createMockEl("body"),
    head: createMockEl("head"),
    documentElement: createMockEl("html"),
    getElementById: (id) => getEl(id),
    createElement: (tag) => createMockEl("", tag),
    createElementNS: (_ns, tag) => createMockEl("", tag),
    createDocumentFragment: () => ({ children: [], appendChild(n) { this.children.push(n); return n; } }),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  }
};
sandbox.window = sandbox;
sandbox.self = sandbox;
const ctx = vm.createContext(sandbox);

[
  "data/admin-data.js",
  "data/transport-data.js",
  "data/pack-rail-data.js",
  "data/poi-data.js",
  "data/capital-data.js",
  "data/landmark-data.js",
  "js/map-pack-registry.js",
  "js/state.js",
  "js/map-engine.js",
  "js/transport-engine.js",
  "js/poi-engine.js",
  "js/label-engine.js",
  "js/pindrop-engine.js",
  "js/game-logic.js",
  "js/dashboard-ui.js",
  "js/p2p-engine.js",
  "js/ui-controls.js",
  "data/packs/jp-pref-pack.js",
  "data/packs/cn-prov-pack.js",
  "data/packs/roc-1949-pack.js",
  "data/packs/world-countries-pack.js"
].forEach((rel) => vm.runInContext(readRepo(rel), ctx, { filename: rel }));

vm.runInContext(`
  initMap();
  if (typeof initPoiMapEngine === "function") initPoiMapEngine();
  window.state = state;
  window.map = map;
`, ctx);

async function runTests() {
  // =========================================================================
  // SECTION A: ROC 1945 HISTORICAL SCROLL EASTER EGG GATING
  // =========================================================================
  await sandbox.switchActiveMapPack("roc_1949", { skipPaintYield: true });
  const histBtn = getEl("btn-layer-historical");

  check(sandbox.canUseHistoricalBasemap() === false, "A.HistGate", "During active ROC 1945 quiz, canUseHistoricalBasemap() is false");
  check(histBtn.classList.contains("hidden"), "A.HistGate", "During active ROC 1945 quiz, btn-layer-historical is hidden");

  createdTileLayers.length = 0;
  sandbox.setMapBaseLayer("historical");
  check(sandbox.state.mapLayer !== "historical", "A.HistGate", "User setMapBaseLayer('historical') is blocked before answer reveal");
  check(createdTileLayers.length === 0, "A.HistGate", "No historical tile layer created while blocked");

  // Guess one province (江蘇省), then give up & reveal answers
  const rocItems = sandbox.getActiveItems();
  const jiangsu = rocItems.find((t) => t.id === "roc_jiangsu") || rocItems[0];
  const sichuan = rocItems.find((t) => t.id === "roc_sichuan") || rocItems[1];
  const nanjing = rocItems.find((t) => t.isHotspot || t.id === "roc_nanjing") || rocItems[2];

  sandbox.evaluateGuess("江蘇", false);
  check(sandbox.state.unlockedTowns.has(jiangsu.id), "A.HistGate", "江蘇 guessed and unlocked");

  sandbox.giveUpAndReveal();
  check(sandbox.state.isGameOver === true, "A.HistGate", "giveUpAndReveal sets isGameOver=true");
  check(sandbox.canUseHistoricalBasemap() === true, "A.HistGate", "After giveUpAndReveal, canUseHistoricalBasemap() is true");
  check(!histBtn.classList.contains("hidden"), "A.HistGate", "After giveUpAndReveal, btn-layer-historical is revealed");

  createdTileLayers.length = 0;
  sandbox.setMapBaseLayer("historical");
  check(sandbox.state.mapLayer === "historical", "A.HistGate", "After giveUpAndReveal, switching to historical basemap succeeds");
  check(createdTileLayers.length === 1, "A.HistGate", "Historical tileLayer created when allowed");

  // =========================================================================
  // SECTION B: HISTORICAL SCROLL POLYGON & HOTSPOT TRANSPARENCY
  // =========================================================================
  const guessedStyleHist = sandbox.computePolygonStyle(jiangsu);
  const missedStyleHist = sandbox.computePolygonStyle(sichuan);
  check(guessedStyleHist.fillOpacity <= 0.25, "B.Opacity", `Historical unlocked polygon fillOpacity raised transparency (<=0.25), got ${guessedStyleHist.fillOpacity}`);
  check(missedStyleHist.fillOpacity <= 0.25, "B.Opacity", `Historical missed (red) polygon fillOpacity raised transparency (<=0.25), got ${missedStyleHist.fillOpacity}`);
  check(missedStyleHist.fillColor === "#e11d48", "B.Opacity", "Missed polygon remains red (#e11d48)");

  const nanjingMissedHotspotHist = sandbox.computeHotspotStyle(nanjing);
  check(nanjingMissedHotspotHist.fillOpacity <= 0.45, "B.Opacity", `Historical missed hotspot fillOpacity lowered (<=0.45), got ${nanjingMissedHotspotHist.fillOpacity}`);

  // Compare with vector layer: normal higher opacity preserved
  sandbox.setMapBaseLayer("vector", true);
  const guessedStyleVec = sandbox.computePolygonStyle(jiangsu);
  const missedStyleVec = sandbox.computePolygonStyle(sichuan);
  check(guessedStyleVec.fillOpacity === 0.78, "B.Opacity", `Vector unlocked polygon fillOpacity stays 0.78, got ${guessedStyleVec.fillOpacity}`);
  check(missedStyleVec.fillOpacity === 0.62, "B.Opacity", `Vector missed polygon fillOpacity stays 0.62, got ${missedStyleVec.fillOpacity}`);

  // Switch back to historical, then resetGame -> must revert to vector & re-hide button
  sandbox.setMapBaseLayer("historical");
  check(sandbox.state.mapLayer === "historical", "A.HistGate", "Re-entered historical layer while game over");
  sandbox.resetGame();
  check(sandbox.state.isGameOver === false, "A.HistGate", "resetGame resets isGameOver=false");
  check(sandbox.state.mapLayer === "vector", "A.HistGate", "resetGame reverts historical basemap back to vector");
  check(histBtn.classList.contains("hidden"), "A.HistGate", "resetGame hides btn-layer-historical again");

  // =========================================================================
  // SECTION C: STUDY MODE (背題模式)
  // =========================================================================
  // 1. Enter study mode on ROC 1945 directly without playing
  sandbox.toggleStudyMode();
  check(sandbox.state.playMode === "study", "C.Study", "toggleStudyMode enters study mode");
  check(sandbox.state.isGameOver === false, "C.Study", "Study mode does NOT set isGameOver");
  check(sandbox.state.timerRunning === false, "C.Study", "Study mode does NOT start timer");
  check(sandbox.state.missedTowns.size === 0, "C.Study", "Study mode has zero missedTowns (no red!)");
  check(sandbox.state.unlockedTowns.size === sandbox.getScopeTowns().length && sandbox.state.unlockedTowns.size > 0, "C.Study", `Study mode unlocks all ${sandbox.getScopeTowns().length} scope regions, got ${sandbox.state.unlockedTowns.size}`);

  // Check normal colors (NOT red #e11d48)
  const studyPolyStyle = sandbox.computePolygonStyle(sichuan);
  check(studyPolyStyle.fillColor !== "#e11d48", "C.Study", `Study mode polygon uses normal color, got ${studyPolyStyle.fillColor}`);
  check(studyPolyStyle.fillOpacity === 0.78, "C.Study", `Study mode vector polygon uses normal unlocked opacity 0.78, got ${studyPolyStyle.fillOpacity}`);

  // Historical scroll easter egg IS available in Study Mode on ROC 1945
  check(sandbox.canUseHistoricalBasemap() === true, "C.Study", "ROC 1945 study mode unlocks historical scroll easter egg");
  check(!histBtn.classList.contains("hidden"), "C.Study", "btn-layer-historical visible in ROC 1945 study mode");
  sandbox.setMapBaseLayer("historical");
  check(sandbox.state.mapLayer === "historical", "C.Study", "Historical scroll works inside ROC 1945 study mode");
  const studyHistStyle = sandbox.computePolygonStyle(sichuan);
  check(studyHistStyle.fillColor !== "#e11d48" && studyHistStyle.fillOpacity <= 0.25, "C.Study", "Study mode on historical scroll uses normal color with high transparency");

  // Study mode UI dock & guards
  check(!getEl("study-dock-bar").classList.contains("hidden"), "C.Study", "study-dock-bar is visible in study mode");
  check(getEl("answer-form").classList.contains("hidden"), "C.Study", "answer-form is hidden in study mode");
  check(getEl("btn-top-give-up").classList.contains("hidden"), "C.Study", "btn-top-give-up is hidden in study mode");
  check(sandbox.evaluateGuess("江蘇", false) === false, "C.Study", "evaluateGuess is no-op in study mode");
  sandbox.giveUpAndReveal();
  check(sandbox.state.isGameOver === false && sandbox.state.missedTowns.size === 0, "C.Study", "giveUpAndReveal is no-op in study mode");

  // 2. Switch map pack to tw_modern while still in study mode -> auto-reveals TW scope, hides ROC historical button
  await sandbox.switchActiveMapPack("tw_modern", { skipPaintYield: true });
  check(sandbox.state.playMode === "study", "C.Study", "Switching pack preserves study mode");
  check(sandbox.state.mapLayer === "vector", "C.Study", "Switching to tw_modern reverts historical basemap to vector");
  check(histBtn.classList.contains("hidden"), "C.Study", "tw_modern hides btn-layer-historical even in study mode");
  check(sandbox.state.unlockedTowns.size === 368 && sandbox.state.missedTowns.size === 0, "C.Study", `tw_modern study mode unlocks all 368 towns, got ${sandbox.state.unlockedTowns.size}`);

  // 3. Narrow scope to 臺北市 only + enable stations (高鐵) & airports -> resetGame refreshes study reveals strictly to selected scope
  const taipeiTowns = sandbox.getActiveItems().filter((t) => t.countyName === "臺北市");
  sandbox.state.selectedCounties = new Set(["臺北市"]);
  sandbox.state.selectedTownIds = new Set(taipeiTowns.map((t) => t.id));
  sandbox.state.stationQuizEnabled = true;
  sandbox.state.quizStationLines = new Set(["thsr_main"]);
  sandbox.state.airportQuizEnabled = true;
  sandbox.syncLegacyQuizTargetMode();
  sandbox.resetGame();

  check(sandbox.state.unlockedTowns.size === taipeiTowns.length, "C.Study", `Narrowed scope unlocks ONLY ${taipeiTowns.length} Taipei districts, got ${sandbox.state.unlockedTowns.size}`);
  check(sandbox.state.missedTowns.size === 0, "C.Study", "Narrowed scope still has 0 missedTowns");
  check(sandbox.state.unlockedStations.size === sandbox.getActiveQuizStations().length && sandbox.state.unlockedStations.size > 0, "C.Study", `Study mode unlocks all ${sandbox.getActiveQuizStations().length} active stations`);
  check(sandbox.state.missedStations.size === 0, "C.Study", "Study mode has 0 missedStations");
  check(sandbox.state.unlockedPois.size === sandbox.getActiveQuizPois().length && sandbox.state.unlockedPois.size > 0, "C.Study", `Study mode unlocks all ${sandbox.getActiveQuizPois().length} active POIs`);
  check(sandbox.state.missedPois.size === 0, "C.Study", "Study mode has 0 missedPois");

  // 4. Exit study mode -> restores previous playMode (free), clears all unlocked sets
  sandbox.toggleStudyMode();
  check(sandbox.state.playMode === "free", "C.Study", "Exiting study mode restores previous playMode ('free')");
  check(sandbox.state.unlockedTowns.size === 0, "C.Study", "Exiting study mode clears unlockedTowns");
  check(sandbox.state.unlockedStations.size === 0, "C.Study", "Exiting study mode clears unlockedStations");
  check(sandbox.state.unlockedPois.size === 0, "C.Study", "Exiting study mode clears unlockedPois");
  check(getEl("study-dock-bar").classList.contains("hidden"), "C.Study", "Exiting study mode hides study-dock-bar");
  check(!getEl("answer-form").classList.contains("hidden"), "C.Study", "Exiting study mode restores answer-form");

  // 5. Study mode blocked in multiplayer room
  sandbox.state.roomCode = "TW1234";
  sandbox.toggleStudyMode();
  check(sandbox.state.playMode === "free", "C.Study", "Study mode is blocked while inside a multiplayer room");
  sandbox.state.roomCode = "";

  // 6. URL param ?mode=study parses cleanly
  const parsedUrl = sandbox.parseUrlGameOptions("?pack=roc&mode=study");
  check(parsedUrl.packId === "roc_1949" && parsedUrl.playMode === "study", "C.Study", "URL ?pack=roc&mode=study parses to roc_1949 + study");

  if (failed > 0) {
    console.error(`FAIL: ${failed} of ${passed + failed} checks failed:`);
    failures.forEach((f) => console.error("  - " + f));
    process.exit(1);
  }
  console.log(`PASS [GREEN]: All ${passed} checks passed (ROC 1945 Historical Scroll Easter Egg + Transparency + Study Mode)!`);
}

runTests().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
