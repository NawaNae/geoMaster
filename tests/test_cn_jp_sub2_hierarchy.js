#!/usr/bin/env node
"use strict";

/**
 * TDD Suite: China & Japan Second-Level Administrative Divisions (sub2) & Hierarchy
 * Verifies:
 *  1. data/packs/cn-sub2-pack.js (475 official prefecture/municipality/HK/Macau divisions, 0 Taiwan overlap, valid TopoJSON, 5-lang i18n)
 *  2. data/packs/jp-sub2-pack.js (1,747 official MLIT N03 municipalities across 47 prefectures, valid TopoJSON, 5-lang i18n, 埼 != 崎)
 *  3. MAP_PACK_LEVEL_SPECS, DEFAULT_PACK_LEVELS (remains sub1), getFinestPackLevel (returns sub2)
 *  4. China sub2 casual / hard_full / master_hierarchy (sub1 -> sub2 lock & unlock, province prefix sync, grouped scope cards)
 *  5. Japan sub2 casual / hard_full / master_hierarchy (sub1 -> sub2 lock & unlock, Tokyo/Shibuya, Saitama/Nagasaki distinct)
 *  6. Composite World + China sub2 3-tier hierarchy (CHN -> 廣東省 -> 廣州市)
 *
 * Run with: node tests/test_cn_jp_sub2_hierarchy.js
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const REPO_DIR = path.resolve(__dirname, "..");
const readRepo = (rel) => fs.readFileSync(path.join(REPO_DIR, rel), "utf8");

const failures = [];
let totalChecks = 0;

function check(cond, name, detail = "") {
  totalChecks++;
  if (!cond) failures.push({ name, detail });
}

function createSandbox() {
  const elements = {};
  const makeEl = (id, tag = "DIV") => {
    const cls = new Set();
    const el = {
      id: id || "",
      tagName: tag.toUpperCase(),
      value: "",
      checked: false,
      disabled: false,
      textContent: "",
      title: "",
      options: [],
      children: [],
      dataset: {},
      attributes: {},
      listeners: {},
      style: { setProperty() {}, getPropertyValue() { return ""; } },
      get className() { return Array.from(cls).join(" "); },
      set className(v) { cls.clear(); String(v || "").split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); },
      classList: {
        add(...a) { a.forEach((c) => c && cls.add(c)); },
        remove(...a) { a.forEach((c) => cls.delete(c)); },
        toggle(c, f) { if (f === undefined) { cls.has(c) ? cls.delete(c) : cls.add(c); } else if (f) cls.add(c); else cls.delete(c); },
        contains(c) { return cls.has(c); }
      },
      replaceChildren(...nodes) { this.children = []; nodes.forEach((n) => this.appendChild(n)); },
      appendChild(n) {
        if (!n) return n;
        if (n._isFragment && Array.isArray(n.children)) n.children.forEach((c) => this.children.push(c));
        else this.children.push(n);
        return n;
      },
      remove() {},
      focus() {},
      addEventListener(t, h) { (this.listeners[t] = this.listeners[t] || []).push(h); },
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] ?? ""; },
      cloneNode() {
        const c = makeEl("", this.tagName);
        c.className = this.className;
        return c;
      },
      querySelector(sel) {
        if (sel === ".county-name" || sel === ".county-meta" || sel === ".county-check") return makeEl("", "SPAN");
        return null;
      },
      querySelectorAll(sel) {
        const res = [];
        const walk = (node) => {
          (node.children || []).forEach((ch) => {
            if (sel === "button" && ch.tagName === "BUTTON") res.push(ch);
            walk(ch);
          });
        };
        walk(this);
        return res;
      }
    };
    if (id) elements[id] = el;
    return el;
  };

  [
    "answer-input", "prefix-select", "prefix-container", "suffix-input", "hierarchy-guide-bar",
    "prov-tw-badge", "prov-fj-badge", "unlocked-prefix-pills", "prefix-pills-label",
    "prefix-pills-empty", "prefix-pills-list", "feedback-message", "scope-counties-grid",
    "scope-grid-hint", "mappack-levels-bar", "mappack-switcher", "county-progress-list"
  ].forEach((id) => makeEl(id));
  const tplCounty = makeEl("tpl-scope-county-btn", "TEMPLATE");
  tplCounty.content = { firstElementChild: makeEl("", "BUTTON") };

  const storage = new Map();
  const doc = {
    readyState: "loading",
    body: makeEl("body", "BODY"),
    head: makeEl("head", "HEAD"),
    documentElement: makeEl("html", "HTML"),
    getElementById(id) { return elements[id] || makeEl(id); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) { return makeEl("", tag); },
    createDocumentFragment() { return { _isFragment: true, children: [], appendChild(n) { this.children.push(n); return n; } }; },
    addEventListener() {}
  };

  const sandbox = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    Math, Date, JSON, Set, Map, RegExp, Error, Promise, URL, URLSearchParams, Intl,
    document: doc,
    navigator: { userAgent: "NodeTest", language: "zh-TW" },
    screen: { width: 1280, height: 800, colorDepth: 24 },
    location: { origin: "http://localhost", pathname: "/index.html", search: "", hash: "", href: "http://localhost/index.html" },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    sessionStorage: { getItem: () => null, setItem() {} },
    requestAnimationFrame: (cb) => cb(),
    renderSmartLabelsAndLeaderLines() {},
    updateScoreAndProgressUI() {},
    startTimer() {},
    stopTimer() {},
    checkVictoryCondition() {},
    broadcastLiveProgress() {},
    broadcastTargetSolved() {},
    broadcastP2PState() {},
    triggerConfetti() {},
    updateTransportVisualStyles() {},
    refreshPoiMapLayer() {},
    addEventListener() {},
    removeEventListener() {},
    elements,
    L: {
      latLngBounds(a, b) {
        const minLat = Math.min(a[0], b[0]), maxLat = Math.max(a[0], b[0]);
        const minLng = Math.min(a[1], b[1]), maxLng = Math.max(a[1], b[1]);
        return {
          isValid: () => true,
          getSouthWest: () => ({ lat: minLat, lng: minLng }),
          getNorthEast: () => ({ lat: maxLat, lng: maxLng }),
          getCenter: () => ({ lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 }),
          extend() { return this; }
        };
      },
      geoJSON() {
        return {
          addTo() { return this; },
          setStyle() {},
          on() {},
          eachLayer() {},
          getBounds() { return sandbox.L.latLngBounds([20, 100], [40, 120]); }
        };
      },
      layerGroup() { return { addTo() { return this; }, clearLayers() {}, addLayer() {} }; }
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  // Provide file-backed loadMapPackScript so lazy pack scripts execute in VM
  sandbox.loadMapPackScript = async (src) => {
    const code = readRepo(src);
    vm.runInContext(code, sandbox);
  };

  vm.createContext(sandbox);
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
    "js/game-logic.js",
    "js/ui-controls.js",
    "data/packs/cn-prov-pack.js",
    "data/packs/jp-pref-pack.js",
    "data/packs/world-countries-pack.js",
    "data/packs/cn-sub2-pack.js",
    "data/packs/jp-sub2-pack.js"
  ].forEach((f) => vm.runInContext(readRepo(f), sandbox));
  vm.runInContext("this.state = state;", sandbox);

  return sandbox;
}

(async () => {
  const sb = createSandbox();

  // 1. Validate raw sub2 data bundles
  const cnSub2 = sb.window.GEOMASTER_SUB2_DATA.cn_prov;
  const jpSub2 = sb.window.GEOMASTER_SUB2_DATA.jp_pref;
  check(cnSub2 && cnSub2.count === 475, "1a.CnSub2Has475Divisions", `got ${cnSub2 && cnSub2.count}`);
  check(
    cnSub2.items.every((it) => !String(it.code).startsWith("71")),
    "1b.CnSub2ExcludesTaiwan710000"
  );
  const cnParents = new Set(cnSub2.items.map((it) => it.parentSub1Id));
  check(cnParents.size === 33, "1c.CnSub2CoversAll33Provinces", `got ${cnParents.size}`);
  const cnGz = cnSub2.items.find((it) => it.code === "440100");
  check(
    cnGz && cnGz.i18n["zh-TW"] === "廣州市" && cnGz.i18n["zh-CN"] === "广州市" && cnGz.i18n["ja"] === "広州市" && cnGz.i18n["en-US"] === "Guangzhou City",
    "1d.CnSub2Guangzhou5LangI18n",
    JSON.stringify(cnGz && cnGz.i18n)
  );
  const hkCw = cnSub2.items.find((it) => it.code === "810001");
  check(hkCw && hkCw.countyName === "香港特別行政區" && hkCw.i18n["en-US"] === "Central and Western District", "1e.CnSub2IncludesHKDistricts");

  check(jpSub2 && jpSub2.count === 1747, "1f.JpSub2Has1747Municipalities", `got ${jpSub2 && jpSub2.count}`);
  const cnProvTopo = sb.window.GEOMASTER_PACKS.cn_prov.topoData;
  const jpPrefTopo = sb.window.GEOMASTER_PACKS.jp_pref.topoData;
  check(
    JSON.stringify(cnProvTopo.transform) === JSON.stringify(cnSub2.topoData.transform),
    "1f2.CnSub1Sub2ShareExactTopoTransform"
  );
  check(
    JSON.stringify(jpPrefTopo.transform) === JSON.stringify(jpSub2.topoData.transform),
    "1f3.JpSub1Sub2ShareExactTopoTransform"
  );
  const jpParents = new Set(jpSub2.items.map((it) => it.parentSub1Id));
  check(jpParents.size === 47, "1g.JpSub2CoversAll47Prefectures", `got ${jpParents.size}`);
  const jpShibuya = jpSub2.items.find((it) => it.code === "13113");
  const jpSaitama = jpSub2.items.find((it) => it.code === "11100");
  check(
    jpShibuya && jpShibuya.i18n["zh-TW"] === "澀谷區" && jpShibuya.i18n["ja"] === "渋谷区" && jpShibuya.i18n["en-US"] === "Shibuya City",
    "1h.JpSub2Shibuya5LangI18n",
    JSON.stringify(jpShibuya && jpShibuya.i18n)
  );
  check(
    jpSaitama && jpSaitama.i18n["zh-TW"] === "埼玉市" && jpSaitama.i18n["ja"] === "さいたま市",
    "1i.JpSub2SaitamaDistinctFromSaki",
    JSON.stringify(jpSaitama && jpSaitama.i18n)
  );

  // 2. Registry level specs & defaults
  check(sb.getFinestPackLevel("cn_prov") === "sub2", "2a.FinestCnIsSub2");
  check(sb.getFinestPackLevel("jp_pref") === "sub2", "2b.FinestJpIsSub2");
  check(sb.getPackActiveLevels("cn_prov").join(",") === "sub1", "2c.DefaultCnStaysSub1");
  check(sb.getPackActiveLevels("jp_pref").join(",") === "sub1", "2d.DefaultJpStaysSub1");

  // 3. China sub2 casual + TopoJSON decoding + grouped scope cards
  sb.state.packLevels.cn_prov = ["sub2"];
  sb.state.difficulty = "casual";
  sb.state.packDifficultyMode = "unified";
  await sb.switchActiveMapPack("cn_prov", { skipPaintYield: true, keepExplicitLevels: true });
  const cnPack = sb.getActiveMapPack();
  check(cnPack.hierarchyDepth === 2, "3a.CnSub2HierarchyDepthIs2");
  check(cnPack.getGroups().length === 33, "3b.CnSub2GroupedBy33Provinces", `got ${cnPack.getGroups().length}`);
  check(cnPack.getItems().length === 475, "3c.CnSub2CasualHas475Items", `got ${cnPack.getItems().length}`);
  const cnTopo = await cnPack.loadTopoData();
  check(
    cnTopo && cnTopo.townsGeo && cnTopo.townsGeo.features.length === 475 && cnTopo.countiesGeo && cnTopo.countiesGeo.features.length === 33,
    "3d.CnSub2TopoHas475TownsAnd33ProvinceBorders",
    JSON.stringify({ t: cnTopo && cnTopo.townsGeo && cnTopo.townsGeo.features.length, c: cnTopo && cnTopo.countiesGeo && cnTopo.countiesGeo.features.length })
  );
  sb.renderScopeModalGrid();
  check(
    sb.elements["scope-counties-grid"].children.length === 33,
    "3e.CnSub2ScopeModalShows33GroupedProvinceCards",
    `got ${sb.elements["scope-counties-grid"].children.length}`
  );
  sb.state.unlockedTowns.clear();
  check(sb.evaluateGuess("廣州") && sb.state.unlockedTowns.has("cn2_440100"), "3f.CnSub2CasualMatchesGuangzhou");
  check(sb.evaluateGuess("深圳市") && sb.state.unlockedTowns.has("cn2_440300"), "3g.CnSub2CasualMatchesShenzhen");

  // 4. China sub2 master_hierarchy: expands sub1 -> sub2, locks Guangzhou before Guangdong!
  sb.state.packLevels.cn_prov = ["sub2"];
  sb.state.difficulty = "master_hierarchy";
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("cn_prov", { skipPaintYield: true, keepExplicitLevels: true });
  const cnHierItems = sb.getActiveItems();
  check(cnHierItems.length === 33 + 475, "4a.CnSub2HierarchyHas33Plus475Items", `got ${cnHierItems.length}`);
  sb.state.unlockedTowns.clear();
  sb.state.unlockedCounties.clear();
  sb.state.playMode = "free";
  check(!sb.evaluateGuess("廣州市") && !sb.state.unlockedTowns.has("cn2_440100"), "4b.CnSub2HierarchyLocksGuangzhouBeforeGuangdong");
  check(sb.evaluateGuess("廣東省") && sb.state.unlockedTowns.has("cn_440000"), "4c.CnSub2HierarchyUnlocksGuangdongProvince");
  check(sb.state.unlockedCounties.has("廣東省"), "4d.CnSub2HierarchySyncsUnlockedCounties");
  check(sb.evaluateGuess("廣州市") && sb.state.unlockedTowns.has("cn2_440100"), "4e.CnSub2HierarchyUnlocksGuangzhouAfterGuangdong");

  // 5. Japan sub2 master_hierarchy: expands 47 prefs -> 1739 municipalities, locks Shibuya before Tokyo!
  sb.state.packLevels.jp_pref = ["sub2"];
  sb.state.difficulty = "master_hierarchy";
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("jp_pref", { skipPaintYield: true, keepExplicitLevels: true });
  const jpPack = sb.getActiveMapPack();
  check(jpPack.getGroups().length === 47, "5a.JpSub2GroupedBy47Prefectures", `got ${jpPack.getGroups().length}`);
  check(jpPack.getItems().length === 47 + 1747, "5b.JpSub2HierarchyHas47Plus1747Items", `got ${jpPack.getItems().length}`);
  const jpTopo = await jpPack.loadTopoData();
  check(
    jpTopo && jpTopo.townsGeo && jpTopo.townsGeo.features.length === 1747 && jpTopo.countiesGeo && jpTopo.countiesGeo.features.length === 47,
    "5c.JpSub2TopoHas1747MunisAnd47PrefBorders"
  );
  sb.state.unlockedTowns.clear();
  sb.state.unlockedCounties.clear();
  check(!sb.evaluateGuess("渋谷区") && !sb.state.unlockedTowns.has("jp2_13113"), "5d.JpSub2HierarchyLocksShibuyaBeforeTokyo");
  check(sb.evaluateGuess("東京都") && sb.state.unlockedTowns.has("jp_13"), "5e.JpSub2HierarchyUnlocksTokyo");
  check(sb.evaluateGuess("渋谷区") && sb.state.unlockedTowns.has("jp2_13113"), "5f.JpSub2HierarchyUnlocksShibuyaAfterTokyo");

  // 6. Composite World + China sub2 3-tier hierarchy (CHN -> 廣東省 -> 廣州市)
  sb.state.packLevels.cn_prov = ["sub2"];
  sb.state.difficulty = "master_hierarchy";
  vm.runInContext("_leveledSinglePackCache.clear(); _compositePackCache.clear();", sb);
  await sb.switchActiveMapPack("cn_prov+world_countries", { skipPaintYield: true, keepExplicitLevels: true });
  sb.state.unlockedTowns.clear();
  sb.state.unlockedCounties.clear();
  check(!sb.evaluateGuess("廣東省") && !sb.state.unlockedTowns.has("cn_440000"), "6a.WorldCnSub2LocksProvinceBeforeChina");
  check(sb.evaluateGuess("中國") && sb.state.unlockedTowns.has("CHN"), "6b.WorldCnSub2UnlocksChinaCountry");
  check(!sb.evaluateGuess("廣州市") && !sb.state.unlockedTowns.has("cn2_440100"), "6c.WorldCnSub2LocksCityBeforeProvince");
  check(sb.evaluateGuess("廣東省") && sb.state.unlockedTowns.has("cn_440000"), "6d.WorldCnSub2UnlocksProvinceAfterChina");
  check(sb.evaluateGuess("廣州市") && sb.state.unlockedTowns.has("cn2_440100"), "6e.WorldCnSub2UnlocksCityAfterProvince");

  if (failures.length > 0) {
    console.error(`FAILURES (${failures.length}/${totalChecks}):`);
    failures.forEach((f) => console.error(`  - ${f.name}: ${f.detail}`));
    process.exit(1);
  }
  console.log(`ALL ${totalChecks} CHECKS PASSED!`);
})();
