const fs = require("fs");
const path = require("path");
const vm = require("vm");

let passed = 0;
let failed = 0;

function assert(cond, label, detail = "") {
  if (cond) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    console.error(`  ✗ ${label}${detail ? " — " + detail : ""}`);
  }
}

function makeEl(tag = "div", id = "") {
  const attrs = {};
  const classes = new Set();
  const children = [];
  const listeners = {};
  const el = {
    tagName: String(tag).toUpperCase(),
    id,
    className: "",
    textContent: "",
    value: "",
    checked: false,
    disabled: false,
    style: { setProperty: () => {}, removeProperty: () => {} },
    children,
    parentNode: null,
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
      contains: (c) => classes.has(c)
    },
    setAttribute: (k, v) => {
      attrs[k] = String(v);
    },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    appendChild: (ch) => {
      if (!ch) return ch;
      if (ch._isFrag) {
        ch.children.forEach((c) => {
          c.parentNode = el;
          children.push(c);
        });
        return ch;
      }
      ch.parentNode = el;
      children.push(ch);
      return ch;
    },
    replaceChildren: (...nodes) => {
      children.length = 0;
      nodes.forEach((n) => el.appendChild(n));
    },
    addEventListener: (ev, fn) => {
      if (!listeners[ev]) listeners[ev] = [];
      listeners[ev].push(fn);
    },
    dispatchEvent: (ev) => {
      (listeners[ev.type] || []).forEach((fn) => fn(ev));
    },
    querySelector: (sel) => {
      const cls = sel.startsWith(".") ? sel.slice(1) : null;
      const walk = (n) => {
        for (const c of n.children || []) {
          if (cls && (String(c.className || "").split(/\s+/).includes(cls) || c.classList.contains(cls))) return c;
          if (!cls && c.tagName.toLowerCase() === sel.toLowerCase()) return c;
          const r = walk(c);
          if (r) return r;
        }
        return null;
      };
      return walk(el);
    },
    querySelectorAll: () => [],
    cloneNode: () => makeEl(tag, id)
  };
  return el;
}

function buildSandbox() {
  const byId = new Map();
  const storage = new Map();
  const ensureEl = (id, tag = "div") => {
    if (!byId.has(id)) byId.set(id, makeEl(tag, id));
    return byId.get(id);
  };

  // Pre-seed templates and DOM containers
  const makeCardEl = () => {
    const root = makeEl("div");
    const title = makeEl("span"); title.className = "card-title";
    const sub = makeEl("span"); sub.className = "card-subtitle";
    const badge = makeEl("span"); badge.className = "card-badge";
    const stat = makeEl("span"); stat.className = "card-stat";
    const bar = makeEl("div"); bar.className = "card-bar";
    root.appendChild(title); root.appendChild(sub); root.appendChild(badge); root.appendChild(stat); root.appendChild(bar);
    root.cloneNode = () => makeCardEl();
    return root;
  };
  const cardTpl = makeEl("template", "tpl-sidebar-progress-card");
  cardTpl.content = {
    firstElementChild: makeCardEl(),
    cloneNode: () => {
      const root = makeCardEl();
      return { _isFrag: true, children: [root], firstElementChild: root, querySelector: (s) => root.querySelector(s) };
    }
  };
  byId.set("tpl-sidebar-progress-card", cardTpl);

  const lockTpl = makeEl("template", "tpl-spoiler-locked-card");
  lockTpl.content = {
    cloneNode: () => {
      const root = makeEl("div");
      const t = makeEl("div"); t.className = "locked-title";
      const d = makeEl("div"); d.className = "locked-desc";
      root.appendChild(t); root.appendChild(d);
      return { _isFrag: true, children: [root], firstElementChild: root, querySelector: (s) => root.querySelector(s) };
    }
  };
  byId.set("tpl-spoiler-locked-card", lockTpl);

  const makeScopeCardEl = () => {
    const btn = makeEl("button");
    const name = makeEl("span"); name.className = "county-name";
    const meta = makeEl("span"); meta.className = "county-meta";
    const chk = makeEl("span"); chk.className = "county-check";
    btn.appendChild(name); btn.appendChild(meta); btn.appendChild(chk);
    btn.cloneNode = () => makeScopeCardEl();
    return btn;
  };
  const scopeTpl = makeEl("template", "tpl-scope-county-btn");
  scopeTpl.content = { firstElementChild: makeScopeCardEl() };
  byId.set("tpl-scope-county-btn", scopeTpl);

  [
    "county-progress-list",
    "sidebar-spoiler-badge",
    "sidebar-detail-title",
    "scope-modal-grid",
    "scope-modal-counter",
    "scope-modal-grid-hint",
    "chk-pack-roc-disputed",
    "chk-pindrop-dblclick-submit",
    "chk-perf-pindrop-dblclick",
    "pindrop-coord-status",
    "btn-pindrop-confirm",
    "btn-pindrop-next",
    "btn-pindrop-finish-endless",
    "stat-county-count",
    "stat-county-pct",
    "stat-county-bar",
    "stat-town-label",
    "stat-town-count",
    "stat-town-pct",
    "stat-town-bar",
    "top-score-display",
    "top-percent-display",
    "local-p2p-score"
  ].forEach((id) => ensureEl(id));

  let doubleClickZoomEnabled = true;
  const disputedLayers = [];
  const makeLayerGroup = (bucket) => ({
    _layers: bucket || [],
    addTo: () => {},
    clearLayers: () => { if (bucket) bucket.length = 0; },
    addLayer: (l) => { if (bucket) bucket.push(l); },
    eachLayer: (fn) => (bucket || []).forEach(fn)
  });

  const L = {
    layerGroup: () => makeLayerGroup([]),
    map: () => map,
    tileLayer: () => ({ addTo: () => {}, on: () => {} }),
    canvas: () => ({}),
    latLngBounds: (a, b) => ({
      isValid: () => true,
      extend: function () { return this; },
      pad: function () { return this; },
      getSouthWest: () => ({ lat: 22, lng: 120 }),
      getNorthEast: () => ({ lat: 25, lng: 122 }),
      getCenter: () => ({ lat: 23.7, lng: 121 })
    }),
    geoJSON: (geo, opts) => {
      const layer = {
        _geo: geo,
        _opts: opts,
        addTo: (grp) => {
          if (grp && typeof grp.addLayer === "function") grp.addLayer(layer);
          return layer;
        },
        eachLayer: () => {},
        getBounds: () => L.latLngBounds([22, 120], [25, 122]),
        setStyle: () => {}
      };
      return layer;
    },
    circleMarker: () => ({ addTo: () => {}, on: () => {}, setStyle: () => {}, setRadius: () => {} }),
    marker: () => ({ addTo: () => {}, setLatLng: () => {} }),
    polyline: () => ({ addTo: () => {} }),
    divIcon: (o) => o
  };

  const map = {
    _zoom: 8,
    getZoom: () => 8,
    hasLayer: () => false,
    addLayer: () => {},
    removeLayer: () => {},
    fitBounds: () => {},
    setView: () => {},
    flyToBounds: () => {},
    on: () => {},
    doubleClickZoom: {
      enable: () => { doubleClickZoomEnabled = true; },
      disable: () => { doubleClickZoomEnabled = false; },
      enabled: () => doubleClickZoomEnabled
    },
    getPane: () => ({ style: { setProperty: () => {} } }),
    createPane: () => ({ style: { setProperty: () => {} } }),
    getContainer: () => makeEl("div"),
    invalidateSize: () => {}
  };

  const sandbox = {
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
    JSON,
    Promise,
    RegExp,
    Error,
    URL,
    URLSearchParams,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: (fn) => fn(),
    L,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    sessionStorage: {
      getItem: () => null,
      setItem: () => {}
    },
    document: {
      body: makeEl("body"),
      documentElement: makeEl("html"),
      getElementById: (id) => ensureEl(id),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (t) => makeEl(t),
      createDocumentFragment: () => ({ _isFrag: true, children: [], appendChild(c) { this.children.push(c); return c; } }),
      addEventListener: () => {}
    },
    window: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    innerWidth: 1440,
    innerHeight: 900,
    navigator: { userAgent: "node-test" },
    screen: { width: 1920, height: 1080, colorDepth: 24 },
    location: { search: "", href: "http://localhost/" },
    history: { replaceState: () => {} },
    MutationObserver: class { observe() {} },
    fetch: () => Promise.resolve({ ok: false }),
    updateRoadAndRailwayTileOverlays: () => {},
    renderSmartLabelsAndLeaderLines: () => {},
    initPoiMapEngine: () => {},
    refreshPoiMapLayer: () => {},
    initP2PEngine: () => {},
    initPrecisionRailAndStationEngine: () => {},
    updateTransportZoomClass: () => {}
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);

  const rootDir = path.resolve(__dirname, "..");
  const scripts = [
    "data/admin-data.js",
    "data/transport-data.js",
    "data/poi-data.js",
    "data/capital-data.js",
    "data/landmark-data.js",
    "data/pack-rail-data.js",
    "js/map-pack-registry.js",
    "js/state.js",
    "js/map-engine.js",
    "js/game-logic.js",
    "js/dashboard-ui.js",
    "js/pindrop-engine.js",
    "js/ui-controls.js"
  ];

  for (const rel of scripts) {
    const code = fs.readFileSync(path.join(rootDir, rel), "utf8");
    vm.runInContext(code, sandbox, { filename: rel });
  }

  // Expose lexical bindings & wire map/disputed layer group
  vm.runInContext(
    `
    map = __injectedMap;
    canvasRenderer = {};
    geoLayerGroup = L.layerGroup();
    countyBorderLayerGroup = L.layerGroup();
    microstateLayerGroup = L.layerGroup();
    disputedBorderLayerGroup = __injectedDisputedGroup;
    window.__getState = () => state;
    window.TAIWAN_ADMIN_DATA = TAIWAN_ADMIN_DATA;
    window.__setMapPackCache = (k, v) => setCachedPackTopoData(k, v);
    window.__getMapPackCache = (k) => getCachedPackTopoData(k);
    `,
    Object.assign(sandbox, {
      __injectedMap: map,
      __injectedDisputedGroup: makeLayerGroup(disputedLayers)
    })
  );

  return {
    sb: sandbox,
    state: sandbox.__getState(),
    byId,
    disputedLayers,
    getDoubleClickZoomEnabled: () => doubleClickZoomEnabled
  };
}

function collectText(el) {
  if (!el) return "";
  const own = el.textContent ? String(el.textContent) : "";
  const ch = Array.isArray(el.children) ? el.children.map(collectText).join(" ") : "";
  return (own + " " + ch).trim();
}

async function main() {
  console.log("=== Running 5 UX & Taiwan 22-County Fixes Verification Suite ===");
  const env = buildSandbox();
  const { sb, state, byId, disputedLayers, getDoubleClickZoomEnabled } = env;

  // 1. Taiwan 22-county dissolved geometry & cache safety
  const mockTownFeats = sb.TAIWAN_ADMIN_DATA.flatMap((c, ci) =>
    c.towns.map((tn, ti) => ({
      type: "Feature",
      properties: { COUNTYNAME: c.name, TOWNNAME: tn, COUNTYCODE: c.code },
      geometry: {
        type: "Polygon",
        coordinates: [[[120 + ci * 0.05, 22 + ti * 0.01], [120.02 + ci * 0.05, 22 + ti * 0.01], [120.02 + ci * 0.05, 22.02 + ti * 0.01], [120 + ci * 0.05, 22 + ti * 0.01]]]
      }
    }))
  );
  const mockCountyFeats = sb.TAIWAN_ADMIN_DATA.map((c, ci) => ({
    type: "Feature",
    properties: { COUNTYNAME: c.name.replace(/臺/g, "台"), COUNTYCODE: c.code },
    geometry: {
      type: "Polygon",
      coordinates: [[[120 + ci * 0.1, 22], [120.08 + ci * 0.1, 22], [120.08 + ci * 0.1, 22.08], [120 + ci * 0.1, 22]]]
    }
  }));
  sb.__setMapPackCache("tw_modern", {
    townsGeo: { type: "FeatureCollection", features: mockTownFeats },
    countiesGeo: { type: "FeatureCollection", features: mockCountyFeats }
  });

  state.packLevels.tw_modern = ["county"];
  const countyPack = sb.getMapPackById("tw_modern");
  assert(countyPack._isLeveledWrapper === true, "1.TwCountyPackIsLeveledWrapper");
  assert(countyPack.getItems().length === 22, "1.TwCountyPackHas22Items", `got ${countyPack.getItems().length}`);
  assert(countyPack.unitLabels.item === "縣市", "1.TwCountyUnitLabelIsCounty", countyPack.unitLabels.item);

  const topo1 = await countyPack.loadTopoData();
  assert(topo1.townsGeo.features.length === 22, "1.TwCountyTopoHasAll22Features", `got ${topo1.townsGeo.features.length}`);
  const allSingleDissolvedPolys = topo1.townsGeo.features.every((f) => f.geometry && f.geometry.type === "Polygon");
  assert(allSingleDissolvedPolys, "1.TwCountyUsesCleanDissolvedCountiesGeoNotTownMultiPolygons");

  // Rebuild map layers & ensure base cache is NOT corrupted!
  sb.rebuildMapLayers(topo1);
  const baseCacheAfterRebuild = sb.__getMapPackCache("tw_modern");
  assert(
    baseCacheAfterRebuild && baseCacheAfterRebuild.townsGeo.features.length === 368,
    "1.RebuildMapLayersDoesNotCorruptTwModernBaseCache",
    `got ${baseCacheAfterRebuild && baseCacheAfterRebuild.townsGeo.features.length}`
  );

  // Switch back to town and again to county — all 22 counties still present!
  state.packLevels.tw_modern = ["town"];
  const townPack = sb.getMapPackById("tw_modern");
  assert(townPack.getItems().length === 368, "1.SwitchBackToTownHas368Items");
  state.packLevels.tw_modern = ["county"];
  const topo2 = await sb.getMapPackById("tw_modern").loadTopoData();
  assert(topo2.townsGeo.features.length === 22, "1.RepeatedSwitchToCountyStillHasAll22Features");

  // 2. Taiwan 22-county anti-spoiler & no bogus "12" count for Taipei
  const countyItems = sb.getActiveItems();
  state.selectedTownIds = new Set(countyItems.map((it) => it.id));
  state.selectedCounties = new Set(countyItems.map((it) => it.countyName));
  state.unlockedTowns.clear();
  state.unlockedCounties.clear();
  state.playMode = "free";
  state.difficulty = "casual";

  assert(sb.isCountyRevealed("臺北市") === false, "2.TaipeiHiddenBeforeUnlockIn22CountyMode");
  sb.renderCountyProgressSidebar();
  const sidebarEl = byId.get("county-progress-list");
  const sidebarTextBefore = collectText(sidebarEl);
  assert(!sidebarTextBefore.includes("臺北市"), "2.SidebarDoesNotSpoilTaipeiBeforeUnlock");
  assert(!sidebarTextBefore.includes("0 / 12"), "2.SidebarNeverShows0Of12In22CountyMode");
  assert(sidebarTextBefore.includes("22 個未解鎖"), "2.SidebarShows22LockedCountiesCard");

  // Unlock Taipei county
  const taipeiItem = countyItems.find((it) => it.countyName === "臺北市");
  state.unlockedTowns.add(taipeiItem.id);
  assert(sb.isCountyRevealed("臺北市") === true, "2.TaipeiRevealedAfterUnlock");
  sb.renderCountyProgressSidebar();
  const sidebarTextAfter = collectText(sidebarEl);
  assert(sidebarTextAfter.includes("臺北市"), "2.SidebarShowsTaipeiAfterUnlock");
  assert(sidebarTextAfter.includes("✓ 已解鎖 · 100%"), "2.SidebarShowsUnlocked100PctNot1Of12");
  assert(!sidebarTextAfter.includes("/ 12"), "2.SidebarStillNeverShowsOutOf12");

  // Scope modal grid renders all 22 counties without "12 區"
  sb.renderScopeModalGrid();
  const scopeGrid = byId.get("scope-counties-grid");
  assert(scopeGrid.children.length === 22, "2.ScopeGridRendersAll22Counties", `got ${scopeGrid.children.length}`);
  const scopeText = collectText(scopeGrid);
  assert(scopeText.includes("臺北市") && !scopeText.includes("12 區"), "2.ScopeGridDoesNotShow12ForTaipei", scopeText.slice(0, 120));

  // 3. Personal double-click submit setting in Pin-Drop mode
  assert(state.pinDropDoubleClickSubmit === false, "3.PinDropDoubleClickSubmitDefaultFalse");
  state.playMode = "pin_drop";
  state.pinDrop.active = true;
  state.pinDrop.phase = "placing";
  state.pinDrop.currentTarget = { kind: "town", id: taipeiItem.id, label: "臺北市", lat: 25.05, lng: 121.55, scaleKm: 25 };
  sb.ensurePinDropEnvironment();
  assert(getDoubleClickZoomEnabled() === true, "3.PinDropKeepsDoubleClickZoomEnabledWhenPrefOff");
  const dblResOff = sb.handlePinDropMapDoubleClick({ lat: 25.05, lng: 121.55 });
  assert(dblResOff === false && state.pinDrop.phase === "placing", "3.DoubleClickDoesNotSubmitWhenPrefOff");

  // Enable personal setting -> disables doubleClickZoom & submits on double click
  state.pinDropDoubleClickSubmit = true;
  sb.saveDeviceDisplayPrefs();
  sb.syncPinDropDoubleClickZoom();
  assert(getDoubleClickZoomEnabled() === false, "3.PinDropDisablesDoubleClickZoomWhenPrefOn");
  const dblResOn = sb.handlePinDropMapDoubleClick({ lat: 25.05, lng: 121.55 });
  assert(dblResOn === true && state.pinDrop.phase === "revealed", "3.DoubleClickSubmitsWhenPrefOn");

  // Reload from localStorage preserves personal preference
  state.pinDropDoubleClickSubmit = false;
  sb.loadDeviceDisplayPrefs();
  assert(state.pinDropDoubleClickSubmit === true, "3.PersonalDoubleClickPrefPersistsInLocalStorage");

  // 4. ROC 1945 disputed borders hidden by default in satellite_quiz and pin_drop
  const fakeRocPack = {
    id: "roc_1949",
    disputedBordersGeo: {
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: { id: "pamir" }, geometry: { type: "LineString", coordinates: [[73, 38], [74, 39]] } }]
    }
  };
  state.packOptions.showDisputedBorders = true;
  state.packOptions.showDisputedBordersInNoBorderMode = false;
  state.isGameOver = false;
  state.pinDrop.phase = "placing";

  state.playMode = "free";
  state.showDistrictBorders = true;
  sb.renderDisputedBordersLayer(fakeRocPack);
  assert(disputedLayers.length === 1, "4.DisputedBordersShownInFreeMode");

  state.playMode = "satellite_quiz";
  state.showDistrictBorders = false;
  sb.renderDisputedBordersLayer(fakeRocPack);
  assert(disputedLayers.length === 0, "4.DisputedBordersHiddenByDefaultInSatelliteMode");

  state.playMode = "pin_drop";
  state.showDistrictBorders = false;
  sb.renderDisputedBordersLayer(fakeRocPack);
  assert(disputedLayers.length === 0, "4.DisputedBordersHiddenByDefaultInPinDropMode");

  state.packOptions.showDisputedBordersInNoBorderMode = true;
  sb.renderDisputedBordersLayer(fakeRocPack);
  assert(disputedLayers.length === 1, "4.DisputedBordersCanBeExplicitlyEnabledInNoBorderMode");

  state.packOptions.showDisputedBordersInNoBorderMode = false;
  state.isGameOver = true;
  sb.renderDisputedBordersLayer(fakeRocPack);
  assert(disputedLayers.length === 1, "4.DisputedBordersShowOnGameOverReveal");

  // 5. Reduced button colors in index.html & zero innerHTML invariant
  const rootDir = path.resolve(__dirname, "..");
  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  assert(html.includes('id="chk-pindrop-dblclick-submit"'), "5.PinDropDoubleClickCheckboxPresentInModePanel");
  assert(html.includes('id="chk-perf-pindrop-dblclick"'), "5.PinDropDoubleClickCheckboxPresentInPerfModal");
  assert(
    /id="btn-top-give-up"[^>]*bg-rose-500/.test(html) &&
      /id="btn-top-create-room"[^>]*bg-indigo-500/.test(html) &&
      /type="submit"[^>]*from-sky-500/.test(html),
    "5.ImportantButtonsKeepAccentColors"
  );
  assert(
    /id="btn-open-scope"[^>]*bg-slate-800/.test(html) &&
      /id="btn-top-study"[^>]*bg-slate-800/.test(html) &&
      /id="btn-open-perf"[^>]*bg-slate-800/.test(html),
    "5.SecondaryButtonsUseNeutralSlate"
  );

  for (const rel of ["js/state.js", "js/map-pack-registry.js", "js/map-engine.js", "js/game-logic.js", "js/dashboard-ui.js", "js/pindrop-engine.js", "js/ui-controls.js", "js/transport-engine.js"]) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert(!/\.innerHTML\s*=/.test(src), `5.ZeroInnerHTML.${path.basename(rel)}`);
  }

  console.log(`\nResult: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
