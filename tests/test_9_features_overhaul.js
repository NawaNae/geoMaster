#!/usr/bin/env node
/**
 * Comprehensive verification suite for all 9 User Requirements:
 *  1. Top total progress bar unified across all active topics (regions + stations + POIs/capitals/landmarks)
 *  2. Global in-map font scale (0.7x–2.0x) + per-device localStorage persistence
 *  3. Map pack mutual exclusion: ONLY cn_prov <-> roc_1949; World combinable (flat & hierarchical先國後區)
 *  4. ROC 1945 + Modern Taiwan: Modern Taiwan Province (excl. 六都) + 六都 included as quiz items
 *  5. Per-map administrative levels (separate from difficulty) + unified / max_per_pack / custom difficulties + P2P sync
 *  6. Taiwan station quick-all shortcuts (全捷運 all_mrt, 全台鐵 tra_all)
 *  7. Play Mode & Timer prominently placed ABOVE Map selector in DOM + touch-friendly cards
 *  8. Non-Taiwan advanced station presets hide TW presets and show dynamic pack-specific rail presets
 *  9. World 21 UN subregions (196/196 exact coverage) + China functional presets & individual province granularity
 *  + Zero .innerHTML static invariant across core JS files
 */
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;
function check(cond, name, detail = "") {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}${detail ? ": " + detail : ""}`);
  }
}

class MockClassList {
  constructor(init = "") {
    this._set = new Set(String(init || "").split(/\s+/).filter(Boolean));
  }
  add(...cs) { cs.forEach((c) => c && this._set.add(c)); }
  remove(...cs) { cs.forEach((c) => this._set.delete(c)); }
  toggle(c, force) {
    if (force === undefined) {
      if (this._set.has(c)) { this._set.delete(c); return false; }
      this._set.add(c); return true;
    }
    if (force) this._set.add(c); else this._set.delete(c);
    return Boolean(force);
  }
  contains(c) { return this._set.has(c); }
}

class MockElement {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.classList = new MockClassList();
    this._className = "";
    this.children = [];
    this.attrs = {};
    this.textContent = "";
    this.value = "";
    this.checked = false;
    this.disabled = false;
    this.style = {
      _props: {},
      setProperty(k, v) { this._props[k] = v; },
      getPropertyValue(k) { return this._props[k] || ""; }
    };
    this.listeners = {};
  }
  get className() { return this._className; }
  set className(v) { this._className = String(v || ""); this.classList = new MockClassList(this._className); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id") this.id = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
  appendChild(c) { if (c) this.children.push(c); return c; }
  replaceChildren(...cs) { this.children = cs.filter(Boolean); }
  cloneNode(deep = false) {
    const c = new MockElement(this.tagName.toLowerCase(), this.id);
    c.className = this._className;
    c.attrs = { ...this.attrs };
    c.textContent = this.textContent;
    if (deep) c.children = this.children.map((ch) => ch.cloneNode(true));
    return c;
  }
  getAllText() {
    return [this.textContent, ...this.children.map((c) => (typeof c.getAllText === "function" ? c.getAllText() : ""))].filter(Boolean).join(" ");
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.children || []) {
        if (matchesSimpleSelector(ch, sel)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function matchesSimpleSelector(el, sel) {
  if (!el || !sel) return false;
  if (sel.startsWith(".")) {
    const cls = sel.slice(1).split("[")[0];
    if (!el.classList.contains(cls)) return false;
    const attrM = sel.match(/\[([^\]=]+)(?:="([^"]*)")?\]/);
    if (attrM) {
      const val = el.getAttribute(attrM[1]);
      if (attrM[2] !== undefined) return val === attrM[2];
      return val !== null;
    }
    return true;
  }
  const attrM = sel.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
  if (attrM) {
    const val = el.getAttribute(attrM[1]);
    if (attrM[2] !== undefined) return val === attrM[2];
    return val !== null;
  }
  if (/^[a-z]+$/i.test(sel)) {
    return el.tagName === sel.toUpperCase();
  }
  return false;
}

function buildSandbox() {
  const storage = {};
  const elements = {};
  const mk = (id, tag = "div") => (elements[id] = new MockElement(tag, id));
  [
    "map-container", "leaflet-map", "stat-header-label", "stat-header-count", "stat-header-pct",
    "stat-header-bar", "stat-town-count", "stat-county-count", "stat-county-bar", "stat-town-bar",
    "stat-station-progress-row", "stat-station-count", "stat-station-bar", "stat-station-pct",
    "mappack-selector-section", "mappack-selector-grid", "mappack-levels-bar",
    "mappack-combo-twjpcn", "mappack-combo-twjproc",
    "difficulty-selector-card", "difficulty-buttons-grid", "difficulty-strategy-bar",
    "difficulty-max-summary-banner", "per-pack-difficulty-panel",
    "topic-selector-card", "topic-region-meta", "pack-options-bar",
    "pack-opt-world-micro-wrap", "pack-opt-world-locale-wrap", "pack-opt-world-fullname-wrap",
    "pack-opt-cn-singlechar-wrap", "pack-opt-roc-mongolia-wrap",
    "pack-opt-roc-municipalities-wrap", "pack-opt-roc-disputed-wrap",
    "advanced-tw-station-presets", "advanced-pack-station-presets", "advanced-region-detail-hint",
    "scope-counties-grid", "simple-region-tw-grid", "simple-region-dynamic-grid",
    "adv-region-tw-presets", "adv-region-dynamic-presets", "current-mode-pill",
    "perf-font-scale-range", "perf-font-scale-val", "perf-max-labels-range", "perf-max-labels-val",
    "perf-min-px-range", "perf-min-px-val", "perf-drag-sync-select", "chk-perf-lite",
    "leader-mode-label", "chk-show-station-names", "chk-hide-mrt-openrail",
    "chk-raw-openrailway", "room-concise-settings-list", "county-list-container",
    "btn-layer-historical", "hierarchy-guide-bar", "scope-summary-label", "scope-drawer-summary-text",
    "suffix-quick-group", "p2p-layer-rule-select", "p2p-forced-layer-select",
    "p2p-rail-rule-select", "p2p-border-rule-select", "guess-input"
  ].forEach((id) => mk(id));

  // Add mock <template id="tpl-scope-county-btn"> matching index.html
  const tplCard = new MockElement("button");
  const cnEl = new MockElement("span"); cnEl.className = "county-name";
  const cmEl = new MockElement("span"); cmEl.className = "county-meta";
  const ckEl = new MockElement("span"); ckEl.className = "county-check";
  tplCard.appendChild(cnEl); tplCard.appendChild(cmEl); tplCard.appendChild(ckEl);
  const tplEl = new MockElement("template", "tpl-scope-county-btn");
  tplEl.content = { firstElementChild: tplCard };
  elements["tpl-scope-county-btn"] = tplEl;
  elements["scope-county-grid"] = new MockElement("div", "scope-county-grid");

  // Add 4 difficulty buttons in difficulty-buttons-grid (matching index.html)
  ["casual", "hard_suffix", "hard_full", "master_hierarchy"].forEach((d) => {
    const b = new MockElement("button");
    b.className = "diff-btn";
    b.setAttribute("data-diff", d);
    elements["difficulty-buttons-grid"].appendChild(b);
  });

  const makeLatLngBounds = (a, b) => {
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    const ext = (pt) => {
      if (!pt) return;
      const lat = Array.isArray(pt) ? pt[0] : pt.lat;
      const lng = Array.isArray(pt) ? pt[1] : pt.lng;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
        minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng);
      }
    };
    if (a) ext(a);
    if (b) ext(b);
    return {
      extend(x) {
        if (x && typeof x.isValid === "function") {
          if (x.isValid()) { ext(x.getSouthWest()); ext(x.getNorthEast()); }
        } else { ext(x); }
        return this;
      },
      isValid() { return Number.isFinite(minLat) && Number.isFinite(maxLat); },
      getSouthWest() { return { lat: minLat, lng: minLng }; },
      getNorthEast() { return { lat: maxLat, lng: maxLng }; },
      getCenter() { return { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 }; }
    };
  };

  const L = {
    canvas: () => ({}),
    latLngBounds: makeLatLngBounds,
    layerGroup: () => ({ clearLayers() {}, addLayer() {}, removeLayer() {}, addTo() { return this; } }),
    geoJSON(feat) {
      const b = makeLatLngBounds();
      const walk = (c) => {
        if (!Array.isArray(c)) return;
        if (typeof c[0] === "number") { b.extend([c[1], c[0]]); return; }
        c.forEach(walk);
      };
      if (feat && feat.geometry) walk(feat.geometry.coordinates);
      return {
        _feat: feat,
        eachLayer(fn) { fn({ on() {}, setStyle() {} }); },
        addTo() { return this; },
        getBounds() { return b; },
        setStyle() {}
      };
    },
    circleMarker: () => ({ on() {}, setStyle() {}, setRadius() {}, addTo() { return this; } })
  };

  const sandbox = {
    window: { GEOMASTER_PACKS: {}, location: { search: "", origin: "file://", pathname: "/index.html" }, addEventListener() {} },
    document: {
      readyState: "loading",
      addEventListener() {},
      getElementById: (id) => {
        if (!elements[id]) elements[id] = new MockElement("div", id);
        return elements[id];
      },
      createElement: (tag) => new MockElement(tag),
      querySelectorAll: (sel) => {
        const res = [];
        Object.values(elements).forEach((el) => {
          if (matchesSimpleSelector(el, sel)) res.push(el);
          res.push(...el.querySelectorAll(sel));
        });
        return Array.from(new Set(res));
      },
      querySelector: () => null,
      head: { appendChild() {} },
      body: { classList: new MockClassList() }
    },
    navigator: { userAgent: "node-test", language: "zh-TW" },
    screen: { width: 1440, height: 900, colorDepth: 24 },
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
      setItem: (k, v) => { storage[k] = String(v); },
      removeItem: (k) => { delete storage[k]; }
    },
    sessionStorage: { getItem: () => null, setItem() {} },
    L,
    console,
    setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
    Math, Date, JSON, Set, Map, Array, Object, String, Number, Boolean, RegExp, Promise, Error,
    elements,
    storage,
    setFeedback() {},
    playTone() {},
    startTimer() {},
    stopTimer() {},
    renderSmartLabelsAndLeaderLines() {},
    updatePrefixDropdownUI() {},
    updateSuffixControlsUI() {},
    updateTargetBannerUI() {},
    updateRoadAndRailwayTileOverlays() {},
    updateTransportVisualStyles() {},
    refreshPoiMapLayer() {},
    setMapLayer() {},
    broadcastProgress() {},
    formatTime: (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  const load = (rel) => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), sandbox, { filename: rel });
  load("data/admin-data.js");
  load("data/transport-data.js");
  load("data/poi-data.js");
  load("js/map-pack-registry.js");
  load("data/packs/jp-pref-pack.js");
  load("data/packs/cn-prov-pack.js");
  load("data/packs/roc-1949-pack.js");
  load("data/packs/world-countries-pack.js");
  load("data/pack-rail-data.js");
  load("js/state.js");
  load("js/map-engine.js");
  load("js/transport-engine.js");
  load("js/poi-engine.js");
  load("js/game-logic.js");
  load("js/dashboard-ui.js");
  load("js/p2p-engine.js");
  load("js/ui-controls.js");

  vm.runInContext(`
    globalThis.state = state;
    map = {
      options: {},
      setMinZoom() {}, setMaxZoom() {}, setMaxBounds() {},
      flyToBounds() {}, fitBounds() {}, setView() {}, flyTo() {},
      getZoom() { return 8; },
      getCenter() { return { lat: 23.75, lng: 120.95 }; },
      hasLayer() { return false; }, removeLayer() {},
      attributionControl: { addAttribution() {}, removeAttribution() {} }
    };
    canvasRenderer = L.canvas();
    geoLayerGroup = L.layerGroup();
    countyBorderLayerGroup = L.layerGroup();
    microstateLayerGroup = L.layerGroup();
    disputedBorderLayerGroup = L.layerGroup();
    const twFeatures = ALL_TOWNS.map((t) => ({
      type: "Feature",
      properties: { COUNTYNAME: t.countyName, TOWNNAME: t.townName, TOWNCODE: t.countyCode + "001" },
      geometry: {
        type: "Polygon",
        coordinates: [[[t.lng - 0.02, t.lat - 0.02], [t.lng + 0.02, t.lat - 0.02], [t.lng + 0.02, t.lat + 0.02], [t.lng - 0.02, t.lat + 0.02], [t.lng - 0.02, t.lat - 0.02]]]
      }
    }));
    setCachedPackTopoData("tw_modern", { townsGeo: { type: "FeatureCollection", features: twFeatures }, countiesGeo: null });
  `, sandbox);

  return sandbox;
}

async function run() {
  console.log("=== Running 9-Requirements Overhaul Verification Suite ===");
  const sb = buildSandbox();

  // -----------------------------------------------------------------------
  // REQ 1: Top total progress bar unified across regions + stations + POIs
  // -----------------------------------------------------------------------
  sb.state.regionQuizEnabled = true;
  sb.state.stationQuizEnabled = true;
  sb.state.quizStationLines = new Set(["hsr"]);
  sb.state.airportQuizEnabled = true;
  sb.state.airportSubTypes = new Set(["intl"]);
  sb.updateScoreAndProgressUI();
  const hsrCount = sb.getActiveQuizStations().length;
  const intlApCount = sb.getActiveQuizPois().length;
  const expectedGrandTotal = 368 + hsrCount + intlApCount;
  check(sb.elements["top-metric-label"].textContent === "總進度", "Req1.TopHeaderLabelUnified", `Got ${sb.elements["top-metric-label"].textContent}`);
  check(
    sb.elements["top-score-display"].textContent === `0 / ${expectedGrandTotal} 題`,
    "Req1.TopHeaderGrandTotalIncludesAllTopics",
    `Expected 0 / ${expectedGrandTotal} 題, got ${sb.elements["top-score-display"].textContent}`
  );
  // Unlock 1 town + 1 airport POI -> grandCurrent = 2
  sb.state.unlockedTowns.add("63000_大安區");
  const firstPoi = sb.getActiveQuizPois()[0];
  if (firstPoi) sb.state.unlockedPois.add(firstPoi.id);
  sb.updateScoreAndProgressUI();
  check(
    sb.elements["top-score-display"].textContent === `2 / ${expectedGrandTotal} 題`,
    "Req1.TopHeaderGrandCurrentUpdatesAcrossTopics",
    `Got ${sb.elements["top-score-display"].textContent}`
  );
  sb.state.unlockedTowns.clear();
  sb.state.unlockedPois.clear();
  sb.state.stationQuizEnabled = false;
  sb.state.airportQuizEnabled = false;

  // -----------------------------------------------------------------------
  // REQ 2: Global map font scale + localStorage persistence
  // -----------------------------------------------------------------------
  sb.state.mapFontScale = 1.0;
  const m100 = sb.computeMapZoomScaleMetrics(10);
  sb.state.mapFontScale = 1.6;
  const m160 = sb.computeMapZoomScaleMetrics(10);
  check(m160.labelFontPx > m100.labelFontPx * 1.5, "Req2.FontScaleEnlargesLabels", `100%=${m100.labelFontPx}, 160%=${m160.labelFontPx}`);
  sb.applyMapZoomVisualVars(10, true);
  check(
    sb.elements["map-container"].style.getPropertyValue("--map-label-size") === `${m160.labelFontPx}px`,
    "Req2.FontScaleAppliesCssVar",
    `Got ${sb.elements["map-container"].style.getPropertyValue("--map-label-size")}`
  );
  sb.state.perfLiteMode = true;
  sb.state.maxVisibleCallouts = 60;
  sb.saveDeviceDisplayPrefs();
  sb.state.mapFontScale = 1.0;
  sb.state.perfLiteMode = false;
  sb.state.maxVisibleCallouts = 40;
  const loaded = sb.loadDeviceDisplayPrefs();
  check(
    loaded && sb.state.mapFontScale === 1.6 && sb.state.perfLiteMode === true && sb.state.maxVisibleCallouts === 60,
    "Req2.DisplayPrefsPersistViaLocalStorage",
    `scale=${sb.state.mapFontScale}, lite=${sb.state.perfLiteMode}, callouts=${sb.state.maxVisibleCallouts}`
  );
  sb.state.mapFontScale = 1.0;
  sb.state.perfLiteMode = false;

  // -----------------------------------------------------------------------
  // REQ 3: Mutual exclusion (ONLY CN<->ROC) & World + Subpack (flat & hierarchy)
  // -----------------------------------------------------------------------
  const resWJp = await sb.switchActiveMapPack("world_countries+jp_pref", { skipPaintYield: true });
  check(Boolean(resWJp && resWJp.ok), "Req3.WorldPlusJpSwitchOk");
  const wJpItems = sb.getActiveItems();
  const japanWorldItem = wJpItems.find((i) => i.code === "JPN" && i._sourcePackId === "world_countries");
  const tokyoItem = wJpItems.find((i) => i.id === "jp_13");
  check(Boolean(japanWorldItem && japanWorldItem._isCoarserOverlay), "Req3.WorldJapanMarkedCoarserOverlay");
  check(Boolean(tokyoItem && tokyoItem._parentTierId === japanWorldItem.id), "Req3.TokyoLinkedToWorldJapanParent");

  // Flat mode (casual): can guess Tokyo directly WITHOUT unlocking Japan first
  sb.state.difficulty = "casual";
  sb.state.packDifficultyMode = "unified";
  sb.state.playMode = "free";
  sb.state.unlockedTowns.clear();
  check(sb.evaluateGuess("東京") && sb.state.unlockedTowns.has("jp_13"), "Req3.WorldPlusJpFlatCanGuessPrefDirectly");
  check(sb.evaluateGuess("日本") && sb.state.unlockedTowns.has(japanWorldItem.id), "Req3.WorldPlusJpFlatCanGuessCountryDirectly");

  // Hierarchical mode (master_hierarchy): MUST guess Japan before Tokyo!
  sb.state.difficulty = "master_hierarchy";
  sb.state.unlockedTowns.clear();
  const blockedRes = sb.evaluateGuess("東京都");
  check(!blockedRes && !sb.state.unlockedTowns.has("jp_13"), "Req3.WorldPlusJpHierarchyBlocksTokyoBeforeJapan");
  check(sb.evaluateGuess("日本") && sb.state.unlockedTowns.has(japanWorldItem.id), "Req3.WorldPlusJpHierarchyUnlocksJapanFirst");
  check(sb.evaluateGuess("東京都") && sb.state.unlockedTowns.has("jp_13"), "Req3.WorldPlusJpHierarchyUnlocksTokyoAfterJapan");

  // -----------------------------------------------------------------------
  // REQ 4: ROC 1945 + Modern Taiwan -> Modern Taiwan Province (excl. 六都) + 六都
  // -----------------------------------------------------------------------
  const resRocTw = await sb.switchActiveMapPack("tw_modern+roc_1949", { skipPaintYield: true });
  check(Boolean(resRocTw && resRocTw.ok), "Req4.RocPlusTwSwitchOk");
  const rocTwItems = sb.getActiveItems();
  const twProvModern = rocTwItems.find((i) => i.id === "tw_prov_modern");
  const sixMunis = rocTwItems.filter((i) => i.id && i.id.startsWith("tw_muni_"));
  check(Boolean(twProvModern), "Req4.HasModernTaiwanProvince");
  check(sixMunis.length === 6, "Req4.HasAllSixSpecialMunicipalities", `Got ${sixMunis.length}`);
  check(!rocTwItems.some((i) => i.id === "roc_taiwan"), "Req4.ExcludesOldRocTaiwan");
  check(
    Array.isArray(twProvModern._memberCounties) &&
      twProvModern._memberCounties.length === 14 &&
      !twProvModern._memberCounties.includes("臺北市") &&
      !twProvModern._memberCounties.includes("新北市") &&
      !twProvModern._memberCounties.includes("桃園市") &&
      !twProvModern._memberCounties.includes("臺中市") &&
      !twProvModern._memberCounties.includes("臺南市") &&
      !twProvModern._memberCounties.includes("高雄市"),
    "Req4.ModernTaiwanProvExcludesSixMunicipalities",
    `Count=${twProvModern._memberCounties && twProvModern._memberCounties.length}`
  );
  sb.state.difficulty = "casual";
  sb.state.unlockedTowns.clear();
  check(sb.evaluateGuess("臺灣省") && sb.state.unlockedTowns.has("tw_prov_modern"), "Req4.CanAnswerTaiwanProvince");
  check(sb.evaluateGuess("臺北市") && sb.state.unlockedTowns.has("tw_muni_63000"), "Req4.CanAnswerTaipeiMuni");
  check(sb.evaluateGuess("板橋") && sb.state.unlockedTowns.has("65000_板橋區"), "Req4.CanAnswerTownshipToo");

  // -----------------------------------------------------------------------
  // REQ 5: Per-map levels (all maps) + max_per_pack & custom per-pack difficulty + P2P sync
  // -----------------------------------------------------------------------
  sb.state.packLevels = { jp_pref: ["country", "sub1"] };
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("jp_pref", { skipPaintYield: true, keepExplicitLevels: true });
  const jpLeveledItems = sb.getActiveItems();
  check(jpLeveledItems.length === 48 && jpLeveledItems.some((i) => i.id === "tier_country_jp_pref"), "Req5.JpCountryPlusPrefLevels", `Got ${jpLeveledItems.length}`);
  sb.renderMapPackLevelsBarUI();
  const jpLevelBarText = sb.elements["mappack-levels-bar"].querySelectorAll("button").map((b) => b.textContent).join(" ");
  check(jpLevelBarText.includes("47都道府縣") && !jpLevelBarText.includes("undefined"), "Req5.LevelChipsRenderProperLabels", jpLevelBarText);

  sb.state.packLevels = { tw_modern: ["country", "province", "county", "town"] };
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("tw_modern", { skipPaintYield: true, keepExplicitLevels: true });
  const twAllLevels = sb.getActiveItems();
  // 1 country + 8 (tw_prov_modern + 6 munis + fujian) + 16 non-muni counties (6 munis deduplicated) + 368 towns = 393
  check(
    twAllLevels.length === 393 &&
      twAllLevels.some((i) => i.id === "tier_country_tw_modern") &&
      twAllLevels.some((i) => i.id === "tw_prov_modern") &&
      twAllLevels.some((i) => i._tierKind === "county") &&
      twAllLevels.some((i) => i.id === "63000_大安區"),
    "Req5.TwAll4LevelsWorkTogether",
    `Total items=${twAllLevels.length}`
  );

  // Per-pack max_per_pack & custom difficulty in composite pack
  sb.state.packLevels = { tw_modern: ["town"], jp_pref: ["sub1"], cn_prov: ["sub1"] };
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("tw_modern+jp_pref+cn_prov", { skipPaintYield: true, keepExplicitLevels: true });
  sb.state.packDifficultyMode = "max_per_pack";
  check(sb.getEffectiveDifficultyForPack("tw_modern", sb.state) === "master_hierarchy", "Req5.MaxPerPackTwIsMaster");
  check(sb.getEffectiveDifficultyForPack("jp_pref", sb.state) === "hard_suffix", "Req5.MaxPerPackJpIsHardSuffix");
  check(sb.getEffectiveDifficultyForPack("cn_prov", sb.state) === "hard_suffix", "Req5.MaxPerPackCnIsHardSuffix");

  sb.state.packDifficultyMode = "custom";
  sb.state.packDifficulties = { tw_modern: "hard_full", jp_pref: "casual", cn_prov: "hard_suffix" };
  check(sb.getEffectiveDifficultyForPack("tw_modern", sb.state) === "hard_full", "Req5.CustomPerPackTw");
  check(sb.getEffectiveDifficultyForPack("jp_pref", sb.state) === "casual", "Req5.CustomPerPackJp");
  check(sb.getEffectiveDifficultyForPack("cn_prov", sb.state) === "hard_suffix", "Req5.CustomPerPackCn");

  // P2P config includes packLevels & packDifficultyMode & packDifficulties
  const hostCfg = sb.getHostSyncConfig(false);
  check(
    hostCfg.packDifficultyMode === "custom" &&
      hostCfg.packDifficulties.tw_modern === "hard_full" &&
      Array.isArray(hostCfg.packLevels.tw_modern),
    "Req5.P2PConfigSerializesLevelsAndDifficultyMode"
  );

  // -----------------------------------------------------------------------
  // REQ 6: Taiwan station quick-all shortcuts (全捷運 all_mrt, 全台鐵 tra_all)
  // -----------------------------------------------------------------------
  sb.state.packLevels = {};
  sb.state.packDifficultyMode = "unified";
  sb.state.difficulty = "casual";
  await sb.switchActiveMapPack("tw_modern", { skipPaintYield: true });
  const allMrtIds = vm.runInContext("SIMPLE_STATION_MAP.all_mrt()", sb);
  const allTraIds = vm.runInContext("SIMPLE_STATION_MAP.tra_all()", sb);
  check(allMrtIds.length >= 10 && allMrtIds.every((id) => id.startsWith("mrt_")), "Req6.AllMrtShortcut", `Count=${allMrtIds.length}`);
  check(allTraIds.length >= 6 && allTraIds.every((id) => id.startsWith("tra_")), "Req6.AllTraShortcut", `Count=${allTraIds.length}`);

  // -----------------------------------------------------------------------
  // REQ 7: Play Mode & Timer ABOVE Map in index.html + touch cards
  // -----------------------------------------------------------------------
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const playIdx = indexHtml.indexOf('id="playmode-timer-card"');
  const mapIdx = indexHtml.indexOf('id="mappack-selector-section"');
  check(playIdx > 0 && mapIdx > 0 && playIdx < mapIdx, "Req7.PlayModeAboveMapInDOM", `playIdx=${playIdx}, mapIdx=${mapIdx}`);
  check(indexHtml.includes('min-h-[54px]') && indexHtml.includes('id="mappack-levels-bar"'), "Req7.TouchCardsAndLevelsBarPresent");
  check(!indexHtml.includes('data-diff="county_only"'), "Req7.CountyOnlyRemovedFromDifficultyButtons");

  // -----------------------------------------------------------------------
  // REQ 8: Non-Taiwan advanced station presets hide TW presets & render pack rail presets
  // -----------------------------------------------------------------------
  await sb.switchActiveMapPack("jp_pref", { skipPaintYield: true });
  sb.renderDynamicStationPresetsUI();
  check(sb.elements["advanced-tw-station-presets"].classList.contains("hidden"), "Req8.JpHidesTwAdvStationPresets");
  check(!sb.elements["advanced-pack-station-presets"].classList.contains("hidden"), "Req8.JpShowsDynamicAdvStationPresets");
  const jpPresetTexts = sb.elements["advanced-pack-station-presets"].getAllText();
  check(jpPresetTexts.includes("新幹線") && !jpPresetTexts.includes("北捷"), "Req8.JpPresetsShowShinkansenNotTaipeiMrt", jpPresetTexts);

  await sb.switchActiveMapPack("cn_prov", { skipPaintYield: true });
  sb.renderDynamicStationPresetsUI();
  check(sb.elements["advanced-tw-station-presets"].classList.contains("hidden"), "Req8.CnHidesTwAdvStationPresets");
  const cnPresetTexts = sb.elements["advanced-pack-station-presets"].getAllText();
  check(cnPresetTexts.includes("高鐵") && !cnPresetTexts.includes("北捷"), "Req8.CnPresetsShowHsrNotTaipeiMrt", cnPresetTexts);

  // -----------------------------------------------------------------------
  // REQ 9: World 21 UN Subregions (196/196 exact) & China individual provinces
  // -----------------------------------------------------------------------
  const worldPack = sb.getMapPackById("world_countries");
  const subFilters = worldPack.subregionFilters;
  check(Array.isArray(subFilters) && subFilters.length === 21, "Req9.WorldHas21UnSubregions", `Got ${subFilters && subFilters.length}`);
  const allSubIds = subFilters.flatMap((s) => s.itemIds);
  check(allSubIds.length === 196 && new Set(allSubIds).size === 196, "Req9.WorldSubregionsCover196UniqueCountries", `len=${allSubIds.length}, uniq=${new Set(allSubIds).size}`);
  check(subFilters.some((s) => s.label === "東亞") && subFilters.some((s) => s.label.includes("西亞")), "Req9.WorldHasEastAsiaAndWestAsia");

  await sb.switchActiveMapPack("world_countries", { skipPaintYield: true });
  sb.renderScopeModalGrid();
  check(
    sb.elements["scope-counties-grid"].children.length === 21,
    "Req9.WorldAdvGridRenders21SubregionCards",
    `Got ${sb.elements["scope-counties-grid"].children.length}`
  );

  await sb.switchActiveMapPack("cn_prov", { skipPaintYield: true });
  sb.renderScopeModalGrid();
  const cnAdvGridCount = sb.elements["scope-counties-grid"].children.length;
  check(cnAdvGridCount === 33, "Req9.CnAdvGridRendersAll33IndividualProvinces", `Got ${cnAdvGridCount}`);
  const cnPack = sb.getMapPackById("cn_prov");
  check(Array.isArray(cnPack.extraRegionFilters) && cnPack.extraRegionFilters.length === 4, "Req9.CnHas4ExtraFunctionalPresets");

  // -----------------------------------------------------------------------
  // INVARIANT: Zero .innerHTML across all core JS files
  // -----------------------------------------------------------------------
  const jsFilesToCheck = [
    "js/state.js", "js/map-pack-registry.js", "js/map-engine.js",
    "js/label-engine.js", "js/game-logic.js", "js/dashboard-ui.js",
    "js/p2p-engine.js", "js/ui-controls.js", "js/poi-engine.js"
  ];
  for (const rel of jsFilesToCheck) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    check(!src.includes(".innerHTML"), `Invariant.ZeroInnerHTML.${path.basename(rel)}`);
  }

  console.log(`\nResult: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
