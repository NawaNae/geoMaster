#!/usr/bin/env node
"use strict";

/**
 * TDD Suite: 5-Language i18n & Official Place-Name Translations
 * Locales: zh-TW, zh-HK, zh-CN, ja, en-US
 *
 * Run with: node tests/test_i18n_multilang.js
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

function createSandbox(opts = {}) {
  const elements = {};
  const makeNode = (type, id = "", tag = "DIV") => {
    const cls = new Set();
    const n = {
      nodeType: type,
      id: id || "",
      tagName: tag.toUpperCase(),
      nodeValue: "",
      value: "",
      checked: false,
      disabled: false,
      title: "",
      attributes: {},
      dataset: {},
      childNodes: [],
      listeners: {},
      style: { setProperty() {}, getPropertyValue() { return ""; } },
      get textContent() {
        if (this.nodeType === 3) return this.nodeValue;
        return this.childNodes.map((c) => c.textContent).join("");
      },
      set textContent(v) {
        if (this.nodeType === 3) { this.nodeValue = String(v); return; }
        const tn = makeNode(3);
        tn.nodeValue = String(v);
        this.childNodes = [tn];
      },
      get children() { return this.childNodes.filter((c) => c.nodeType === 1); },
      get className() { return Array.from(cls).join(" "); },
      set className(v) { cls.clear(); String(v || "").split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); },
      classList: {
        add(...a) { a.forEach((c) => c && cls.add(c)); },
        remove(...a) { a.forEach((c) => cls.delete(c)); },
        toggle(c, f) { if (f === undefined) { cls.has(c) ? cls.delete(c) : cls.add(c); } else if (f) cls.add(c); else cls.delete(c); },
        contains(c) { return cls.has(c); }
      },
      replaceChildren(...nodes) { this.childNodes = []; nodes.forEach((x) => this.appendChild(x)); },
      appendChild(x) {
        if (!x) return x;
        if (x._isFragment && Array.isArray(x.childNodes)) x.childNodes.forEach((c) => this.childNodes.push(c));
        else this.childNodes.push(x);
        return x;
      },
      remove() {},
      focus() {},
      addEventListener(t, h) { (this.listeners[t] = this.listeners[t] || []).push(h); },
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] ?? ""; },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    };
    if (id) elements[id] = n;
    return n;
  };

  const body = makeNode(1, "body", "BODY");
  const btnGiveUp = makeNode(1, "btn-top-give-up", "BUTTON");
  btnGiveUp.textContent = "🏳️ 結束看答案";
  btnGiveUp.setAttribute("data-tip", "結束本局作答並在地圖上揭曉所有未解鎖答案");
  body.appendChild(btnGiveUp);

  const btnSettings = makeNode(1, "btn-open-scope", "BUTTON");
  btnSettings.textContent = "模式設定";
  body.appendChild(btnSettings);

  const inpAnswer = makeNode(1, "answer-input", "INPUT");
  inpAnswer.setAttribute("placeholder", "輸入地名按 Enter 作答...");
  body.appendChild(inpAnswer);

  const langSel = makeNode(1, "ui-lang-select", "SELECT");
  langSel.value = "zh-TW";
  body.appendChild(langSel);

  const perfDefSel = makeNode(1, "perf-default-lang-select", "SELECT");
  perfDefSel.value = "zh-TW";
  body.appendChild(perfDefSel);

  const tpl = makeNode(1, "tpl-test", "TEMPLATE");
  const tplSpan = makeNode(1, "", "SPAN");
  tplSpan.textContent = "📍定位";
  tpl.content = { childNodes: [tplSpan] };
  body.appendChild(tpl);

  ["feedback-message", "prefix-select", "prefix-container", "suffix-input", "hierarchy-guide-bar", "scope-counties-grid", "mappack-levels-bar", "mappack-switcher"].forEach((id) => {
    if (!elements[id]) body.appendChild(makeNode(1, id));
  });

  const storage = new Map(Object.entries(opts.storage || {}));
  const doc = {
    readyState: "loading",
    body,
    head: makeNode(1, "head", "HEAD"),
    documentElement: makeNode(1, "html", "HTML"),
    getElementById(id) { return elements[id] || makeNode(1, id); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) { return makeNode(1, "", tag); },
    createDocumentFragment() { return { _isFragment: true, childNodes: [], appendChild(x) { this.childNodes.push(x); return x; } }; },
    addEventListener() {}
  };

  const sandbox = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    Math, Date, JSON, Set, Map, RegExp, Error, Promise, URL, URLSearchParams, Intl,
    document: doc,
    navigator: { userAgent: "NodeTest", language: opts.browserLang || "zh-TW", languages: [opts.browserLang || "zh-TW"] },
    screen: { width: 1280, height: 800, colorDepth: 24 },
    location: { origin: "http://localhost", pathname: "/index.html", search: opts.search || "", hash: "", href: "http://localhost/index.html" + (opts.search || "") },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    sessionStorage: { getItem: () => null, setItem() {} },
    requestAnimationFrame: (cb) => cb(),
    addEventListener() {},
    removeEventListener() {},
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
    elements,
    storage,
    L: {
      latLngBounds: () => ({ isValid: () => true, getSouthWest: () => ({ lat: 0, lng: 0 }), getNorthEast: () => ({ lat: 1, lng: 1 }), getCenter: () => ({ lat: 0.5, lng: 0.5 }), extend() { return this; } }),
      geoJSON: () => ({ addTo() { return this; }, setStyle() {}, on() {}, eachLayer() {}, getBounds() { return sandbox.L.latLngBounds(); } }),
      layerGroup: () => ({ addTo() { return this; }, clearLayers() {}, addLayer() {} })
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.loadMapPackScript = async (src) => vm.runInContext(readRepo(src), sandbox);

  vm.createContext(sandbox);
  [
    "data/admin-data.js",
    "data/transport-data.js",
    "data/pack-rail-data.js",
    "data/poi-data.js",
    "data/capital-data.js",
    "data/landmark-data.js",
    "data/i18n-place-names.js",
    "data/i18n-ui-dict.js",
    "js/i18n.js",
    "js/map-pack-registry.js",
    "js/state.js",
    "js/map-engine.js",
    "js/poi-engine.js",
    "js/game-logic.js",
    "js/ui-controls.js",
    "data/packs/jp-pref-pack.js",
    "data/packs/cn-prov-pack.js",
    "data/packs/roc-1949-pack.js",
    "data/packs/world-countries-pack.js",
    "data/packs/cn-sub2-pack.js",
    "data/packs/jp-sub2-pack.js"
  ].forEach((f) => vm.runInContext(readRepo(f), sandbox));
  vm.runInContext("this.state = state;", sandbox);
  return sandbox;
}

(async () => {
  // 0. Static security & cleanliness check: zero .innerHTML = in js/i18n.js and js/ui-controls.js
  check(!/\.innerHTML\s*=/.test(readRepo("js/i18n.js")), "0a.ZeroInnerHtmlInI18nJs");
  check(!/\.innerHTML\s*=/.test(readRepo("js/ui-controls.js")), "0b.ZeroInnerHtmlInUiControlsJs");

  // 1. Auto-detection & default language preferences
  const sbJaAuto = createSandbox({ browserLang: "ja-JP" });
  check(sbJaAuto.getUiLocale() === "ja", "1a.AutoDetectsJapaneseFromBrowser", sbJaAuto.getUiLocale());

  const sbHkAuto = createSandbox({ browserLang: "zh-HK" });
  check(sbHkAuto.getUiLocale() === "zh-HK", "1b.AutoDetectsHKFromBrowser", sbHkAuto.getUiLocale());

  const sbCnAuto = createSandbox({ browserLang: "zh-CN" });
  check(sbCnAuto.getUiLocale() === "zh-CN", "1c.AutoDetectsCNFromBrowser", sbCnAuto.getUiLocale());

  const sbEnUrl = createSandbox({ browserLang: "zh-TW", search: "?uiLang=en-US" });
  check(sbEnUrl.getUiLocale() === "en-US", "1d.UrlParamUiLangOverridesBrowser", sbEnUrl.getUiLocale());

  const sbDefPref = createSandbox({ browserLang: "en-US", storage: { tw_geomaster_default_ui_locale: "zh-HK" } });
  check(sbDefPref.getUiLocale() === "zh-HK", "1e.SavedDefaultLocaleAppliesOnLaunch", sbDefPref.getUiLocale());

  // 2. Live DOM switching + lossless round-trip across all 5 locales
  const sb = createSandbox({ browserLang: "zh-TW" });
  check(sb.SUPPORTED_UI_LOCALES.join(",") === "zh-TW,zh-HK,zh-CN,ja,en-US", "2a.All5LocalesRegistered");

  sb.setUiLocale("en-US");
  check(sb.document.documentElement.lang === "en-US", "2b.HtmlLangUpdatesToEnUS");
  check(sb.elements["btn-open-scope"].textContent === "Settings" || /Settings|Mode/i.test(sb.elements["btn-open-scope"].textContent), "2c.EnSettingsBtnTranslated", sb.elements["btn-open-scope"].textContent);
  check(!/[\u4e00-\u9fff]/.test(sb.elements["btn-top-give-up"].textContent), "2d.EnGiveUpBtnHasNoCJK", sb.elements["btn-top-give-up"].textContent);
  check(!/[\u4e00-\u9fff]/.test(sb.elements["btn-top-give-up"].getAttribute("data-tip")), "2e.EnTooltipHasNoCJK", sb.elements["btn-top-give-up"].getAttribute("data-tip"));
  check(!/[\u4e00-\u9fff]/.test(sb.elements["answer-input"].getAttribute("placeholder")), "2f.EnPlaceholderHasNoCJK", sb.elements["answer-input"].getAttribute("placeholder"));
  check(!/[\u4e00-\u9fff]/.test(sb.elements["tpl-test"].content.childNodes[0].textContent), "2g.EnTemplateContentTranslated", sb.elements["tpl-test"].content.childNodes[0].textContent);

  sb.setUiLocale("ja");
  check(sb.document.documentElement.lang === "ja", "2h.HtmlLangUpdatesToJa");
  check(/設定/.test(sb.elements["btn-open-scope"].textContent), "2i.JaSettingsBtnTranslated", sb.elements["btn-open-scope"].textContent);

  sb.setUiLocale("zh-CN");
  check(sb.document.documentElement.lang === "zh-Hans-CN", "2j.HtmlLangUpdatesToZhHansCN");
  check(sb.elements["btn-open-scope"].textContent.includes("设置"), "2k.CnSettingsBtnSimplified", sb.elements["btn-open-scope"].textContent);

  sb.setUiLocale("zh-HK");
  check(sb.document.documentElement.lang === "zh-Hant-HK", "2l.HtmlLangUpdatesToZhHantHK");
  check(sb.translateUiString("切換全螢幕模式").includes("熒幕"), "2m.HkUsesAuthenticHkTerm", sb.translateUiString("切換全螢幕模式"));

  sb.setUiLocale("zh-TW");
  check(sb.elements["btn-top-give-up"].textContent === "🏳️ 結束看答案", "2n.RoundTripBackToZhTWLossless", sb.elements["btn-top-give-up"].textContent);

  // 3. Official Place Names across all 5 languages (Taiwan, World, Japan, China, ROC, Capitals, Landmarks)
  const twDaan = sb.getActiveItems().find((t) => t.id === "63000_大安區");
  sb.setUiLocale("en-US");
  check(sb.getPackItemDisplayName(twDaan, sb.state) === "Da’an District" || sb.getPackItemDisplayName(twDaan, sb.state) === "Da'an District", "3a.TwDaanOfficialEn", sb.getPackItemDisplayName(twDaan, sb.state));
  check(sb.getLocalizedGroupName("臺北市") === "Taipei City", "3b.TwTaipeiOfficialEn", sb.getLocalizedGroupName("臺北市"));
  sb.setUiLocale("ja");
  check(sb.getPackItemDisplayName(twDaan, sb.state) === "大安区", "3c.TwDaanOfficialJa", sb.getPackItemDisplayName(twDaan, sb.state));
  sb.setUiLocale("zh-CN");
  check(sb.getLocalizedGroupName("臺北市") === "台北市", "3d.TwTaipeiOfficialCn", sb.getLocalizedGroupName("臺北市"));

  // World countries official names when worldNameLocale === 'all'
  await sb.switchActiveMapPack("world_countries", { skipPaintYield: true });
  const lao = sb.getActiveItems().find((c) => c.id === "LAO");
  const usa = sb.getActiveItems().find((c) => c.id === "USA");
  const ita = sb.getActiveItems().find((c) => c.id === "ITA");
  sb.state.packOptions.worldNameLocale = "all";

  sb.setUiLocale("zh-TW");
  check(sb.getPackItemDisplayName(lao, sb.state) === "寮國" && sb.getPackItemDisplayName(ita, sb.state) === "義大利", "3e.WorldOfficialZhTW");
  sb.setUiLocale("zh-HK");
  check(sb.getPackItemDisplayName(lao, sb.state) === "老撾" && sb.getPackItemDisplayName(ita, sb.state) === "意大利", "3f.WorldOfficialZhHK");
  sb.setUiLocale("zh-CN");
  check(sb.getPackItemDisplayName(lao, sb.state) === "老挝" && sb.getPackItemDisplayName(ita, sb.state) === "意大利", "3g.WorldOfficialZhCN");
  sb.setUiLocale("ja");
  check(sb.getPackItemDisplayName(lao, sb.state) === "ラオス" && sb.getPackItemDisplayName(usa, sb.state) === "アメリカ合衆国", "3h.WorldOfficialJa", `${sb.getPackItemDisplayName(lao, sb.state)} | ${sb.getPackItemDisplayName(usa, sb.state)}`);
  sb.setUiLocale("en-US");
  check(sb.getPackItemDisplayName(lao, sb.state) === "Laos" && sb.getPackItemDisplayName(usa, sb.state) === "United States", "3i.WorldOfficialEnUS");

  // 4. Multilingual Answer Matching (all 5 languages work seamlessly!)
  sb.state.unlockedTowns.clear();
  sb.setUiLocale("ja");
  check(sb.evaluateGuess("ラオス") && sb.state.unlockedTowns.has("LAO"), "4a.WorldAcceptsJapaneseLaos");
  check(sb.evaluateGuess("アメリカ合衆国") && sb.state.unlockedTowns.has("USA"), "4b.WorldAcceptsJapaneseUSA");
  sb.setUiLocale("zh-CN");
  check(sb.evaluateGuess("意大利") && sb.state.unlockedTowns.has("ITA"), "4c.WorldAcceptsSimplifiedItaly");

  await sb.switchActiveMapPack("tw_modern", { skipPaintYield: true });
  sb.state.unlockedTowns.clear();
  sb.setUiLocale("en-US");
  check(sb.evaluateGuess("Zhongzheng District") && sb.state.unlockedTowns.has("63000_中正區"), "4d.TaiwanAcceptsEnglishZhongzheng");
  check(sb.evaluateGuess("Tamsui") && sb.state.unlockedTowns.has("65000_淡水區"), "4e.TaiwanAcceptsEnglishTamsui");
  sb.setUiLocale("zh-CN");
  check(sb.evaluateGuess("万华区") && sb.state.unlockedTowns.has("63000_萬華區"), "4f.TaiwanAcceptsSimplifiedWanhua");

  // 5. Capitals & Landmarks official 5-language display & matching
  const capUSA = sb.getPoiById("cap_world_countries_USA");
  const lmSydney = sb.getPoiById("lm_world_sydney_opera_house");
  check(sb.getLocalizedPoiName(capUSA, "ja") === "ワシントンD.C.", "5a.CapitalOfficialJa", sb.getLocalizedPoiName(capUSA, "ja"));
  check(sb.getLocalizedPoiName(capUSA, "en-US") === "Washington, D.C.", "5b.CapitalOfficialEn", sb.getLocalizedPoiName(capUSA, "en-US"));
  check(sb.getLocalizedPoiName(lmSydney, "zh-HK") === "悉尼歌劇院", "5c.LandmarkOfficialHk", sb.getLocalizedPoiName(lmSydney, "zh-HK"));
  check(sb.getLocalizedPoiName(lmSydney, "ja") === "シドニー・オペラハウス", "5d.LandmarkOfficialJa", sb.getLocalizedPoiName(lmSydney, "ja"));

  if (failures.length > 0) {
    console.error(`FAILURES (${failures.length}/${totalChecks}):`);
    failures.forEach((f) => console.error(`  - ${f.name}: ${f.detail}`));
    process.exit(1);
  }
  console.log(`ALL ${totalChecks} I18N CHECKS PASSED!`);
})();
