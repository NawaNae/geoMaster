#!/usr/bin/env node
"use strict";

/**
 * TDD Suite for:
 * 1. Branding cleanup (GeoMaster TW unified, no Taiwan GeoMaster / GeoMaster Pro, no cchsu / 台灣行政區大挑戰 reference)
 * 2. World Countries regional translation restrictions (all / tw / cn / hk) & strict full-name mode (no 大馬, 聖多美, etc.)
 * 3. URL query parameter game option specification (country/pack, playMode, locale, fullname, region, limit, countdown, etc.) & share URL round-trip
 *
 * Run with: node tests/test_url_options_world_locale_branding.js
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const REPO_DIR = path.resolve(__dirname, "..");
const readRepoFile = (rel) => fs.readFileSync(path.join(REPO_DIR, rel), "utf8");

const failures = [];
let totalChecks = 0;

function check(cond, category, detail) {
  totalChecks++;
  if (!cond) failures.push({ category, detail });
}

async function runSection(category, fn) {
  try {
    await fn();
  } catch (err) {
    failures.push({
      category,
      detail: `Uncaught exception: ${err && err.stack ? err.stack : String(err)}`
    });
  }
}

function createSandbox(initialSearch = "", initialHash = "") {
  const elements = {};
  const makeEl = (id, tagName = "DIV") => {
    const classSet = new Set();
    const el = {
      id: id || "",
      tagName: String(tagName || "DIV").toUpperCase(),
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
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = v; },
        getPropertyValue(k) { return this._props[k] || ""; }
      },
      get className() { return Array.from(classSet).join(" "); },
      set className(val) {
        classSet.clear();
        String(val || "").split(/\s+/).filter(Boolean).forEach((c) => classSet.add(c));
      },
      classList: {
        _set: classSet,
        add(...cls) { cls.forEach((c) => { if (c) classSet.add(c); }); },
        remove(...cls) { cls.forEach((c) => classSet.delete(c)); },
        toggle(c, force) {
          if (force === undefined) {
            if (classSet.has(c)) classSet.delete(c);
            else classSet.add(c);
          } else if (force) classSet.add(c);
          else classSet.delete(c);
        },
        contains(c) { return classSet.has(c); }
      },
      replaceChildren(...nodes) {
        this.children = [];
        nodes.forEach((n) => this.appendChild(n));
      },
      appendChild(node) {
        if (!node) return node;
        if (node._isFragment && Array.isArray(node.children)) {
          node.children.forEach((c) => { c.parentNode = this; this.children.push(c); });
        } else {
          node.parentNode = this;
          this.children.push(node);
        }
        return node;
      },
      remove() {},
      select() {},
      focus() {},
      click() {
        (this.listeners.click || []).forEach((h) => h({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} }));
      },
      contains(target) { return target === this; },
      addEventListener(type, handler) {
        if (!this.listeners[type]) this.listeners[type] = [];
        this.listeners[type].push(handler);
      },
      setAttribute(k, v) {
        this.attributes[k] = String(v);
        if (k.startsWith("data-")) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          this.dataset[camel] = String(v);
        }
      },
      getAttribute(k) {
        if (k === "class") return this.className;
        return this.attributes[k] != null ? this.attributes[k] : "";
      },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 32, right: 100, bottom: 32 }; }
    };
    if (id) elements[id] = el;
    return el;
  };

  [
    "answer-input", "prefix-select", "target-banner", "target-banner-title", "target-banner-sub",
    "target-banner-hint", "target-banner-icon", "btn-target-hint", "btn-target-pass",
    "target-countdown-bar", "target-countdown-fill", "target-countdown-text",
    "feedback-banner", "score-display", "progress-bar-fill", "modal-scope", "modal-room",
    "modal-join-entry", "scope-summary-label", "scope-modal-counter", "scope-drawer-summary-text",
    "pack-options-bar", "pack-opt-world-micro-wrap", "chk-pack-world-microstates", "lbl-pack-world-microstates",
    "pack-opt-world-locale-wrap", "pack-opt-world-fullname-wrap", "chk-pack-world-fullname",
    "btn-copy-preset-url", "btn-apply-scope", "btn-timer-mode", "top-nickname-input", "p2p-nickname-input",
    "p2p-room-code-input", "chk-p2p-join-spectate", "leaflet-map"
  ].forEach((id) => makeEl(id));

  const storage = new Map();
  const sessStorage = new Map();
  const baseHref = "https://nawanae.github.io/geoMaster/index.html";
  const loc = {
    origin: "https://nawanae.github.io",
    pathname: "/geoMaster/index.html",
    search: initialSearch || "",
    hash: initialHash || "",
    get href() { return `${this.origin}${this.pathname}${this.search}${this.hash}`; }
  };

  const doc = {
    readyState: "loading",
    title: "GeoMaster TW",
    body: makeEl("body", "BODY"),
    head: makeEl("head", "HEAD"),
    documentElement: makeEl("html", "HTML"),
    getElementById(id) {
      if (!elements[id]) makeEl(id);
      return elements[id];
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) { return makeEl("", tag); },
    createDocumentFragment() { return { _isFragment: true, children: [], appendChild(n) { this.children.push(n); return n; } }; },
    addEventListener() {}
  };

  const ctx = {
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Promise,
    URL,
    URLSearchParams,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: (fn) => { if (typeof fn === "function") fn(); return 1; },
    cancelAnimationFrame: () => {},
    navigator: { userAgent: "NodeTest", language: "zh-TW", clipboard: { writeText: async (t) => { ctx._copiedText = t; } } },
    screen: { width: 1280, height: 800, colorDepth: 24 },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    sessionStorage: {
      getItem: (k) => (sessStorage.has(k) ? sessStorage.get(k) : null),
      setItem: (k, v) => sessStorage.set(k, String(v)),
      removeItem: (k) => sessStorage.delete(k)
    },
    document: doc,
    location: loc,
    addEventListener() {},
    removeEventListener() {},
    history: {
      replaceState(_s, _t, url) {
        if (typeof url === "string") {
          const qIdx = url.indexOf("?");
          const hIdx = url.indexOf("#");
          loc.search = qIdx >= 0 ? url.slice(qIdx, hIdx >= 0 ? hIdx : undefined) : "";
          loc.hash = hIdx >= 0 ? url.slice(hIdx) : "";
        }
      }
    },
    L: {
      map: () => ({
        setView() { return this; },
        fitBounds() {},
        flyTo() {},
        flyToBounds() {},
        setMaxBounds() {},
        setMinZoom() {},
        setMaxZoom() {},
        getZoom: () => 7,
        getCenter: () => ({ lat: 23.7, lng: 121 }),
        getBounds: () => ({ contains: () => true, getSouthWest: () => ({ lat: 21, lng: 119 }), getNorthEast: () => ({ lat: 26, lng: 123 }) }),
        createPane: () => ({ style: {} }),
        on() {},
        off() {},
        invalidateSize() {},
        removeLayer() {},
        hasLayer: () => false
      }),
      canvas: () => ({}),
      tileLayer: () => ({ addTo() { return this; } }),
      layerGroup: () => ({ addTo() { return this; }, clearLayers() {}, addLayer() {} }),
      featureGroup: () => ({ addTo() { return this; }, clearLayers() {}, addLayer() {} }),
      latLngBounds: () => ({ isValid: () => true, pad() { return this; } })
    },
    topojson: { feature: () => ({ features: [] }) },
    // Stubs for map/dashboard/p2p hooks that ui-controls/game-logic call
    refreshAllPolygonStyles() {},
    renderSmartLabelsAndLeaderLines() {},
    updateScoreAndProgressUI() {},
    updateRoadAndRailwayTileOverlays() {},
    refreshPoiMapLayer() {},
    setFeedback(msg, tone) { ctx._lastFeedback = { msg, tone }; },
    playTone() {},
    updatePrefixDropdownUI() {},
    resetGame() { ctx._resetGameCalls = (ctx._resetGameCalls || 0) + 1; },
    startTimer() {},
    stopTimer() {},
    checkVictoryCondition() {},
    syncP2PProgress() {},
    renderDisputedBordersLayer() {},
    applyActivePackMapView() {},
    reloadActivePackGeometry: async () => true,
    _elements: elements,
    _copiedText: ""
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  ctx.window.GEOMASTER_PACKS = {};

  vm.createContext(ctx);
  const scripts = [
    "data/admin-data.js",
    "data/transport-data.js",
    "data/poi-data.js",
    "data/capital-data.js",
    "data/landmark-data.js",
    "data/pack-rail-data.js",
    "js/map-pack-registry.js",
    "data/packs/world-countries-pack.js",
    "data/packs/jp-pref-pack.js",
    "data/packs/cn-prov-pack.js",
    "data/packs/roc-1949-pack.js",
    "js/state.js",
    "js/game-logic.js",
    "js/p2p-engine.js",
    "js/ui-controls.js"
  ];
  for (const rel of scripts) {
    vm.runInContext(readRepoFile(rel), ctx, { filename: rel });
  }
  ctx.state = vm.runInContext("state", ctx);
  return ctx;
}

(async () => {
  // =========================================================================
  // 1. BRANDING & REFERENCE CLEANUP CONTRACTS
  // =========================================================================
  await runSection("1.BrandingAndRefCleanup", () => {
    const html = readRepoFile("index.html");
    const css = readRepoFile("css/styles.css");
    const dash = readRepoFile("js/dashboard-ui.js");
    const pin = readRepoFile("js/pindrop-engine.js");
    const ui = readRepoFile("js/ui-controls.js");
    const manifest = readRepoFile("manifest.webmanifest");

    check(!/cchsu\.tw/i.test(html), "1.BrandingAndRefCleanup", "index.html must not reference cchsu.tw");
    check(!/taipei-cities/i.test(html), "1.BrandingAndRefCleanup", "index.html must not reference taipei-cities");
    check(!/台灣行政區大挑戰|台灣地理大挑戰/.test(html), "1.BrandingAndRefCleanup", "index.html must not mention 台灣行政區大挑戰 or 台灣地理大挑戰");
    check(!/靈感致敬/.test(html), "1.BrandingAndRefCleanup", "index.html must not contain 靈感致敬 attribution");

    check(!/Taiwan\s+GeoMaster|TAIWAN\s+GEOMASTER/i.test(css), "1.BrandingAndRefCleanup", "css/styles.css must not use 'Taiwan GeoMaster'");
    check(!/Taiwan\s+GeoMaster|TAIWAN\s+GEOMASTER/i.test(dash), "1.BrandingAndRefCleanup", "js/dashboard-ui.js must not use 'Taiwan GeoMaster' / 'TAIWAN GEOMASTER'");
    check(!/GeoMaster\s+Pro|GEOMASTER\s+PRO/i.test(dash), "1.BrandingAndRefCleanup", "js/dashboard-ui.js must use unified 'GeoMaster TW' instead of 'GeoMaster Pro'");
    check(!/GeoMaster\s+Pro|GEOMASTER\s+PRO/i.test(pin), "1.BrandingAndRefCleanup", "js/pindrop-engine.js must use unified 'GeoMaster TW' instead of 'GeoMaster Pro'");
    check(!/Taiwan\s+GeoMaster|GeoMaster\s+Pro/i.test(manifest), "1.BrandingAndRefCleanup", "manifest.webmanifest must consistently use GeoMaster TW");
    check(!/\.innerHTML\s*=/.test(ui), "1.BrandingAndRefCleanup", "js/ui-controls.js must have zero .innerHTML assignments");
  });

  // =========================================================================
  // 2. WORLD COUNTRIES TRANSLATION LOCALE & STRICT FULL NAME
  // =========================================================================
  await runSection("2.WorldLocaleAndFullName", async () => {
    const ctx = createSandbox();
    const worldPack = ctx.window.GEOMASTER_PACKS.world_countries;
    check(Boolean(worldPack), "2.WorldLocaleAndFullName", "world_countries pack is registered");
    check(typeof worldPack.getItemAcceptedNames === "function", "2.WorldLocaleAndFullName", "world_countries must expose getItemAcceptedNames(item, state)");
    check(typeof worldPack.getItemDisplayName === "function", "2.WorldLocaleAndFullName", "world_countries must expose getItemDisplayName(item, state)");

    // Switch to world_countries
    ctx.state.activeMapPackId = "world_countries";
    ctx.state.activeMapPackIds = ["world_countries"];
    const items = worldPack.getItems();
    ctx.state.selectedCounties = new ctx.Set(worldPack.getGroups().map((g) => g.name));
    ctx.state.selectedTownIds = new ctx.Set(items.map((it) => it.id));
    ctx.state.regionQuizEnabled = true;
    ctx.state.difficulty = "casual";
    ctx.state.playMode = "free";

    const tryFree = (input, locale, strictFullName) => {
      ctx.state.unlockedTowns.clear();
      ctx.state.unlockedCounties.clear();
      ctx.state.packOptions.worldNameLocale = locale;
      ctx.state.packOptions.worldStrictFullName = strictFullName;
      ctx.rebuildActivePackLookupSets();
      return {
        ok: ctx.evaluateGuess(input, false),
        unlocked: Array.from(ctx.state.unlockedTowns)
      };
    };

    const tryTarget = (targetId, input, locale, strictFullName) => {
      ctx.state.unlockedTowns.clear();
      ctx.state.unlockedCounties.clear();
      ctx.state.playMode = "target_click";
      ctx.state.targetId = targetId;
      ctx.state.packOptions.worldNameLocale = locale;
      ctx.state.packOptions.worldStrictFullName = strictFullName;
      ctx.rebuildActivePackLookupSets();
      const ok = ctx.evaluateGuess(input, false);
      ctx.state.playMode = "free";
      ctx.state.targetId = null;
      return ok;
    };

    // 2a. Default (all, strict=false): backward compatible
    check(tryFree("大馬", "all", false).unlocked.includes("MYS"), "2.WorldLocaleAndFullName", "Default allows 大馬 -> MYS");
    check(tryFree("聖多美", "all", false).unlocked.includes("STP"), "2.WorldLocaleAndFullName", "Default allows 聖多美 -> STP");
    check(tryFree("寮國", "all", false).unlocked.includes("LAO"), "2.WorldLocaleAndFullName", "Default allows 寮國 -> LAO");
    check(tryFree("老挝", "all", false).unlocked.includes("LAO"), "2.WorldLocaleAndFullName", "Default allows 老挝 -> LAO");
    check(tryFree("Italy", "all", false).unlocked.includes("ITA"), "2.WorldLocaleAndFullName", "Default allows English Italy -> ITA");

    // 2b. Strict Full Name (strict=true, locale=all)
    check(!tryFree("大馬", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 大馬");
    check(!tryFree("馬來亞", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 馬來亞");
    check(tryFree("馬來西亞", "all", true).unlocked.includes("MYS"), "2.WorldLocaleAndFullName", "strictFullName accepts 馬來西亞");
    check(!tryFree("聖多美", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 聖多美");
    check(tryFree("聖多美普林西比", "all", true).unlocked.includes("STP"), "2.WorldLocaleAndFullName", "strictFullName accepts 聖多美普林西比");
    check(tryFree("聖多美和普林西比", "all", true).unlocked.includes("STP"), "2.WorldLocaleAndFullName", "strictFullName accepts 聖多美和普林西比");
    check(!tryTarget("MYS", "大馬", "all", true), "2.WorldLocaleAndFullName", "Target mode strictFullName rejects 大馬");
    check(!tryTarget("STP", "聖多美", "all", true), "2.WorldLocaleAndFullName", "Target mode strictFullName rejects 聖多美");
    check(tryTarget("STP", "聖多美普林西比", "all", true), "2.WorldLocaleAndFullName", "Target mode strictFullName accepts 聖多美普林西比");
    check(!tryFree("阿聯", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 阿聯");
    check(!tryFree("阿聯酋", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 阿聯酋");
    check(tryFree("阿拉伯聯合大公國", "all", true).unlocked.includes("ARE"), "2.WorldLocaleAndFullName", "strictFullName accepts 阿拉伯聯合大公國");
    check(!tryFree("波黑", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 波黑");
    check(!tryFree("巴紐", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 巴紐");
    check(!tryFree("中非", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 中非 (must be 中非共和國)");
    check(tryFree("中非共和國", "all", true).unlocked.includes("CAF"), "2.WorldLocaleAndFullName", "strictFullName accepts 中非共和國");
    check(!tryFree("民主剛果", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 民主剛果");
    check(tryFree("剛果民主共和國", "all", true).unlocked.includes("COD"), "2.WorldLocaleAndFullName", "strictFullName accepts 剛果民主共和國");
    check(!tryFree("剛果布", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 剛果布");
    check(tryFree("剛果共和國", "all", true).unlocked.includes("COG"), "2.WorldLocaleAndFullName", "strictFullName accepts 剛果共和國");
    check(!tryFree("沙特", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 沙特");
    check(!tryFree("沙烏地", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 沙烏地");
    check(!tryFree("聖克里斯多福", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 聖克里斯多福");
    check(!tryFree("安地卡", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 安地卡");
    check(!tryFree("聖文森", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 聖文森");
    check(!tryFree("千里達", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 千里達");
    check(!tryFree("俄國", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects 俄國");
    check(!tryFree("US", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects US abbreviation");
    check(!tryFree("UK", "all", true).ok, "2.WorldLocaleAndFullName", "strictFullName rejects UK abbreviation");

    // 2c. Taiwan locale only (tw)
    check(tryFree("寮國", "tw", false).unlocked.includes("LAO"), "2.WorldLocaleAndFullName", "TW locale accepts 寮國");
    check(!tryFree("老挝", "tw", false).ok, "2.WorldLocaleAndFullName", "TW locale rejects CN 老挝");
    check(!tryFree("老撾", "tw", false).ok, "2.WorldLocaleAndFullName", "TW locale rejects CN/HK 老撾");
    check(tryFree("義大利", "tw", false).unlocked.includes("ITA"), "2.WorldLocaleAndFullName", "TW locale accepts 義大利");
    check(!tryFree("意大利", "tw", false).ok, "2.WorldLocaleAndFullName", "TW locale rejects CN/HK 意大利");
    check(tryFree("紐西蘭", "tw", false).unlocked.includes("NZL"), "2.WorldLocaleAndFullName", "TW locale accepts 紐西蘭");
    check(!tryFree("新西蘭", "tw", false).ok, "2.WorldLocaleAndFullName", "TW locale rejects CN/HK 新西蘭");
    check(tryFree("聖多美普林西比", "tw", true).unlocked.includes("STP"), "2.WorldLocaleAndFullName", "TW+strict accepts 聖多美普林西比");
    check(!tryFree("聖多美和普林西比", "tw", true).ok, "2.WorldLocaleAndFullName", "TW+strict rejects CN/HK 聖多美和普林西比");
    check(!tryFree("聖多美", "tw", true).ok, "2.WorldLocaleAndFullName", "TW+strict rejects 聖多美");
    check(!tryFree("Italy", "tw", false).ok, "2.WorldLocaleAndFullName", "TW locale rejects English Italy");

    // 2d. China locale only (cn) — accepts both Simplified & Traditional of CN wording, rejects TW wording
    check(tryFree("老挝", "cn", false).unlocked.includes("LAO"), "2.WorldLocaleAndFullName", "CN locale accepts 老挝");
    check(tryFree("老撾", "cn", false).unlocked.includes("LAO"), "2.WorldLocaleAndFullName", "CN locale accepts 老撾");
    check(!tryFree("寮國", "cn", false).ok, "2.WorldLocaleAndFullName", "CN locale rejects TW 寮國");
    check(tryFree("意大利", "cn", false).unlocked.includes("ITA"), "2.WorldLocaleAndFullName", "CN locale accepts 意大利");
    check(!tryFree("義大利", "cn", false).ok, "2.WorldLocaleAndFullName", "CN locale rejects TW 義大利");
    check(tryFree("新西兰", "cn", false).unlocked.includes("NZL"), "2.WorldLocaleAndFullName", "CN locale accepts 新西兰");
    check(!tryFree("紐西蘭", "cn", false).ok, "2.WorldLocaleAndFullName", "CN locale rejects TW 紐西蘭");
    check(tryFree("澳大利亚", "cn", false).unlocked.includes("AUS"), "2.WorldLocaleAndFullName", "CN locale accepts 澳大利亚");
    check(!tryFree("澳洲", "cn", true).ok, "2.WorldLocaleAndFullName", "CN+strict rejects 澳洲");
    check(tryFree("圣多美和普林西比", "cn", true).unlocked.includes("STP"), "2.WorldLocaleAndFullName", "CN+strict accepts 圣多美和普林西比");
    check(!tryFree("聖多美普林西比", "cn", true).ok, "2.WorldLocaleAndFullName", "CN+strict rejects TW 聖多美普林西比");
    check(!tryFree("聖多美", "cn", true).ok, "2.WorldLocaleAndFullName", "CN+strict rejects 聖多美");
    check(tryFree("朝鲜", "cn", false).unlocked.includes("PRK"), "2.WorldLocaleAndFullName", "CN locale accepts 朝鲜");
    check(!tryFree("北韓", "cn", false).ok, "2.WorldLocaleAndFullName", "CN locale rejects TW/HK 北韓");
    check(tryFree("多米尼加", "cn", false).unlocked.includes("DOM"), "2.WorldLocaleAndFullName", "CN locale accepts 多米尼加");
    check(!tryFree("多明尼加", "cn", false).ok, "2.WorldLocaleAndFullName", "CN locale rejects TW/HK 多明尼加");
    check(!tryTarget("LAO", "寮國", "cn", false), "2.WorldLocaleAndFullName", "Target mode CN locale rejects TW 寮國");
    check(tryTarget("LAO", "老挝", "cn", false), "2.WorldLocaleAndFullName", "Target mode CN locale accepts 老挝");

    // 2e. Hong Kong locale only (hk)
    check(tryFree("澳洲", "hk", true).unlocked.includes("AUS"), "2.WorldLocaleAndFullName", "HK+strict accepts 澳洲");
    check(tryFree("意大利", "hk", true).unlocked.includes("ITA"), "2.WorldLocaleAndFullName", "HK+strict accepts 意大利");
    check(!tryFree("義大利", "hk", false).ok, "2.WorldLocaleAndFullName", "HK locale rejects TW 義大利");
    check(tryFree("新西蘭", "hk", true).unlocked.includes("NZL"), "2.WorldLocaleAndFullName", "HK+strict accepts 新西蘭");
    check(!tryFree("紐西蘭", "hk", false).ok, "2.WorldLocaleAndFullName", "HK locale rejects TW 紐西蘭");
    check(tryFree("老撾", "hk", true).unlocked.includes("LAO"), "2.WorldLocaleAndFullName", "HK+strict accepts 老撾");
    check(!tryFree("寮國", "hk", false).ok, "2.WorldLocaleAndFullName", "HK locale rejects TW 寮國");
    check(tryFree("肯雅", "hk", true).unlocked.includes("KEN"), "2.WorldLocaleAndFullName", "HK+strict accepts 肯雅");
    check(tryFree("多明尼加", "hk", true).unlocked.includes("DOM"), "2.WorldLocaleAndFullName", "HK+strict accepts 多明尼加");
    check(!tryFree("多米尼加", "hk", false).ok, "2.WorldLocaleAndFullName", "HK locale rejects CN 多米尼加");
    check(tryFree("北韓", "hk", true).unlocked.includes("PRK"), "2.WorldLocaleAndFullName", "HK+strict accepts 北韓");
    check(tryFree("南韓", "hk", true).unlocked.includes("KOR"), "2.WorldLocaleAndFullName", "HK+strict accepts 南韓");

    // 2f. Display name adapts to locale
    const byId = Object.fromEntries(items.map((it) => [it.id, it]));
    check(worldPack.getItemDisplayName(byId.LAO, { packOptions: { worldNameLocale: "tw" } }) === "寮國", "2.WorldLocaleAndFullName", "Display name TW LAO = 寮國");
    check(worldPack.getItemDisplayName(byId.LAO, { packOptions: { worldNameLocale: "cn" } }) === "老撾", "2.WorldLocaleAndFullName", "Display name CN LAO = 老撾");
    check(worldPack.getItemDisplayName(byId.AUS, { packOptions: { worldNameLocale: "cn" } }) === "澳大利亞", "2.WorldLocaleAndFullName", "Display name CN AUS = 澳大利亞");
    check(worldPack.getItemDisplayName(byId.AUS, { packOptions: { worldNameLocale: "hk" } }) === "澳洲", "2.WorldLocaleAndFullName", "Display name HK AUS = 澳洲");
    check(worldPack.getItemDisplayName(byId.KEN, { packOptions: { worldNameLocale: "hk" } }) === "肯雅", "2.WorldLocaleAndFullName", "Display name HK KEN = 肯雅");

    // 2g. Completeness: ALL 196 countries have >=1 accepted name under every (locale x strict) combo!
    const locales = ["all", "tw", "cn", "hk"];
    for (const loc of locales) {
      for (const strict of [false, true]) {
        const empty = items.filter((it) => {
          const accepted = worldPack.getItemAcceptedNames(it, { packOptions: { worldNameLocale: loc, worldStrictFullName: strict } });
          return !Array.isArray(accepted) || accepted.length === 0;
        });
        check(
          empty.length === 0,
          "2.WorldLocaleAndFullName",
          `All 196 countries must have >=1 accepted name for locale=${loc}, strict=${strict} (missing: ${empty.map((e) => e.id).join(",")})`
        );
      }
    }
  });

  // =========================================================================
  // 3. URL GAME OPTIONS PARSING, APPLICATION & ROUND-TRIP
  // =========================================================================
  await runSection("3.UrlGameOptions", async () => {
    const ctx = createSandbox();
    check(typeof ctx.parseUrlGameOptions === "function", "3.UrlGameOptions", "parseUrlGameOptions must be defined");
    check(typeof ctx.applyUrlGameOptions === "function", "3.UrlGameOptions", "applyUrlGameOptions must be defined");
    check(typeof ctx.buildCurrentGameOptionsUrl === "function", "3.UrlGameOptions", "buildCurrentGameOptionsUrl must be defined");

    // 3a. No options / P2P room link must NOT trigger URL game options
    const emptyRes = ctx.parseUrlGameOptions("", "");
    check(!emptyRes || !emptyRes.hasOptions, "3.UrlGameOptions", "Empty URL has hasOptions=false");
    const devOnly = ctx.parseUrlGameOptions("?dev_id=test123", "");
    check(!devOnly || !devOnly.hasOptions, "3.UrlGameOptions", "dev_id-only URL has hasOptions=false");
    const roomLink = ctx.parseUrlGameOptions("?room=TW1234&mode=player", "");
    check(!roomLink || !roomLink.hasOptions, "3.UrlGameOptions", "P2P ?room= link must NOT be treated as URL game options");

    // 3b. Country/Pack + PlayMode aliases
    const r1 = ctx.parseUrlGameOptions("?country=world&mode=target_random&locale=tw&fullname=1&region=europe&limit=20&countdown=15", "");
    check(r1 && r1.hasOptions === true, "3.UrlGameOptions", "World URL parsed with hasOptions=true");
    check(r1.packId === "world_countries", "3.UrlGameOptions", `country=world -> world_countries (got ${r1 && r1.packId})`);
    check(r1.playMode === "target_random", "3.UrlGameOptions", `mode=target_random -> target_random (got ${r1 && r1.playMode})`);
    check(r1.packOptions && r1.packOptions.worldNameLocale === "tw", "3.UrlGameOptions", "locale=tw parsed");
    check(r1.packOptions && r1.packOptions.worldStrictFullName === true, "3.UrlGameOptions", "fullname=1 parsed");
    check(Array.isArray(r1.regions) && r1.regions.includes("europe"), "3.UrlGameOptions", "region=europe parsed");
    check(r1.limit === 20, "3.UrlGameOptions", "limit=20 parsed");
    check(r1.countdownSec === 15 && r1.questionCountdownEnabled === true, "3.UrlGameOptions", "countdown=15 parsed");

    // 3c. Multi-pack combo with '+' (which URLSearchParams decodes to space!) and short mode aliases
    const r2 = ctx.parseUrlGameOptions("?pack=tw+jp&mode=pindrop&start=0", "");
    check(r2 && r2.packId === "tw_modern+jp_pref", "3.UrlGameOptions", `pack=tw+jp -> tw_modern+jp_pref (got ${r2 && r2.packId})`);
    check(r2 && r2.playMode === "pin_drop", "3.UrlGameOptions", `mode=pindrop -> pin_drop (got ${r2 && r2.playMode})`);
    check(r2 && r2.autoStart === false, "3.UrlGameOptions", "start=0 -> autoStart=false");

    const r3 = ctx.parseUrlGameOptions("?map=japan&quiz=satellite&satStyle=night&difficulty=hard_suffix", "");
    check(r3 && r3.packId === "jp_pref", "3.UrlGameOptions", "map=japan -> jp_pref");
    check(r3 && r3.playMode === "satellite_quiz", "3.UrlGameOptions", "quiz=satellite -> satellite_quiz");
    check(r3 && r3.satelliteStyle === "night", "3.UrlGameOptions", "satStyle=night parsed");
    check(r3 && r3.difficulty === "hard_suffix", "3.UrlGameOptions", "difficulty=hard_suffix parsed");

    const r4 = ctx.parseUrlGameOptions("?country=cn&mode=free&topics=capital", "");
    check(r4 && r4.packId === "cn_prov", "3.UrlGameOptions", "country=cn -> cn_prov");
    check(r4 && r4.playMode === "free", "3.UrlGameOptions", "mode=free -> free");
    check(r4 && Array.isArray(r4.topics) && r4.topics.includes("capital"), "3.UrlGameOptions", "topics=capital parsed");

    // 3d. Apply URL game options end-to-end
    const applied = await ctx.applyUrlGameOptions(r1);
    check(applied === true, "3.UrlGameOptions", "applyUrlGameOptions returns true");
    check(ctx.state.activeMapPackId === "world_countries", "3.UrlGameOptions", "State switched to world_countries");
    check(ctx.state.playMode === "target_random", "3.UrlGameOptions", "State playMode switched to target_random");
    check(ctx.state.packOptions.worldNameLocale === "tw", "3.UrlGameOptions", "State worldNameLocale = tw");
    check(ctx.state.packOptions.worldStrictFullName === true, "3.UrlGameOptions", "State worldStrictFullName = true");
    check(ctx.state.targetQuestionLimit === 20, "3.UrlGameOptions", "State targetQuestionLimit = 20");
    check(ctx.state.questionCountdownEnabled === true && ctx.state.questionCountdownSec === 15, "3.UrlGameOptions", "State countdown enabled 15s");
    check(ctx.state.selectedCounties.has("歐洲") && ctx.state.selectedCounties.size === 1, "3.UrlGameOptions", "State region scoped to 歐洲 only");
    check(ctx._elements["modal-scope"].classList.contains("hidden"), "3.UrlGameOptions", "Auto-start closes modal-scope");

    // 3e. Round-trip shareable URL generation
    const shareUrl = ctx.buildCurrentGameOptionsUrl();
    check(typeof shareUrl === "string" && shareUrl.includes("pack=world") && shareUrl.includes("mode=target_random"), "3.UrlGameOptions", `Share URL includes pack & mode: ${shareUrl}`);
    const parsedBack = ctx.parseUrlGameOptions(shareUrl.slice(shareUrl.indexOf("?")), "");
    check(parsedBack.packId === "world_countries", "3.UrlGameOptions", "Round-trip packId matches");
    check(parsedBack.playMode === "target_random", "3.UrlGameOptions", "Round-trip playMode matches");
    check(parsedBack.packOptions.worldNameLocale === "tw", "3.UrlGameOptions", "Round-trip worldNameLocale matches");
    check(parsedBack.packOptions.worldStrictFullName === true, "3.UrlGameOptions", "Round-trip worldStrictFullName matches");
    check(parsedBack.limit === 20, "3.UrlGameOptions", "Round-trip limit matches");
    check(parsedBack.countdownSec === 15, "3.UrlGameOptions", "Round-trip countdown matches");
  });

  // =========================================================================
  // 4. P2P CONFIG SNAPSHOT INCLUDES NEW WORLD OPTIONS
  // =========================================================================
  await runSection("4.P2PWorldOptionsSync", () => {
    const ctx = createSandbox();
    ctx.state.packOptions.worldNameLocale = "hk";
    ctx.state.packOptions.worldStrictFullName = true;
    const snap = ctx.getHostSyncConfig();
    check(snap && snap.packOptions && snap.packOptions.worldNameLocale === "hk", "4.P2PWorldOptionsSync", "P2P snapshot preserves worldNameLocale=hk");
    check(snap && snap.packOptions && snap.packOptions.worldStrictFullName === true, "4.P2PWorldOptionsSync", "P2P snapshot preserves worldStrictFullName=true");
  });

  console.log(`\n=== URL Options + World Locale/FullName + Branding TDD ===`);
  console.log(`Total checks: ${totalChecks}, Failed: ${failures.length}`);
  if (failures.length > 0) {
    failures.slice(0, 30).forEach((f, i) => {
      console.error(`  ${i + 1}. [${f.category}] ${f.detail}`);
    });
    process.exit(1);
  }
  console.log("PASS: All checks succeeded!");
})();
