#!/usr/bin/env node
"use strict";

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
  remove(...cs) { cs.forEach((c) => c && this._set.delete(c)); }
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
    this.style = { setProperty() {}, getPropertyValue() { return ""; } };
    this.listeners = {};
  }
  get className() { return this._className; }
  set className(v) { this._className = String(v || ""); this.classList = new MockClassList(this._className); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id") this.id = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
  appendChild(c) { if (c) this.children.push(c); return c; }
  replaceChildren(...cs) { this.children = cs.filter(Boolean); }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const ch of n.children || []) {
        if (sel === "button" && ch.tagName === "BUTTON") out.push(ch);
        else if (sel.startsWith(".") && ch.classList.contains(sel.slice(1).split("[")[0])) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function buildSandbox() {
  const elements = {};
  const mk = (id, tag = "div") => (elements[id] = new MockElement(tag, id));
  [
    "mappack-selector-section", "mappack-selector-grid", "mappack-levels-bar",
    "difficulty-selector-card", "difficulty-buttons-grid", "difficulty-strategy-bar",
    "difficulty-max-summary-banner", "per-pack-difficulty-panel", "hierarchy-guide-bar",
    "prefix-select", "suffix-input", "guess-input"
  ].forEach((id) => mk(id));

  const makeLatLngBounds = () => ({
    extend() { return this; },
    isValid() { return true; },
    getSouthWest() { return { lat: 21, lng: 119 }; },
    getNorthEast() { return { lat: 26, lng: 123 }; },
    getCenter() { return { lat: 23.7, lng: 121 }; }
  });
  const L = {
    canvas: () => ({}),
    latLngBounds: makeLatLngBounds,
    layerGroup: () => ({ clearLayers() {}, addLayer() {}, removeLayer() {}, addTo() { return this; } }),
    geoJSON: () => ({ eachLayer() {}, addTo() { return this; }, getBounds: makeLatLngBounds, setStyle() {} }),
    circleMarker: () => ({ on() {}, setStyle() {}, setRadius() {}, addTo() { return this; } })
  };

  const sandbox = {
    window: { GEOMASTER_PACKS: {}, location: { search: "", origin: "file://", pathname: "/index.html" }, addEventListener() {} },
    document: {
      readyState: "loading",
      addEventListener() {},
      getElementById: (id) => elements[id] || mk(id),
      createElement: (tag) => new MockElement(tag),
      querySelectorAll: () => [],
      querySelector: () => null,
      head: { appendChild() {} },
      body: { classList: new MockClassList() }
    },
    navigator: { userAgent: "node-test", language: "zh-TW" },
    screen: { width: 1440, height: 900, colorDepth: 24 },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {} },
    URLSearchParams,
    L,
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: (fn) => fn(),
    performance: { now: () => Date.now() },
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
    formatTime: (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`,
    elements
  };
  sandbox.window.document = sandbox.document;
  sandbox.window.localStorage = sandbox.localStorage;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  [
    "data/admin-data.js",
    "data/transport-data.js",
    "data/poi-data.js",
    "data/capital-data.js",
    "data/landmark-data.js",
    "data/pack-rail-data.js",
    "js/map-pack-registry.js",
    "data/packs/jp-pref-pack.js",
    "data/packs/cn-prov-pack.js",
    "data/packs/roc-1949-pack.js",
    "data/packs/world-countries-pack.js",
    "js/state.js",
    "js/map-engine.js",
    "js/transport-engine.js",
    "js/poi-engine.js",
    "js/game-logic.js",
    "js/dashboard-ui.js",
    "js/p2p-engine.js",
    "js/ui-controls.js"
  ].forEach((rel) => {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), sandbox, { filename: rel });
  });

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
      geometry: { type: "Polygon", coordinates: [[[t.lng - 0.01, t.lat - 0.01], [t.lng + 0.01, t.lat - 0.01], [t.lng + 0.01, t.lat + 0.01], [t.lng - 0.01, t.lat - 0.01]]] }
    }));
    setCachedPackTopoData("tw_modern", { townsGeo: { type: "FeatureCollection", features: twFeatures }, countiesGeo: null });
  `, sandbox);

  return sandbox;
}

async function run() {
  console.log("=== Running Rail, Unified Modal Colors & Admin Level Sync Suite ===");
  const sb = buildSandbox();

  // 1. Pingzhen TRA station + update script
  const traWestN = vm.runInContext('TAIWAN_SELECTABLE_LINES.find((l) => l.id === "tra_west_n")', sb);
  const pingzhen = traWestN && traWestN.stations.find((s) => s[0] === "平鎮");
  const townMap = vm.runInContext('STATION_TOWNSHIP_MAP["平鎮"]', sb);
  check(Boolean(pingzhen && Math.abs(pingzhen[1] - 24.9428) < 0.01 && Math.abs(pingzhen[2] - 121.2147) < 0.01), "1a.PingzhenStationInTraWestN");
  check(townMap === "桃園市平鎮區", "1b.PingzhenTownshipMapped", `Got ${townMap}`);
  check(fs.existsSync(path.join(ROOT, "scripts", "check_rail_updates.py")), "1c.RailUpdateScriptExists");

  // 2. Unified settings modal colors (calm slate + single sky accent, difficulty keeps semantic colors)
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "css", "styles.css"), "utf8");
  const topicStart = html.indexOf('id="topic-selector-card"');
  const topicEnd = html.indexOf('id="settings-pane-simple"', topicStart);
  const topicBlock = html.slice(topicStart, topicEnd);
  check(!/text-(pink|teal|lime|purple|fuchsia|emerald|amber|rose)-300/.test(topicBlock), "2a.TopicChipsUseUnifiedNeutralText");
  check(!css.includes('[data-accent="pink"]'), "2b.CssRemovedRainbowAccentRules");
  check(
    html.includes('id="playmode-timer-card"') &&
      !html.slice(html.indexOf('id="playmode-timer-card"'), html.indexOf('id="mappack-selector-section"')).includes("border-emerald-500/35"),
    "2c.PlayModeCardUsesNeutralBorder"
  );
  check(
    html.includes("text-emerald-300\">🟢 休閒") &&
      html.includes("text-yellow-300\">🟡 後綴") &&
      html.includes("text-orange-300\">🟠 全名") &&
      html.includes("text-rose-300\">🔥 階層"),
    "2d.DifficultyRetainsSemanticColorEmphasis"
  );

  // 3. Upward admin levels, World Map country rule, and Finest-Level + Difficulty Sync
  check(sb.getFinestPackLevel("tw_modern") === "town", "3a.FinestLevelTwIsTown");
  check(sb.getFinestPackLevel("jp_pref") === "sub2", "3b.FinestLevelJpIsSub2");
  check(sb.getFinestPackLevel("cn_prov") === "sub2", "3b2.FinestLevelCnIsSub2");
  check(sb.getFinestPackLevel("world_countries") === "country", "3c.FinestLevelWorldIsCountry");

  // 3d. TW + JP (NO World Map): casual -> no country, no province/county required; upward ancestors visually pre-selected
  sb.state.packLevels = { tw_modern: ["town"], jp_pref: ["sub1"] };
  sb.state.difficulty = "casual";
  sb.state.packDifficultyMode = "unified";
  await sb.switchActiveMapPack("tw_modern+jp_pref", { skipPaintYield: true, keepExplicitLevels: true });
  const twJpCasualItems = sb.getActiveItems();
  check(twJpCasualItems.length === 368 + 47, "3d.TwJpCasualOnlySelectedDepthNoCountry", `Got ${twJpCasualItems.length}`);
  sb.renderMapPackLevelsBarUI();
  const lvlBtns = sb.elements["mappack-levels-bar"].querySelectorAll("button");
  const twProvBtn = lvlBtns.find((b) => b.getAttribute("data-pack-level-pack") === "tw_modern" && b.getAttribute("data-pack-level-id") === "province");
  const twCountyBtn = lvlBtns.find((b) => b.getAttribute("data-pack-level-pack") === "tw_modern" && b.getAttribute("data-pack-level-id") === "county");
  const twCountryBtn = lvlBtns.find((b) => b.getAttribute("data-pack-level-pack") === "tw_modern" && b.getAttribute("data-pack-level-id") === "country");
  check(twProvBtn && twProvBtn.getAttribute("data-level-preselected") === "upward", "3e.TwProvPreselectedUpwardInCasual");
  check(twCountyBtn && twCountyBtn.getAttribute("data-level-preselected") === "upward", "3f.TwCountyPreselectedUpwardInCasual");
  check(twCountryBtn && twCountryBtn.getAttribute("aria-pressed") === "false", "3g.TwCountryNotForcedWithoutWorld");

  // 3h. TW + JP switched to master_hierarchy (NO World Map): TW expands province->county->town (NO country!), JP stays sub1 (NO country!)
  sb.state.difficulty = "master_hierarchy";
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("tw_modern+jp_pref", { skipPaintYield: true, keepExplicitLevels: true });
  const twJpHierItems = sb.getActiveItems();
  check(
    twJpHierItems.some((i) => i.id === "tw_prov_modern") &&
      twJpHierItems.some((i) => i.id === "tw_muni_63000") &&
      !twJpHierItems.some((i) => i.id === "tier_country_tw_modern") &&
      !twJpHierItems.some((i) => i.id === "tier_country_jp_pref"),
    "3h.TwJpHierarchyExpandsSubnationalAncestorsWithoutCountry"
  );
  sb.state.unlockedTowns.clear();
  sb.state.playMode = "free";
  check(!sb.evaluateGuess("大安區") && !sb.state.unlockedTowns.has("63000_大安區"), "3i.TwJpHierarchyLocksDaanBeforeTaipei");
  check(sb.evaluateGuess("臺北市") && sb.state.unlockedTowns.has("tw_muni_63000"), "3j.TwJpHierarchyUnlocksTaipeiMuni");
  check(sb.evaluateGuess("大安區") && sb.state.unlockedTowns.has("63000_大安區"), "3k.TwJpHierarchyUnlocksDaanAfterTaipei");

  // 3l. TW + World Map: country IS required; casual allows direct guesses, hierarchy locks Taiwan province/muni behind TWN!
  sb.state.packLevels = { tw_modern: ["town"] };
  sb.state.difficulty = "master_hierarchy";
  sb.state.packDifficultyMode = "unified";
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("tw_modern+world_countries", { skipPaintYield: true, keepExplicitLevels: true });
  sb.state.unlockedTowns.clear();
  check(!sb.evaluateGuess("臺北市") && !sb.state.unlockedTowns.has("tw_muni_63000"), "3l.TwWorldHierarchyLocksTaipeiBeforeTaiwanCountry");
  check(sb.evaluateGuess("台灣") && sb.state.unlockedTowns.has("TWN"), "3m.TwWorldHierarchyUnlocksTaiwanCountry");
  check(sb.evaluateGuess("臺北市") && sb.state.unlockedTowns.has("tw_muni_63000"), "3n.TwWorldHierarchyUnlocksTaipeiAfterCountry");
  check(sb.evaluateGuess("大安區") && sb.state.unlockedTowns.has("63000_大安區"), "3o.TwWorldHierarchyUnlocksDaanAfterTaipei");

  // 3p. Sync finest levels + hardest difficulty button (multi-pack & single-pack)
  sb.state.packLevels = { tw_modern: ["county"], jp_pref: ["country"] };
  sb.state.difficulty = "casual";
  sb.state.packDifficultyMode = "unified";
  await sb.switchActiveMapPack("tw_modern+jp_pref", { skipPaintYield: true, keepExplicitLevels: true });
  sb.applyFinestLevelsAndHardestDifficulty();
  check(
    sb.state.packLevels.tw_modern[0] === "town" &&
      sb.state.packLevels.jp_pref[0] === "sub2" &&
      sb.state.packDifficultyMode === "max_per_pack",
    "3p.ApplyFinestLevelsAndHardestSyncsMultiPack",
    JSON.stringify({ lv: sb.state.packLevels, mode: sb.state.packDifficultyMode })
  );

  sb.state.packLevels = { tw_modern: ["county"] };
  sb.state.difficulty = "casual";
  sb.state.packDifficultyMode = "unified";
  await sb.switchActiveMapPack("tw_modern", { skipPaintYield: true, keepExplicitLevels: true });
  sb.applyFinestLevelsAndHardestDifficulty();
  check(
    sb.state.packLevels.tw_modern[0] === "town" && sb.state.difficulty === "master_hierarchy",
    "3q.ApplyFinestLevelsAndHardestSyncsSinglePack",
    JSON.stringify({ lv: sb.state.packLevels, diff: sb.state.difficulty })
  );

  // 3r. Solo Taiwan 22-county + master_hierarchy expands province -> county
  sb.state.packLevels = { tw_modern: ["county"] };
  sb.state.difficulty = "master_hierarchy";
  sb.state.packDifficultyMode = "unified";
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("tw_modern", { skipPaintYield: true, keepExplicitLevels: true });
  sb.state.unlockedTowns.clear();
  check(!sb.evaluateGuess("基隆市") && !sb.state.unlockedTowns.has("tw_county_10017"), "3r.TwCountyHierarchyLocksKeelungBeforeTaiwanProv");
  check(sb.evaluateGuess("臺灣省") && sb.state.unlockedTowns.has("tw_prov_modern"), "3s.TwCountyHierarchyUnlocksTaiwanProv");
  check(sb.evaluateGuess("基隆市") && sb.state.unlockedTowns.has("tw_county_10017"), "3t.TwCountyHierarchyUnlocksKeelungAfterTaiwanProv");

  console.log(`\nResult: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
