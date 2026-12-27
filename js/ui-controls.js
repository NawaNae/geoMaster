// ============================================================================
// 12. UI CONTROLS, SIMPLE/ADVANCED SETTINGS TABS, ROOM MODAL & IME LISTENERS
// ============================================================================
function _getActivePack() {
  return typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
}

function _getRegisteredPacks() {
  return typeof getRegisteredMapPacks === "function" ? getRegisteredMapPacks() : [];
}

function _getActivePackGroups() {
  return typeof getActiveGroups === "function"
    ? getActiveGroups()
    : (typeof TAIWAN_ADMIN_DATA !== "undefined" ? TAIWAN_ADMIN_DATA : []);
}

function _getActivePackItems() {
  return typeof getActiveItems === "function"
    ? getActiveItems()
    : (typeof ALL_TOWNS !== "undefined" ? ALL_TOWNS : []);
}

function _getActivePackGroupByName(name) {
  if (typeof getActiveGroupByName === "function") return getActiveGroupByName(name);
  return typeof COUNTY_BY_NAME !== "undefined" ? COUNTY_BY_NAME[name] || null : null;
}

function _getActivePackFeatures() {
  if (typeof getActivePackFeatures === "function") return getActivePackFeatures();
  return {
    supportsTransportQuiz: true,
    supportsPoiQuiz: true,
    supportsMasterHierarchy: true,
    supportsSuffixDifficulty: true,
    quickSuffixes: ["區", "鄉", "鎮", "市"],
    supportedDifficulties: ["casual", "county_only", "hard_suffix", "hard_full", "master_hierarchy"]
  };
}

function _getActivePackUnitLabels() {
  if (typeof getActivePackUnitLabels === "function") return getActivePackUnitLabels();
  return {
    group: "縣市",
    item: "鄉鎮市區",
    itemShort: "區",
    fullScopeLabel: "全台 368 區"
  };
}

function _uiIsTaiwanModernPack() {
  const pack = _getActivePack();
  return !pack || pack.id === "tw_modern";
}

function _resetToFullPackView() {
  if (typeof resetToFullPackView === "function") {
    resetToFullPackView();
  } else if (typeof resetToFullTaiwanView === "function") {
    resetToFullTaiwanView();
  }
}

function _unlockMapViewportToPack(opts) {
  if (typeof unlockMapViewportToPack === "function") {
    unlockMapViewportToPack(opts);
  } else if (typeof unlockMapViewportToTaiwan === "function") {
    unlockMapViewportToTaiwan(opts);
  }
}

let _mapOverlayShownByPackSwitch = false;

function setMapPackLoadingUI(packId, pack = null) {
  const statusEl = document.getElementById("mappack-loading-status");
  const statusTextEl = document.getElementById("mappack-loading-text");
  const panelEl = document.getElementById("unified-settings-panel");
  const overlayEl = document.getElementById("map-loading-overlay");
  const overlayTextEl = document.getElementById("map-loading-text");
  const isLoading = Boolean(packId);

  if (isLoading) {
    const resolvedPack = pack || (typeof getMapPackById === "function" ? getMapPackById(packId) : null);
    const label = (resolvedPack && (resolvedPack.shortLabel || resolvedPack.displayName)) || packId;
    if (statusTextEl) statusTextEl.textContent = `載入「${label}」中…`;
    if (statusEl) statusEl.classList.remove("hidden");
    if (panelEl) {
      panelEl.classList.add("is-switching-pack");
      panelEl.setAttribute("aria-busy", "true");
    }
    if (overlayTextEl) overlayTextEl.textContent = `正在切換至「${label}」地圖…`;
    if (overlayEl) {
      overlayEl.classList.remove("hidden");
      _mapOverlayShownByPackSwitch = true;
    }
  } else {
    if (statusEl) statusEl.classList.add("hidden");
    if (panelEl) {
      panelEl.classList.remove("is-switching-pack");
      if (typeof panelEl.removeAttribute === "function") panelEl.removeAttribute("aria-busy"); else if (typeof panelEl.setAttribute === "function") panelEl.setAttribute("aria-busy", "false");
    }
    if (_mapOverlayShownByPackSwitch && overlayEl) {
      overlayEl.classList.add("hidden");
      _mapOverlayShownByPackSwitch = false;
    }
  }
}

function handleMapPackSelection(packId) {
  if (!packId) return;
  if (typeof canLocalModifyGameConfig === "function" && !canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可切換地圖包！", "warn");
    if (typeof playTone === "function") playTone("error");
    renderMapPackSwitcherUI();
    return;
  }
  const normalizedId =
    typeof isCompositeMapPackId === "function" && isCompositeMapPackId(packId) && typeof formatCompositeMapPackId === "function"
      ? formatCompositeMapPackId(packId)
      : packId;
  const loadingId = typeof getLoadingMapPackId === "function" ? getLoadingMapPackId() : null;
  if (loadingId && normalizedId === loadingId) return;
  const activeId = state.activeMapPackId || ((_getActivePack() || {}).id) || "tw_modern";
  if (!loadingId && normalizedId === activeId) return;
  if (state.isHost && state.roomCode && typeof requestOrApplyConfigChange === "function") {
    requestOrApplyConfigChange({ mapPackId: normalizedId }, "地圖包");
    return;
  }
  if (typeof switchActiveMapPack === "function") {
    Promise.resolve(switchActiveMapPack(normalizedId)).catch(() => {
      setFeedback("❌ 切換地圖包失敗，請稍後再試", "error");
      renderMapPackSwitcherUI();
    });
  }
}

function handleMapPackToggle(packId) {
  if (!packId) return;
  const curIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || "tw_modern"];
  const nextIds =
    typeof resolveToggleMapPackIds === "function"
      ? resolveToggleMapPackIds(curIds, packId)
      : [packId];
  const nextId =
    typeof formatCompositeMapPackId === "function"
      ? formatCompositeMapPackId(nextIds)
      : nextIds[0];
  handleMapPackSelection(nextId);
}

function _getActivePackEligibleItems() {
  if (typeof getPackEligibleItems === "function") {
    return getPackEligibleItems(_getActivePack(), state);
  }
  return _getActivePackItems();
}

let _scopeDrawerExpanded = false;
let _roomRestrictionsExpanded = false;

function setScopeDrawerExpanded(expanded) {
  _scopeDrawerExpanded = Boolean(expanded);
  const body = document.getElementById("simple-region-drawer-body");
  const btn = document.getElementById("btn-toggle-scope-drawer");
  const chev = document.getElementById("scope-drawer-chevron");
  if (body) body.classList.toggle("hidden", !_scopeDrawerExpanded);
  if (btn) btn.setAttribute("aria-expanded", _scopeDrawerExpanded ? "true" : "false");
  if (chev) chev.textContent = _scopeDrawerExpanded ? "收合 ▴" : "調整 ▾";
}

function updateSettingsHelpPopoverContent() {
  const noteEl = document.getElementById("settings-help-pack-note");
  if (!noteEl) return;
  const pack = _getActivePack();
  if (pack && pack.dataNote) {
    noteEl.textContent = `資料範圍：${pack.dataNote}`;
    noteEl.classList.remove("hidden");
  } else {
    noteEl.textContent = "";
    noteEl.classList.add("hidden");
  }
}

function syncPackOptionsUI() {
  const pack = _getActivePack();
  const packId = (pack && pack.id) || state.activeMapPackId || "tw_modern";
  const bar = document.getElementById("pack-options-bar");
  const worldWrap = document.getElementById("pack-opt-world-micro-wrap");
  const worldLocaleWrap = document.getElementById("pack-opt-world-locale-wrap");
  const worldFullNameWrap = document.getElementById("pack-opt-world-fullname-wrap");
  const cnWrap = document.getElementById("pack-opt-cn-singlechar-wrap");
  const rocMngWrap = document.getElementById("pack-opt-roc-mongolia-wrap");
  const rocMuniWrap = document.getElementById("pack-opt-roc-municipalities-wrap");
  const rocDispWrap = document.getElementById("pack-opt-roc-disputed-wrap");
  const histLayerBtn = document.getElementById("btn-layer-historical");
  const hasPack = (id) => (typeof hasActiveMapPack === "function" ? hasActiveMapPack(id) : packId === id);
  const isWorld = hasPack("world_countries");
  const isCn = hasPack("cn_prov");
  const isRoc = hasPack("roc_1949");

  if (bar) bar.classList.toggle("hidden", !isWorld && !isCn && !isRoc);
  if (worldWrap) worldWrap.classList.toggle("hidden", !isWorld);
  if (worldLocaleWrap) worldLocaleWrap.classList.toggle("hidden", !isWorld);
  if (worldFullNameWrap) worldFullNameWrap.classList.toggle("hidden", !isWorld);
  if (cnWrap) cnWrap.classList.toggle("hidden", !isCn);
  if (rocMngWrap) rocMngWrap.classList.toggle("hidden", !isRoc);
  if (rocMuniWrap) rocMuniWrap.classList.toggle("hidden", !isRoc);
  if (rocDispWrap) rocDispWrap.classList.toggle("hidden", !isRoc);
  if (typeof syncHistoricalBasemapControlUI === "function") {
    syncHistoricalBasemapControlUI();
  } else if (histLayerBtn) {
    const hasHist = Boolean(
      pack &&
        pack.features &&
        pack.features.supportsHistoricalBasemap &&
        (state.isGameOver || state.playMode === "study")
    );
    histLayerBtn.classList.toggle("hidden", !hasHist);
  }

  const chkWorld = document.getElementById("chk-pack-world-microstates");
  const lblWorld = document.getElementById("lbl-pack-world-microstates");
  const includeMicro = !state.packOptions || state.packOptions.worldIncludeMicrostates !== false;
  if (chkWorld) chkWorld.checked = includeMicro;
  if (lblWorld && isWorld) {
    const eligCount = _getActivePackEligibleItems().length;
    lblWorld.textContent = includeMicro
      ? `🏝️ 含微型國（完整 ${eligCount || 196} 國）`
      : `🏝️ 含微型國（標準版 ${eligCount || 169} 國）`;
  }

  const activeWorldLocale = (state.packOptions && state.packOptions.worldNameLocale) || "all";
  document.querySelectorAll(".world-locale-btn").forEach((btn) => {
    const locVal = btn.getAttribute("data-world-locale") || "all";
    const isAct = locVal === activeWorldLocale;
    btn.className = isAct
      ? "world-locale-btn px-2 py-0.5 rounded-lg text-[11px] font-bold bg-sky-500/20 text-white border border-sky-400/80 transition"
      : "world-locale-btn px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-800/80 text-slate-300 border border-slate-700 hover:bg-slate-700/80 transition";
    btn.setAttribute("aria-pressed", isAct ? "true" : "false");
  });
  const chkWorldFullName = document.getElementById("chk-pack-world-fullname");
  if (chkWorldFullName) {
    chkWorldFullName.checked = Boolean(state.packOptions && state.packOptions.worldStrictFullName);
  }

  const chkCn = document.getElementById("chk-pack-cn-singlechar");
  if (chkCn) chkCn.checked = Boolean(state.packOptions && state.packOptions.cnAllowSingleCharAlias);

  const chkRocMng = document.getElementById("chk-pack-roc-mongolia");
  const lblRocMng = document.getElementById("lbl-pack-roc-mongolia");
  const chkRocMuni = document.getElementById("chk-pack-roc-municipalities");
  const lblRocMuni = document.getElementById("lbl-pack-roc-municipalities");
  const chkRocDisp = document.getElementById("chk-pack-roc-disputed");
  const includeMongolia = !state.packOptions || state.packOptions.rocTerritoryVariant !== "no_mongolia";
  const includeMuni = !state.packOptions || state.packOptions.includeMunicipalities !== false;
  const isNoBorderQuizMode = state.playMode === "satellite_quiz" || state.playMode === "pin_drop";
  const rawShowDisp = !state.packOptions || state.packOptions.showDisputedBorders !== false;
  const showDisp =
    isNoBorderQuizMode && !state.showDistrictBorders
      ? Boolean(rawShowDisp && state.packOptions && state.packOptions.showDisputedBordersInNoBorderMode === true)
      : rawShowDisp;
  if (chkRocMng) chkRocMng.checked = includeMongolia;
  if (chkRocMuni) chkRocMuni.checked = includeMuni;
  if (chkRocDisp) chkRocDisp.checked = showDisp;
  if (isRoc) {
    const eligCount = _getActivePackEligibleItems().length;
    if (lblRocMng) {
      lblRocMng.textContent = includeMongolia
        ? `🇹🇼 含蒙古地方（目前 ${eligCount || 50} 區）`
        : `🇹🇼 不含蒙古地方（目前 ${eligCount || 49} 區）`;
    }
    if (lblRocMuni) {
      lblRocMuni.textContent = includeMuni ? "🏙️ 含 12 院轄市" : "🏙️ 僅 38 省／地方／特區";
    }
  }
}

function syncScopeDrawerSummaryUI() {
  const textEl = document.getElementById("scope-drawer-summary-text");
  if (!textEl) return;
  const pack = _getActivePack();
  const unitLabels = _getActivePackUnitLabels();
  const eligibleItems = _getActivePackEligibleItems();
  const scopeTowns = typeof getScopeTowns === "function" ? getScopeTowns() : [];
  const count = scopeTowns.length;

  let summary = "";
  if (count === 0) {
    summary = "未選取任何區域";
  } else if (count === eligibleItems.length && eligibleItems.length > 0) {
    if (pack && pack.id === "world_countries" && state.packOptions && state.packOptions.worldIncludeMicrostates === false) {
      summary = `標準版 ${count} ${unitLabels.itemShort}`;
    } else if (pack && pack.id === "roc_1949") {
      const noMng = state.packOptions && state.packOptions.rocTerritoryVariant === "no_mongolia";
      const noMuni = state.packOptions && state.packOptions.includeMunicipalities === false;
      if (!noMng && !noMuni) {
        summary = `中華民國1945 全境 ${count} ${unitLabels.itemShort}`;
      } else {
        const tag = `${noMng ? "不含蒙古" : "含蒙古"}${noMuni ? " · 不含院轄市" : ""}`;
        summary = `${tag}（${count} ${unitLabels.itemShort}）`;
      }
    } else {
      summary = unitLabels.fullScopeLabel || `全部 ${count} ${unitLabels.itemShort}`;
    }
  } else if (typeof getConciseRegionSummaryText === "function") {
    const regDesc = getConciseRegionSummaryText();
    summary = regDesc ? `${regDesc}（${count} ${unitLabels.itemShort}）` : `${count} ${unitLabels.itemShort}`;
  } else {
    summary = `${count} ${unitLabels.itemShort}`;
  }
  textEl.textContent = `📍 範圍：${summary}`;
}

function applyPackOptionToggle(optionKey, value) {
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整地圖包選項！", "warn");
    if (typeof playTone === "function") playTone("error");
    syncPackOptionsUI();
    return;
  }
  const nextVal = optionKey === "rocTerritoryVariant"
    ? (value === "no_mongolia" || value === false ? "no_mongolia" : "begonia_full")
    : optionKey === "worldNameLocale"
    ? (typeof value === "string" && value.trim() ? value.trim().toLowerCase() : "all")
    : Boolean(value);
  const cur = state.packOptions || {};
  const isNoBorderMode = state.playMode === "satellite_quiz" || state.playMode === "pin_drop";
  const nextOpts = {
    worldIncludeMicrostates: cur.worldIncludeMicrostates !== false,
    worldNameLocale: cur.worldNameLocale || "all",
    worldStrictFullName: Boolean(cur.worldStrictFullName),
    cnAllowSingleCharAlias: Boolean(cur.cnAllowSingleCharAlias),
    rocTerritoryVariant: cur.rocTerritoryVariant === "no_mongolia" ? "no_mongolia" : "begonia_full",
    includeMunicipalities: cur.includeMunicipalities !== false,
    showDisputedBorders: cur.showDisputedBorders !== false,
    showDisputedBordersInNoBorderMode: Boolean(cur.showDisputedBordersInNoBorderMode),
    [optionKey]: nextVal
  };
  if (optionKey === "showDisputedBorders" && isNoBorderMode) {
    nextOpts.showDisputedBordersInNoBorderMode = Boolean(nextVal);
  }
  const labelMap = {
    worldIncludeMicrostates: "世界微型國開關",
    worldNameLocale: "世界譯名標準",
    worldStrictFullName: "世界國名限制全名",
    cnAllowSingleCharAlias: "中國一字簡稱",
    rocTerritoryVariant: "中華民國1945 疆域版本",
    includeMunicipalities: "12 院轄市開關",
    showDisputedBorders: "爭議邊界線顯示"
  };
  const label = labelMap[optionKey] || "地圖包選項";

  if (state.isHost && state.roomCode && typeof requestOrApplyConfigChange === "function") {
    requestOrApplyConfigChange({ packOptions: nextOpts }, label);
    return;
  }

  const prevWorldMicro = cur.worldIncludeMicrostates !== false;
  const prevRocMng = cur.rocTerritoryVariant !== "no_mongolia";
  const prevRocMuni = cur.includeMunicipalities !== false;
  state.packOptions = nextOpts;

  if (typeof syncScopeWithPackOptions === "function") {
    if (optionKey === "worldIncludeMicrostates") {
      syncScopeWithPackOptions(!prevWorldMicro && nextVal);
    } else if (optionKey === "rocTerritoryVariant") {
      syncScopeWithPackOptions(!prevRocMng && nextVal === "begonia_full");
    } else if (optionKey === "includeMunicipalities") {
      syncScopeWithPackOptions(!prevRocMuni && nextVal);
    }
  }
  if (typeof rebuildActivePackLookupSets === "function") {
    rebuildActivePackLookupSets();
  }
  if (typeof renderDisputedBordersLayer === "function") {
    renderDisputedBordersLayer();
  }
  if (typeof refreshAllPolygonStyles === "function") {
    refreshAllPolygonStyles();
  }
  if (typeof renderSmartLabelsAndLeaderLines === "function") {
    renderSmartLabelsAndLeaderLines();
  }
  renderScopeModalGrid();
  if (typeof updateScoreAndProgressUI === "function") {
    updateScoreAndProgressUI();
  }
  if (typeof renderRoomConciseSettingsSummary === "function") {
    renderRoomConciseSettingsSummary();
  }
}

function syncRoomRestrictionsDrawerUI(explicitExpanded = null) {
  const hasNonDefault = Boolean(
    (state.p2pLayerRule && state.p2pLayerRule !== "free") ||
      (state.p2pRailRule && state.p2pRailRule !== "free") ||
      (state.p2pBorderRule && state.p2pBorderRule !== "free") ||
      state.allowTargetHints
  );
  if (typeof explicitExpanded === "boolean") {
    _roomRestrictionsExpanded = explicitExpanded;
  } else if (hasNonDefault) {
    _roomRestrictionsExpanded = true;
  }

  const body = document.getElementById("host-room-restrictions-body");
  const btn = document.getElementById("btn-toggle-room-restrictions");
  const chev = document.getElementById("room-restrictions-chevron");
  const badge = document.getElementById("room-restrictions-active-badge");
  if (body) body.classList.toggle("hidden", !_roomRestrictionsExpanded);
  if (btn) btn.setAttribute("aria-expanded", _roomRestrictionsExpanded ? "true" : "false");
  if (chev) chev.textContent = _roomRestrictionsExpanded ? "收合 ▴" : "展開 ▾";
  if (badge) badge.classList.toggle("hidden", !hasNonDefault);
}

function renderMapPackSwitcherUI() {
  const section = document.getElementById("mappack-selector-section");
  const grid = document.getElementById("mappack-selector-grid");
  if (!section || !grid) return;

  const packs = _getRegisteredPacks();
  if (packs.length <= 1) {
    section.classList.add("hidden");
    grid.replaceChildren();
    return;
  }

  section.classList.remove("hidden");
  const activeId = state.activeMapPackId || ((_getActivePack() || {}).id) || "tw_modern";
  const activeIds =
    typeof getActiveMapPackIds === "function" ? getActiveMapPackIds() : [activeId];
  const loadingId = typeof getLoadingMapPackId === "function" ? getLoadingMapPackId() : null;
  const loadingIds =
    loadingId && typeof isCompositeMapPackId === "function" && isCompositeMapPackId(loadingId) && typeof parseMapPackIds === "function"
      ? parseMapPackIds(loadingId)
      : (loadingId ? [loadingId] : []);

  const nodes = packs.map((pack) => {
    const isCombinable = typeof isMapPackCombinable === "function" && isMapPackCombinable(pack.id);
    const isLoading = Boolean(
      loadingId &&
        (pack.id === loadingId || (loadingIds.includes(pack.id) && !activeIds.includes(pack.id)))
    );
    const isActive = !loadingId && activeIds.includes(pack.id);

    const buildBadgeOrSpinner = () => {
      if (isLoading) {
        const loadingBadge = document.createElement("span");
        loadingBadge.className = "inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-sky-400/25 text-sky-100 shrink-0";
        const spinner = document.createElement("span");
        spinner.className = "mappack-spinner";
        spinner.setAttribute("aria-hidden", "true");
        const txt = document.createElement("span");
        txt.textContent = "載入中";
        loadingBadge.appendChild(spinner);
        loadingBadge.appendChild(txt);
        return loadingBadge;
      }
      const badgeEl = document.createElement("span");
      badgeEl.className = isActive
        ? "text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded-md bg-sky-400/20 text-sky-100 shrink-0"
        : "text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-400 shrink-0";
      let badgeStr = pack.badgeText || "";
      if (!badgeStr) {
        const pItems = typeof pack.getItems === "function" ? pack.getItems() : [];
        const uShort = (pack.unitLabels && pack.unitLabels.itemShort) || "區";
        badgeStr = pItems.length > 0 ? `${pItems.length}${uShort}` : "";
      }
      badgeEl.textContent = badgeStr;
      return badgeStr ? badgeEl : null;
    };

    if (isCombinable) {
      const card = document.createElement("div");
      card.setAttribute("data-mappack-id", pack.id);
      if (isLoading) card.setAttribute("aria-busy", "true");
      if (pack.displayName) {
        const mutexNote =
          pack.id === "cn_prov"
            ? "（僅與中華民國1945互斥，可與台／日／世界組合）"
            : pack.id === "roc_1949"
            ? "（僅與中國互斥；與台灣併用自動採用現代台灣省＋六都）"
            : pack.id === "world_countries"
            ? "（可點右側 + 與台／日／中／民國組合；支援同時猜或階層先國後區）"
            : "（可點右側 + 與世界或其他區域組合）";
        card.setAttribute("data-tip", `${pack.displayName}${mutexNote}`);
      }
      card.className = isLoading
        ? "min-h-[42px] rounded-xl border border-sky-400 bg-sky-500/20 text-white transition shadow flex items-stretch overflow-hidden mappack-card-loading"
        : isActive
        ? "min-h-[42px] rounded-xl border border-sky-400/80 bg-sky-500/20 text-white transition shadow flex items-stretch overflow-hidden"
        : "min-h-[42px] rounded-xl border border-slate-700/80 bg-slate-950/70 hover:bg-slate-800 text-slate-300 transition flex items-stretch overflow-hidden";

      const soloBtn = document.createElement("button");
      soloBtn.type = "button";
      soloBtn.className = "flex-1 min-w-0 px-1.5 sm:px-2 py-1.5 text-left flex flex-col items-start justify-center gap-0.5 hover:bg-white/5 transition overflow-hidden";
      const titleEl = document.createElement("span");
      titleEl.className = isLoading || isActive
        ? "text-[11px] font-extrabold text-white leading-tight whitespace-nowrap"
        : "text-[11px] font-extrabold text-slate-200 leading-tight whitespace-nowrap";
      const rawPackTitle = pack.shortLabel || pack.displayName || pack.id;
      titleEl.textContent = typeof translateUiString === "function" ? translateUiString(rawPackTitle) : rawPackTitle;
      soloBtn.appendChild(titleEl);
      const badgeNode = buildBadgeOrSpinner();
      if (badgeNode) soloBtn.appendChild(badgeNode);
      soloBtn.addEventListener("click", () => handleMapPackSelection(pack.id));

      const unionBtn = document.createElement("button");
      unionBtn.type = "button";
      unionBtn.setAttribute("data-mappack-toggle-id", pack.id);
      unionBtn.setAttribute("role", "checkbox");
      unionBtn.setAttribute("aria-checked", isActive ? "true" : "false");
      unionBtn.setAttribute("aria-label", `複選切換 ${pack.shortLabel || pack.id}`);
      unionBtn.className = isActive
        ? "min-w-[28px] px-1.5 sm:px-2 border-l border-sky-400/35 bg-sky-500/25 hover:bg-sky-500/35 text-sky-100 text-sm font-black flex items-center justify-center shrink-0 transition"
        : "min-w-[28px] px-1.5 sm:px-2 border-l border-slate-700/80 bg-slate-900/80 hover:bg-sky-500/20 text-slate-400 hover:text-white text-sm font-black flex items-center justify-center shrink-0 transition";
      unionBtn.textContent = isActive ? "✓" : "+";
      unionBtn.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        handleMapPackToggle(pack.id);
      });

      card.appendChild(soloBtn);
      card.appendChild(unionBtn);
      return card;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-mappack-id", pack.id);
    if (isLoading) btn.setAttribute("aria-busy", "true");
    if (pack.displayName) {
      const tip = pack.id === "world_countries" ? `${pack.displayName}（單獨模式，與其他地圖互斥）` : pack.displayName;
      btn.setAttribute("data-tip", tip);
    }
    btn.className = isLoading
      ? "px-2.5 py-2 rounded-xl border border-sky-400 bg-sky-500/20 text-white text-left transition shadow flex items-center justify-between gap-1.5 mappack-card-loading"
      : isActive
      ? "px-2.5 py-2 rounded-xl border border-sky-400/80 bg-sky-500/20 text-white text-left transition shadow flex items-center justify-between gap-1.5"
      : "px-2.5 py-2 rounded-xl border border-slate-700/80 bg-slate-950/70 hover:bg-slate-800 text-slate-300 text-left transition flex items-center justify-between gap-1.5";

    const titleEl = document.createElement("span");
    titleEl.className = isLoading || isActive
      ? "text-xs font-extrabold text-white truncate"
      : "text-xs font-extrabold text-slate-200 truncate";
    titleEl.textContent = pack.shortLabel || pack.displayName || pack.id;

    btn.appendChild(titleEl);
    const badgeNode = buildBadgeOrSpinner();
    if (badgeNode) btn.appendChild(badgeNode);
    btn.addEventListener("click", () => handleMapPackSelection(pack.id));
    return btn;
  });

  grid.replaceChildren(...nodes);

  // Sync 1-tap East Asia combo shortcut pills (台日中 / 台日民國)
  const hasTwJpCn = Boolean(
    typeof getMapPackById === "function" &&
      getMapPackById("tw_modern") &&
      getMapPackById("jp_pref") &&
      getMapPackById("cn_prov")
  );
  const hasTwJpRoc = Boolean(
    typeof getMapPackById === "function" &&
      getMapPackById("tw_modern") &&
      getMapPackById("jp_pref") &&
      getMapPackById("roc_1949")
  );
  const btnTwJpCn = document.getElementById("mappack-combo-twjpcn");
  if (btnTwJpCn) {
    btnTwJpCn.classList.toggle("hidden", !hasTwJpCn);
    const on = !loadingId && activeId === "tw_modern+jp_pref+cn_prov";
    btnTwJpCn.className = on
      ? "min-h-[28px] px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold border border-sky-400/80 bg-sky-500/20 text-white transition"
      : "min-h-[28px] px-2.5 py-0.5 rounded-lg text-[11px] font-bold border border-slate-700 bg-slate-950/80 hover:bg-slate-800 text-slate-300 transition";
  }
  const btnTwJpRoc = document.getElementById("mappack-combo-twjproc");
  if (btnTwJpRoc) {
    btnTwJpRoc.classList.toggle("hidden", !hasTwJpRoc);
    const on = !loadingId && activeId === "tw_modern+jp_pref+roc_1949";
    btnTwJpRoc.className = on
      ? "min-h-[28px] px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold border border-sky-400/80 bg-sky-500/20 text-white transition"
      : "min-h-[28px] px-2.5 py-0.5 rounded-lg text-[11px] font-bold border border-slate-700 bg-slate-950/80 hover:bg-slate-800 text-slate-300 transition";
  }

  renderMapPackLevelsBarUI();
}

function _buildFinestPackLevelsMap(activeIds) {
  const nextPackLevels = { ...(state.packLevels || {}) };
  (activeIds || []).forEach((pid) => {
    const finest = typeof getFinestPackLevel === "function" ? getFinestPackLevel(pid) : null;
    if (finest) nextPackLevels[pid] = [finest];
  });
  return nextPackLevels;
}

function _isAllActivePacksAtFinestAndHardest(activeIds) {
  if (!Array.isArray(activeIds) || activeIds.length === 0) return false;
  const allFinest = activeIds.every((pid) => {
    const finest = typeof getFinestPackLevel === "function" ? getFinestPackLevel(pid) : null;
    const cur = typeof getPackActiveLevels === "function" ? getPackActiveLevels(pid, state) : [];
    return !finest || cur.includes(finest);
  });
  if (!allFinest) return false;
  if (activeIds.length > 1) {
    return state.packDifficultyMode === "max_per_pack";
  }
  const pid = activeIds[0];
  const maxD = typeof getMaxDifficultyForPack === "function" ? getMaxDifficultyForPack(pid, state, activeIds) : "casual";
  return state.difficulty === maxD;
}

function applyFinestLevelsAndHardestDifficulty() {
  if (typeof canLocalModifyGameConfig === "function" && !canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整行政層級與難度！", "warn");
    if (typeof playTone === "function") playTone("error");
    return;
  }
  const activeIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || "tw_modern"];
  const nextPackLevels = _buildFinestPackLevelsMap(activeIds);
  const isMulti = activeIds.length > 1;
  const tempState = { ...state, packLevels: nextPackLevels };
  const nextDiffMode = isMulti ? "max_per_pack" : "unified";
  const nextDiff = isMulti
    ? state.difficulty
    : (typeof getMaxDifficultyForPack === "function" ? getMaxDifficultyForPack(activeIds[0], tempState, activeIds) : "master_hierarchy");

  if (state.isHost && state.roomCode && typeof requestOrApplyConfigChange === "function") {
    const patch = { packLevels: nextPackLevels, packDifficultyMode: nextDiffMode };
    if (!isMulti) patch.difficulty = nextDiff;
    requestOrApplyConfigChange(patch, "最細行政層級與最難難度");
    return;
  }

  state.packLevels = nextPackLevels;
  state.packDifficultyMode = nextDiffMode;
  if (!isMulti) state.difficulty = nextDiff;

  if (typeof _leveledSinglePackCache !== "undefined" && _leveledSinglePackCache && typeof _leveledSinglePackCache.clear === "function") {
    _leveledSinglePackCache.clear();
  }
  if (typeof _compositePackCache !== "undefined" && _compositePackCache && typeof _compositePackCache.clear === "function") {
    _compositePackCache.clear();
  }
  if (typeof switchActiveMapPack === "function") {
    Promise.resolve(
      switchActiveMapPack(state.activeMapPackId || activeIds[0], {
        keepExplicitLevels: true,
        flyToFullView: false
      })
    ).then(() => {
      renderMapPackLevelsBarUI();
      syncConfigButtonsUI();
      if (typeof updateModeBadgeText === "function") updateModeBadgeText();
      if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
    });
  } else {
    renderMapPackLevelsBarUI();
    syncConfigButtonsUI();
    if (typeof updateModeBadgeText === "function") updateModeBadgeText();
    if (typeof resetGame === "function") resetGame();
  }
}

function handlePackLevelToggle(packId, levelId) {
  if (!packId || !levelId) return;
  if (typeof canLocalModifyGameConfig === "function" && !canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整行政層級！", "warn");
    if (typeof playTone === "function") playTone("error");
    renderMapPackLevelsBarUI();
    return;
  }
  const specs = typeof getPackLevelSpecs === "function" ? getPackLevelSpecs(packId) : [];
  if (specs.length <= 1) return;

  const activeIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || packId];
  const hasWorld = activeIds.includes("world_countries");
  if (hasWorld && levelId === "country" && packId !== "world_countries") {
    setFeedback("已開啟世界地圖，國家層級由世界地圖自動涵蓋；點選右側可調整細分層級", "info");
    return;
  }

  const curLevels = typeof getPackActiveLevels === "function" ? getPackActiveLevels(packId, state) : [];
  // Selecting a level sets the target depth directly (ancestors above it are pre-selected upward automatically!)
  const orderedNext = [levelId];
  if (curLevels.length === 1 && curLevels[0] === levelId) {
    return;
  }
  const nextPackLevels = { ...(state.packLevels || {}), [packId]: orderedNext };

  if (state.isHost && state.roomCode && typeof requestOrApplyConfigChange === "function") {
    requestOrApplyConfigChange({ packLevels: nextPackLevels }, "地圖行政層級");
    return;
  }

  state.packLevels = nextPackLevels;
  // Clear legacy county_only if user manually edits Taiwan levels
  if (packId === "tw_modern" && state.difficulty === "county_only") {
    state.difficulty = "casual";
  }
  if (typeof _leveledSinglePackCache !== "undefined" && _leveledSinglePackCache && typeof _leveledSinglePackCache.clear === "function") {
    _leveledSinglePackCache.clear();
  }
  if (typeof _compositePackCache !== "undefined" && _compositePackCache && typeof _compositePackCache.clear === "function") {
    _compositePackCache.clear();
  }
  if (typeof switchActiveMapPack === "function") {
    Promise.resolve(
      switchActiveMapPack(state.activeMapPackId || packId, {
        keepExplicitLevels: true,
        flyToFullView: false
      })
    ).then(() => {
      renderMapPackLevelsBarUI();
      syncConfigButtonsUI();
      if (typeof updateModeBadgeText === "function") updateModeBadgeText();
      if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
    });
  }
}

function renderMapPackLevelsBarUI() {
  const bar = document.getElementById("mappack-levels-bar");
  if (!bar) return;
  if (typeof getPackLevelSpecs !== "function" || typeof getPackActiveLevels !== "function") {
    bar.classList.add("hidden");
    return;
  }
  const activeIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || "tw_modern"];
  const hasSelectablePack = activeIds.some((pid) => getPackLevelSpecs(pid).length > 1);
  if (!hasSelectablePack) {
    bar.classList.add("hidden");
    bar.replaceChildren();
    return;
  }

  bar.classList.remove("hidden");
  const fragNodes = [];
  const hasWorld = activeIds.includes("world_countries");
  const isAllMaxFinest = _isAllActivePacksAtFinestAndHardest(activeIds);

  const headerRow = document.createElement("div");
  headerRow.className = "flex flex-wrap items-center justify-between gap-1.5";
  const hdrTitle = document.createElement("span");
  hdrTitle.className = "text-[11px] font-extrabold text-slate-300";
  hdrTitle.textContent = typeof translateUiString === "function" ? translateUiString("🪜 行政層級") : "🪜 行政層級";

  const hdrRight = document.createElement("div");
  hdrRight.className = "flex flex-wrap items-center gap-1.5";
  const syncMaxBtn = document.createElement("button");
  syncMaxBtn.id = "btn-levels-sync-hardest";
  syncMaxBtn.type = "button";
  syncMaxBtn.className = isAllMaxFinest
    ? "min-h-[26px] px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold border border-sky-400/80 bg-sky-500/20 text-white transition cursor-pointer"
    : "min-h-[26px] px-2.5 py-0.5 rounded-lg text-[11px] font-bold border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer";
  syncMaxBtn.textContent = typeof translateUiString === "function" ? translateUiString("⚡ 最細行政區＋最難") : "⚡ 最細行政區＋最難";
  syncMaxBtn.setAttribute(
    "data-tip",
    typeof translateUiString === "function"
      ? translateUiString("同步將所有已選地圖切換至有圖資的最細行政層級，並套用最難難度")
      : "同步將所有已選地圖切換至有圖資的最細行政層級，並套用最難難度"
  );
  syncMaxBtn.addEventListener("click", () => applyFinestLevelsAndHardestDifficulty());
  hdrRight.appendChild(syncMaxBtn);

  headerRow.appendChild(hdrTitle);
  headerRow.appendChild(hdrRight);
  fragNodes.push(headerRow);

  const rowsWrap = document.createElement("div");
  rowsWrap.className = "space-y-1.5";

  activeIds.forEach((pid) => {
    const specs = getPackLevelSpecs(pid);
    if (!specs || specs.length === 0) return;
    const baseLvls = getPackActiveLevels(pid, state);
    const activeSet = new Set(baseLvls);
    const validOrder = specs.map((s) => s.id);
    let finestIdx = -1;
    baseLvls.forEach((id) => {
      const idx = validOrder.indexOf(id);
      if (idx > finestIdx) finestIdx = idx;
    });
    const effDiff =
      typeof getEffectiveDifficultyForPack === "function"
        ? getEffectiveDifficultyForPack(pid, state, activeIds)
        : (state.difficulty || "casual");
    const isHierarchyMode = effDiff === "master_hierarchy";

    const basePack = typeof getMapPackById === "function" ? getMapPackById(pid) : null;
    const packLabel = (basePack && (basePack.shortLabel || basePack.displayName)) || pid;

    const row = document.createElement("div");
    row.className = "flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/75 border border-slate-800/90";
    row.setAttribute("data-level-pack-id", pid);

    const lbl = document.createElement("span");
    lbl.className = "text-xs font-extrabold text-slate-200 shrink-0";
    lbl.textContent = typeof translateUiString === "function" ? translateUiString(packLabel) : packLabel;
    row.appendChild(lbl);

    const pills = document.createElement("div");
    pills.className = "flex flex-wrap items-center gap-1";

    specs.forEach((sp, spIdx) => {
      if (spIdx > 0) {
        const sep = document.createElement("span");
        sep.className = "text-[10px] text-slate-600 select-none px-0.5";
        sep.textContent = "›";
        pills.appendChild(sep);
      }
      const isTargetOn = activeSet.has(sp.id);
      const isWorldCountry = sp.id === "country" && hasWorld && pid !== "world_countries";
      const isUpwardPreSelected = spIdx < finestIdx && sp.id !== "country";
      const isActiveLayer = isTargetOn || isWorldCountry || (isUpwardPreSelected && isHierarchyMode);
      const isMutedPreSelected = isUpwardPreSelected && !isTargetOn && !isHierarchyMode;
      const isLockedSingle = specs.length === 1;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-pack-level-pack", pid);
      btn.setAttribute("data-pack-level-id", sp.id);
      btn.setAttribute("aria-pressed", isActiveLayer || isMutedPreSelected ? "true" : "false");
      if (isMutedPreSelected) btn.setAttribute("data-level-preselected", "upward");
      if (isLockedSingle) btn.disabled = true;

      btn.className = isLockedSingle
        ? "min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold border border-sky-400/50 bg-sky-500/15 text-slate-200 cursor-default"
        : isActiveLayer
        ? "min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border border-sky-400/80 bg-sky-500/20 text-white shadow-sm transition cursor-pointer"
        : isMutedPreSelected
        ? "min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold border border-sky-400/30 bg-sky-500/10 text-slate-300 hover:bg-sky-500/20 hover:text-white transition cursor-pointer"
        : "min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-700/90 bg-slate-900 text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer";

      const rawSpText = sp.shortLabel || sp.label || sp.id;
      const spText = typeof translateUiString === "function" ? translateUiString(rawSpText) : rawSpText;
      btn.textContent = isActiveLayer
        ? `✓ ${spText}`
        : isMutedPreSelected
        ? `· ${spText}`
        : spText;

      if (isWorldCountry) {
        btn.setAttribute("data-tip", "已開世界地圖：會猜國家；階層模式下須先猜國再解鎖下層");
      } else if (isMutedPreSelected) {
        btn.setAttribute("data-tip", `${sp.tip || spText}（已自動預選上層；一般模式免逐層作答，切至「階層」時須逐層解開）`);
      } else if (isUpwardPreSelected && isHierarchyMode) {
        btn.setAttribute("data-tip", `${sp.tip || spText}（階層模式：須先解鎖此層才能解鎖下層）`);
      } else if (sp.tip) {
        btn.setAttribute("data-tip", sp.tip);
      }

      if (!isLockedSingle) {
        btn.addEventListener("click", () => handlePackLevelToggle(pid, sp.id));
      }
      pills.appendChild(btn);
    });

    row.appendChild(pills);
    rowsWrap.appendChild(row);
  });

  fragNodes.push(rowsWrap);

  const hasRocTw = activeIds.includes("roc_1949") && activeIds.includes("tw_modern");
  if (hasRocTw) {
    const rocNote = document.createElement("div");
    rocNote.className = "px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] font-semibold text-slate-300";
    rocNote.textContent = "✨ 民國1945＋台灣：臺灣省以現代臺灣省（去除六都）呈現，六都同步列入題目";
    fragNodes.push(rocNote);
  }
  const tipNote = document.createElement("div");
  tipNote.className = "px-2.5 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-[11px] text-slate-400";
  tipNote.textContent = hasWorld
    ? "選取層級會自動預選上層 · 已開世界地圖（須猜國）；休閒等模式直接作答，切「🔥 階層」須由國逐層解開"
    : "選取層級會自動預選上層（未開世界地圖免猜國）· 一般模式直接作答，切「🔥 階層」須逐層解開";
  fragNodes.push(tipNote);

  bar.replaceChildren(...fragNodes);
}

const _DIFF_SHORT_META = {
  casual: {
    label: "🟢 休閒",
    colorClass: "text-emerald-300",
    activeClass: "border-emerald-400/85 bg-emerald-500/20 text-emerald-100 shadow-sm"
  },
  hard_suffix: {
    label: "🟡 後綴",
    colorClass: "text-yellow-300",
    activeClass: "border-yellow-400/85 bg-yellow-500/20 text-yellow-100 shadow-sm"
  },
  hard_full: {
    label: "🟠 全名",
    colorClass: "text-orange-300",
    activeClass: "border-orange-400/85 bg-orange-500/20 text-orange-100 shadow-sm"
  },
  master_hierarchy: {
    label: "🔥 階層",
    colorClass: "text-rose-300",
    activeClass: "border-rose-400/85 bg-rose-500/20 text-rose-100 shadow-sm"
  }
};

function _syncPackAfterDifficultyChange(prevLevelsSig) {
  const activeIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || "tw_modern"];
  const nextLevelsSig =
    typeof _buildLevelsCacheSignature === "function"
      ? _buildLevelsCacheSignature(activeIds, state)
      : "";
  if (prevLevelsSig !== nextLevelsSig && typeof switchActiveMapPack === "function") {
    if (typeof _leveledSinglePackCache !== "undefined" && _leveledSinglePackCache && typeof _leveledSinglePackCache.clear === "function") {
      _leveledSinglePackCache.clear();
    }
    if (typeof _compositePackCache !== "undefined" && _compositePackCache && typeof _compositePackCache.clear === "function") {
      _compositePackCache.clear();
    }
    Promise.resolve(
      switchActiveMapPack(state.activeMapPackId || activeIds[0], {
        keepExplicitLevels: true,
        flyToFullView: false
      })
    ).then(() => {
      renderMapPackLevelsBarUI();
      syncConfigButtonsUI();
      updateModeBadgeText();
      if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
    });
    return true;
  }
  return false;
}

function setPackDifficultyMode(mode) {
  const valid = ["unified", "max_per_pack", "custom"].includes(mode) ? mode : "unified";
  if (typeof canLocalModifyGameConfig === "function" && !canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整難度策略！", "warn");
    if (typeof playTone === "function") playTone("error");
    syncConfigButtonsUI();
    return;
  }
  const activeIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || "tw_modern"];
  const nextPackLevels = valid === "max_per_pack" ? _buildFinestPackLevelsMap(activeIds) : null;

  if (state.isHost && state.roomCode && typeof requestOrApplyConfigChange === "function") {
    if (valid === state.packDifficultyMode && !nextPackLevels) return;
    const patch = { packDifficultyMode: valid };
    if (nextPackLevels) patch.packLevels = nextPackLevels;
    requestOrApplyConfigChange(patch, "難度策略");
    return;
  }
  const prevSig =
    typeof _buildLevelsCacheSignature === "function"
      ? _buildLevelsCacheSignature(activeIds, state)
      : "";
  state.packDifficultyMode = valid;
  if (nextPackLevels) state.packLevels = nextPackLevels;
  if (_syncPackAfterDifficultyChange(prevSig)) return;
  renderMapPackLevelsBarUI();
  syncConfigButtonsUI();
  updateModeBadgeText();
  resetGame();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setSinglePackDifficulty(packId, diff) {
  if (!packId || !diff) return;
  if (typeof canLocalModifyGameConfig === "function" && !canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整難度！", "warn");
    if (typeof playTone === "function") playTone("error");
    syncConfigButtonsUI();
    return;
  }
  const nextMap = { ...(state.packDifficulties || {}), [packId]: diff };
  if (state.isHost && state.roomCode && typeof requestOrApplyConfigChange === "function") {
    requestOrApplyConfigChange({ packDifficultyMode: "custom", packDifficulties: nextMap }, "各圖專屬難度");
    return;
  }
  const activeIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || "tw_modern"];
  const prevSig =
    typeof _buildLevelsCacheSignature === "function"
      ? _buildLevelsCacheSignature(activeIds, state)
      : "";
  state.packDifficultyMode = "custom";
  state.packDifficulties = nextMap;
  if (_syncPackAfterDifficultyChange(prevSig)) return;
  renderMapPackLevelsBarUI();
  syncConfigButtonsUI();
  updateModeBadgeText();
  resetGame();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function renderPerPackDifficultyUI() {
  const stratBar = document.getElementById("difficulty-strategy-bar");
  const diffGrid = document.getElementById("difficulty-buttons-grid");
  const maxBanner = document.getElementById("difficulty-max-summary-banner");
  const customPanel = document.getElementById("per-pack-difficulty-panel");

  const activeIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || "tw_modern"];
  const isMultiPack = activeIds.length > 1;
  const curMode = isMultiPack ? (state.packDifficultyMode || "unified") : "unified";

  if (stratBar) {
    stratBar.classList.toggle("hidden", !isMultiPack);
    stratBar.querySelectorAll(".diff-strategy-btn").forEach((btn) => {
      const m = btn.getAttribute("data-diff-mode");
      const isCur = m === curMode;
      btn.className = isCur
        ? "diff-strategy-btn min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border border-sky-400/80 bg-sky-500/20 text-white transition shadow-sm"
        : "diff-strategy-btn min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold border border-transparent text-slate-300 hover:text-white transition";
    });
  }

  if (diffGrid) {
    diffGrid.classList.toggle("hidden", curMode !== "unified");
  }

  if (maxBanner) {
    if (curMode === "max_per_pack" && isMultiPack) {
      maxBanner.classList.remove("hidden");
      const parts = activeIds.map((pid) => {
        const bp = typeof getMapPackById === "function" ? getMapPackById(pid) : null;
        const pName = (bp && (bp.shortLabel || bp.displayName)) || pid;
        const maxD = typeof getMaxDifficultyForPack === "function" ? getMaxDifficultyForPack(pid, state) : "casual";
        const meta = _DIFF_SHORT_META[maxD] || { label: maxD };
        return `${pName} ➔ ${meta.label}`;
      });
      maxBanner.textContent = `⚡ 已自動套用各圖最難難度：${parts.join(" · ")}`;
    } else {
      maxBanner.classList.add("hidden");
      maxBanner.textContent = "";
    }
  }

  if (customPanel) {
    if (curMode === "custom" && isMultiPack) {
      customPanel.classList.remove("hidden");
      const customRows = [];
      activeIds.forEach((pid) => {
        const bp = typeof getMapPackById === "function" ? getMapPackById(pid) : null;
        const pName = (bp && (bp.shortLabel || bp.displayName)) || pid;
        const supList = (
          typeof getSupportedDifficultiesForPack === "function"
            ? getSupportedDifficultiesForPack(pid, state)
            : ["casual"]
        ).filter((d) => d !== "county_only");
        const effDiff =
          typeof getEffectiveDifficultyForPack === "function"
            ? getEffectiveDifficultyForPack(pid, state)
            : "casual";

        const row = document.createElement("div");
        row.className = "flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/75 border border-slate-800/90";
        row.setAttribute("data-custom-diff-pack", pid);

        const lbl = document.createElement("span");
        lbl.className = "text-xs font-extrabold text-slate-200 shrink-0";
        lbl.textContent = pName;
        row.appendChild(lbl);

        const btnGroup = document.createElement("div");
        btnGroup.className = "flex flex-wrap items-center gap-1";
        supList.forEach((d) => {
          const isCur = d === effDiff;
          const meta = _DIFF_SHORT_META[d] || { label: d, activeClass: "border-sky-400/80 bg-sky-500/20 text-white shadow-sm" };
          const b = document.createElement("button");
          b.type = "button";
          b.setAttribute("data-custom-diff-pack", pid);
          b.setAttribute("data-custom-diff-val", d);
          b.className = isCur
            ? `min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${meta.activeClass} transition`
            : "min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-700/80 bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 transition";
          b.textContent = meta.label;
          b.addEventListener("click", () => setSinglePackDifficulty(pid, d));
          btnGroup.appendChild(b);
        });
        row.appendChild(btnGroup);
        customRows.push(row);
      });
      customPanel.replaceChildren(...customRows);
    } else {
      customPanel.classList.add("hidden");
      customPanel.replaceChildren();
    }
  }
}

function applyActivePackFeatureGatingUI() {
  const pack = _getActivePack();
  const features = _getActivePackFeatures();
  const groups = _getActivePackGroups();
  const items = _getActivePackItems();
  const unitLabels = _getActivePackUnitLabels();
  const isTw = _uiIsTaiwanModernPack();

  const supportedDiffs = new Set(
    Array.isArray(features.supportedDifficulties) && features.supportedDifficulties.length > 0
      ? features.supportedDifficulties
      : ["casual"]
  );
  const diffCard = document.getElementById("difficulty-selector-card");
  if (diffCard) {
    diffCard.classList.toggle("hidden", supportedDiffs.size <= 1);
  }
  let visibleDiffCount = 0;
  document.querySelectorAll(".diff-btn[data-diff]").forEach((btn) => {
    const d = btn.getAttribute("data-diff");
    const isVis = supportedDiffs.has(d);
    btn.classList.toggle("hidden", !isVis);
    if (isVis) visibleDiffCount++;
    if (d === "county_only") {
      const inner = btn.firstElementChild || btn;
      inner.textContent = `🔵 ${groups.length}${unitLabels.group}`;
    }
  });
  const diffGrid = document.getElementById("difficulty-buttons-grid");
  if (diffGrid) {
    const cnt = visibleDiffCount || supportedDiffs.size;
    diffGrid.className =
      cnt === 2
        ? "grid grid-cols-2 gap-2"
        : cnt === 3
        ? "grid grid-cols-3 gap-2"
        : "grid grid-cols-2 sm:grid-cols-4 gap-2";
  }
  renderMapPackLevelsBarUI();
  renderPerPackDifficultyUI();
  syncPackOptionsUI();
  updateSettingsHelpPopoverContent();

  const hierBar = document.getElementById("hierarchy-guide-bar");
  if (hierBar && !features.supportsMasterHierarchy) {
    hierBar.classList.add("hidden");
  }

  const supportsTransport = Boolean(features.supportsTransportQuiz);
  const supportsPoi = Boolean(features.supportsPoiQuiz);
  const supportsCapital = Boolean(features.supportsCapitalQuiz);
  const supportsLandmark = Boolean(features.supportsLandmarkQuiz);
  const capTopicLabel = typeof getCapitalTopicLabelForPack === "function" ? getCapitalTopicLabelForPack(pack) : (features.capitalLabel || "首都／省會");
  const capTopicIcon = typeof getCapitalTopicIconForPack === "function" ? getCapitalTopicIconForPack(pack) : "◎";
  const lmTopicLabel = typeof getLandmarkTopicLabelForPack === "function" ? getLandmarkTopicLabelForPack(pack) : "著名地標";

  document.querySelectorAll('.topic-chip-btn[data-topic="station"]').forEach((el) => {
    el.classList.toggle("hidden", !supportsTransport);
    const stSpan = el.querySelector(".geo-solo-btn span");
    if (stSpan) {
      stSpan.textContent = isTw
        ? "🚉 車站"
        : pack && pack.id === "jp_pref"
        ? "🚄 鐵路"
        : pack && pack.id === "cn_prov"
        ? "🚄 高鐵／鐵路"
        : pack && pack.id === "roc_1949"
        ? "🚂 歷史鐵路"
        : "🚉 鐵路";
    }
    const stTip = isTw
      ? "猜台鐵、高鐵、捷運與輕軌車站"
      : pack && pack.id === "jp_pref"
      ? "猜日本新幹線與主要 JR 鐵路車站（點左單選 / 點右複選）"
      : pack && pack.id === "cn_prov"
      ? "猜中國現代高鐵八縱八橫幹線與青藏鐵路車站（點左單選 / 點右複選）"
      : pack && pack.id === "roc_1949"
      ? "猜中華民國1945平漢、津浦、京滬、粵漢、隴海、中長等歷史鐵路車站（點左單選 / 點右複選）"
      : "猜各國鐵路與軌道幹線車站（點左單選 / 點右複選）";
    el.setAttribute("data-tip", stTip);
  });
  document.getElementById("map-rail-control-pill")?.classList.toggle("hidden", !supportsTransport);
  document.getElementById("p2p-rail-rule-wrap")?.classList.toggle("hidden", !supportsTransport);

  ["airport", "port", "reservoir", "lake", "settlement"].forEach((topic) => {
    document.querySelectorAll(`.topic-chip-btn[data-topic="${topic}"]`).forEach((el) => {
      el.classList.toggle("hidden", !supportsPoi);
    });
  });

  document.querySelectorAll('.topic-chip-btn[data-topic="capital"]').forEach((el) => {
    el.classList.toggle("hidden", !supportsCapital);
    const lblSpan = el.querySelector(".capital-topic-label");
    if (lblSpan) lblSpan.textContent = `${capTopicIcon} ${capTopicLabel}`;
    const soloBtn = el.querySelector(".geo-solo-btn");
    if (soloBtn) soloBtn.setAttribute("aria-label", `單選${capTopicIcon} ${capTopicLabel}`);
    const unionBtn = el.querySelector(".geo-union-btn");
    if (unionBtn) unionBtn.setAttribute("aria-label", `複選切換${capTopicIcon} ${capTopicLabel}`);
    const tipText =
      pack && pack.id === "world_countries"
        ? "猜世界各國首都（點左單選純猜首都 / 點右複選搭配國家）"
        : pack && pack.id === "jp_pref"
        ? "猜日本 47 都道府縣廳所在地／縣治（點左單選 / 點右複選）"
        : pack && pack.id === "roc_1949"
        ? "猜中華民國1945各省省會與蒙藏特區首府（點左單選 / 點右複選）"
        : "猜中國各省省會與自治區首府（點左單選 / 點右複選）";
    el.setAttribute("data-tip", tipText);
  });

  document.querySelectorAll('.topic-chip-btn[data-topic="landmark"]').forEach((el) => {
    el.classList.toggle("hidden", !supportsLandmark);
    const lblSpan = el.querySelector(".landmark-topic-label");
    if (lblSpan) lblSpan.textContent = `🏛️ ${lmTopicLabel}`;
    const soloBtn = el.querySelector(".geo-solo-btn");
    if (soloBtn) soloBtn.setAttribute("aria-label", `單選🏛️ ${lmTopicLabel}`);
    const unionBtn = el.querySelector(".geo-union-btn");
    if (unionBtn) unionBtn.setAttribute("aria-label", `複選切換🏛️ ${lmTopicLabel}`);
    const lmTip =
      pack && pack.id === "world_countries"
        ? "猜世界著名地標、歷史古蹟與自然奇觀（點左單選 / 點右複選）"
        : pack && pack.id === "jp_pref"
        ? "猜日本富士山、東京鐵塔、清水寺、姬路城等著名地標（點左單選 / 點右複選）"
        : pack && pack.id === "roc_1949"
        ? "猜中華民國1945中山陵、黃鶴樓、故宮、長城、莫高窟等歷史地標（點左單選 / 點右複選）"
        : "猜中國現代與經典地標：故宮、長城、東方明珠、兵馬俑、三峽大壩、廣州塔等（點左單選 / 點右複選）";
    el.setAttribute("data-tip", lmTip);
  });

  document.querySelectorAll('.topic-chip-btn[data-topic="region"]').forEach((el) => {
    const regionLblSpan = el.querySelector(".geo-solo-btn span");
    if (regionLblSpan) {
      regionLblSpan.textContent = pack && pack.id === "world_countries" ? "🌍 國家" : "🗺️ 行政區";
    }
  });

  document.getElementById("topic-selector-card")?.classList.toggle("hidden", !supportsTransport && !supportsPoi && !supportsCapital && !supportsLandmark);

  const topicRegionMeta = document.getElementById("topic-region-meta");
  if (topicRegionMeta) {
    topicRegionMeta.textContent = `${groups.length} ${unitLabels.group} / ${items.length} ${unitLabels.itemShort}`;
  }

  document.getElementById("map-quick-jump-tw-group")?.classList.toggle("hidden", !isTw);

  const btnViewAll = document.getElementById("btn-view-all");
  if (btnViewAll) {
    const sp = btnViewAll.querySelector("span") || btnViewAll;
    sp.textContent = isTw ? "🔄 縮回全台灣" : "🔄 縮回全圖";
  }
  const btnViewAllTw = document.getElementById("btn-view-all-taiwan");
  if (btnViewAllTw) {
    const sp = btnViewAllTw.querySelector("span") || btnViewAllTw;
    sp.textContent = isTw ? "縮回全台灣" : "縮回全圖";
  }
  const btnResetSide = document.getElementById("btn-reset-view-side");
  if (btnResetSide) {
    btnResetSide.textContent = isTw ? "🔄 全台灣" : "🔄 全圖";
  }
  const quickZoomGroupLbl = document.getElementById("quick-zoom-group-label");
  if (quickZoomGroupLbl) {
    quickZoomGroupLbl.textContent = isTw ? "📍 點選已解鎖縣市定位：" : `📍 點選${unitLabels.group}定位：`;
  }
  const btnRandomOne = document.getElementById("btn-scope-random-one");
  if (btnRandomOne) {
    btnRandomOne.textContent = `🎲 隨機單一${unitLabels.group}`;
  }

  const scopeSummaryEl = document.getElementById("scope-summary-label");
  if (scopeSummaryEl && state.regionQuizEnabled && !state.stationQuizEnabled) {
    const scopeCount = typeof getScopeTowns === "function" ? getScopeTowns().length : items.length;
    if (scopeCount === items.length && items.length > 0) {
      scopeSummaryEl.textContent = unitLabels.fullScopeLabel || `全部 ${items.length} ${unitLabels.itemShort}`;
    }
  }

  // Dynamically rebuild region suffix quick buttons when pack.features.quickSuffixes differs
  const suffixGroup = document.getElementById("suffix-quick-group");
  if (suffixGroup && typeof suffixGroup.querySelectorAll === "function") {
    const desiredSuffixes = Array.isArray(features.quickSuffixes) ? features.quickSuffixes : [];
    const existingRegionBtns = Array.from(suffixGroup.querySelectorAll('.suffix-quick-btn[data-suffix-topic="region"]'));
    const currentSuffixes = existingRegionBtns.map((b) => b.getAttribute("data-suffix"));
    const isSame =
      currentSuffixes.length === desiredSuffixes.length &&
      currentSuffixes.every((val, idx) => val === desiredSuffixes[idx]);
    if (!isSame) {
      const alwaysBtns = Array.from(suffixGroup.querySelectorAll('.suffix-quick-btn[data-suffix-topic="always"]'));
      const otherTopicBtns = Array.from(suffixGroup.querySelectorAll(".suffix-quick-btn")).filter((b) => {
        const t = b.getAttribute("data-suffix-topic");
        return t && t !== "always" && t !== "region";
      });
      const newRegionBtns = desiredSuffixes.map((suf) => {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("data-suffix", suf);
        b.setAttribute("data-suffix-topic", "region");
        b.className = "suffix-quick-btn px-1.5 py-1 rounded-lg text-[11px] font-bold text-slate-300 hover:text-white";
        b.textContent = suf;
        return b;
      });
      if (alwaysBtns.length > 0 || otherTopicBtns.length > 0) {
        suffixGroup.replaceChildren(...alwaysBtns, ...newRegionBtns, ...otherTopicBtns);
      } else {
        existingRegionBtns.forEach((b) => {
          if (typeof b.remove === "function") b.remove();
        });
        newRegionBtns.forEach((b) => suffixGroup.appendChild(b));
      }
    }
  }
}

function setSettingsTab(tabKey) {
  state.settingsTab = tabKey === "advanced" ? "advanced" : "simple";
  const isAdv = state.settingsTab === "advanced";

  const simplePane = document.getElementById("settings-pane-simple");
  const advPane = document.getElementById("settings-pane-advanced");
  if (simplePane) simplePane.classList.toggle("hidden", isAdv);
  if (advPane) advPane.classList.toggle("hidden", !isAdv);

  document.querySelectorAll(".settings-tab-btn").forEach((btn) => {
    const isCur = btn.getAttribute("data-settings-tab") === state.settingsTab;
    btn.className = isCur
      ? "settings-tab-btn flex-1 sm:flex-initial px-3 sm:px-4 py-1 rounded-xl text-xs font-extrabold transition bg-sky-500 text-slate-950 shadow"
      : "settings-tab-btn flex-1 sm:flex-initial px-3 sm:px-4 py-1 rounded-xl text-xs font-extrabold transition text-slate-300 hover:text-white";
  });

  syncConfigButtonsUI();
  syncPresetButtonsUI();
}

function syncConfigButtonsUI() {
  if (typeof syncLegacyQuizTargetMode === "function") syncLegacyQuizTargetMode();
  if (typeof syncPackOptionsUI === "function") syncPackOptionsUI();
  const features = _getActivePackFeatures();
  const supportsTransport = Boolean(features.supportsTransportQuiz);
  const supportsPoi = Boolean(features.supportsPoiQuiz);
  const supportsCapital = Boolean(features.supportsCapitalQuiz);
  const supportsLandmark = Boolean(features.supportsLandmarkQuiz);
  const hasR = Boolean(state.regionQuizEnabled);
  const hasS = supportsTransport && Boolean(state.stationQuizEnabled);
  const hasA = supportsPoi && Boolean(state.airportQuizEnabled);
  const hasP = supportsPoi && Boolean(state.portQuizEnabled);
  const hasRes = supportsPoi && Boolean(state.reservoirQuizEnabled);
  const hasLk = supportsPoi && Boolean(state.lakeQuizEnabled);
  const hasStl = supportsPoi && Boolean(state.settlementQuizEnabled);
  const hasCap = supportsCapital && Boolean(state.capitalQuizEnabled);
  const hasLm = supportsLandmark && Boolean(state.landmarkQuizEnabled);

  const topicMap = { region: hasR, station: hasS, airport: hasA, port: hasP, reservoir: hasRes, lake: hasLk, settlement: hasStl, capital: hasCap, landmark: hasLm };

  document.querySelectorAll(".topic-chip-btn").forEach((card) => {
    const t = card.getAttribute("data-topic");
    const isOn = Boolean(topicMap[t]);
    card.setAttribute("data-state", isOn ? "on" : "off");
    const unionBtn = card.querySelector(".geo-union-btn");
    if (unionBtn) unionBtn.setAttribute("aria-checked", isOn ? "true" : "false");
    const chk = card.querySelector(".topic-check");
    if (chk) chk.textContent = isOn ? "✓" : "+";
  });

  const regSec = document.getElementById("scope-region-section");
  const stSec = document.getElementById("scope-station-section");
  const apSec = document.getElementById("scope-airport-section");
  const ptSec = document.getElementById("scope-port-section");
  const resSec = document.getElementById("scope-reservoir-section");
  const lkSec = document.getElementById("scope-lake-section");
  const stlSec = document.getElementById("scope-settlement-section");
  const simpleRegBox = document.getElementById("simple-region-box");
  const simpleStBox = document.getElementById("simple-station-box");
  const simpleApBox = document.getElementById("simple-airport-box");
  const simplePtBox = document.getElementById("simple-port-box");
  const simpleResBox = document.getElementById("simple-reservoir-box");
  const simpleLkBox = document.getElementById("simple-lake-box");
  const simpleStlBox = document.getElementById("simple-settlement-box");

  if (regSec) regSec.classList.toggle("hidden", !hasR);
  if (stSec) stSec.classList.toggle("hidden", !hasS);
  if (apSec) apSec.classList.toggle("hidden", !hasA);
  if (ptSec) ptSec.classList.toggle("hidden", !hasP);
  if (resSec) resSec.classList.toggle("hidden", !hasRes);
  if (lkSec) lkSec.classList.toggle("hidden", !hasLk);
  if (stlSec) stlSec.classList.toggle("hidden", !hasStl);
  if (simpleRegBox) simpleRegBox.classList.toggle("hidden", !hasR);
  if (simpleStBox) simpleStBox.classList.toggle("hidden", !hasS);
  if (simpleApBox) simpleApBox.classList.toggle("hidden", !hasA);
  if (simplePtBox) simplePtBox.classList.toggle("hidden", !hasP);
  if (simpleResBox) simpleResBox.classList.toggle("hidden", !hasRes);
  if (simpleLkBox) simpleLkBox.classList.toggle("hidden", !hasLk);
  if (simpleStlBox) simpleStlBox.classList.toggle("hidden", !hasStl);

  const showRegionFilterSwitch = hasR && (hasS || hasA || hasP || hasRes || hasLk || hasStl || hasCap || hasLm);
  const mixedSwitchBar = document.getElementById("mixed-region-rail-switch-bar");
  const wrapSimpleFilter = document.getElementById("wrap-simple-filter-st-region");
  const wrapAdvFilter = document.getElementById("wrap-adv-filter-st-region");
  if (mixedSwitchBar) mixedSwitchBar.classList.toggle("hidden", !showRegionFilterSwitch);
  if (wrapSimpleFilter) wrapSimpleFilter.classList.toggle("hidden", !hasR);
  if (wrapAdvFilter) wrapAdvFilter.classList.toggle("hidden", !hasR);

  // Sync Airport, Port, Reservoir & Lake Subtype Pills (counts + active visual state + deduplicated totals)
  if (typeof countPoisBySubType === "function" && typeof countUniquePoisForSubTypes === "function") {
    const applyReg = Boolean(state.filterStationsByRegion && hasR);
    document.querySelectorAll(".poi-subtype-btn").forEach((card) => {
      const cat = card.getAttribute("data-poi-cat");
      const sub = card.getAttribute("data-poi-sub");
      const activeSet = typeof getEnabledSubTypesForCategory === "function" ? getEnabledSubTypesForCategory(cat) : null;
      const isOn = Boolean(activeSet && activeSet.has(sub));
      const cnt = countPoisBySubType(cat, sub, applyReg);
      card.setAttribute("data-state", isOn ? "on" : "off");
      const unionBtn = card.querySelector(".geo-union-btn");
      if (unionBtn) unionBtn.setAttribute("aria-checked", isOn ? "true" : "false");
      const stateEl = card.querySelector(".poi-sub-state");
      if (stateEl) stateEl.textContent = isOn ? "✓" : "+";
      const cntEl = card.querySelector(".poi-sub-count");
      if (cntEl) cntEl.textContent = String(cnt);
    });

    const apUnique = countUniquePoisForSubTypes("airport", state.airportSubTypes, applyReg);
    const ptUnique = countUniquePoisForSubTypes("port", state.portSubTypes, applyReg);
    const resUnique = countUniquePoisForSubTypes("reservoir", state.reservoirSubTypes, applyReg);
    const lkUnique = countUniquePoisForSubTypes("lake", state.lakeSubTypes, applyReg);
    const stlUnique = countUniquePoisForSubTypes("settlement", state.settlementSubTypes, applyReg);
    ["simple-airport-total-badge", "adv-airport-total-badge"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = `去重總計：${apUnique} 座`;
    });
    ["simple-port-total-badge", "adv-port-total-badge"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = `去重總計：${ptUnique} 座`;
    });
    ["simple-reservoir-total-badge", "adv-reservoir-total-badge"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = `已選：${resUnique} 座`;
    });
    ["simple-lake-total-badge", "adv-lake-total-badge"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = `已選：${lkUnique} 座`;
    });
    ["simple-settlement-total-badge", "adv-settlement-total-badge"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = `已選：${stlUnique} 處`;
    });

    const advHint = document.getElementById("simple-port-adv-hint");
    if (advHint) {
      const advOn = ["fishery_cat2", "fishery_cat2_other", "industrial", "petro_lng"]
        .filter((k) => state.portSubTypes && state.portSubTypes.has(k))
        .map((k) => (getPoiSubTypeMeta("port", k) || {}).shortLabel || k);
      advHint.textContent = advOn.length > 0 ? `已含進階港類：${advOn.join("、")}` : "";
      advHint.classList.toggle("hidden", advOn.length === 0);
    }
    const resAdvHint = document.getElementById("simple-reservoir-adv-hint");
    if (resAdvHint) {
      const advOn = ["res_other", "res_offshore"]
        .filter((k) => state.reservoirSubTypes && state.reservoirSubTypes.has(k))
        .map((k) => (getPoiSubTypeMeta("reservoir", k) || {}).shortLabel || k);
      resAdvHint.textContent = advOn.length > 0 ? `已含進階水庫：${advOn.join("、")}` : "";
      resAdvHint.classList.toggle("hidden", advOn.length === 0);
    }
    const lkAdvHint = document.getElementById("simple-lake-adv-hint");
    if (lkAdvHint) {
      const hasAlpine = Boolean(state.lakeSubTypes && state.lakeSubTypes.has("lake_alpine"));
      lkAdvHint.textContent = hasAlpine ? "已含高山秘境湖泊" : "";
      lkAdvHint.classList.toggle("hidden", !hasAlpine);
    }
    const stlAdvHint = document.getElementById("simple-settlement-adv-hint");
    if (stlAdvHint) {
      const hasHist = Boolean(state.settlementSubTypes && state.settlementSubTypes.has("historic_oaza"));
      stlAdvHint.textContent = hasHist ? "已含歷史大字與傳統部落" : "";
      stlAdvHint.classList.toggle("hidden", !hasHist);
    }
  }

  ["chk-mixed-filter-station-region", "chk-simple-filter-station-region", "chk-adv-filter-station-region"].forEach((cid) => {
    const el = document.getElementById(cid);
    if (el) el.checked = Boolean(state.filterStationsByRegion);
  });

  const supportedDiffs = new Set(
    Array.isArray(features.supportedDifficulties) && features.supportedDifficulties.length > 0
      ? features.supportedDifficulties
      : ["casual"]
  );
  const diffCard = document.getElementById("difficulty-selector-card");
  if (diffCard) {
    diffCard.classList.toggle("hidden", supportedDiffs.size <= 1);
  }
  let visibleDiffCount = 0;
  document.querySelectorAll(".diff-btn").forEach((btn) => {
    const d = btn.getAttribute("data-diff");
    const isCurrent = d === state.difficulty;
    const isHidden = !supportedDiffs.has(d);
    if (!isHidden) visibleDiffCount++;
    const hiddenClass = isHidden ? " hidden" : "";
    const diffMeta = _DIFF_SHORT_META[d] || { activeClass: "bg-sky-500/20 border-sky-400/80 text-white shadow" };
    btn.className = isCurrent
      ? `diff-btn min-h-[42px] p-2 rounded-xl border transition ${diffMeta.activeClass} text-center${hiddenClass}`
      : `diff-btn min-h-[42px] p-2 rounded-xl border border-slate-700/80 bg-slate-900/60 hover:bg-slate-800 text-slate-300 transition text-center${hiddenClass}`;
  });
  const diffGrid = document.getElementById("difficulty-buttons-grid");
  if (diffGrid) {
    const cnt = visibleDiffCount || supportedDiffs.size;
    diffGrid.className =
      cnt === 2
        ? "grid grid-cols-2 gap-2"
        : cnt === 3
        ? "grid grid-cols-3 gap-2"
        : "grid grid-cols-2 sm:grid-cols-4 gap-2";
  }
  renderMapPackLevelsBarUI();
  renderPerPackDifficultyUI();

  document.querySelectorAll(".playmode-btn").forEach((btn) => {
    const isCurrent = btn.getAttribute("data-playmode") === state.playMode;
    btn.className = isCurrent
      ? "playmode-btn min-h-[54px] px-2 py-2 rounded-2xl border transition flex flex-col items-center justify-center gap-0.5 text-center bg-sky-500/20 border-sky-400/80 text-white shadow"
      : "playmode-btn min-h-[54px] px-2 py-2 rounded-2xl border border-slate-700/90 bg-slate-950/90 text-slate-200 hover:bg-slate-800 transition flex flex-col items-center justify-center gap-0.5 text-center";
  });

  const satPanel = document.getElementById("satellite-quiz-options-panel");
  if (satPanel) {
    satPanel.classList.toggle("hidden", state.playMode !== "satellite_quiz");
  }
  document.querySelectorAll(".satellite-style-btn").forEach((btn) => {
    const st = btn.getAttribute("data-sat-style");
    const isCur = st === (state.satelliteStyle || "day");
    btn.className = isCur
      ? "satellite-style-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border transition bg-sky-500/20 border-sky-400/80 text-white shadow"
      : "satellite-style-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 transition";
  });
  const chkSatLock = document.getElementById("chk-satellite-lock-viewport");
  if (chkSatLock) {
    chkSatLock.checked = Boolean(state.satelliteLockViewport);
  }
  const chkSatNoAuto = document.getElementById("chk-satellite-disable-auto-match");
  if (chkSatNoAuto) {
    chkSatNoAuto.checked = state.satelliteDisableAutoMatch !== false;
  }
  const chkSatAttemptLimit = document.getElementById("chk-satellite-attempt-limit");
  if (chkSatAttemptLimit) {
    chkSatAttemptLimit.checked = state.satelliteAttemptLimitEnabled !== false;
  }
  const inputSatAttemptLimit = document.getElementById("input-satellite-attempt-limit");
  const wrapSatAttemptLimit = document.getElementById("wrap-satellite-attempt-limit-input");
  const satAttVal = Math.max(1, Math.min(50, parseInt(state.satelliteAttemptLimit, 10) || 5));
  if (inputSatAttemptLimit && String(inputSatAttemptLimit.value) !== String(satAttVal)) {
    inputSatAttemptLimit.value = String(satAttVal);
  }
  if (inputSatAttemptLimit) {
    inputSatAttemptLimit.disabled = state.satelliteAttemptLimitEnabled === false;
  }
  if (wrapSatAttemptLimit) {
    wrapSatAttemptLimit.classList.toggle("opacity-45", state.satelliteAttemptLimitEnabled === false);
  }
  const chkSatWrongPen = document.getElementById("chk-satellite-wrong-penalty");
  if (chkSatWrongPen) {
    chkSatWrongPen.checked = Boolean(state.satelliteWrongPenaltyEnabled);
  }
  const inputSatWrongPen = document.getElementById("input-satellite-wrong-penalty");
  const wrapSatWrongPen = document.getElementById("wrap-satellite-wrong-penalty-input");
  const satPenVal = Math.max(10, Math.min(1000, parseInt(state.satelliteWrongPenaltyPoints, 10) || 100));
  if (inputSatWrongPen && String(inputSatWrongPen.value) !== String(satPenVal)) {
    inputSatWrongPen.value = String(satPenVal);
  }
  if (wrapSatWrongPen) {
    wrapSatWrongPen.classList.toggle("hidden", !state.satelliteWrongPenaltyEnabled);
  }
  if (typeof syncAutoSubmitLockUI === "function") {
    syncAutoSubmitLockUI();
  }
  const satNightNotice = document.getElementById("satellite-night-town-notice");
  if (satNightNotice) {
    const showNotice =
      state.playMode === "satellite_quiz" &&
      state.difficulty !== "county_only" &&
      (state.satelliteStyle === "night" || state.satelliteStyle === "hybrid");
    satNightNotice.classList.toggle("hidden", !showNotice);
  }

  const pinPanel = document.getElementById("pindrop-quiz-options-panel");
  if (pinPanel) {
    pinPanel.classList.toggle("hidden", state.playMode !== "pin_drop");
  }
  document.querySelectorAll(".pindrop-rounds-btn").forEach((btn) => {
    const r = parseInt(btn.getAttribute("data-pindrop-rounds"), 10);
    const isCur = r === (Number.isFinite(Number(state.pinDropRounds)) ? Number(state.pinDropRounds) : 10);
    btn.className = isCur
      ? "pindrop-rounds-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border transition bg-sky-500/20 border-sky-400/80 text-white shadow"
      : "pindrop-rounds-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 transition";
  });
  document.querySelectorAll(".pindrop-layer-btn").forEach((btn) => {
    const lk = btn.getAttribute("data-pindrop-layer");
    const isCur = lk === (state.pinDropBaseLayer || "satellite");
    btn.className = isCur
      ? "pindrop-layer-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border transition bg-sky-500/20 border-sky-400/80 text-white shadow"
      : "pindrop-layer-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 transition";
  });
  const chkPinLockLayer = document.getElementById("chk-pindrop-lock-layer");
  if (chkPinLockLayer) {
    chkPinLockLayer.checked = Boolean(state.pinDropLockBaseLayer);
  }
  const chkPinTargetOutline = document.getElementById("chk-pindrop-show-target-outline");
  if (chkPinTargetOutline) {
    chkPinTargetOutline.checked = Boolean(state.pinDropShowTargetOutline);
  }
  const chkPinBorders = document.getElementById("chk-pindrop-show-borders");
  if (chkPinBorders) {
    chkPinBorders.checked = Boolean(state.pinDropShowBorders);
  }
  const chkPinHide = document.getElementById("chk-pindrop-hide-guessed");
  if (chkPinHide) {
    chkPinHide.checked = state.pinDropHideGuessed !== false;
  }
  const chkPinHideCounty = document.getElementById("chk-pindrop-hide-county");
  if (chkPinHideCounty) {
    chkPinHideCounty.checked = Boolean(state.pinDropHideCounty);
  }
  const chkPinRush = document.getElementById("chk-pindrop-countdown-rush");
  if (chkPinRush) {
    chkPinRush.checked = Boolean(state.questionCountdownEnabled);
  }
  const chkPinBonus = document.getElementById("chk-pindrop-countdown-bonus");
  if (chkPinBonus) {
    chkPinBonus.checked = state.pinDropCountdownBonus !== false;
  }
  const chkPinDblClick = document.getElementById("chk-pindrop-dblclick-submit");
  if (chkPinDblClick) {
    chkPinDblClick.checked = Boolean(state.pinDropDoubleClickSubmit);
  }
  const pinSecRow = document.getElementById("pindrop-countdown-sec-row");
  if (pinSecRow) {
    pinSecRow.classList.toggle("hidden", !state.questionCountdownEnabled);
  }

  const targetOptPanel = document.getElementById("target-quiz-options-panel");
  const isTargetQuizMode = state.playMode === "target_random" || state.playMode === "satellite_quiz";
  if (targetOptPanel) {
    targetOptPanel.classList.toggle("hidden", !isTargetQuizMode);
  }
  const curLimit = Math.max(0, parseInt(state.targetQuestionLimit, 10) || 0);
  document.querySelectorAll(".target-limit-btn").forEach((btn) => {
    const lim = parseInt(btn.getAttribute("data-target-limit"), 10);
    const isCur = lim === curLimit;
    btn.className = isCur
      ? "target-limit-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border transition bg-sky-500/20 border-sky-400/80 text-white shadow"
      : "target-limit-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 transition";
  });
  const limitInput = document.getElementById("input-target-question-limit");
  if (limitInput && document.activeElement !== limitInput) {
    limitInput.value = String(curLimit);
  }
  const chkAllowPass = document.getElementById("chk-allow-pass");
  if (chkAllowPass) {
    chkAllowPass.checked = state.allowPass !== false;
  }
  const chkTargetHide = document.getElementById("chk-target-hide-guessed");
  if (chkTargetHide) {
    chkTargetHide.checked = Boolean(state.hideGuessedOthers);
  }
  const chkTargetRush = document.getElementById("chk-target-countdown-rush");
  if (chkTargetRush) {
    chkTargetRush.checked = Boolean(state.questionCountdownEnabled);
  }
  const targetSecRow = document.getElementById("target-countdown-sec-row");
  if (targetSecRow) {
    targetSecRow.classList.toggle("hidden", !state.questionCountdownEnabled);
  }
  const curQcdSec = Math.max(3, parseInt(state.questionCountdownSec, 10) || 15);
  document.querySelectorAll(".question-countdown-sec-btn").forEach((btn) => {
    const sec = parseInt(btn.getAttribute("data-qcd-sec"), 10);
    const isCur = sec === curQcdSec;
    btn.className = isCur
      ? "question-countdown-sec-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border transition bg-sky-500/20 border-sky-400/80 text-white shadow"
      : "question-countdown-sec-btn px-2 py-0.5 rounded-lg text-[11px] font-bold border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 transition";
  });
  const curQcdMode = state.questionCountdownMode === "normal" ? "normal" : "rush";
  document.querySelectorAll(".question-countdown-mode-btn").forEach((btn) => {
    const mode = btn.getAttribute("data-qcd-mode");
    const isCur = mode === curQcdMode;
    btn.className = isCur
      ? "question-countdown-mode-btn px-2 py-0.5 rounded-md text-[11px] font-bold border transition bg-sky-500/20 border-sky-400/80 text-white shadow"
      : "question-countdown-mode-btn px-2 py-0.5 rounded-md text-[11px] font-bold border border-transparent text-slate-300 hover:text-white transition";
  });

  // Target hints toggle is ONLY relevant in target_random / target_click / satellite_quiz!
  const showTargetHintsToggle =
    state.playMode === "target_random" ||
    state.playMode === "target_click" ||
    state.playMode === "satellite_quiz";
  const wrapTargetHints = document.getElementById("wrap-allow-target-hints");
  if (wrapTargetHints) {
    wrapTargetHints.classList.toggle("hidden", !showTargetHintsToggle);
  }
  ["chk-allow-target-hints", "chk-room-allow-target-hints"].forEach((cid) => {
    const el = document.getElementById(cid);
    if (el) el.checked = Boolean(state.allowTargetHints);
  });

  if (typeof updateSuffixControlsUI === "function") updateSuffixControlsUI();

  // Compact 2-pill Timer Toggle + expandable countdown duration pills
  const isCountdown = state.timerMode === "down";
  const countdownOpts = document.getElementById("timer-countdown-options");
  if (countdownOpts) {
    countdownOpts.classList.toggle("hidden", !isCountdown);
  }
  const countdownToggleBtn = document.getElementById("btn-timer-mode-countdown");
  if (countdownToggleBtn) {
    countdownToggleBtn.className = isCountdown
      ? "min-h-[34px] py-1 px-3 rounded-lg text-xs font-bold border border-sky-400 bg-sky-500/20 text-white text-center transition"
      : "min-h-[34px] py-1 px-3 rounded-lg text-xs font-bold border border-transparent text-slate-300 hover:text-white text-center transition";
  }
  document.querySelectorAll(".hub-timer-btn").forEach((btn) => {
    const tMode = btn.getAttribute("data-timermode");
    const tSec = parseInt(btn.getAttribute("data-sec"), 10) || 0;
    const isCurrent =
      (state.timerMode === "up" && tMode === "up") ||
      (state.timerMode === "down" && tMode === "down" && state.countdownTotalSec === tSec);
    if (tMode === "up") {
      btn.className = isCurrent
        ? "hub-timer-btn min-h-[34px] py-1 px-3 rounded-lg text-xs font-bold border border-sky-400 bg-sky-500/20 text-white text-center transition"
        : "hub-timer-btn min-h-[34px] py-1 px-3 rounded-lg text-xs font-bold border border-transparent text-slate-300 hover:text-white text-center transition";
    } else {
      btn.className = isCurrent
        ? "hub-timer-btn min-h-[34px] py-1 px-2.5 rounded-lg text-xs font-bold border border-sky-400 bg-sky-500/20 text-white text-center transition"
        : "hub-timer-btn min-h-[34px] py-1 px-2.5 rounded-lg text-xs font-bold border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800 text-center transition";
    }
  });

  syncPackOptionsUI();
  syncScopeDrawerSummaryUI();
  updateSettingsHelpPopoverContent();
}

function setDifficulty(diff) {
  const features = _getActivePackFeatures();
  if (
    Array.isArray(features.supportedDifficulties) &&
    features.supportedDifficulties.length > 0 &&
    !features.supportedDifficulties.includes(diff)
  ) {
    syncConfigButtonsUI();
    return;
  }
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整難度！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (diff === state.difficulty) return;
    requestOrApplyConfigChange({ difficulty: diff }, "挑戰難度");
    return;
  }
  const activeIds =
    typeof getActiveMapPackIds === "function"
      ? getActiveMapPackIds()
      : [state.activeMapPackId || "tw_modern"];
  const prevSig =
    typeof _buildLevelsCacheSignature === "function"
      ? _buildLevelsCacheSignature(activeIds, state)
      : "";
  state.difficulty = diff;
  if (_syncPackAfterDifficultyChange(prevSig)) return;
  syncConfigButtonsUI();
  updateModeBadgeText();
  resetGame();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
  if (state.isHost && state.roomCode) {
    onHostSettingChange("挑戰難度");
  }
}

function setPlayMode(pm) {
  if (pm === "pin_drop" && (state.roomCode || state.roomId)) {
    setFeedback("📍 標座標模式目前僅支援單人遊玩！", "warn");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (pm === "study" && (state.roomCode || state.roomId || state.role === "spectator")) {
    setFeedback("📖 背題模式僅支援單人練習使用！", "warn");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整出題方式！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (pm === state.playMode) return;
    requestOrApplyConfigChange({ playMode: pm }, "出題方式");
    return;
  }
  const prevPlayMode = state.playMode;
  if (pm === "study" && prevPlayMode && prevPlayMode !== "study") {
    state.preStudyPlayMode = prevPlayMode;
  }
  state.playMode = pm;
  state.targetId = null;
  state.targetStationKey = null;
  state.targetPoiId = null;
  state.hintLevel = 0;
  state.satelliteOutlineRevealed = false;
  state.satelliteCurrentAttempts = 0;
  if (prevPlayMode !== pm && (pm === "satellite_quiz" || prevPlayMode === "satellite_quiz")) {
    state.satellitePenaltyTotal = 0;
    state.satelliteScore = 0;
  }
  if (prevPlayMode === "pin_drop" && pm !== "pin_drop" && typeof restorePinDropEnvironment === "function") {
    restorePinDropEnvironment();
  }
  if (pm !== "satellite_quiz" && typeof clearSatelliteTargetMarker === "function") {
    clearSatelliteTargetMarker();
  }
  if (prevPlayMode === "satellite_quiz" && pm !== "satellite_quiz") {
    _unlockMapViewportToPack({ restoreLayers: true, clearMarker: true });
  }
  syncConfigButtonsUI();
  updateModeBadgeText();
  if (pm === "study") {
    if (typeof applyStudyModeReveals === "function") {
      applyStudyModeReveals();
    }
  } else if (prevPlayMode === "study") {
    resetGame();
  } else if (pm === "pin_drop" && typeof startPinDropGame === "function") {
    startPinDropGame();
  } else if (pm === "target_random" || pm === "satellite_quiz") {
    pickNextTargetRegion();
  } else {
    if (typeof updateRoadAndRailwayTileOverlays === "function") updateRoadAndRailwayTileOverlays();
    updateTargetBannerUI();
    refreshAllPolygonStyles();
  }
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
  if (state.isHost && state.roomCode) {
    onHostSettingChange("出題方式");
  }
}

function toggleStudyMode() {
  if (state.role === "spectator" || state.roomCode || state.roomId) {
    setFeedback("📖 背題模式僅支援單人練習使用！", "warn");
    playTone("error");
    return;
  }
  if (state.playMode === "study") {
    const returnMode =
      state.preStudyPlayMode && state.preStudyPlayMode !== "study" ? state.preStudyPlayMode : "free";
    setPlayMode(returnMode);
  } else {
    setPlayMode("study");
  }
}

function setTargetQuestionLimit(val) {
  const parsed = Math.max(0, Math.min(999, parseInt(val, 10) || 0));
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整題數限制！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  const prevLimit = Math.max(0, parseInt(state.targetQuestionLimit, 10) || 0);
  // N-question mode defaults to hiding already-guessed blocks; returning to 0 (全部) defaults to showing them
  let nextHideGuessed = Boolean(state.hideGuessedOthers);
  if (prevLimit === 0 && parsed > 0) {
    nextHideGuessed = true;
  } else if (prevLimit > 0 && parsed === 0) {
    nextHideGuessed = false;
  }

  if (state.isHost && state.roomCode) {
    if (parsed === prevLimit && nextHideGuessed === Boolean(state.hideGuessedOthers)) return;
    requestOrApplyConfigChange(
      { targetQuestionLimit: parsed, hideGuessedOthers: nextHideGuessed },
      "題數限制"
    );
    return;
  }
  state.targetQuestionLimit = parsed;
  state.hideGuessedOthers = nextHideGuessed;
  syncConfigButtonsUI();
  if (state.playMode === "target_random" || state.playMode === "satellite_quiz") {
    resetGame();
  } else {
    if (typeof refreshAllPolygonStyles === "function") refreshAllPolygonStyles();
    if (typeof renderSmartLabelsAndLeaderLines === "function") renderSmartLabelsAndLeaderLines();
  }
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setQuestionCountdownEnabled(enabled) {
  const nextVal = Boolean(enabled);
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整倒數搶答設定！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (nextVal === Boolean(state.questionCountdownEnabled)) return;
    requestOrApplyConfigChange({ questionCountdownEnabled: nextVal }, "倒數搶答");
    return;
  }
  state.questionCountdownEnabled = nextVal;
  syncConfigButtonsUI();
  if (nextVal) {
    if (typeof startQuestionCountdown === "function") startQuestionCountdown();
  } else {
    if (typeof stopQuestionCountdown === "function") stopQuestionCountdown();
  }
  if (state.playMode === "pin_drop" && typeof updatePinDropBannerAndDockUI === "function") {
    updatePinDropBannerAndDockUI();
    if (typeof updateScoreAndProgressUI === "function") updateScoreAndProgressUI();
  }
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setQuestionCountdownSec(sec) {
  const parsed = Math.max(3, Math.min(120, parseInt(sec, 10) || 15));
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整倒數秒數！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (parsed === (parseInt(state.questionCountdownSec, 10) || 15)) return;
    requestOrApplyConfigChange({ questionCountdownSec: parsed }, "倒數秒數");
    return;
  }
  state.questionCountdownSec = parsed;
  syncConfigButtonsUI();
  if (state.questionCountdownEnabled && typeof startQuestionCountdown === "function") {
    startQuestionCountdown();
  }
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setQuestionCountdownMode(mode) {
  const nextMode = mode === "normal" ? "normal" : "rush";
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可切換倒數模式！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (nextMode === (state.questionCountdownMode === "normal" ? "normal" : "rush")) return;
    requestOrApplyConfigChange({ questionCountdownMode: nextMode }, "倒數模式");
    return;
  }
  state.questionCountdownMode = nextMode;
  syncConfigButtonsUI();
  if (state.questionCountdownEnabled && typeof startQuestionCountdown === "function") {
    startQuestionCountdown();
  }
  if (state.playMode === "pin_drop" && typeof updatePinDropBannerAndDockUI === "function") {
    updatePinDropBannerAndDockUI();
    if (typeof updateScoreAndProgressUI === "function") updateScoreAndProgressUI();
  }
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setAllowPass(allowed) {
  const nextVal = Boolean(allowed);
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整略過 (Pass) 設定！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (nextVal === Boolean(state.allowPass)) return;
    requestOrApplyConfigChange({ allowPass: nextVal }, "略過開關");
    return;
  }
  state.allowPass = nextVal;
  syncConfigButtonsUI();
  if (typeof updateTargetBannerUI === "function") updateTargetBannerUI();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setHideGuessedOthers(hidden) {
  const nextVal = Boolean(hidden);
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整隱藏已猜地區設定！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (nextVal === Boolean(state.hideGuessedOthers)) return;
    requestOrApplyConfigChange({ hideGuessedOthers: nextVal }, "隱藏已猜地區");
    return;
  }
  state.hideGuessedOthers = nextVal;
  syncConfigButtonsUI();
  if (typeof refreshAllPolygonStyles === "function") refreshAllPolygonStyles();
  if (typeof refreshPoiMapLayer === "function") refreshPoiMapLayer();
  if (typeof updateRoadAndRailwayTileOverlays === "function") updateRoadAndRailwayTileOverlays();
  if (typeof renderSmartLabelsAndLeaderLines === "function") renderSmartLabelsAndLeaderLines();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setSatelliteStyle(styleKey) {
  if (!["day", "night", "hybrid"].includes(styleKey)) return;
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整衛星影像風格！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (styleKey === state.satelliteStyle) return;
    requestOrApplyConfigChange({ satelliteStyle: styleKey }, "衛星影像風格");
    return;
  }
  state.satelliteStyle = styleKey;
  syncConfigButtonsUI();
  if (state.playMode === "satellite_quiz") {
    state.satelliteActiveQuestionStyle =
      typeof resolveSatelliteQuestionStyle === "function"
        ? resolveSatelliteQuestionStyle(state.difficulty, state.satelliteStyle)
        : styleKey === "night"
        ? "night"
        : "day";
    if (typeof setMapBaseLayer === "function") {
      setMapBaseLayer(state.satelliteActiveQuestionStyle === "night" ? "satellite_night" : "satellite", true);
    }
    updateTargetBannerUI();
  }
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setSatelliteLockViewport(locked) {
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整衛星視野鎖定！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  const nextVal = Boolean(locked);
  if (state.isHost && state.roomCode) {
    if (nextVal === state.satelliteLockViewport) return;
    requestOrApplyConfigChange({ satelliteLockViewport: nextVal }, "衛星視野鎖定");
    return;
  }
  state.satelliteLockViewport = nextVal;
  syncConfigButtonsUI();
  if (state.playMode === "satellite_quiz" && !state.isGameOver) {
    if (!nextVal) {
      _unlockMapViewportToPack({ restoreLayers: false });
    } else if (state.targetId) {
      const pickObj = state.difficulty === "county_only"
        ? _getActivePackGroupByName(state.targetId)
        : _getActivePackItems().find((t) => t.id === state.targetId);
      if (pickObj && typeof applySatelliteTargetViewport === "function") {
        applySatelliteTargetViewport(pickObj);
      }
    }
    updateTargetBannerUI();
  }
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function isAutoSubmitAllowedNow() {
  if (state.playMode === "satellite_quiz" && state.satelliteDisableAutoMatch) {
    return false;
  }
  const chk = document.getElementById("chk-auto-submit");
  return Boolean(chk && chk.checked);
}

function syncAutoSubmitLockUI() {
  const chkAuto = document.getElementById("chk-auto-submit");
  const wrapAuto = document.getElementById("wrap-chk-auto-submit");
  const lblAuto = document.getElementById("lbl-auto-submit-text");
  const answerInput = document.getElementById("answer-input");
  const lockedOff = Boolean(state.playMode === "satellite_quiz" && state.satelliteDisableAutoMatch);

  if (chkAuto) {
    if (lockedOff) {
      if (state._savedAutoSubmitChecked === null || state._savedAutoSubmitChecked === undefined) {
        state._savedAutoSubmitChecked = Boolean(chkAuto.checked);
      }
      chkAuto.checked = false;
      chkAuto.disabled = true;
    } else {
      chkAuto.disabled = false;
      if (state._savedAutoSubmitChecked !== null && state._savedAutoSubmitChecked !== undefined) {
        chkAuto.checked = Boolean(state._savedAutoSubmitChecked);
        state._savedAutoSubmitChecked = null;
      }
    }
  }
  if (wrapAuto) {
    wrapAuto.classList.toggle("opacity-60", lockedOff);
    wrapAuto.classList.toggle("cursor-not-allowed", lockedOff);
    wrapAuto.classList.toggle("cursor-pointer", !lockedOff);
    if (typeof wrapAuto.setAttribute === "function") {
      wrapAuto.setAttribute(
        "data-tip",
        lockedOff
          ? "衛星模式已關閉自動匹配，所有答案皆需按 Enter 送出（可於模式設定中單獨開啟）"
          : "開啟時，注音按下Enter確認組字後即自動比對答案"
      );
    }
  }
  if (lblAuto) {
    lblAuto.textContent = lockedOff ? "自動判定（需按Enter）" : "自動判定";
  }
  if (answerInput && state.role !== "spectator") {
    const curPh = String(answerInput.placeholder || "");
    if (lockedOff) {
      answerInput.placeholder = "輸入答案後按 Enter 送出（衛星模式不自動匹配）";
    } else if (!curPh || curPh.includes("衛星模式不自動匹配")) {
      answerInput.placeholder = "輸入行政區或車站名稱（注音選字Enter完成後自動判定）";
    }
  }
}

function setSatelliteDisableAutoMatch(disabled) {
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整衛星模式自動匹配設定！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  const nextVal = Boolean(disabled);
  if (state.isHost && state.roomCode) {
    if (nextVal === Boolean(state.satelliteDisableAutoMatch)) return;
    requestOrApplyConfigChange({ satelliteDisableAutoMatch: nextVal }, "衛星模式不自動匹配");
    return;
  }
  state.satelliteDisableAutoMatch = nextVal;
  syncConfigButtonsUI();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setSatelliteAttemptLimitEnabled(enabled) {
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整單題輸入上限開關！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  const nextVal = Boolean(enabled);
  if (state.isHost && state.roomCode) {
    if (nextVal === Boolean(state.satelliteAttemptLimitEnabled)) return;
    requestOrApplyConfigChange({ satelliteAttemptLimitEnabled: nextVal }, "單題輸入上限開關");
    return;
  }
  state.satelliteAttemptLimitEnabled = nextVal;
  if (!nextVal) state.satelliteCurrentAttempts = 0;
  syncConfigButtonsUI();
  if (typeof updateTargetBannerUI === "function") updateTargetBannerUI();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setSatelliteAttemptLimit(val) {
  const parsed = Math.max(1, Math.min(50, parseInt(val, 10) || 5));
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整單題輸入上限次數！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (parsed === (parseInt(state.satelliteAttemptLimit, 10) || 5)) return;
    requestOrApplyConfigChange({ satelliteAttemptLimit: parsed }, "單題輸入上限次數");
    return;
  }
  state.satelliteAttemptLimit = parsed;
  syncConfigButtonsUI();
  if (typeof updateTargetBannerUI === "function") updateTargetBannerUI();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setSatelliteWrongPenaltyEnabled(enabled) {
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整衛星模式輸入錯誤扣分！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  const nextVal = Boolean(enabled);
  if (state.isHost && state.roomCode) {
    if (nextVal === Boolean(state.satelliteWrongPenaltyEnabled)) return;
    requestOrApplyConfigChange({ satelliteWrongPenaltyEnabled: nextVal }, "輸入錯誤扣分開關");
    return;
  }
  state.satelliteWrongPenaltyEnabled = nextVal;
  syncConfigButtonsUI();
  if (typeof updateTargetBannerUI === "function") updateTargetBannerUI();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function setSatelliteWrongPenaltyPoints(val) {
  const parsed = Math.max(10, Math.min(1000, parseInt(val, 10) || 100));
  if (!canLocalModifyGameConfig()) {
    setFeedback("🔒 僅房主可調整錯誤扣分分數！", "error");
    playTone("error");
    syncConfigButtonsUI();
    return;
  }
  if (state.isHost && state.roomCode) {
    if (parsed === (parseInt(state.satelliteWrongPenaltyPoints, 10) || 100)) return;
    requestOrApplyConfigChange({ satelliteWrongPenaltyPoints: parsed }, "錯誤扣分分數");
    return;
  }
  state.satelliteWrongPenaltyPoints = parsed;
  syncConfigButtonsUI();
  if (typeof updateTargetBannerUI === "function") updateTargetBannerUI();
  if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
}

function updateModeBadgeText() {
  const groups = _getActivePackGroups();
  const unitLabels = _getActivePackUnitLabels();
  const diffNames = {
    casual: "休閒",
    county_only: `${groups.length}${unitLabels.group}`,
    hard_suffix: "後綴",
    hard_full: "困難全名",
    master_hierarchy: "三階困難"
  };
  const pill = document.getElementById("current-mode-pill");
  if (pill) {
    const activeIds = typeof getActiveMapPackIds === "function" ? getActiveMapPackIds() : [state.activeMapPackId || "tw_modern"];
    const diffLabel =
      activeIds.length > 1 && state.packDifficultyMode === "max_per_pack"
        ? "⚡各圖最難"
        : activeIds.length > 1 && state.packDifficultyMode === "custom"
        ? "🎛️各自難度"
        : (diffNames[state.difficulty] || "休閒");
    const rawPill = state.playMode === "study" ? "📖 背題" : diffLabel;
    pill.textContent = typeof translateUiString === "function" ? translateUiString(rawPill) : rawPill;
  }
}

function countUniqueStationsForLines(lineIdSet, applyRegionFilter = true) {
  if (typeof buildStationsFromLineSet === "function") {
    return buildStationsFromLineSet(lineIdSet, applyRegionFilter).length;
  }
  const seen = new Set();
  TAIWAN_SELECTABLE_LINES.forEach((line) => {
    if (line.isHighway || !lineIdSet.has(line.id)) return;
    line.stations.forEach((st) => {
      const base = cleanStationBaseName(st[0]);
      seen.add(`${line.stKind}_${base}_${st[1].toFixed(2)}_${st[2].toFixed(2)}`);
    });
  });
  return seen.size;
}

// Shared MVC Line Checklist Renderer
function renderLineChecklistView(containerEl, selectedSet, includeHighways, accentTheme, onChangeCallback) {
  if (!containerEl) return;
  containerEl.replaceChildren();

  const selectableLines =
    typeof getSelectableLinesForActivePack === "function"
      ? getSelectableLinesForActivePack()
      : TAIWAN_SELECTABLE_LINES;
  const groups = new Map();
  selectableLines.forEach((l) => {
    if (!includeHighways && l.isHighway) return;
    if (!groups.has(l.group)) groups.set(l.group, []);
    groups.get(l.group).push(l);
  });

  const tplGroup = document.getElementById("tpl-line-group-card");
  const tplItem = document.getElementById("tpl-line-check-item");

  groups.forEach((lines, groupTitle) => {
    if (!tplGroup || !tplGroup.content) return;
    const card = tplGroup.content.firstElementChild.cloneNode(true);
    const allChecked = lines.every((l) => selectedSet.has(l.id));

    const gTitleEl = card.querySelector(".group-title");
    const gBtnEl = card.querySelector(".group-toggle-btn");
    const itemsGrid = card.querySelector(".group-items-grid");

    if (gTitleEl) gTitleEl.textContent = `${groupTitle} (${lines.length}線)`;
    if (gBtnEl) {
      gBtnEl.textContent = allChecked ? "取消本類" : "全選本類";
      gBtnEl.className = "group-toggle-btn text-[11px] text-sky-400 hover:text-sky-300 font-semibold";
      gBtnEl.addEventListener("click", () => {
        onChangeCallback(lines.map((l) => l.id), !allChecked);
      });
    }

    if (itemsGrid && tplItem && tplItem.content) {
      lines.forEach((l) => {
        const checked = selectedSet.has(l.id);
        const item = tplItem.content.firstElementChild.cloneNode(true);
        item.className = `flex items-center gap-2 p-1.5 rounded-xl border cursor-pointer transition ${
          checked
            ? "bg-sky-500/15 border-sky-400/60 text-white"
            : "bg-slate-950/60 border-slate-800 text-slate-400"
        }`;
        const chk = item.querySelector(".line-chk");
        const dot = item.querySelector(".line-dot");
        const nameSpan = item.querySelector(".line-name");
        const lineTitle = typeof getLineDisplayName === "function" ? getLineDisplayName(l) : l.name;

        if (chk) {
          chk.checked = checked;
          chk.addEventListener("change", (ev) => {
            onChangeCallback([l.id], ev.target.checked);
          });
        }
        if (dot) dot.style.background = l.color;
        if (nameSpan) {
          if (l.isHighway) {
            nameSpan.textContent = lineTitle;
          } else if (
            !includeHighways &&
            typeof shouldFilterStationsByRegion === "function" &&
            shouldFilterStationsByRegion()
          ) {
            const inReg = countUniqueStationsForLines(new Set([l.id]), true);
            nameSpan.textContent = `${lineTitle} (區域內 ${inReg}/${l.stations.length}站)`;
            if (inReg === 0) item.classList.add("opacity-50");
          } else {
            nameSpan.textContent = `${lineTitle} (${l.stations.length}站)`;
          }
        }
        itemsGrid.appendChild(item);
      });
    }
    containerEl.appendChild(card);
  });
}

// ============================================================================
// SIMPLE & ADVANCED PRESET DEFINITIONS
// ============================================================================
const SIMPLE_REGION_MAP = {
  all: () => ALL_TOWNS.map((t) => t.id),
  north: () => ALL_TOWNS.filter((t) => ["臺北市", "新北市", "基隆市", "新竹市", "桃園市", "新竹縣", "宜蘭縣"].includes(t.countyName)).map((t) => t.id),
  central: () => ALL_TOWNS.filter((t) => ["苗栗縣", "臺中市", "彰化縣", "南投縣", "雲林縣"].includes(t.countyName)).map((t) => t.id),
  south: () => ALL_TOWNS.filter((t) => ["嘉義市", "嘉義縣", "臺南市", "高雄市", "屏東縣", "澎湖縣"].includes(t.countyName)).map((t) => t.id),
  east: () => ALL_TOWNS.filter((t) => ["花蓮縣", "臺東縣"].includes(t.countyName)).map((t) => t.id),
  islands: () => ALL_TOWNS.filter((t) => ["澎湖縣", "金門縣", "連江縣"].includes(t.countyName)).map((t) => t.id),
  mountain: () => ALL_TOWNS.filter((t) => TAIWAN_MOUNTAIN_SET.has(t.fullCountyTown)).map((t) => t.id),
  west_plain: () => ALL_TOWNS.filter((t) => TAIWAN_WEST_PLAIN_SET.has(t.fullCountyTown)).map((t) => t.id),
  east_plain: () => ALL_TOWNS.filter((t) => typeof TAIWAN_EAST_PLAIN_SET !== "undefined" && TAIWAN_EAST_PLAIN_SET.has(t.fullCountyTown)).map((t) => t.id),
  west_coast: () => ALL_TOWNS.filter((t) => TAIWAN_WEST_COAST_SET.has(t.fullCountyTown)).map((t) => t.id),
  east_coast: () => ALL_TOWNS.filter((t) => TAIWAN_EAST_COAST_SET.has(t.fullCountyTown)).map((t) => t.id)
};

const SIMPLE_STATION_MAP = {
  all_mrt: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id.startsWith("mrt_")).map((l) => l.id),
  tra_all: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id.startsWith("tra_")).map((l) => l.id),
  tpemrt: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && (l.id.startsWith("mrt_tpe_") || l.id.startsWith("mrt_ntpc_"))).map((l) => l.id),
  tymrt: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id === "mrt_ty_a").map((l) => l.id),
  khmrt: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id.startsWith("mrt_kh_")).map((l) => l.id),
  tcmrt: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id === "mrt_tc_g").map((l) => l.id),
  thsr: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id === "thsr_main").map((l) => l.id),
  tra_coast: () => ["tra_coast"],
  tra_mountain: () => ["tra_mountain"],
  tra_west_main: () => ["tra_west_n", "tra_mountain", "tra_coast", "tra_chengzhui", "tra_west_s", "tra_pingtung"],
  tra_east_main: () => ["tra_yilan", "tra_north_link", "tra_taitung", "tra_south_link"],
  all_main: () =>
    TAIWAN_SELECTABLE_LINES.filter(
      (l) => !l.isHighway && !l.id.startsWith("gon_") && !l.id.startsWith("for_") && !l.id.startsWith("sug_")
    ).map((l) => l.id)
};

function getDefaultStationQuizLines() {
  const selectableLines =
    typeof getSelectableLinesForActivePack === "function"
      ? getSelectableLinesForActivePack()
      : TAIWAN_SELECTABLE_LINES;
  if (!_uiIsTaiwanModernPack()) {
    return selectableLines.filter((l) => !l.isHighway).map((l) => l.id);
  }
  const traMain = [...SIMPLE_STATION_MAP.tra_west_main(), ...SIMPLE_STATION_MAP.tra_east_main()];
  const allMrt = TAIWAN_SELECTABLE_LINES
    .filter((l) => !l.isHighway && l.id.startsWith("mrt_"))
    .map((l) => l.id);
  return Array.from(new Set([...traMain, ...allMrt]));
}

const REGION_PRESETS = [
  { id: "btn-scope-all", getTownIds: SIMPLE_REGION_MAP.all },
  { id: "btn-scope-west", getTownIds: () => ALL_TOWNS.filter((t) => TAIWAN_WEST_COUNTY_SET.has(t.countyName)).map((t) => t.id) },
  { id: "btn-scope-six", getTownIds: () => ALL_TOWNS.filter((t) => t.isSpecial).map((t) => t.id) },
  { id: "btn-scope-north", getTownIds: SIMPLE_REGION_MAP.north },
  { id: "btn-scope-central", getTownIds: SIMPLE_REGION_MAP.central },
  { id: "btn-scope-south", getTownIds: SIMPLE_REGION_MAP.south },
  { id: "btn-scope-east", getTownIds: SIMPLE_REGION_MAP.east },
  { id: "btn-scope-mountain", getTownIds: SIMPLE_REGION_MAP.mountain },
  { id: "btn-scope-west-plain", getTownIds: SIMPLE_REGION_MAP.west_plain },
  { id: "btn-scope-east-plain", getTownIds: SIMPLE_REGION_MAP.east_plain },
  { id: "btn-scope-west-coast", getTownIds: () => ALL_TOWNS.filter((t) => TAIWAN_WEST_COAST_SET.has(t.fullCountyTown)).map((t) => t.id) },
  { id: "btn-scope-east-coast", getTownIds: () => ALL_TOWNS.filter((t) => TAIWAN_EAST_COAST_SET.has(t.fullCountyTown)).map((t) => t.id) },
  { id: "btn-scope-islands", getTownIds: SIMPLE_REGION_MAP.islands }
];

const STATION_PRESETS = [
  { id: "btn-qst-tpemrt", getLineIds: SIMPLE_STATION_MAP.tpemrt },
  { id: "btn-qst-khmrt", getLineIds: SIMPLE_STATION_MAP.khmrt },
  { id: "btn-qst-tcmrt", getLineIds: SIMPLE_STATION_MAP.tcmrt },
  { id: "btn-qst-tymrt", getLineIds: SIMPLE_STATION_MAP.tymrt },
  { id: "btn-qst-allmrt", getLineIds: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id.startsWith("mrt_")).map((l) => l.id) },
  { id: "btn-qst-lrt", getLineIds: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id.startsWith("lrt_")).map((l) => l.id) },
  { id: "btn-qst-tra-coast", getLineIds: SIMPLE_STATION_MAP.tra_coast },
  { id: "btn-qst-tra-mountain", getLineIds: SIMPLE_STATION_MAP.tra_mountain },
  { id: "btn-qst-tra-west", getLineIds: SIMPLE_STATION_MAP.tra_west_main },
  { id: "btn-qst-tra-east", getLineIds: SIMPLE_STATION_MAP.tra_east_main },
  { id: "btn-qst-tra-branch", getLineIds: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && ["tra_pingxi", "tra_neiwan", "tra_jiji", "tra_shalun", "tra_chengzhui"].includes(l.id)).map((l) => l.id) },
  { id: "btn-qst-tra-all", getLineIds: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && l.id.startsWith("tra_")).map((l) => l.id) },
  { id: "btn-qst-thsr", getLineIds: SIMPLE_STATION_MAP.thsr },
  { id: "btn-qst-main-all", getLineIds: SIMPLE_STATION_MAP.all_main },
  { id: "btn-qst-heritage", getLineIds: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway && (l.id.startsWith("for_") || l.id.startsWith("sug_") || l.id.startsWith("gon_"))).map((l) => l.id) },
  { id: "btn-qst-all", getLineIds: () => TAIWAN_SELECTABLE_LINES.filter((l) => !l.isHighway).map((l) => l.id) }
];

function applyRegionScopeSelection(targetTownIds, isMultiSelect = false) {
  if (!canLocalModifyGameConfig()) return;
  const activeItems = _getActivePackEligibleItems();
  if (!(state.selectedTownIds instanceof Set)) {
    state.selectedTownIds = new Set(activeItems.filter((t) => state.selectedCounties.has(t.countyName)).map((t) => t.id));
  }

  let nextTowns;
  if (isMultiSelect) {
    nextTowns = new Set(state.selectedTownIds);
    const allSelected = targetTownIds.length > 0 && targetTownIds.every((id) => nextTowns.has(id));
    if (allSelected) {
      targetTownIds.forEach((id) => nextTowns.delete(id));
    } else {
      targetTownIds.forEach((id) => nextTowns.add(id));
    }
  } else {
    nextTowns = new Set(targetTownIds);
  }

  const nextCounties = new Set(
    activeItems.filter((t) => nextTowns.has(t.id)).map((t) => t.countyName)
  );

  if (state.isHost && state.roomCode) {
    requestOrApplyConfigChange(
      {
        selectedTownIds: Array.from(nextTowns),
        selectedCounties: Array.from(nextCounties)
      },
      "行政區範圍"
    );
    return;
  }

  state.selectedTownIds = nextTowns;
  state.selectedCounties = nextCounties;
  renderScopeModalGrid();
  if (state.isHost && state.roomCode) onHostSettingChange("行政區範圍");
}

function buildDynamicRegionFilterCard(filter, items, isCompact) {
  const card = document.createElement("div");
  card.setAttribute("data-dynamic-region-id", filter.id || "");
  card.setAttribute("data-accent", "sky");
  card.setAttribute("data-state", "off");
  card.className = isCompact
    ? "dynamic-region-preset-btn geo-select-card geo-compact"
    : "dynamic-region-preset-btn geo-select-card";
  if (filter.tip) card.setAttribute("data-tip", filter.tip);

  const soloBtn = document.createElement("button");
  soloBtn.type = "button";
  soloBtn.className = "geo-solo-btn";
  const labelSpan = document.createElement("span");
  if (!isCompact) labelSpan.className = "text-xs font-bold";
  const prefix = filter.emoji ? `${filter.emoji} ` : "";
  labelSpan.textContent = isCompact
    ? (filter.shortLabel || filter.label || filter.id || "")
    : `${prefix}${filter.shortLabel || filter.label || filter.id || ""}`;
  soloBtn.appendChild(labelSpan);

  const unionBtn = document.createElement("button");
  unionBtn.type = "button";
  unionBtn.className = "geo-union-btn";
  unionBtn.setAttribute("role", "checkbox");
  unionBtn.setAttribute("aria-checked", "false");
  const pill = document.createElement("span");
  pill.className = "geo-union-pill";
  pill.textContent = "+";
  unionBtn.appendChild(pill);

  const resolveIds = () =>
    typeof resolveRegionFilterItemIds === "function"
      ? resolveRegionFilterItemIds(filter, items)
      : (Array.isArray(filter.itemIds) ? filter.itemIds : []);

  soloBtn.addEventListener("click", () => applyRegionScopeSelection(resolveIds(), false));
  unionBtn.addEventListener("click", () => applyRegionScopeSelection(resolveIds(), true));

  card.appendChild(soloBtn);
  card.appendChild(unionBtn);
  return card;
}

function renderDynamicRegionFiltersUI() {
  const isTw = _uiIsTaiwanModernPack();
  const simpleTw = document.getElementById("simple-region-tw-grid");
  const simpleDyn = document.getElementById("simple-region-dynamic-grid");
  const advTw = document.getElementById("advanced-region-tw-presets");
  const advDyn = document.getElementById("advanced-region-dynamic-presets");

  if (simpleTw) simpleTw.classList.toggle("hidden", !isTw);
  if (simpleDyn) simpleDyn.classList.toggle("hidden", isTw);
  if (advTw) advTw.classList.toggle("hidden", !isTw);
  if (advDyn) advDyn.classList.toggle("hidden", isTw);

  if (isTw) return;

  const baseFilters = typeof getActiveRegionFilters === "function" ? getActiveRegionFilters() : [];
  const activePackObj = _getActivePack();
  const extraFilters = activePackObj && Array.isArray(activePackObj.extraRegionFilters) ? activePackObj.extraRegionFilters : [];
  const filters = baseFilters.concat(extraFilters);
  const items = _getActivePackEligibleItems();

  if (simpleDyn) {
    const simpleCards = filters.map((f) => buildDynamicRegionFilterCard(f, items, false));
    simpleDyn.replaceChildren(...simpleCards);
  }
  if (advDyn) {
    const advCards = filters.map((f) => buildDynamicRegionFilterCard(f, items, true));
    advDyn.replaceChildren(...advCards);
  }
}

let _dynamicStationPresetsList = [];

function getDynamicStationPresetsForActivePack() {
  const selectableLines =
    typeof getSelectableLinesForActivePack === "function"
      ? getSelectableLinesForActivePack().filter((l) => !l.isHighway)
      : [];
  if (selectableLines.length === 0) return [];
  const presets = [];
  const allIds = selectableLines.map((l) => l.id);
  presets.push({ id: "dyn_st_all", label: "✅ 全部路線", lineIds: allIds });

  const hasTwLines = selectableLines.some((l) => !l.packId || l.packId === "tw_modern");
  if (hasTwLines) {
    const twMrt = selectableLines.filter((l) => (!l.packId || l.packId === "tw_modern") && l.id.startsWith("mrt_")).map((l) => l.id);
    const twTra = selectableLines.filter((l) => (!l.packId || l.packId === "tw_modern") && l.id.startsWith("tra_")).map((l) => l.id);
    const twThsr = selectableLines.filter((l) => (!l.packId || l.packId === "tw_modern") && l.id === "thsr_main").map((l) => l.id);
    if (twMrt.length) presets.push({ id: "dyn_st_tw_mrt", label: "🇹🇼 全捷運", lineIds: twMrt });
    if (twTra.length) presets.push({ id: "dyn_st_tw_tra", label: "🇹🇼 全台鐵", lineIds: twTra });
    if (twThsr.length) presets.push({ id: "dyn_st_tw_thsr", label: "🇹🇼 高鐵", lineIds: twThsr });
  }

  const byGroup = new Map();
  selectableLines.forEach((l) => {
    if (!l.packId || l.packId === "tw_modern") return;
    const grp = l.group || l.packId;
    if (!byGroup.has(grp)) byGroup.set(grp, []);
    byGroup.get(grp).push(l.id);
  });
  let gIdx = 0;
  byGroup.forEach((lineIds, grpName) => {
    const cleanLabel = String(grpName || "").replace(/\s*[（(][^）)]*[）)]\s*$/, "").trim() || grpName;
    presets.push({ id: `dyn_st_grp_${gIdx++}`, label: cleanLabel, fullLabel: grpName, lineIds });
  });
  return presets;
}

function renderDynamicStationPresetsUI() {
  const isTwSolo = _uiIsTaiwanModernPack();
  const advTwPresets = document.getElementById("advanced-tw-station-presets");
  const advPackPresets = document.getElementById("advanced-pack-station-presets");
  const features = _getActivePackFeatures();

  if (advTwPresets) advTwPresets.classList.toggle("hidden", !isTwSolo);
  if (advPackPresets) advPackPresets.classList.toggle("hidden", isTwSolo || !features.supportsTransportQuiz);

  if (isTwSolo || !features.supportsTransportQuiz) {
    _dynamicStationPresetsList = [];
    if (advPackPresets) advPackPresets.replaceChildren();
    return;
  }

  const presets = getDynamicStationPresetsForActivePack();
  _dynamicStationPresetsList = presets;
  if (!advPackPresets) return;

  const cards = presets.map((p) => {
    const card = document.createElement("div");
    card.setAttribute("data-dynamic-station-id", p.id);
    card.setAttribute("data-accent", "pink");
    card.setAttribute("data-state", "off");
    card.className = "dynamic-station-preset-btn geo-select-card geo-compact";
    if (p.fullLabel && p.fullLabel !== p.label) {
      card.setAttribute("data-tip", p.fullLabel);
    }

    const soloBtn = document.createElement("button");
    soloBtn.type = "button";
    soloBtn.className = "geo-solo-btn";
    const sp = document.createElement("span");
    sp.textContent = p.label;
    soloBtn.appendChild(sp);

    const unionBtn = document.createElement("button");
    unionBtn.type = "button";
    unionBtn.className = "geo-union-btn";
    unionBtn.setAttribute("role", "checkbox");
    unionBtn.setAttribute("aria-checked", "false");
    const pill = document.createElement("span");
    pill.className = "geo-union-pill";
    pill.textContent = "+";
    unionBtn.appendChild(pill);

    soloBtn.addEventListener("click", () => applyStationScopeSelection(p.lineIds, false));
    unionBtn.addEventListener("click", () => applyStationScopeSelection(p.lineIds, true));

    card.appendChild(soloBtn);
    card.appendChild(unionBtn);
    return card;
  });
  advPackPresets.replaceChildren(...cards);
}

function syncPresetButtonsUI() {
  const activeItems = _getActivePackEligibleItems();
  if (!(state.selectedTownIds instanceof Set)) {
    state.selectedTownIds = new Set(activeItems.filter((t) => state.selectedCounties.has(t.countyName)).map((t) => t.id));
  }

  const syncDualCard = (card, allIn, someIn) => {
    const st = allIn ? "on" : someIn ? "partial" : "off";
    card.setAttribute("data-state", st);
    const unionBtn = card.querySelector(".geo-union-btn");
    if (unionBtn) {
      unionBtn.setAttribute("aria-checked", allIn ? "true" : someIn ? "mixed" : "false");
    }
    const pill = card.querySelector(".geo-union-pill");
    if (pill) {
      pill.textContent = allIn ? "✓" : someIn ? "−" : "+";
    }
  };

  if (_uiIsTaiwanModernPack()) {
    // 1. Sync Simple Region Cards (Taiwan)
    document.querySelectorAll(".simple-region-btn").forEach((card) => {
      const key = card.getAttribute("data-simple-region");
      const fn = SIMPLE_REGION_MAP[key];
      if (!fn) return;
      const townIds = fn();
      const allIn = townIds.length > 0 && townIds.every((id) => state.selectedTownIds.has(id));
      const someIn = townIds.some((id) => state.selectedTownIds.has(id));
      syncDualCard(card, allIn, someIn);
    });

    // 3. Sync Advanced Region Presets (Taiwan)
    REGION_PRESETS.forEach((p) => {
      const card = document.getElementById(p.id);
      if (!card) return;
      const townIds = p.getTownIds();
      const allIn = townIds.length > 0 && townIds.every((id) => state.selectedTownIds.has(id));
      const someIn = townIds.some((id) => state.selectedTownIds.has(id));
      syncDualCard(card, allIn, someIn);
    });
  } else {
    const baseFilters = typeof getActiveRegionFilters === "function" ? getActiveRegionFilters() : [];
    const activePackObj = _getActivePack();
    const extraFilters = activePackObj && Array.isArray(activePackObj.extraRegionFilters) ? activePackObj.extraRegionFilters : [];
    const filters = baseFilters.concat(extraFilters);
    const filterMap = new Map(filters.map((f) => [String(f.id || ""), f]));
    document.querySelectorAll(".dynamic-region-preset-btn[data-dynamic-region-id]").forEach((card) => {
      const f = filterMap.get(card.getAttribute("data-dynamic-region-id") || "");
      if (!f) return;
      const townIds =
        typeof resolveRegionFilterItemIds === "function"
          ? resolveRegionFilterItemIds(f, activeItems)
          : (Array.isArray(f.itemIds) ? f.itemIds : []);
      const allIn = townIds.length > 0 && townIds.every((id) => state.selectedTownIds.has(id));
      const someIn = townIds.some((id) => state.selectedTownIds.has(id));
      syncDualCard(card, allIn, someIn);
    });
  }

  // 2. Sync Simple & Advanced Station Cards
  if (_getActivePackFeatures().supportsTransportQuiz) {
    if (_uiIsTaiwanModernPack()) {
      document.querySelectorAll(".simple-station-btn").forEach((card) => {
        const key = card.getAttribute("data-simple-station");
        const fn = SIMPLE_STATION_MAP[key];
        if (!fn) return;
        const lineIds = fn();
        const allIn = lineIds.length > 0 && lineIds.every((id) => state.quizStationLines.has(id));
        const someIn = lineIds.some((id) => state.quizStationLines.has(id));
        syncDualCard(card, allIn, someIn);
      });

      // 4. Sync Advanced Station Presets (Taiwan)
      STATION_PRESETS.forEach((p) => {
        const card = document.getElementById(p.id);
        if (!card) return;
        const lineIds = p.getLineIds();
        const allIn = lineIds.length > 0 && lineIds.every((id) => state.quizStationLines.has(id));
        const someIn = lineIds.some((id) => state.quizStationLines.has(id));
        syncDualCard(card, allIn, someIn);
      });
    } else {
      const pMap = new Map(_dynamicStationPresetsList.map((p) => [p.id, p]));
      document.querySelectorAll(".dynamic-station-preset-btn[data-dynamic-station-id]").forEach((card) => {
        const p = pMap.get(card.getAttribute("data-dynamic-station-id") || "");
        if (!p) return;
        const lineIds = p.lineIds || [];
        const allIn = lineIds.length > 0 && lineIds.every((id) => state.quizStationLines.has(id));
        const someIn = lineIds.some((id) => state.quizStationLines.has(id));
        syncDualCard(card, allIn, someIn);
      });
    }
  }

  const btnClear = document.getElementById("btn-scope-clear");
  if (btnClear) {
    btnClear.classList.toggle("scope-preset-active", state.selectedTownIds.size === 0);
  }

  const btnQstNone = document.getElementById("btn-qst-none");
  if (btnQstNone) {
    btnQstNone.classList.toggle("scope-preset-active", state.quizStationLines.size === 0);
  }
}

const _expandedWorldSubregions = new Set();

function renderScopeModalGrid() {
  renderDynamicRegionFiltersUI();
  renderDynamicStationPresetsUI();
  syncConfigButtonsUI();

  const pack = _getActivePack();
  const activeGroups = _getActivePackGroups();
  const activeItems = _getActivePackEligibleItems();
  const unitLabels = _getActivePackUnitLabels();
  const features = _getActivePackFeatures();
  const isTwSolo = _uiIsTaiwanModernPack();
  const isWorldSolo = Boolean(pack && pack.id === "world_countries");
  const isComposite = Boolean(pack && pack._isCompositePack);

  const toggleItemIdsInScope = (targetIds, currentlyAllSelected) => {
    if (!canLocalModifyGameConfig()) {
      setFeedback("🔒 僅房主可調整行政區範圍！", "warn");
      return;
    }
    const nextTowns = new Set(state.selectedTownIds);
    if (currentlyAllSelected) {
      targetIds.forEach((id) => nextTowns.delete(id));
    } else {
      targetIds.forEach((id) => nextTowns.add(id));
    }
    const nextCounties = new Set(activeItems.filter((t) => nextTowns.has(t.id)).map((t) => t.countyName));
    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange(
        {
          selectedTownIds: Array.from(nextTowns),
          selectedCounties: Array.from(nextCounties)
        },
        "行政區範圍"
      );
      return;
    }
    state.selectedTownIds = nextTowns;
    state.selectedCounties = nextCounties;
    renderScopeModalGrid();
    if (state.isHost && state.roomCode) onHostSettingChange("行政區範圍");
  };

  const hintEl = document.getElementById("advanced-region-detail-hint");
  const grid = document.getElementById("scope-counties-grid");
  const tplCounty = document.getElementById("tpl-scope-county-btn");
  if (grid && tplCounty && tplCounty.content) {
    grid.replaceChildren();
    if (!(state.selectedTownIds instanceof Set)) {
      state.selectedTownIds = new Set(activeItems.filter((t) => state.selectedCounties.has(t.countyName)).map((t) => t.id));
    }

    const renderGroupCard = (title, metaStr, targetIds, selectedCount, totalCount) => {
      const allSelected = totalCount > 0 && selectedCount === totalCount;
      const someSelected = selectedCount > 0;
      const btn = tplCounty.content.firstElementChild.cloneNode(true);
      btn.className = allSelected
        ? "p-2 rounded-2xl border border-sky-400 bg-sky-500/20 text-left transition flex items-center justify-between gap-1.5 min-h-[44px]"
        : someSelected
        ? "p-2 rounded-2xl border border-sky-500/50 bg-sky-500/10 text-left transition flex items-center justify-between gap-1.5 min-h-[44px]"
        : "p-2 rounded-2xl border border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-left transition flex items-center justify-between gap-1.5 opacity-70 min-h-[44px]";
      const nameEl = btn.querySelector(".county-name");
      const metaEl = btn.querySelector(".county-meta");
      const chkEl = btn.querySelector(".county-check");
      if (nameEl) nameEl.textContent = title;
      if (metaEl) metaEl.textContent = metaStr;
      if (chkEl) {
        chkEl.className = `county-check w-4 h-4 rounded-md flex items-center justify-center text-xs shrink-0 ${
          allSelected
            ? "bg-sky-500 text-white"
            : someSelected
            ? "bg-sky-500/60 text-white"
            : "bg-slate-800 text-transparent"
        }`;
        chkEl.textContent = allSelected ? "✓" : someSelected ? "−" : "";
      }
      btn.addEventListener("click", () => toggleItemIdsInScope(targetIds, allSelected));
      return btn;
    };

    const renderWorldSubregionCards = (worldPack, eligibleWorldItems) => {
      const eligibleMap = new Map(eligibleWorldItems.map((it) => [it.id, it]));
      const subFilters = Array.isArray(worldPack && worldPack.subregionFilters) ? worldPack.subregionFilters : [];
      subFilters.forEach((sr) => {
        const srItems = (sr.itemIds || []).map((id) => eligibleMap.get(id)).filter(Boolean);
        if (srItems.length === 0) return;
        const srIds = srItems.map((it) => it.id);
        const selCount = srIds.filter((id) => state.selectedTownIds.has(id)).length;
        const allSel = selCount === srIds.length;
        const someSel = selCount > 0;
        const isExpanded = _expandedWorldSubregions.has(sr.id);

        const wrap = document.createElement("div");
        wrap.className = isExpanded ? "col-span-2 sm:col-span-3 md:col-span-4 lg:col-span-6 space-y-1.5" : "";

        const row = document.createElement("div");
        row.className = allSel
          ? "rounded-2xl border border-sky-400 bg-sky-500/20 transition flex items-stretch overflow-hidden min-h-[44px]"
          : someSel
          ? "rounded-2xl border border-sky-500/50 bg-sky-500/10 transition flex items-stretch overflow-hidden min-h-[44px]"
          : "rounded-2xl border border-slate-800 bg-slate-900/60 hover:bg-slate-800 transition flex items-stretch overflow-hidden opacity-75 min-h-[44px]";

        const mainBtn = document.createElement("button");
        mainBtn.type = "button";
        mainBtn.className = "flex-1 min-w-0 p-2 text-left flex items-center justify-between gap-1.5";
        const infoDiv = document.createElement("div");
        infoDiv.className = "min-w-0";
        const nameDiv = document.createElement("div");
        nameDiv.className = "text-xs font-bold text-white truncate";
        nameDiv.textContent = `${sr.emoji ? sr.emoji + " " : ""}${sr.label}`;
        const metaDiv = document.createElement("div");
        metaDiv.className = "text-[10px] text-slate-400 truncate";
        metaDiv.textContent = `${sr.continent} · ${someSel && !allSel ? `${selCount}/${srIds.length}` : srIds.length} 國`;
        infoDiv.appendChild(nameDiv);
        infoDiv.appendChild(metaDiv);

        const chkSpan = document.createElement("span");
        chkSpan.className = `w-4 h-4 rounded-md flex items-center justify-center text-xs shrink-0 ${
          allSel ? "bg-sky-500 text-white" : someSel ? "bg-sky-500/60 text-white" : "bg-slate-800 text-transparent"
        }`;
        chkSpan.textContent = allSel ? "✓" : someSel ? "−" : "";

        mainBtn.appendChild(infoDiv);
        mainBtn.appendChild(chkSpan);
        mainBtn.addEventListener("click", () => toggleItemIdsInScope(srIds, allSel));

        const expBtn = document.createElement("button");
        expBtn.type = "button";
        expBtn.setAttribute("aria-expanded", isExpanded ? "true" : "false");
        expBtn.setAttribute("title", isExpanded ? "收合國家清單" : "展開細選個別國家");
        expBtn.className = "px-2 border-l border-slate-700/70 bg-slate-950/50 hover:bg-slate-800 text-[11px] font-bold text-slate-300 shrink-0 transition";
        expBtn.textContent = isExpanded ? "▴" : "▾";
        expBtn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          if (_expandedWorldSubregions.has(sr.id)) _expandedWorldSubregions.delete(sr.id);
          else _expandedWorldSubregions.add(sr.id);
          renderScopeModalGrid();
        });

        row.appendChild(mainBtn);
        row.appendChild(expBtn);
        wrap.appendChild(row);

        if (isExpanded) {
          const subGrid = document.createElement("div");
          subGrid.className = "grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-1 p-2 rounded-xl bg-slate-950/75 border border-slate-800/90";
          srItems.forEach((it) => {
            const on = state.selectedTownIds.has(it.id);
            const cBtn = document.createElement("button");
            cBtn.type = "button";
            cBtn.className = on
              ? "px-2 py-1.5 rounded-xl border border-sky-400/80 bg-sky-500/20 text-white text-[11px] font-bold text-left truncate transition flex items-center justify-between gap-1"
              : "px-2 py-1.5 rounded-xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 text-slate-400 text-[11px] font-medium text-left truncate transition flex items-center justify-between gap-1";
            const lbl = document.createElement("span");
            lbl.className = "truncate";
            lbl.textContent = typeof getPackItemDisplayName === "function" ? getPackItemDisplayName(it, state) : it.townName;
            const mark = document.createElement("span");
            mark.className = on ? "text-sky-300 font-black shrink-0" : "text-slate-600 shrink-0";
            mark.textContent = on ? "✓" : "+";
            cBtn.appendChild(lbl);
            cBtn.appendChild(mark);
            cBtn.addEventListener("click", () => toggleItemIdsInScope([it.id], on));
            subGrid.appendChild(cBtn);
          });
          wrap.appendChild(subGrid);
        }

        grid.appendChild(wrap);
      });
    };

    if (isTwSolo) {
      if (hintEl) hintEl.classList.add("hidden");
      grid.className = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1.5 pt-1";
      activeGroups.forEach((c) => {
        const nonSynth = activeItems.filter((t) => t.countyName === c.name && !t._isSyntheticTier);
        const countyTowns =
          nonSynth.length > 0
            ? nonSynth
            : activeItems.filter((t) => t.countyName === c.name && !t._isCoarserOverlay);
        if (countyTowns.length === 0) return;
        const selectedCount = countyTowns.filter((t) => state.selectedTownIds.has(t.id)).length;
        const allSelected = selectedCount === countyTowns.length;
        const someSelected = selectedCount > 0;
        const isSingleCountyUnit =
          state.difficulty === "county_only" ||
          (countyTowns.length === 1 &&
            Boolean(countyTowns[0]._isSyntheticTier) &&
            (countyTowns[0]._tierKind === "county" || countyTowns[0]._tierKind === "municipality"));
        const countStr = isSingleCountyUnit
          ? ""
          : someSelected && !allSelected
          ? `${selectedCount}/${countyTowns.length} ${unitLabels.itemShort}`
          : `${countyTowns.length} ${unitLabels.itemShort}`;
        const metaStr = c.province && countStr ? `${c.province} · ${countStr}` : (c.province || countStr);
        const dispCardName = typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(c.name) : c.name;
        const dispMeta = typeof translateUiString === "function" ? translateUiString(metaStr) : metaStr;
        grid.appendChild(renderGroupCard(dispCardName, dispMeta, countyTowns.map((t) => t.id), selectedCount, countyTowns.length));
      });
    } else if (isWorldSolo) {
      if (hintEl) {
        hintEl.textContent = "🌍 依聯合國次區域細選（如東亞、西亞、北歐、加勒比海），點右側 ▾ 可單選個別國家";
        hintEl.classList.remove("hidden");
      }
      grid.className = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 pt-1";
      renderWorldSubregionCards(pack, activeItems);
    } else if (!isComposite && !(pack && pack.hierarchyDepth === 1)) {
      // Multi-layer non-TW pack (e.g. cn_prov / jp_pref sub2): group by parent province/prefecture!
      if (hintEl) {
        hintEl.textContent = `📍 上方快捷為地理大區，下方依${unitLabels.group}分組（點右側 ▾ 可單選個別${unitLabels.item}）`;
        hintEl.classList.remove("hidden");
      }
      grid.className = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1.5 pt-1";
      activeGroups.forEach((c) => {
        const nonSynth = activeItems.filter((t) => t.countyName === c.name && !t._isSyntheticTier);
        const groupItems =
          nonSynth.length > 0
            ? nonSynth
            : activeItems.filter((t) => t.countyName === c.name && !t._isCoarserOverlay);
        if (groupItems.length === 0) return;
        const selectedCount = groupItems.filter((t) => state.selectedTownIds.has(t.id)).length;
        const allSelected = selectedCount === groupItems.length;
        const someSelected = selectedCount > 0;
        const countStr =
          someSelected && !allSelected
            ? `${selectedCount}/${groupItems.length} ${unitLabels.itemShort}`
            : `${groupItems.length} ${unitLabels.itemShort}`;
        const metaStr = c.macroRegion ? `${c.macroRegion} · ${countStr}` : countStr;
        const dispName = typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(c.name) : c.name;
        grid.appendChild(renderGroupCard(dispName, metaStr, groupItems.map((t) => t.id), selectedCount, groupItems.length));
      });
    } else if (!isComposite) {
      // Single-layer regional pack (cn_prov / jp_pref / roc_1949): show INDIVIDUAL provinces/prefectures/units!
      if (hintEl) {
        hintEl.textContent = `📍 上方快捷為地理大區／分類，下方可直接細選個別${unitLabels.item}`;
        hintEl.classList.remove("hidden");
      }
      grid.className = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1.5 pt-1";
      activeItems.forEach((it) => {
        if (it._isSyntheticTier) return;
        const on = state.selectedTownIds.has(it.id);
        const title = typeof getPackItemDisplayName === "function" ? getPackItemDisplayName(it, state) : it.townName;
        const meta = it.countyName || "";
        grid.appendChild(renderGroupCard(title, meta, [it.id], on ? 1 : 0, 1));
      });
    } else {
      // Composite multi-pack: render fine-grained cards grouped by each active member pack
      if (hintEl) {
        hintEl.textContent = "🗺️ 已依各啟用地圖分組，可細選各縣市、次區域或個別省／都道府縣";
        hintEl.classList.remove("hidden");
      }
      grid.className = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1.5 pt-1";
      const memberIds = Array.isArray(pack.memberPackIds) ? pack.memberPackIds : [];
      memberIds.forEach((pid) => {
        const subPack = typeof getMapPackById === "function" ? getMapPackById(pid) : null;
        const nonSynthPackItems = activeItems.filter((it) => it._sourcePackId === pid && !it._isSyntheticTier);
        const packItems =
          nonSynthPackItems.length > 0
            ? nonSynthPackItems
            : activeItems.filter((it) => it._sourcePackId === pid && !it._isCoarserOverlay);
        if (packItems.length === 0) return;
        const hdr = document.createElement("div");
        hdr.className = "col-span-2 sm:col-span-3 md:col-span-4 lg:col-span-6 pt-2 pb-0.5 text-[11px] font-extrabold text-indigo-300 border-t border-slate-800/80 first:border-t-0 first:pt-0";
        hdr.textContent = `${(subPack && subPack.shortLabel) || pid}（${packItems.filter((it) => state.selectedTownIds.has(it.id)).length}/${packItems.length}）`;
        grid.appendChild(hdr);

        if (pid === "tw_modern") {
          const twGroups = activeGroups.filter((g) => g._sourcePackId === "tw_modern");
          twGroups.forEach((c) => {
            const countyTowns = packItems.filter((t) => t.countyName === c.name);
            if (countyTowns.length === 0) return;
            const sel = countyTowns.filter((t) => state.selectedTownIds.has(t.id)).length;
            const isSingleCountyUnit =
              countyTowns.length === 1 &&
              Boolean(countyTowns[0]._isSyntheticTier) &&
              (countyTowns[0]._tierKind === "county" || countyTowns[0]._tierKind === "municipality");
            const metaStr = isSingleCountyUnit
              ? (c.province || "縣市")
              : sel > 0 && sel < countyTowns.length
              ? `${sel}/${countyTowns.length} 區`
              : `${countyTowns.length} 區`;
            grid.appendChild(renderGroupCard(c.name, metaStr, countyTowns.map((t) => t.id), sel, countyTowns.length));
          });
        } else if (pid === "world_countries" && subPack && Array.isArray(subPack.subregionFilters)) {
          renderWorldSubregionCards(subPack, packItems);
        } else if (packItems.some((it) => it._tierKind === "sub2")) {
          const byParent = new Map();
          packItems.forEach((it) => {
            const pName = it._sourceCountyName || it.countyName || "";
            if (!byParent.has(pName)) byParent.set(pName, []);
            byParent.get(pName).push(it);
          });
          byParent.forEach((grpItems, pName) => {
            const sel = grpItems.filter((t) => state.selectedTownIds.has(t.id)).length;
            const metaStr = sel > 0 && sel < grpItems.length ? `${sel}/${grpItems.length} 區` : `${grpItems.length} 區`;
            const dispName = typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(pName) : pName;
            grid.appendChild(renderGroupCard(dispName, metaStr, grpItems.map((t) => t.id), sel, grpItems.length));
          });
        } else {
          packItems.forEach((it) => {
            const on = state.selectedTownIds.has(it.id);
            const title = typeof getPackItemDisplayName === "function" ? getPackItemDisplayName(it, state) : it.townName;
            grid.appendChild(renderGroupCard(title, it._sourceCountyName || it.countyName || "", [it.id], on ? 1 : 0, 1));
          });
        }
      });
    }
  }

  const stGrid = document.getElementById("scope-stations-grid");
  const chkTerminusScope = document.getElementById("chk-station-terminus-hints");
  if (chkTerminusScope) chkTerminusScope.checked = Boolean(state.showStationTerminusHints);

  if (features.supportsTransportQuiz) {
    renderLineChecklistView(stGrid, state.quizStationLines, false, "pink", (lineIds, shouldAdd) => {
      if (!canLocalModifyGameConfig()) {
        setFeedback("🔒 僅房主可調整車站題庫路線！", "warn");
        return;
      }
      const nextLines = new Set(state.quizStationLines);
      lineIds.forEach((id) => {
        if (shouldAdd) nextLines.add(id);
        else nextLines.delete(id);
      });
      if (state.isHost && state.roomCode) {
        requestOrApplyConfigChange({ quizStationLines: Array.from(nextLines) }, "車站題庫路線");
        return;
      }
      state.quizStationLines = nextLines;
      state.stationQuizEnabled = state.quizStationLines.size > 0;
      renderScopeModalGrid();
      if (state.isHost && state.roomCode) onHostSettingChange("車站題庫路線");
    });
  }

  const simpleTwPresets = document.getElementById("simple-tw-station-presets");
  const simplePackRailList = document.getElementById("simple-pack-rail-checklist");
  const isTwPackNow = _uiIsTaiwanModernPack();
  if (simpleTwPresets) simpleTwPresets.classList.toggle("hidden", !isTwPackNow);
  if (simplePackRailList) {
    simplePackRailList.classList.toggle("hidden", isTwPackNow || !features.supportsTransportQuiz);
    if (!isTwPackNow && features.supportsTransportQuiz) {
      renderLineChecklistView(simplePackRailList, state.quizStationLines, false, "pink", (lineIds, shouldAdd) => {
        if (!canLocalModifyGameConfig()) {
          setFeedback("🔒 僅房主可調整車站路線！", "warn");
          return;
        }
        const nextLines = new Set(state.quizStationLines);
        lineIds.forEach((id) => {
          if (shouldAdd) nextLines.add(id);
          else nextLines.delete(id);
        });
        if (state.isHost && state.roomCode) {
          requestOrApplyConfigChange({ quizStationLines: Array.from(nextLines) }, "車站題庫路線");
          return;
        }
        state.quizStationLines = nextLines;
        state.stationQuizEnabled = state.quizStationLines.size > 0;
        renderScopeModalGrid();
        if (typeof updateRoadAndRailwayTileOverlays === "function") updateRoadAndRailwayTileOverlays();
        if (state.isHost && state.roomCode) onHostSettingChange("車站題庫路線");
      });
    }
  }

  const totalTowns = getScopeTowns().length;
  const totalStations = features.supportsTransportQuiz ? countUniqueStationsForLines(state.quizStationLines, true) : 0;
  const unFilteredStations = features.supportsTransportQuiz ? countUniqueStationsForLines(state.quizStationLines, false) : 0;
  const isRegFilterOn = features.supportsTransportQuiz && typeof shouldFilterStationsByRegion === "function" && shouldFilterStationsByRegion();
  const stBadge = document.getElementById("scope-station-status-badge");
  if (stBadge) {
    if (state.quizStationLines.size === 0) {
      stBadge.textContent = "🚫 不猜車站 (0站)";
      stBadge.className = "text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-800 text-slate-400";
    } else if (isRegFilterOn) {
      stBadge.textContent = `🚉 區域內 ${totalStations} / ${unFilteredStations} 站 (${state.quizStationLines.size}線)`;
      stBadge.className = totalStations > 0
        ? "text-[11px] font-bold px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-200 border border-sky-400/35"
        : "text-[11px] font-bold px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40";
    } else {
      stBadge.textContent = `🚉 已選 ${state.quizStationLines.size} 線 · 共 ${totalStations} 站`;
      stBadge.className = "text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-800 text-slate-200 border border-slate-700";
    }
  }
  const mixedFilterBadge = document.getElementById("mixed-filter-station-badge");
  if (mixedFilterBadge) {
    if (state.filterStationsByRegion) {
      mixedFilterBadge.textContent = totalStations > 0
        ? `📍 已過濾：僅出題所選區域內 ${totalStations} 座車站 (原 ${unFilteredStations} 站)`
        : `⚠️ 所選區域內無已選路線之車站 (0 / ${unFilteredStations} 站)`;
      mixedFilterBadge.className = totalStations > 0
        ? "text-[11px] font-bold px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-200 border border-sky-400/35"
        : "text-[11px] font-bold px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-400/50";
    } else {
      mixedFilterBadge.textContent = `目前：出題所選路線全線車站 (${unFilteredStations} 站)`;
      mixedFilterBadge.className = "text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700";
    }
  }

  const counterEl = document.getElementById("scope-modal-counter");
  const counterParts = [];
  if (state.regionQuizEnabled && state.selectedCounties.size > 0) {
    const singleLayer = typeof isActivePackSingleLayer === "function" && isActivePackSingleLayer();
    counterParts.push(
      singleLayer
        ? `🗺️ ${totalTowns} ${unitLabels.itemShort}`
        : `🗺️ ${state.selectedCounties.size} ${unitLabels.group} (${totalTowns} ${unitLabels.itemShort})`
    );
  }
  if (features.supportsTransportQuiz && state.stationQuizEnabled && state.quizStationLines.size > 0) {
    counterParts.push(`🚉 ${state.quizStationLines.size} 線 (${totalStations} 站)`);
  }
  if (features.supportsPoiQuiz) {
    if (typeof isPoiCategoryActive === "function" && isPoiCategoryActive("airport")) {
      const apCnt = getActiveQuizPois("airport").length;
      counterParts.push(`✈️ 機場 (${apCnt} 座)`);
    }
    if (typeof isPoiCategoryActive === "function" && isPoiCategoryActive("port")) {
      const ptCnt = getActiveQuizPois("port").length;
      counterParts.push(`⚓ 港口 (${ptCnt} 座)`);
    }
    if (typeof isPoiCategoryActive === "function" && isPoiCategoryActive("reservoir")) {
      const resCnt = getActiveQuizPois("reservoir").length;
      counterParts.push(`💧 水庫 (${resCnt} 座)`);
    }
    if (typeof isPoiCategoryActive === "function" && isPoiCategoryActive("lake")) {
      const lkCnt = getActiveQuizPois("lake").length;
      counterParts.push(`🏞️ 湖泊 (${lkCnt} 座)`);
    }
    if (typeof isPoiCategoryActive === "function" && isPoiCategoryActive("settlement")) {
      const stlCnt = getActiveQuizPois("settlement").length;
      counterParts.push(`🪧 傳統聚落 (${stlCnt} 處)`);
    }
  }
  if (features.supportsCapitalQuiz && typeof isPoiCategoryActive === "function" && isPoiCategoryActive("capital")) {
    const capCnt = getActiveQuizPois("capital").length;
    const capIcon = typeof getPoiCategoryIcon === "function" ? getPoiCategoryIcon("capital") : "◎";
    const capLbl = typeof getPoiCategoryLabel === "function" ? getPoiCategoryLabel("capital") : "首都／省會";
    counterParts.push(`${capIcon} ${capLbl} (${capCnt} 處)`);
  }
  if (features.supportsLandmarkQuiz && typeof isPoiCategoryActive === "function" && isPoiCategoryActive("landmark")) {
    const lmCnt = getActiveQuizPois("landmark").length;
    const lmIcon = typeof getPoiCategoryIcon === "function" ? getPoiCategoryIcon("landmark") : "🏛️";
    const lmLbl = typeof getPoiCategoryLabel === "function" ? getPoiCategoryLabel("landmark") : "著名地標";
    counterParts.push(`${lmIcon} ${lmLbl} (${lmCnt} 處)`);
  }
  const fullCounterText = counterParts.length > 0 ? `題庫：${counterParts.join(" ＋ ")}` : "請至少選擇一項題庫";
  if (counterEl) {
    counterEl.textContent = fullCounterText;
  }
  syncPresetButtonsUI();
  if (typeof renderRoomConciseSettingsSummary === "function") {
    renderRoomConciseSettingsSummary();
  }
}

const MODAL_IDS = [
  "modal-join-entry",
  "modal-room",
  "modal-scope",
  "modal-transport",
  "modal-perf",
  "modal-timer",
  "modal-info",
  "modal-settlement",
  "modal-pindrop-summary",
  "modal-opponent-finished",
  "modal-rematch-confirm"
];

function syncModalBodyScrollLock() {
  const anyOpen = MODAL_IDS.some((id) => {
    const el = document.getElementById(id);
    return el && !el.classList.contains("hidden");
  });
  document.body.classList.toggle("modal-open", anyOpen);
}

// Opens the simplified Room Lobby / Create-Join Modal (#modal-room)
function openRoomModal() {
  document.getElementById("modal-scope")?.classList.add("hidden");
  updateP2PLobbyUI();
  syncRoomRestrictionsDrawerUI();
  const modal = document.getElementById("modal-room");
  if (modal) modal.classList.remove("hidden");
  syncModalBodyScrollLock();
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

// Opens the Shared Top-Level Mode & Scope Settings Modal (#modal-scope)
// Defaults to Simple Settings Tab with scope drawer collapsed for a calm progressive-disclosure view!
function openModeSettingsModal(defaultTab = "simple") {
  if (typeof syncLegacyQuizTargetMode === "function") {
    syncLegacyQuizTargetMode();
  }

  setScopeDrawerExpanded(false);
  const helpPop = document.getElementById("settings-help-popover");
  if (helpPop) helpPop.classList.add("hidden");
  const helpBtn = document.getElementById("btn-toggle-settings-help");
  if (helpBtn) helpBtn.setAttribute("aria-expanded", "false");

  setSettingsTab(defaultTab || state.settingsTab || "simple");
  renderScopeModalGrid();
  updateP2PLobbyUI();

  const modal = document.getElementById("modal-scope");
  if (modal) modal.classList.remove("hidden");
  syncModalBodyScrollLock();
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

// Backward-compatible dispatcher: routes "host" / "join" to #modal-room and "solo" to #modal-scope
function openGameHubModal(target = null) {
  if (target === "host" || target === "join") {
    openRoomModal();
    return;
  }
  openModeSettingsModal("simple");
}

function syncP2PRoomAccordionUI() {
  // Maintained as no-op for legacy caller compatibility
}

function toggleP2PRoomPanel() {
  openRoomModal();
}

function openUnlockedAndHelpModal(mode) {
  const modal = document.getElementById("modal-info");
  const title = document.getElementById("modal-info-title");
  const paneList = document.getElementById("info-pane-list");
  const paneHelp = document.getElementById("info-pane-help");
  if (!modal) return;
  modal.classList.remove("hidden");

  if (mode === "list") {
    const vState = typeof getActiveViewState === "function" ? getActiveViewState() : state;
    const unitLabels = _getActivePackUnitLabels();
    const isTw = _uiIsTaiwanModernPack();
    const itemNoun = isTw ? "行政區" : unitLabels.item;
    if (title) {
      title.textContent = vState.spectatingPlayer
        ? `👁️ 【${vState.spectatingPlayer.name}】已解鎖${itemNoun}一覽表`
        : `已解鎖${itemNoun}一覽表 (未解鎖名稱自動隱藏防劇透)`;
    }
    if (paneHelp) paneHelp.classList.add("hidden");
    if (paneList) paneList.classList.remove("hidden");

    const isLimitedRound = typeof isLimitedQuestionRoundActive === "function" && isLimitedQuestionRoundActive();
    const unlockedList = getScopeTowns().filter((t) => vState.unlockedTowns.has(t.id));
    const remainingList = getScopeTowns().filter((t) => !vState.unlockedTowns.has(t.id));
    const missedRoundList = getScopeTowns().filter((t) => vState.missedTowns && vState.missedTowns.has(t.id));

    const uTitle = document.getElementById("unlocked-list-title");
    const uChips = document.getElementById("unlocked-list-chips");
    const rTitle = document.getElementById("remaining-list-title");
    const rChips = document.getElementById("remaining-list-chips");

    if (uTitle) uTitle.textContent = `✅ 已答對 (${unlockedList.length})`;
    if (uChips) {
      uChips.replaceChildren();
      if (unlockedList.length === 0) {
        const sp = document.createElement("span");
        sp.className = "text-slate-400 text-xs";
        sp.textContent = `尚無已解鎖${itemNoun}`;
        uChips.appendChild(sp);
      } else {
        unlockedList.forEach((t) => {
          const sp = document.createElement("span");
          sp.className = "px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-200 text-xs";
          sp.textContent = t.fullHierarchyName || t.fullCountyTown || t.townName;
          uChips.appendChild(sp);
        });
      }
    }

    if (rTitle) {
      rTitle.textContent =
        vState.isGameOver && isLimitedRound
          ? `❌ 本輪未答出／已揭曉：${missedRoundList.length} ${unitLabels.itemShort}`
          : `🔒 尚未解鎖剩餘數量：${remainingList.length} ${unitLabels.itemShort}`;
    }
    if (rChips) {
      rChips.replaceChildren();
      if (vState.isGameOver) {
        const listToReveal = isLimitedRound ? missedRoundList : remainingList;
        if (listToReveal.length === 0 && isLimitedRound) {
          const sp = document.createElement("span");
          sp.className = "text-emerald-300 text-xs";
          sp.textContent = "本輪已作答題目全數答對！";
          rChips.appendChild(sp);
        } else {
          listToReveal.forEach((t) => {
            const sp = document.createElement("span");
            sp.className = "inline-block m-0.5 px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-xs";
            sp.textContent = t.fullHierarchyName || t.fullCountyTown || t.townName;
            rChips.appendChild(sp);
          });
        }
      } else {
        rChips.textContent = isTw
          ? "為避免洩漏未解鎖的縣市與鄉鎮答案，遊戲進行中不顯示未解鎖清單；點擊上方「結束看答案」即可揭曉。"
          : `為避免洩漏未解鎖的${unitLabels.group}與${unitLabels.item}答案，遊戲進行中不顯示未解鎖清單；點擊上方「結束看答案」即可揭曉。`;
      }
    }
  } else {
    if (title) title.textContent = "規則說明、多人房間與操作指南";
    if (paneList) paneList.classList.add("hidden");
    if (paneHelp) paneHelp.classList.remove("hidden");
  }
}

// ============================================================================
// HOVER & TOUCH POPOVER TIP CONTROLLER ([data-tip])
// ============================================================================
function initHoverAndTouchTipSystem() {
  const tipEl = document.getElementById("floating-tip-popover");
  if (!tipEl) return;
  let hideTimer = null;
  let longPressTimer = null;
  let lastTouchTime = 0;

  const showTipForTarget = (target) => {
    if (typeof isPinDropPlacing === "function" && isPinDropPlacing()) return;
    const msg = target.getAttribute("data-tip");
    if (!msg) return;
    if (hideTimer) clearTimeout(hideTimer);
    tipEl.textContent = msg;
    tipEl.classList.remove("hidden");

    const rect = target.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));
    let top = rect.bottom + 8;
    if (top + tipRect.height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - tipRect.height - 8);
    }
    tipEl.style.left = `${Math.round(left)}px`;
    tipEl.style.top = `${Math.round(top)}px`;
  };

  const hideTip = () => {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    tipEl.classList.add("hidden");
  };

  document.addEventListener("mouseover", (e) => {
    if (Date.now() - lastTouchTime < 650) return;
    const el = e.target && e.target.closest ? e.target.closest("[data-tip]") : null;
    if (el) showTipForTarget(el);
  });

  document.addEventListener("mouseout", (e) => {
    if (Date.now() - lastTouchTime < 650) return;
    const el = e.target && e.target.closest ? e.target.closest("[data-tip]") : null;
    if (el) hideTip();
  });

  document.addEventListener(
    "touchstart",
    (e) => {
      lastTouchTime = Date.now();
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
      const el = e.target && e.target.closest ? e.target.closest("[data-tip]") : null;
      if (el) {
        longPressTimer = setTimeout(() => {
          showTipForTarget(el);
          hideTimer = setTimeout(hideTip, 2200);
        }, 450);
      } else {
        hideTip();
      }
    },
    { passive: true }
  );

  const cancelLongPress = () => {
    lastTouchTime = Date.now();
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };
  document.addEventListener("touchend", cancelLongPress, { passive: true });
  document.addEventListener("touchmove", cancelLongPress, { passive: true });
  document.addEventListener("touchcancel", cancelLongPress, { passive: true });
}

function bindAllUIEvents() {
  initHoverAndTouchTipSystem();

  // Simple vs Advanced Settings Tab Buttons
  document.querySelectorAll(".settings-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setSettingsTab(btn.getAttribute("data-settings-tab"));
    });
  });

  document.querySelectorAll(".layer-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setMapBaseLayer(btn.getAttribute("data-layer"));
    });
  });

  function setDistrictBordersVisible(visible, forceBypassLock = false) {
    if (
      !forceBypassLock &&
      state.playMode === "satellite_quiz" &&
      !state.isGameOver &&
      state.role !== "spectator" &&
      visible
    ) {
      setFeedback("🛰️ 衛星影像猜題中已隱藏區界，請點擊「👁️ 顯示輪廓」提示！", "warn");
      const chkModalSat = document.getElementById("chk-modal-borders");
      if (chkModalSat) chkModalSat.checked = false;
      return;
    }
    if (!forceBypassLock && state.p2pBorderRule === "force_off" && state.role !== "spectator" && visible) {
      setFeedback("🔒 本場對戰房主已指定「關閉區界」模式，無法開啟區界！", "warn");
      const chkModalLock = document.getElementById("chk-modal-borders");
      if (chkModalLock) chkModalLock.checked = false;
      return;
    }
    state.showDistrictBorders = visible;
    if (state.playMode === "pin_drop" && !forceBypassLock) {
      state.pinDropShowBorders = Boolean(visible);
      if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
    }
    const bBtn = document.getElementById("btn-toggle-borders");
    if (bBtn) {
      const sp = bBtn.querySelector("span") || bBtn;
      sp.textContent = `🗺️ 區界: ${visible ? "開" : "關"}`;
      bBtn.className = visible
        ? "apple-glass-pill px-2 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold text-slate-100 border border-slate-600/90 bg-slate-800/90 hover:bg-slate-700/90 transition flex items-center gap-1 whitespace-nowrap"
        : "apple-glass-pill px-2 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-medium text-slate-400 border border-slate-700/80 hover:bg-slate-800 transition flex items-center gap-1 whitespace-nowrap";
    }
    const chkModal = document.getElementById("chk-modal-borders");
    if (chkModal) chkModal.checked = visible;
    if (countyBorderLayerGroup && map) {
      if (visible) {
        if (!map.hasLayer(countyBorderLayerGroup)) countyBorderLayerGroup.addTo(map);
      } else {
        if (map.hasLayer(countyBorderLayerGroup)) map.removeLayer(countyBorderLayerGroup);
      }
    }
    if (!forceBypassLock && state.playMode !== "pin_drop" && state.playMode !== "satellite_quiz" && typeof saveDeviceDisplayPrefs === "function") {
      saveDeviceDisplayPrefs();
    }
    if (typeof renderDisputedBordersLayer === "function") {
      renderDisputedBordersLayer();
    }
    if (typeof syncPackOptionsUI === "function") {
      syncPackOptionsUI();
    }
    refreshAllPolygonStyles();
  }
  window.setDistrictBordersVisible = setDistrictBordersVisible;

  function renderTransportModalChecklist() {
    const container = document.getElementById("transport-lines-checklist");
    if (!container) return;

    document.querySelectorAll(".tmode-btn").forEach((btn) => {
      const isCur = btn.getAttribute("data-tmode") === state.transportMode;
      btn.className = isCur
        ? "tmode-btn p-2 rounded-xl border border-amber-400 bg-amber-500/20 text-left transition"
        : "tmode-btn p-2 rounded-xl border border-slate-700 bg-slate-900/70 hover:bg-slate-800 text-left transition";
    });

    const chkLegacySt = document.getElementById("chk-enable-legacy-stations-only");
    const btnLegacySt = document.getElementById("btn-tmode-stations-only");
    const tmodeGrid = document.getElementById("transport-mode-grid");
    if (chkLegacySt) chkLegacySt.checked = Boolean(state.enableLegacyStationOnlyMode);
    if (btnLegacySt) btnLegacySt.classList.toggle("hidden", !state.enableLegacyStationOnlyMode);
    if (tmodeGrid) {
      tmodeGrid.className = state.enableLegacyStationOnlyMode
        ? "grid grid-cols-1 sm:grid-cols-4 gap-2"
        : "grid grid-cols-1 sm:grid-cols-3 gap-2";
    }

    const chkHideMrt = document.getElementById("chk-hide-mrt-lines-openrail");
    if (chkHideMrt) chkHideMrt.checked = Boolean(state.hideMrtLinesOnOpenRail);
    const chkRawRail = document.getElementById("chk-raw-rail-tile");
    if (chkRawRail) chkRawRail.checked = Boolean(state.showRawOpenRailwayTile);
    const chkTerminusTrans = document.getElementById("chk-transport-terminus-hints");
    if (chkTerminusTrans) chkTerminusTrans.checked = Boolean(state.showStationTerminusHints);

    renderLineChecklistView(container, state.selectedTransportLines, true, "sky", (lineIds, shouldAdd) => {
      lineIds.forEach((id) => {
        if (shouldAdd) state.selectedTransportLines.add(id);
        else state.selectedTransportLines.delete(id);
      });
      renderTransportModalChecklist();
    });

    const sumEl = document.getElementById("transport-selected-summary");
    if (sumEl) {
      const selectableLines =
        typeof getSelectableLinesForActivePack === "function"
          ? getSelectableLinesForActivePack()
          : TAIWAN_SELECTABLE_LINES;
      sumEl.textContent = `已勾選 ${state.selectedTransportLines.size} / ${selectableLines.length} 條路線與系統`;
    }
  }

  document.getElementById("btn-toggle-rail").addEventListener("click", () => {
    const effectiveRailRule = state.role === "spectator" ? "free" : state.p2pRailRule;

    if (effectiveRailRule === "ban_rail") {
      const hasStations = Boolean(state.stationQuizEnabled && state.quizStationLines.size > 0);
      if (hasStations) {
        state.transportMode = state.transportMode === "stations_only" ? "off" : "stations_only";
        updateRoadAndRailwayTileOverlays();
        refreshAllPolygonStyles();
        setFeedback(
          state.transportMode === "stations_only"
            ? "🚉 已開啟「僅車站」模式 (軌道與公路路網已禁用)"
            : "🚫 已關閉路網與車站疊圖",
          "info"
        );
        return;
      }
      setFeedback("🔒 本場對戰房主已禁用 (Ban) 所有路網與車站！", "warn");
      return;
    }
    if (effectiveRailRule === "force_lines" || effectiveRailRule === "force_rail_only") {
      setFeedback("🔒 本場對戰房主已強制鎖定路網模式！", "warn");
      return;
    }
    if (effectiveRailRule === "ban_roads_only") {
      state.transportMode = state.transportMode === "rail_only" ? "off" : "rail_only";
      updateRoadAndRailwayTileOverlays();
      refreshAllPolygonStyles();
      setFeedback(
        state.transportMode === "rail_only"
          ? "🚄 已開啟「純軌道路網」模式 (線路+車站，公路已禁用)"
          : "🚫 已關閉路網與車站疊圖",
        "info"
      );
      return;
    }

    const order = state.enableLegacyStationOnlyMode
      ? ["off", "rail_only", "lines_and_stations", "stations_only"]
      : ["off", "rail_only", "lines_and_stations"];
    const curIdx = order.indexOf(state.transportMode);
    const nextMode = curIdx >= 0 ? order[(curIdx + 1) % order.length] : "off";
    state.transportMode = nextMode;
    updateRoadAndRailwayTileOverlays();
    refreshAllPolygonStyles();
    const modeDesc =
      nextMode === "rail_only"
        ? "🚄 已開啟「純軌道路網」模式 (軌道線路+車站點位)"
        : nextMode === "lines_and_stations"
        ? "🛣️ 已開啟「完整路網」模式 (軌道+車站+公路盾牌)"
        : nextMode === "stations_only"
        ? "📍 已開啟舊版「僅車站」模式"
        : "🚫 已關閉路網與車站疊圖";
    setFeedback(modeDesc, "info");
  });

  const chkLegacySt = document.getElementById("chk-enable-legacy-stations-only");
  const btnLegacySt = document.getElementById("btn-tmode-stations-only");
  const tmodeGrid = document.getElementById("transport-mode-grid");
  if (chkLegacySt) {
    chkLegacySt.addEventListener("change", (e) => {
      state.enableLegacyStationOnlyMode = e.target.checked;
      if (btnLegacySt) btnLegacySt.classList.toggle("hidden", !state.enableLegacyStationOnlyMode);
      if (tmodeGrid) {
        tmodeGrid.className = state.enableLegacyStationOnlyMode
          ? "grid grid-cols-1 sm:grid-cols-4 gap-2"
          : "grid grid-cols-1 sm:grid-cols-3 gap-2";
      }
      if (!state.enableLegacyStationOnlyMode && state.transportMode === "stations_only") {
        state.transportMode = "rail_only";
        renderTransportModalChecklist();
        updateRoadAndRailwayTileOverlays();
        refreshAllPolygonStyles();
      }
    });
  }

  document.getElementById("btn-open-transport-cfg").addEventListener("click", () => {
    const effectiveRailRule = state.role === "spectator" ? "free" : state.p2pRailRule;
    if (effectiveRailRule === "ban_rail") {
      const hasStations = Boolean(state.stationQuizEnabled && state.quizStationLines.size > 0);
      if (!hasStations) {
        setFeedback("🚫 本場對戰已禁用 (Ban) 路網與車站模式！", "warn");
        return;
      }
    }
    renderTransportModalChecklist();
    document.getElementById("modal-transport").classList.remove("hidden");
  });

  document.getElementById("btn-close-transport").addEventListener("click", () => {
    document.getElementById("modal-transport").classList.add("hidden");
  });

  document.getElementById("btn-apply-transport").addEventListener("click", () => {
    document.getElementById("modal-transport").classList.add("hidden");
    if (state.quizTargetMode !== "region" && canLocalModifyGameConfig()) {
      const railSelected = Array.from(state.selectedTransportLines).filter((id) => !id.startsWith("hw_"));
      if (state.transportMode !== "off" && railSelected.length > 0) {
        state.quizStationLines = new Set(railSelected);
        state.stationQuizEnabled = true;
      } else if (state.transportMode === "off") {
        state.stationQuizEnabled = false;
      }
    }
    updateRoadAndRailwayTileOverlays();
    refreshAllPolygonStyles();
    updateScoreAndProgressUI();
  });

  document.querySelectorAll(".tmode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.transportMode = btn.getAttribute("data-tmode");
      renderTransportModalChecklist();
      updateRoadAndRailwayTileOverlays();
      refreshAllPolygonStyles();
    });
  });

  document.getElementById("btn-toggle-borders").addEventListener("click", () => {
    setDistrictBordersVisible(!state.showDistrictBorders);
  });

  document.getElementById("chk-modal-borders").addEventListener("change", (e) => {
    setDistrictBordersVisible(e.target.checked);
  });

  document.getElementById("chk-show-station-names").addEventListener("change", (e) => {
    state.showStationNames = e.target.checked;
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    updateRoadAndRailwayTileOverlays();
  });

  const chkHideMrt = document.getElementById("chk-hide-mrt-lines-openrail");
  if (chkHideMrt) {
    chkHideMrt.addEventListener("change", (e) => {
      state.hideMrtLinesOnOpenRail = e.target.checked;
      if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
      updateRoadAndRailwayTileOverlays();
    });
  }

  const handleTerminusToggle = (checked) => {
    if (!canLocalModifyGameConfig()) return;
    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange({ showStationTerminusHints: checked }, "頭尾端點站提示");
      return;
    }
    state.showStationTerminusHints = checked;
    const c1 = document.getElementById("chk-station-terminus-hints");
    const c2 = document.getElementById("chk-transport-terminus-hints");
    if (c1) c1.checked = checked;
    if (c2) c2.checked = checked;
    renderScopeModalGrid();
    renderTransportModalChecklist();
    if (typeof updateRoadAndRailwayTileOverlays === "function") updateRoadAndRailwayTileOverlays();
    if (state.targetStationKey && typeof updateTargetBannerUI === "function") updateTargetBannerUI();
    if (state.isHost && state.roomCode) onHostSettingChange("頭尾端點站提示");
  };

  document.getElementById("chk-station-terminus-hints")?.addEventListener("change", (e) => handleTerminusToggle(e.target.checked));
  document.getElementById("chk-transport-terminus-hints")?.addEventListener("change", (e) => handleTerminusToggle(e.target.checked));

  const handleFilterStationsByRegionToggle = (checked) => {
    if (!canLocalModifyGameConfig()) {
      setFeedback("🔒 僅房主可調整區域鐵道過濾設定！", "warn");
      syncConfigButtonsUI();
      return;
    }
    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange({ filterStationsByRegion: checked }, "區域鐵道過濾");
      return;
    }
    state.filterStationsByRegion = Boolean(checked);
    ["chk-mixed-filter-station-region", "chk-simple-filter-station-region", "chk-adv-filter-station-region"].forEach((cid) => {
      const el = document.getElementById(cid);
      if (el) el.checked = state.filterStationsByRegion;
    });
    renderScopeModalGrid();
    if (typeof updateRoadAndRailwayTileOverlays === "function") updateRoadAndRailwayTileOverlays();
    if (typeof updateScoreAndProgressUI === "function") updateScoreAndProgressUI();
    if (state.isHost && state.roomCode) onHostSettingChange("區域鐵道過濾");
  };

  ["chk-mixed-filter-station-region", "chk-simple-filter-station-region", "chk-adv-filter-station-region"].forEach((cid) => {
    document.getElementById(cid)?.addEventListener("change", (e) => handleFilterStationsByRegionToggle(e.target.checked));
  });

  // Transport Preset Buttons
  const _getActiveTransportLines = () =>
    typeof getSelectableLinesForActivePack === "function"
      ? getSelectableLinesForActivePack()
      : TAIWAN_SELECTABLE_LINES;
  document.getElementById("btn-tpreset-all").addEventListener("click", () => {
    state.selectedTransportLines = new Set(_getActiveTransportLines().map((l) => l.id));
    if (state.transportMode === "off") state.transportMode = "lines_and_stations";
    renderTransportModalChecklist();
  });
  document.getElementById("btn-tpreset-pure-rail")?.addEventListener("click", () => {
    state.selectedTransportLines = new Set(_getActiveTransportLines().filter((l) => !l.isHighway).map((l) => l.id));
    state.transportMode = "rail_only";
    renderTransportModalChecklist();
    updateRoadAndRailwayTileOverlays();
    refreshAllPolygonStyles();
    setFeedback("🚄 已套用「純軌道路網」預設組合", "info");
  });
  document.getElementById("btn-tpreset-rail-all").addEventListener("click", () => {
    state.selectedTransportLines = new Set(_getActiveTransportLines().filter((l) => !l.isHighway).map((l) => l.id));
    if (state.transportMode === "off") state.transportMode = "lines_and_stations";
    renderTransportModalChecklist();
  });
  document.getElementById("btn-tpreset-tra").addEventListener("click", () => {
    state.selectedTransportLines = new Set(TAIWAN_SELECTABLE_LINES.filter((l) => l.id.startsWith("tra_")).map((l) => l.id));
    if (state.transportMode === "off") state.transportMode = "lines_and_stations";
    renderTransportModalChecklist();
  });
  document.getElementById("btn-tpreset-mrt-lrt").addEventListener("click", () => {
    state.selectedTransportLines = new Set(
      TAIWAN_SELECTABLE_LINES.filter((l) => l.id.startsWith("mrt_") || l.id.startsWith("lrt_") || l.id.startsWith("gon_")).map((l) => l.id)
    );
    if (state.transportMode === "off") state.transportMode = "lines_and_stations";
    renderTransportModalChecklist();
  });
  document.getElementById("btn-tpreset-heritage").addEventListener("click", () => {
    state.selectedTransportLines = new Set(
      TAIWAN_SELECTABLE_LINES.filter((l) => l.id.startsWith("for_") || l.id.startsWith("sug_") || l.id.startsWith("gon_")).map((l) => l.id)
    );
    if (state.transportMode === "off") state.transportMode = "lines_and_stations";
    renderTransportModalChecklist();
  });
  document.getElementById("btn-tpreset-highway").addEventListener("click", () => {
    state.selectedTransportLines = new Set(TAIWAN_SELECTABLE_LINES.filter((l) => l.isHighway).map((l) => l.id));
    if (state.transportMode === "off") state.transportMode = "lines_and_stations";
    renderTransportModalChecklist();
  });
  document.getElementById("btn-tpreset-none").addEventListener("click", () => {
    state.selectedTransportLines.clear();
    renderTransportModalChecklist();
  });

  document.getElementById("btn-leader-mode").addEventListener("click", () => {
    const modes = ["smart", "all_callout", "inline_only"];
    const labels = {
      smart: "標註: 智慧內嵌+拉線",
      all_callout: "標註: 強制外圍拉線",
      inline_only: "標註: 僅內嵌文字"
    };
    const nextIdx = (modes.indexOf(state.leaderLineMode) + 1) % modes.length;
    state.leaderLineMode = modes[nextIdx];
    document.getElementById("leader-mode-label").textContent = labels[state.leaderLineMode];
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    renderSmartLabelsAndLeaderLines();
  });

  document.getElementById("btn-view-all")?.addEventListener("click", () => _resetToFullPackView());
  document.getElementById("btn-view-all-taiwan")?.addEventListener("click", () => _resetToFullPackView());
  document.getElementById("btn-mobile-jump-toggle")?.addEventListener("click", () => {
    const list = document.getElementById("quick-jump-list");
    if (list) {
      list.classList.toggle("hidden");
      list.classList.toggle("flex");
    }
  });
  document.getElementById("btn-reset-view-side")?.addEventListener("click", () => _resetToFullPackView());
  document.getElementById("btn-view-north").addEventListener("click", () => map.flyTo([25.04, 121.52], 11, { duration: 0.28 }));
  document.getElementById("btn-view-kinmen").addEventListener("click", () => map.flyTo([24.44, 118.36], 11, { duration: 0.28 }));
  document.getElementById("btn-view-matsu").addEventListener("click", () => map.flyTo([26.16, 119.95], 11, { duration: 0.28 }));
  document.getElementById("btn-view-penghu").addEventListener("click", () => map.flyTo([23.57, 119.61], 11, { duration: 0.28 }));

  document.getElementById("btn-zoom-in").addEventListener("click", () => map && map.zoomIn());
  document.getElementById("btn-zoom-out").addEventListener("click", () => map && map.zoomOut());

  document.querySelectorAll(".diff-btn").forEach((btn) => {
    btn.addEventListener("click", () => setDifficulty(btn.getAttribute("data-diff")));
  });
  document.querySelectorAll(".diff-strategy-btn").forEach((btn) => {
    btn.addEventListener("click", () => setPackDifficultyMode(btn.getAttribute("data-diff-mode")));
  });
  document.querySelectorAll(".playmode-btn").forEach((btn) => {
    btn.addEventListener("click", () => setPlayMode(btn.getAttribute("data-playmode")));
  });
  document.querySelectorAll(".satellite-style-btn").forEach((btn) => {
    btn.addEventListener("click", () => setSatelliteStyle(btn.getAttribute("data-sat-style")));
  });
  document.getElementById("chk-satellite-lock-viewport")?.addEventListener("change", (e) => {
    setSatelliteLockViewport(e.target.checked);
  });
  document.getElementById("chk-satellite-disable-auto-match")?.addEventListener("change", (e) => {
    setSatelliteDisableAutoMatch(e.target.checked);
  });
  document.getElementById("chk-satellite-attempt-limit")?.addEventListener("change", (e) => {
    setSatelliteAttemptLimitEnabled(e.target.checked);
  });
  document.getElementById("input-satellite-attempt-limit")?.addEventListener("change", (e) => {
    setSatelliteAttemptLimit(e.target.value);
  });
  document.getElementById("chk-satellite-wrong-penalty")?.addEventListener("change", (e) => {
    setSatelliteWrongPenaltyEnabled(e.target.checked);
  });
  document.getElementById("input-satellite-wrong-penalty")?.addEventListener("change", (e) => {
    setSatelliteWrongPenaltyPoints(e.target.value);
  });
  document.querySelectorAll(".pindrop-rounds-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (typeof setPinDropRounds === "function") {
        setPinDropRounds(btn.getAttribute("data-pindrop-rounds"));
      }
    });
  });
  document.querySelectorAll(".pindrop-layer-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (typeof setPinDropBaseLayer === "function") {
        setPinDropBaseLayer(btn.getAttribute("data-pindrop-layer"));
      }
    });
  });
  document.getElementById("chk-pindrop-lock-layer")?.addEventListener("change", (e) => {
    if (typeof setPinDropLockBaseLayer === "function") {
      setPinDropLockBaseLayer(e.target.checked);
    }
  });
  document.getElementById("chk-pindrop-show-target-outline")?.addEventListener("change", (e) => {
    if (typeof setPinDropShowTargetOutline === "function") {
      setPinDropShowTargetOutline(e.target.checked);
    }
  });
  document.getElementById("chk-pindrop-show-borders")?.addEventListener("change", (e) => {
    if (typeof setPinDropShowBorders === "function") {
      setPinDropShowBorders(e.target.checked);
    }
  });
  document.getElementById("chk-pindrop-hide-county")?.addEventListener("change", (e) => {
    if (typeof setPinDropHideCounty === "function") {
      setPinDropHideCounty(e.target.checked);
    }
  });
  document.getElementById("btn-pindrop-confirm")?.addEventListener("click", () => {
    if (typeof confirmPinDropGuess === "function") confirmPinDropGuess();
  });
  document.getElementById("btn-pindrop-next")?.addEventListener("click", () => {
    if (typeof nextPinDropRound === "function") nextPinDropRound();
  });
  document.getElementById("btn-pindrop-finish-endless")?.addEventListener("click", () => {
    if (typeof finishPinDropGame === "function") finishPinDropGame("giveup");
  });
  document.getElementById("btn-pindrop-play-again")?.addEventListener("click", () => {
    document.getElementById("modal-pindrop-summary")?.classList.add("hidden");
    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
    if (typeof resetGame === "function") resetGame();
    else if (typeof startPinDropGame === "function") startPinDropGame();
  });
  document.getElementById("btn-pindrop-dock-replay")?.addEventListener("click", () => {
    if (typeof resetGame === "function") resetGame();
    else if (typeof startPinDropGame === "function") startPinDropGame();
  });
  document.getElementById("btn-pindrop-view-summary")?.addEventListener("click", () => {
    if (typeof reopenPinDropSummaryModal === "function") reopenPinDropSummaryModal();
  });
  document.getElementById("btn-pindrop-share")?.addEventListener("click", () => {
    if (typeof sharePinDropSummary === "function") sharePinDropSummary();
  });
  const closePinDropSummaryToMap = () => {
    document.getElementById("modal-pindrop-summary")?.classList.add("hidden");
    if (state.pinDrop && state.pinDrop.phase === "finished") {
      document.getElementById("btn-reopen-settlement")?.classList.remove("hidden");
    }
    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
  };
  document.getElementById("btn-pindrop-close-summary")?.addEventListener("click", closePinDropSummaryToMap);
  document.getElementById("btn-pindrop-review-map")?.addEventListener("click", closePinDropSummaryToMap);
  const openReconfigFromPinDrop = () => {
    document.getElementById("modal-pindrop-summary")?.classList.add("hidden");
    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
    if (typeof openModeSettingsModal === "function") openModeSettingsModal("simple");
  };
  document.getElementById("btn-pindrop-reconfig")?.addEventListener("click", openReconfigFromPinDrop);
  document.getElementById("btn-pindrop-dock-reconfig")?.addEventListener("click", openReconfigFromPinDrop);
  document.getElementById("btn-pindrop-exit-mode")?.addEventListener("click", openReconfigFromPinDrop);

  document.querySelectorAll(".hub-timer-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!canLocalModifyGameConfig()) return;
      const mode = btn.getAttribute("data-timermode") || "up";
      const sec = parseInt(btn.getAttribute("data-sec"), 10) || 300;
      if (state.isHost && state.roomCode) {
        requestOrApplyConfigChange({ timerMode: mode, countdownTotalSec: sec }, "計時模式");
        return;
      }
      state.timerMode = mode;
      state.countdownTotalSec = sec;
      document.getElementById("btn-timer-mode").textContent =
        mode === "up" ? "正計時" : `倒數 ${Math.round(sec / 60)}m`;
      syncConfigButtonsUI();
      resetGame();
      if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
      if (state.isHost && state.roomCode) onHostSettingChange("計時模式");
    });
  });

  document.querySelectorAll(".target-limit-btn").forEach((btn) => {
    btn.addEventListener("click", () => setTargetQuestionLimit(btn.getAttribute("data-target-limit")));
  });
  document.getElementById("input-target-question-limit")?.addEventListener("change", (e) => {
    setTargetQuestionLimit(e.target.value);
  });
  document.getElementById("chk-allow-pass")?.addEventListener("change", (e) => {
    setAllowPass(e.target.checked);
  });
  document.getElementById("chk-target-hide-guessed")?.addEventListener("change", (e) => {
    setHideGuessedOthers(e.target.checked);
  });
  document.getElementById("chk-pindrop-hide-guessed")?.addEventListener("change", (e) => {
    if (typeof setPinDropHideGuessed === "function") {
      setPinDropHideGuessed(e.target.checked);
    }
  });
  document.getElementById("chk-target-countdown-rush")?.addEventListener("change", (e) => {
    setQuestionCountdownEnabled(e.target.checked);
  });
  document.getElementById("chk-pindrop-countdown-rush")?.addEventListener("change", (e) => {
    setQuestionCountdownEnabled(e.target.checked);
  });
  document.getElementById("chk-pindrop-countdown-bonus")?.addEventListener("change", (e) => {
    if (typeof setPinDropCountdownBonus === "function") {
      setPinDropCountdownBonus(e.target.checked);
    }
  });
  const applyPinDropDoubleClickSubmitPref = (checked) => {
    state.pinDropDoubleClickSubmit = Boolean(checked);
    if (typeof syncDisplayPrefsUI === "function") syncDisplayPrefsUI();
    if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    if (typeof syncPinDropDoubleClickZoom === "function") syncPinDropDoubleClickZoom();
    if (typeof updatePinDropBannerAndDockUI === "function") updatePinDropBannerAndDockUI();
  };
  document.getElementById("chk-pindrop-dblclick-submit")?.addEventListener("change", (e) => {
    applyPinDropDoubleClickSubmitPref(e.target.checked);
  });
  document.getElementById("chk-perf-pindrop-dblclick")?.addEventListener("change", (e) => {
    applyPinDropDoubleClickSubmitPref(e.target.checked);
  });
  document.querySelectorAll(".question-countdown-sec-btn").forEach((btn) => {
    btn.addEventListener("click", () => setQuestionCountdownSec(btn.getAttribute("data-qcd-sec")));
  });
  document.querySelectorAll(".question-countdown-mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => setQuestionCountdownMode(btn.getAttribute("data-qcd-mode")));
  });
  document.getElementById("btn-target-pass")?.addEventListener("click", () => {
    if (typeof passCurrentTarget === "function") passCurrentTarget();
  });
  document.getElementById("btn-target-next")?.addEventListener("click", () => pickNextTargetRegion());
  document.getElementById("btn-target-hint")?.addEventListener("click", () => giveTargetHint());
  document.getElementById("btn-target-reveal-outline")?.addEventListener("click", () => {
    if (typeof revealSatelliteOutline === "function") revealSatelliteOutline();
    else giveTargetHint();
  });
  document.getElementById("btn-target-exit")?.addEventListener("click", () => exitTargetQuizMode());
  document.getElementById("btn-dir-n")?.addEventListener("click", () => moveTargetByDirection("N"));
  document.getElementById("btn-dir-s")?.addEventListener("click", () => moveTargetByDirection("S"));
  document.getElementById("btn-dir-w")?.addEventListener("click", () => moveTargetByDirection("W"));
  document.getElementById("btn-dir-e")?.addEventListener("click", () => moveTargetByDirection("E"));

  const handleAllowTargetHintsToggle = (checked) => {
    if (!canLocalModifyGameConfig()) {
      setFeedback("🔒 僅房主可調整目標提示開關！", "warn");
      syncConfigButtonsUI();
      return;
    }
    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange({ allowTargetHints: Boolean(checked) }, "目標提示權限");
      return;
    }
    state.allowTargetHints = Boolean(checked);
    ["chk-allow-target-hints", "chk-room-allow-target-hints"].forEach((cid) => {
      const el = document.getElementById(cid);
      if (el) el.checked = state.allowTargetHints;
    });
    updateTargetBannerUI();
    if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
    if (state.isHost && state.roomCode) onHostSettingChange("目標提示權限");
  };
  ["chk-allow-target-hints", "chk-room-allow-target-hints"].forEach((cid) => {
    document.getElementById(cid)?.addEventListener("change", (e) => handleAllowTargetHintsToggle(e.target.checked));
  });

  // Language switcher bindings (Top bar, Mode Settings modal, Display Preferences modal)
  ["ui-lang-select", "perf-ui-lang-select", "scope-ui-lang-select"].forEach((sid) => {
    document.getElementById(sid)?.addEventListener("change", (e) => {
      if (typeof setUiLocale === "function") {
        setUiLocale(e.target.value);
      }
    });
  });
  document.getElementById("perf-default-lang-select")?.addEventListener("change", (e) => {
    const val = e.target.value;
    if (typeof setDefaultUiLocalePref === "function") {
      setDefaultUiLocalePref(val);
    }
    if (typeof setUiLocale === "function") {
      if (val === "auto" && typeof detectBrowserUiLocale === "function") {
        setUiLocale(detectBrowserUiLocale(), { persist: false });
      } else {
        setUiLocale(val);
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.isComposing || state.isImeComposing) return;
    const tag = document.activeElement ? document.activeElement.tagName : "";
    const activeId = document.activeElement ? document.activeElement.id : "";

    if (state.playMode === "pin_drop" && (e.key === " " || e.key === "Spacebar" || e.key === "Enter")) {
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const anyModalOpen = MODAL_IDS.some((id) => {
        const m = document.getElementById(id);
        return m && !m.classList.contains("hidden");
      });
      if (anyModalOpen) return;
      if (state.pinDrop && state.pinDrop.phase === "placing" && state.pinDrop.guessLatLng) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        if (typeof confirmPinDropGuess === "function") confirmPinDropGuess();
        return;
      }
      if (state.pinDrop && state.pinDrop.phase === "revealed") {
        if (typeof e.preventDefault === "function") e.preventDefault();
        if (typeof nextPinDropRound === "function") nextPinDropRound();
        return;
      }
    }

    if (tag === "INPUT" && activeId !== "answer-input") return;

    const inputEl = document.getElementById("answer-input");
    if (!inputEl || inputEl.value.length > 0) return;

    const suffixContainerEl = document.getElementById("suffix-container");
    const suffixInputEl = document.getElementById("suffix-input");
    const prefixSelectEl = document.getElementById("prefix-select");

    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const suffixList = typeof getActiveQuickSuffixes === "function" ? getActiveQuickSuffixes() : [];
      if (!suffixContainerEl || suffixContainerEl.classList.contains("hidden") || suffixList.length <= 1) return;
      e.preventDefault();
      const curSuffix = suffixInputEl ? suffixInputEl.value : "";
      let idx = suffixList.indexOf(curSuffix);
      if (idx < 0) idx = 0;
      const step = e.key === "ArrowRight" ? 1 : -1;
      const nextIdx = (idx + step + suffixList.length) % suffixList.length;
      const nextSuffix = suffixList[nextIdx];
      if (suffixInputEl) suffixInputEl.value = nextSuffix;
      if (typeof updateSuffixControlsUI === "function") updateSuffixControlsUI();
      setFeedback(`🏷️ 左右鍵快速切換後綴：「${nextSuffix || "無後綴"}」`, "info");
      inputEl.focus({ preventScroll: true });
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const prefixContainerEl = document.getElementById("prefix-container");
      if (!prefixSelectEl || (prefixContainerEl && prefixContainerEl.classList.contains("hidden")) || prefixSelectEl.options.length <= 1) return;
      e.preventDefault();
      const totalOpts = prefixSelectEl.options.length;
      const curIdx = prefixSelectEl.selectedIndex >= 0 ? prefixSelectEl.selectedIndex : 0;
      const step = e.key === "ArrowDown" ? 1 : -1;
      const nextIdx = (curIdx + step + totalOpts) % totalOpts;
      prefixSelectEl.selectedIndex = nextIdx;
      updateLiveCombinedPreview();
      const opt = prefixSelectEl.options[nextIdx];
      const chosenText = (opt && opt.value) || "無固定前綴";
      setFeedback(`📍 上下鍵快速切換縣市前綴：「${chosenText}」`, "info");
      inputEl.focus({ preventScroll: true });
    }
  });

  // ============================================================================
  // WINDOWS IME COMPOSITION-SAFE INPUT HANDLING
  // ============================================================================
  const answerInput = document.getElementById("answer-input");
  const prefixSelect = document.getElementById("prefix-select");
  const suffixInput = document.getElementById("suffix-input");

  answerInput.addEventListener("compositionstart", () => {
    state.isImeComposing = true;
  });

  answerInput.addEventListener("compositionend", () => {
    state.isImeComposing = false;
    updateLiveCombinedPreview();
    if (isAutoSubmitAllowedNow()) {
      setTimeout(() => {
        if (!state.isImeComposing && answerInput.value.trim() && isAutoSubmitAllowedNow()) {
          evaluateGuess(answerInput.value, true);
        }
      }, 0);
    }
  });

  answerInput.addEventListener("input", (e) => {
    if (e.isComposing || state.isImeComposing) return;
    updateLiveCombinedPreview();
    if (isAutoSubmitAllowedNow()) {
      evaluateGuess(answerInput.value, true);
    }
  });

  document.getElementById("answer-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (state.isImeComposing || state.role === "spectator") return;
    evaluateGuess(answerInput.value, false);
  });

  // Clicking non-interactive space in the input dock (e.g. gap before input) focuses #answer-input
  const inputDockCard = document.getElementById("input-dock-card");
  if (inputDockCard) {
    inputDockCard.addEventListener("mousedown", (e) => {
      if (state.role === "spectator" || state.isGameOver) return;
      if (e.target.closest("input, select, button, label, a, option")) return;
      e.preventDefault();
      answerInput.focus({ preventScroll: true });
    });
  }

  prefixSelect.addEventListener("change", () => {
    updateLiveCombinedPreview();
    answerInput.focus({ preventScroll: true });
  });

  suffixInput.addEventListener("input", () => {
    updateLiveCombinedPreview();
  });

  const suffixQuickGroup = document.getElementById("suffix-quick-group");
  if (suffixQuickGroup) {
    suffixQuickGroup._delegatedSuffixClick = true;
    suffixQuickGroup.addEventListener("click", (e) => {
      const btn = e.target && typeof e.target.closest === "function" ? e.target.closest(".suffix-quick-btn") : null;
      if (!btn) return;
      const s = btn.getAttribute("data-suffix") || "";
      if (suffixInput) suffixInput.value = s;
      if (typeof updateSuffixControlsUI === "function") updateSuffixControlsUI();
      else updateLiveCombinedPreview();
      if (answerInput) answerInput.focus({ preventScroll: true });
    });
  }

  // Give up & Reveal Answers (Both Top Bar button and Bottom Dock button)
  const triggerGiveUp = () => {
    if (state.role === "spectator") return;
    giveUpAndReveal();
  };
  document.getElementById("btn-give-up")?.addEventListener("click", triggerGiveUp);
  document.getElementById("btn-top-give-up")?.addEventListener("click", triggerGiveUp);

  // Study Mode (背題模式: Top Bar, Footer, and Study Dock buttons)
  document.getElementById("btn-top-study")?.addEventListener("click", () => toggleStudyMode());
  document.getElementById("btn-study-mode")?.addEventListener("click", () => toggleStudyMode());
  document.getElementById("btn-study-start-quiz")?.addEventListener("click", () => {
    if (state.playMode === "study") toggleStudyMode();
  });
  document.getElementById("btn-study-open-scope")?.addEventListener("click", () => {
    openModeSettingsModal("simple");
  });

  document.getElementById("btn-restart").addEventListener("click", () => {
    if (state.role === "spectator") return;
    resetGame();
  });

  // Performance & Display Settings Modal (Persisted per device)
  const syncDisplayPrefsUI = () => {
    const pct = Math.round((Number(state.mapFontScale) || 1.0) * 100);
    const fontRange = document.getElementById("perf-font-scale-range");
    const fontVal = document.getElementById("perf-font-scale-val");
    if (fontRange) fontRange.value = String(pct);
    if (fontVal) fontVal.textContent = `${pct}%`;
    document.querySelectorAll(".perf-font-preset-btn").forEach((btn) => {
      const targetPct = parseInt(btn.getAttribute("data-font-scale"), 10);
      const isAct = targetPct === pct;
      btn.className = isAct
        ? "perf-font-preset-btn py-1.5 rounded-xl bg-sky-500/25 text-sky-200 border border-sky-400 font-bold text-[11px] transition"
        : "perf-font-preset-btn py-1.5 rounded-xl bg-slate-950/90 hover:bg-slate-800 text-slate-300 border border-slate-700 font-bold text-[11px] transition";
    });
    const dragSel = document.getElementById("perf-drag-mode-select");
    if (dragSel) dragSel.value = state.dragSyncMode || "realtime_raf";
    const gapPct = Math.round((Number.isFinite(Number(state.floatingLabelGapScale)) ? Number(state.floatingLabelGapScale) : 1.0) * 100);
    const gapRange = document.getElementById("perf-floating-gap-range");
    const gapVal = document.getElementById("perf-floating-gap-val");
    if (gapRange) gapRange.value = String(gapPct);
    if (gapVal) gapVal.textContent = gapPct === 0 ? "緊貼 0%" : `${gapPct}%`;
    const overlapSel = document.getElementById("perf-floating-overlap-select");
    if (overlapSel) overlapSel.value = state.floatingLabelOverlapMode || "auto";
    const maxLblRange = document.getElementById("perf-max-labels-range");
    const maxLblVal = document.getElementById("perf-max-labels-val");
    if (maxLblRange) maxLblRange.value = String(state.maxVisibleCallouts);
    if (maxLblVal) maxLblVal.textContent = `${state.maxVisibleCallouts} 個`;
    const minPxRange = document.getElementById("perf-min-px-range");
    const minPxVal = document.getElementById("perf-min-px-val");
    if (minPxRange) minPxRange.value = String(state.minPolygonPixelSize);
    if (minPxVal) minPxVal.textContent = `${state.minPolygonPixelSize} px`;
    const chkLite = document.getElementById("chk-perf-lite");
    if (chkLite) chkLite.checked = Boolean(state.perfLiteMode);
    const chkPerfPinDbl = document.getElementById("chk-perf-pindrop-dblclick");
    if (chkPerfPinDbl) chkPerfPinDbl.checked = Boolean(state.pinDropDoubleClickSubmit);
    const chkPinDbl = document.getElementById("chk-pindrop-dblclick-submit");
    if (chkPinDbl) chkPinDbl.checked = Boolean(state.pinDropDoubleClickSubmit);
    if (document.body && document.body.classList) {
      document.body.classList.toggle("perf-lite", Boolean(state.perfLiteMode));
    }
    const leaderLabels = {
      smart: "標註: 智慧內嵌+拉線",
      all_callout: "標註: 強制外圍拉線",
      inline_only: "標註: 僅內嵌文字"
    };
    const leaderEl = document.getElementById("leader-mode-label");
    if (leaderEl && leaderLabels[state.leaderLineMode]) {
      leaderEl.textContent = leaderLabels[state.leaderLineMode];
    }
    const bBtn = document.getElementById("btn-toggle-borders");
    if (bBtn) {
      const sp = bBtn.querySelector("span") || bBtn;
      sp.textContent = `🗺️ 區界: ${state.showDistrictBorders ? "開" : "關"}`;
      bBtn.className = state.showDistrictBorders
        ? "apple-glass-pill px-2 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold text-slate-100 border border-slate-600/90 bg-slate-800/90 hover:bg-slate-700/90 transition flex items-center gap-1 whitespace-nowrap"
        : "apple-glass-pill px-2 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-medium text-slate-400 border border-slate-700/80 hover:bg-slate-800 transition flex items-center gap-1 whitespace-nowrap";
    }
    const chkModalB = document.getElementById("chk-modal-borders");
    if (chkModalB) chkModalB.checked = Boolean(state.showDistrictBorders);
    const chkStName = document.getElementById("chk-show-station-names");
    if (chkStName) chkStName.checked = Boolean(state.showStationNames);
    const chkHideMrtEl = document.getElementById("chk-hide-mrt-lines-openrail");
    if (chkHideMrtEl) chkHideMrtEl.checked = Boolean(state.hideMrtLinesOnOpenRail);
    const chkRawRailEl = document.getElementById("chk-raw-rail-tile");
    if (chkRawRailEl) chkRawRailEl.checked = Boolean(state.showRawOpenRailwayTile);
    const audioBtn = document.getElementById("btn-audio-toggle");
    const audioIcon = document.getElementById("audio-toggle-icon");
    if (audioIcon) audioIcon.textContent = state.soundEnabled ? "🔊" : "🔇";
    if (audioBtn) {
      audioBtn.className = state.soundEnabled
        ? "px-2 py-1 sm:py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-bold text-white border border-slate-500 flex items-center justify-center transition"
        : "px-2 py-1 sm:py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-bold text-slate-300 border border-slate-700 flex items-center justify-center transition";
    }
  };
  window.syncDisplayPrefsUI = syncDisplayPrefsUI;

  const applyMapFontScalePct = (pctRaw) => {
    const clampedPct = Math.max(70, Math.min(200, parseInt(pctRaw, 10) || 100));
    state.mapFontScale = typeof clampMapFontScale === "function" ? clampMapFontScale(clampedPct / 100) : clampedPct / 100;
    syncDisplayPrefsUI();
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    if (typeof refreshMapTypographyScale === "function") {
      refreshMapTypographyScale();
    } else {
      renderSmartLabelsAndLeaderLines();
    }
  };

  document.getElementById("btn-open-perf").addEventListener("click", () => {
    syncDisplayPrefsUI();
    document.getElementById("modal-perf").classList.remove("hidden");
  });
  document.getElementById("btn-close-perf").addEventListener("click", () => {
    document.getElementById("modal-perf").classList.add("hidden");
  });
  document.getElementById("btn-apply-perf").addEventListener("click", () => {
    document.getElementById("modal-perf").classList.add("hidden");
    if (typeof refreshMapTypographyScale === "function") refreshMapTypographyScale();
    else renderSmartLabelsAndLeaderLines();
  });
  document.getElementById("btn-reset-perf")?.addEventListener("click", () => {
    state.mapFontScale = 1.0;
    state.floatingLabelGapScale = 1.0;
    state.floatingLabelOverlapMode = "auto";
    state.dragSyncMode = "realtime_raf";
    state.maxVisibleCallouts = 30;
    state.minPolygonPixelSize = 22;
    state.perfLiteMode = true;
    state.leaderLineMode = "smart";
    state.pinDropDoubleClickSubmit = false;
    syncDisplayPrefsUI();
    if (typeof syncPinDropDoubleClickZoom === "function") syncPinDropDoubleClickZoom();
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    if (typeof refreshMapTypographyScale === "function") refreshMapTypographyScale();
    else renderSmartLabelsAndLeaderLines();
    setFeedback("🔄 已重設顯示與優化設定為預設值", "info");
  });
  document.getElementById("perf-font-scale-range")?.addEventListener("input", (e) => {
    applyMapFontScalePct(e.target.value);
  });
  document.querySelectorAll(".perf-font-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyMapFontScalePct(btn.getAttribute("data-font-scale"));
    });
  });
  document.getElementById("perf-floating-gap-range")?.addEventListener("input", (e) => {
    const pct = Math.max(0, Math.min(200, parseInt(e.target.value, 10) || 0));
    state.floatingLabelGapScale = typeof clampFloatingLabelGapScale === "function" ? clampFloatingLabelGapScale(pct / 100) : pct / 100;
    const gapVal = document.getElementById("perf-floating-gap-val");
    if (gapVal) gapVal.textContent = pct === 0 ? "緊貼 0%" : `${pct}%`;
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    renderSmartLabelsAndLeaderLines();
  });
  document.getElementById("perf-floating-overlap-select")?.addEventListener("change", (e) => {
    const val = e.target.value;
    state.floatingLabelOverlapMode = ["auto", "offset_hide", "shrink_only", "show_all"].includes(val) ? val : "auto";
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    renderSmartLabelsAndLeaderLines();
  });
  document.getElementById("perf-drag-mode-select").addEventListener("change", (e) => {
    state.dragSyncMode = e.target.value;
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
  });
  document.getElementById("perf-max-labels-range").addEventListener("input", (e) => {
    state.maxVisibleCallouts = parseInt(e.target.value, 10) || 0;
    document.getElementById("perf-max-labels-val").textContent = `${state.maxVisibleCallouts} 個`;
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    renderSmartLabelsAndLeaderLines();
  });
  document.getElementById("perf-min-px-range").addEventListener("input", (e) => {
    state.minPolygonPixelSize = parseInt(e.target.value, 10) || 20;
    document.getElementById("perf-min-px-val").textContent = `${state.minPolygonPixelSize} px`;
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    renderSmartLabelsAndLeaderLines();
  });
  document.getElementById("chk-perf-lite").addEventListener("change", (e) => {
    state.perfLiteMode = e.target.checked;
    document.body.classList.toggle("perf-lite", state.perfLiteMode);
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
  });

  // Observe all modal overlays to keep body.modal-open scroll lock 100% synchronized
  const modalObserver = new MutationObserver(() => syncModalBodyScrollLock());
  MODAL_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    modalObserver.observe(el, { attributes: true, attributeFilter: ["class"] });
    el.addEventListener(
      "wheel",
      (ev) => {
        if (ev.target === el) {
          ev.preventDefault();
        }
      },
      { passive: false }
    );
  });
  syncModalBodyScrollLock();

  document.getElementById("btn-restore-session")?.addEventListener("click", () => {
    const saved = loadSavedSessionFromStorage();
    if (saved) resumeSavedRoomSession(saved);
  });
  document.getElementById("btn-dismiss-session")?.addEventListener("click", () => {
    clearSavedSessionFromStorage();
    document.getElementById("session-restore-banner")?.classList.add("hidden");
  });

  // Unified Dual-Action Topic Cards (Left = Exclusive Solo Select; Right = Union Multi-Select)
  const applyTopicSelection = (topic, isUnion) => {
    const features = _getActivePackFeatures();
    if (topic === "station" && !features.supportsTransportQuiz) return;
    if (["airport", "port", "reservoir", "lake", "settlement"].includes(topic) && !features.supportsPoiQuiz) return;
    if (topic === "capital" && !features.supportsCapitalQuiz) return;
    if (!canLocalModifyGameConfig()) {
      setFeedback("僅房主可調整挑戰題庫！", "warn");
      return;
    }
    const prevR = Boolean(state.regionQuizEnabled);
    const prevS = Boolean(state.stationQuizEnabled);
    let nextR = prevR;
    let nextS = prevS;
    let nextA = Boolean(state.airportQuizEnabled);
    let nextP = Boolean(state.portQuizEnabled);
    let nextRes = Boolean(state.reservoirQuizEnabled);
    let nextLk = Boolean(state.lakeQuizEnabled);
    let nextStl = Boolean(state.settlementQuizEnabled);
    let nextCap = Boolean(state.capitalQuizEnabled);
    let nextLm = Boolean(state.landmarkQuizEnabled);
    let nextCounties = new Set(state.selectedCounties);
    let nextTownIds = new Set(state.selectedTownIds);
    let nextLines = new Set(state.quizStationLines);
    let nextApSubs = new Set(state.airportSubTypes);
    let nextPtSubs = new Set(state.portSubTypes);
    let nextResSubs = new Set(state.reservoirSubTypes);
    let nextLkSubs = new Set(state.lakeSubTypes);
    let nextStlSubs = new Set(state.settlementSubTypes);
    let nextFilterByRegion = Boolean(state.filterStationsByRegion);

    if (isUnion) {
      if (topic === "region") nextR = !nextR;
      else if (topic === "station") nextS = !nextS;
      else if (topic === "airport") nextA = !nextA;
      else if (topic === "port") nextP = !nextP;
      else if (topic === "reservoir") nextRes = !nextRes;
      else if (topic === "lake") nextLk = !nextLk;
      else if (topic === "settlement") nextStl = !nextStl;
      else if (topic === "capital") nextCap = !nextCap;
      else if (topic === "landmark") nextLm = !nextLm;
    } else {
      nextR = topic === "region";
      nextS = topic === "station";
      nextA = topic === "airport";
      nextP = topic === "port";
      nextRes = topic === "reservoir";
      nextLk = topic === "lake";
      nextStl = topic === "settlement";
      nextCap = topic === "capital";
      nextLm = topic === "landmark";
    }

    if (!nextR && !nextS && !nextA && !nextP && !nextRes && !nextLk && !nextStl && !nextCap && !nextLm) {
      setFeedback("至少需保留 1 種挑戰題庫！", "warn");
      return;
    }

    if (nextR && (nextCounties.size === 0 || nextTownIds.size === 0)) {
      const activeGroups = _getActivePackGroups();
      const activeItems = _getActivePackItems();
      nextCounties = new Set(activeGroups.map((c) => c.name));
      nextTownIds = new Set(activeItems.map((t) => t.id));
    }
    if (nextS && nextLines.size === 0) {
      nextLines = new Set(getDefaultStationQuizLines());
    }
    // When turning Station ON while Region is ON (or Region ON while Station is ON), default-enable regional filtering
    if ((nextS && !prevS && nextR) || (nextR && !prevR && nextS)) {
      nextFilterByRegion = true;
    }
    if (nextA && nextApSubs.size === 0) {
      nextApSubs = new Set(["intl", "domestic", "military"]);
    }
    if (nextP && nextPtSubs.size === 0) {
      nextPtSubs = new Set(["intl_commercial", "intl_aux", "fishery_cat1"]);
    }
    if (nextRes && nextResSubs.size === 0) {
      nextResSubs = new Set(["res_major"]);
    }
    if (nextLk && nextLkSubs.size === 0) {
      nextLkSubs = new Set(["lake_scenic"]);
    }
    if (nextStl && nextStlSubs.size === 0) {
      nextStlSubs = new Set(["signage_major"]);
    }

    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange(
        {
          regionQuizEnabled: nextR,
          stationQuizEnabled: nextS,
          airportQuizEnabled: nextA,
          portQuizEnabled: nextP,
          reservoirQuizEnabled: nextRes,
          lakeQuizEnabled: nextLk,
          settlementQuizEnabled: nextStl,
          capitalQuizEnabled: nextCap,
          landmarkQuizEnabled: nextLm,
          filterStationsByRegion: nextFilterByRegion,
          selectedCounties: nextR ? Array.from(nextCounties) : [],
          selectedTownIds: nextR ? Array.from(nextTownIds) : [],
          quizStationLines: nextS ? Array.from(nextLines) : [],
          airportSubTypes: Array.from(nextApSubs),
          portSubTypes: Array.from(nextPtSubs),
          reservoirSubTypes: Array.from(nextResSubs),
          lakeSubTypes: Array.from(nextLkSubs),
          settlementSubTypes: Array.from(nextStlSubs)
        },
        "挑戰題庫"
      );
      return;
    }

    state.regionQuizEnabled = nextR;
    state.stationQuizEnabled = nextS;
    state.airportQuizEnabled = nextA;
    state.portQuizEnabled = nextP;
    state.reservoirQuizEnabled = nextRes;
    state.lakeQuizEnabled = nextLk;
    state.settlementQuizEnabled = nextStl;
    state.capitalQuizEnabled = nextCap;
    state.landmarkQuizEnabled = nextLm;
    state.filterStationsByRegion = nextFilterByRegion;
    state.selectedCounties = nextCounties;
    state.selectedTownIds = nextTownIds;
    state.quizStationLines = nextLines;
    state.airportSubTypes = nextApSubs;
    state.portSubTypes = nextPtSubs;
    state.reservoirSubTypes = nextResSubs;
    state.lakeSubTypes = nextLkSubs;
    state.settlementSubTypes = nextStlSubs;
    if (nextS && nextLines.size > 0 && state.transportMode === "off" && state.p2pRailRule !== "ban_rail") {
      state.transportMode = "rail_only";
      state.showRailOverlay = true;
    }
    if (typeof syncLegacyQuizTargetMode === "function") syncLegacyQuizTargetMode();
    renderScopeModalGrid();
    if (typeof updateRoadAndRailwayTileOverlays === "function") updateRoadAndRailwayTileOverlays();
    if (typeof refreshPoiMapLayer === "function") refreshPoiMapLayer();
  };

  document.querySelectorAll(".topic-chip-btn").forEach((card) => {
    const topic = card.getAttribute("data-topic");
    const soloBtn = card.querySelector(".geo-solo-btn");
    const unionBtn = card.querySelector(".geo-union-btn");
    if (soloBtn) soloBtn.addEventListener("click", () => applyTopicSelection(topic, false));
    if (unionBtn) unionBtn.addEventListener("click", () => applyTopicSelection(topic, true));
  });

  // Unified Dual-Action POI Subtype Cards (Left = Exclusive Solo; Right = Union Toggle)
  const applyPoiSubTypeSelection = (cat, sub, isUnion) => {
    if (!canLocalModifyGameConfig()) {
      setFeedback("僅房主可調整地標分類！", "warn");
      return;
    }
    const curSet = typeof getEnabledSubTypesForCategory === "function" ? getEnabledSubTypesForCategory(cat) : new Set();
    const catLabel = (POI_CATEGORY_META[cat] && POI_CATEGORY_META[cat].label) || "地標";
    let targetSet;
    if (isUnion) {
      targetSet = new Set(curSet);
      if (targetSet.has(sub)) {
        if (targetSet.size <= 1) {
          setFeedback(`至少需保留 1 項${catLabel}子分類！`, "warn");
          return;
        }
        targetSet.delete(sub);
      } else {
        targetSet.add(sub);
      }
    } else {
      targetSet = new Set([sub]);
    }

    if (state.isHost && state.roomCode) {
      const patch =
        cat === "airport"
          ? { airportQuizEnabled: true, airportSubTypes: Array.from(targetSet) }
          : cat === "port"
          ? { portQuizEnabled: true, portSubTypes: Array.from(targetSet) }
          : cat === "reservoir"
          ? { reservoirQuizEnabled: true, reservoirSubTypes: Array.from(targetSet) }
          : cat === "lake"
          ? { lakeQuizEnabled: true, lakeSubTypes: Array.from(targetSet) }
          : { settlementQuizEnabled: true, settlementSubTypes: Array.from(targetSet) };
      requestOrApplyConfigChange(patch, `${catLabel}分類`);
      return;
    }

    if (cat === "airport") state.airportSubTypes = targetSet;
    else if (cat === "port") state.portSubTypes = targetSet;
    else if (cat === "reservoir") state.reservoirSubTypes = targetSet;
    else if (cat === "lake") state.lakeSubTypes = targetSet;
    else if (cat === "settlement") state.settlementSubTypes = targetSet;
    renderScopeModalGrid();
    if (typeof refreshPoiMapLayer === "function") refreshPoiMapLayer();
  };

  document.querySelectorAll(".poi-subtype-btn").forEach((card) => {
    const cat = card.getAttribute("data-poi-cat");
    const sub = card.getAttribute("data-poi-sub");
    const soloBtn = card.querySelector(".geo-solo-btn");
    const unionBtn = card.querySelector(".geo-union-btn");
    if (soloBtn) soloBtn.addEventListener("click", () => applyPoiSubTypeSelection(cat, sub, false));
    if (unionBtn) unionBtn.addEventListener("click", () => applyPoiSubTypeSelection(cat, sub, true));
  });

  [
    ["btn-jump-port-advanced", "scope-port-section"],
    ["btn-jump-reservoir-advanced", "scope-reservoir-section"],
    ["btn-jump-lake-advanced", "scope-lake-section"],
    ["btn-jump-settlement-advanced", "scope-settlement-section"]
  ].forEach(([btnId, secId]) => {
    document.getElementById(btnId)?.addEventListener("click", () => {
      setSettingsTab("advanced");
      const sec = document.getElementById(secId);
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  });

  // ============================================================================
  // SEPARATE ROOM MODAL (#modal-room) & MODE SETTINGS MODAL (#modal-scope) EVENTS
  // ============================================================================
  document.getElementById("btn-open-scope")?.addEventListener("click", () => openModeSettingsModal("simple"));
  document.getElementById("btn-room-open-mode-settings")?.addEventListener("click", () => openModeSettingsModal("simple"));
  document.getElementById("btn-close-scope")?.addEventListener("click", () => {
    document.getElementById("modal-scope")?.classList.add("hidden");
  });

  // Progressive-disclosure controls for the minimalist settings sheet
  document.getElementById("btn-toggle-scope-drawer")?.addEventListener("click", () => {
    setScopeDrawerExpanded(!_scopeDrawerExpanded);
  });
  document.getElementById("btn-toggle-settings-help")?.addEventListener("click", () => {
    const pop = document.getElementById("settings-help-popover");
    const btn = document.getElementById("btn-toggle-settings-help");
    if (!pop) return;
    updateSettingsHelpPopoverContent();
    const nowHidden = !pop.classList.contains("hidden");
    pop.classList.toggle("hidden", nowHidden);
    if (btn) btn.setAttribute("aria-expanded", nowHidden ? "false" : "true");
  });
  document.getElementById("chk-pack-world-microstates")?.addEventListener("change", (e) => {
    applyPackOptionToggle("worldIncludeMicrostates", e.target.checked);
  });
  document.querySelectorAll(".world-locale-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const locVal = btn.getAttribute("data-world-locale") || "all";
      applyPackOptionToggle("worldNameLocale", locVal);
    });
  });
  document.getElementById("chk-pack-world-fullname")?.addEventListener("change", (e) => {
    applyPackOptionToggle("worldStrictFullName", e.target.checked);
  });
  const copyPresetUrlToClipboard = (url, successMsg) => {
    const fallbackCopy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) {
          setFeedback(successMsg, "success");
          return;
        }
      } catch (_) {}
      setFeedback(`🔗 設定網址：${url}`, "info");
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(url).then(() => {
        setFeedback(successMsg, "success");
      }).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  };
  document.getElementById("btn-copy-preset-url")?.addEventListener("click", () => {
    const autoStart = Boolean(document.getElementById("chk-copy-preset-autostart")?.checked);
    const url = buildCurrentGameOptionsUrl({ autoStart, hostRoom: false });
    const msg = autoStart
      ? "🔗 已複製專屬設定網址（點開將直接開始挑戰）"
      : "🔗 已複製專屬設定網址（點開會先開啟設定視窗，方便細調後再開始）";
    copyPresetUrlToClipboard(url, msg);
  });
  const handleCopyRoomPresetUrl = () => {
    const url = buildCurrentGameOptionsUrl({ hostRoom: true });
    const isSoloOnly = state.playMode === "pin_drop" || state.playMode === "study";
    const msg = isSoloOnly
      ? "👑 已複製開房設定連結（多人房不支援標座標/背題，開房後將改以自由輸入啟動）"
      : "👑 已複製開房設定連結！點開連結會自動建立新房間並套用完整設定";
    copyPresetUrlToClipboard(url, msg);
  };
  document.getElementById("btn-copy-room-preset-scope")?.addEventListener("click", handleCopyRoomPresetUrl);
  document.getElementById("btn-copy-room-preset-url")?.addEventListener("click", handleCopyRoomPresetUrl);
  document.getElementById("chk-pack-cn-singlechar")?.addEventListener("change", (e) => {
    applyPackOptionToggle("cnAllowSingleCharAlias", e.target.checked);
  });
  document.getElementById("chk-pack-roc-mongolia")?.addEventListener("change", (e) => {
    applyPackOptionToggle("rocTerritoryVariant", e.target.checked ? "begonia_full" : "no_mongolia");
  });
  document.getElementById("chk-pack-roc-municipalities")?.addEventListener("change", (e) => {
    applyPackOptionToggle("includeMunicipalities", e.target.checked);
  });
  document.getElementById("chk-pack-roc-disputed")?.addEventListener("change", (e) => {
    applyPackOptionToggle("showDisputedBorders", e.target.checked);
  });
  document.getElementById("mappack-combo-twjpcn")?.addEventListener("click", () => {
    handleMapPackSelection("tw_modern+jp_pref+cn_prov");
  });
  document.getElementById("mappack-combo-twjproc")?.addEventListener("click", () => {
    handleMapPackSelection("tw_modern+jp_pref+roc_1949");
  });
  document.getElementById("btn-timer-mode-countdown")?.addEventListener("click", () => {
    if (!canLocalModifyGameConfig()) return;
    const secs = state.timerMode === "down" && state.countdownTotalSec > 0 ? state.countdownTotalSec : 300;
    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange({ timerMode: "down", countdownTotalSec: secs }, "計時模式");
      return;
    }
    state.timerMode = "down";
    state.countdownTotalSec = secs;
    const tBtn = document.getElementById("btn-timer-mode");
    if (tBtn) tBtn.textContent = `倒數 ${Math.round(secs / 60)}m`;
    syncConfigButtonsUI();
    resetGame();
    if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
  });
  document.getElementById("btn-toggle-room-restrictions")?.addEventListener("click", () => {
    syncRoomRestrictionsDrawerUI(!_roomRestrictionsExpanded);
  });

  document.getElementById("btn-top-create-room")?.addEventListener("click", () => openRoomModal());
  document.getElementById("btn-top-open-room")?.addEventListener("click", () => openRoomModal());
  document.getElementById("btn-top-leave-room")?.addEventListener("click", () => leaveP2PRoom());
  document.getElementById("btn-spectator-open-hub")?.addEventListener("click", () => openRoomModal());
  document.getElementById("btn-close-room")?.addEventListener("click", () => {
    document.getElementById("modal-room")?.classList.add("hidden");
  });

  // Top-Level URL Client Entry Modal (#modal-join-entry) Events
  document.getElementById("btn-join-entry-submit")?.addEventListener("click", () => submitUrlClientJoinEntry());
  document.getElementById("btn-close-join-entry")?.addEventListener("click", () => {
    state.pendingJoinRoomCode = "";
    document.getElementById("modal-join-entry")?.classList.add("hidden");
    try {
      if (window.location.search.includes("room=")) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch (_) {}
  });
  document.getElementById("join-entry-nickname-input")?.addEventListener("keydown", (e) => {
    if (e.isComposing || state.isImeComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      submitUrlClientJoinEntry();
    }
  });
  document.getElementById("join-entry-password-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitUrlClientJoinEntry();
    }
  });
  document.getElementById("join-entry-password-input")?.addEventListener("input", (e) => {
    e.target.classList.remove("border-rose-500");
    document.getElementById("join-entry-error")?.classList.add("hidden");
  });

  // Station Quiz Quick Presets
  const applyStationScopeSelection = (targetLineIds, isMultiSelect = false) => {
    if (!canLocalModifyGameConfig()) return;

    let nextLines;
    if (!targetLineIds || targetLineIds.length === 0) {
      nextLines = new Set();
    } else if (isMultiSelect) {
      nextLines = new Set(state.quizStationLines);
      const allSelected = targetLineIds.length > 0 && targetLineIds.every((id) => nextLines.has(id));
      if (allSelected) {
        targetLineIds.forEach((id) => nextLines.delete(id));
      } else {
        targetLineIds.forEach((id) => nextLines.add(id));
      }
    } else {
      nextLines = new Set(targetLineIds);
    }

    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange({ quizStationLines: Array.from(nextLines) }, "車站題庫");
      return;
    }

    state.quizStationLines = nextLines;
    state.stationQuizEnabled = state.quizStationLines.size > 0;
    renderScopeModalGrid();
    if (state.isHost && state.roomCode) onHostSettingChange("車站題庫");
  };

  // Bind Simple Region Cards (Solo left / Union right)
  document.querySelectorAll(".simple-region-btn").forEach((card) => {
    const key = card.getAttribute("data-simple-region");
    const fn = SIMPLE_REGION_MAP[key];
    if (!fn) return;
    card.querySelector(".geo-solo-btn")?.addEventListener("click", () => applyRegionScopeSelection(fn(), false));
    card.querySelector(".geo-union-btn")?.addEventListener("click", () => applyRegionScopeSelection(fn(), true));
  });

  // Bind Simple Station Cards (Solo left / Union right)
  document.querySelectorAll(".simple-station-btn").forEach((card) => {
    const key = card.getAttribute("data-simple-station");
    const fn = SIMPLE_STATION_MAP[key];
    if (!fn) return;
    card.querySelector(".geo-solo-btn")?.addEventListener("click", () => applyStationScopeSelection(fn(), false));
    card.querySelector(".geo-union-btn")?.addEventListener("click", () => applyStationScopeSelection(fn(), true));
  });

  // Bind Advanced Region Preset Cards
  REGION_PRESETS.forEach((p) => {
    const card = document.getElementById(p.id);
    if (!card) return;
    card.querySelector(".geo-solo-btn")?.addEventListener("click", () => applyRegionScopeSelection(p.getTownIds(), false));
    card.querySelector(".geo-union-btn")?.addEventListener("click", () => applyRegionScopeSelection(p.getTownIds(), true));
  });

  document.getElementById("btn-scope-random-one")?.addEventListener("click", () => {
    const activeGroups = _getActivePackGroups();
    const activeItems = _getActivePackEligibleItems();
    if (!activeGroups.length) return;
    const pick = activeGroups[Math.floor(Math.random() * activeGroups.length)];
    const pickTownIds = activeItems.filter((t) => t.countyName === pick.name).map((t) => t.id);
    applyRegionScopeSelection(pickTownIds, false);
  });

  document.getElementById("btn-scope-clear")?.addEventListener("click", () => {
    applyRegionScopeSelection([], false);
  });

  // Bind Advanced Station Preset Cards
  STATION_PRESETS.forEach((p) => {
    const card = document.getElementById(p.id);
    if (!card) return;
    card.querySelector(".geo-solo-btn")?.addEventListener("click", () => applyStationScopeSelection(p.getLineIds(), false));
    card.querySelector(".geo-union-btn")?.addEventListener("click", () => applyStationScopeSelection(p.getLineIds(), true));
  });

  document.getElementById("btn-qst-none")?.addEventListener("click", () => {
    applyStationScopeSelection([], false);
  });

  // Unified Select All / Clear buttons for Region, Station, Airport, Port, Reservoir & Lake
  document.querySelectorAll(".scope-bulk-btn[data-scope-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!canLocalModifyGameConfig()) {
        setFeedback("⚠️ 目前由房主統一管理題庫範圍", "warn");
        return;
      }
      const action = btn.getAttribute("data-scope-action");
      const target = btn.getAttribute("data-scope-target");
      const mode = btn.getAttribute("data-scope-mode") || "all";

      if (target === "region") {
        const allIds = action === "select-all" ? _getActivePackEligibleItems().map((t) => t.id) : [];
        applyRegionScopeSelection(allIds, false);
        return;
      }
      if (target === "station") {
        const selectableLines =
          typeof getSelectableLinesForActivePack === "function"
            ? getSelectableLinesForActivePack()
            : TAIWAN_SELECTABLE_LINES;
        const allLines = action === "select-all"
          ? selectableLines.filter((l) => !l.isHighway).map((l) => l.id)
          : [];
        applyStationScopeSelection(allLines, false);
        return;
      }
      if (["airport", "port", "reservoir", "lake", "settlement"].includes(target)) {
        const subMetaMap = {
          airport: typeof AIRPORT_SUBTYPES !== "undefined" ? AIRPORT_SUBTYPES.map((s) => s.id) : [],
          port: mode === "simple"
            ? ["intl_commercial", "intl_aux", "fishery_cat1"]
            : (typeof PORT_SUBTYPES !== "undefined" ? PORT_SUBTYPES.map((s) => s.id) : []),
          reservoir: typeof RESERVOIR_SUBTYPES !== "undefined" ? RESERVOIR_SUBTYPES.map((s) => s.id) : [],
          lake: typeof LAKE_SUBTYPES !== "undefined" ? LAKE_SUBTYPES.map((s) => s.id) : [],
          settlement: typeof SETTLEMENT_SUBTYPES !== "undefined" ? SETTLEMENT_SUBTYPES.map((s) => s.id) : []
        };
        const nextSet = action === "select-all" ? new Set(subMetaMap[target] || []) : new Set();
        const catLabel = (typeof POI_CATEGORY_META !== "undefined" && POI_CATEGORY_META[target] && POI_CATEGORY_META[target].label) || "地標";
        if (state.roomCode && !state.isHost) {
          const patch =
            target === "airport" ? { airportSubTypes: Array.from(nextSet) } :
            target === "port" ? { portSubTypes: Array.from(nextSet) } :
            target === "reservoir" ? { reservoirSubTypes: Array.from(nextSet) } :
            target === "lake" ? { lakeSubTypes: Array.from(nextSet) } :
            { settlementSubTypes: Array.from(nextSet) };
          requestOrApplyConfigChange(patch, `${catLabel}分類`);
          return;
        }
        if (target === "airport") state.airportSubTypes = nextSet;
        else if (target === "port") state.portSubTypes = nextSet;
        else if (target === "reservoir") state.reservoirSubTypes = nextSet;
        else if (target === "lake") state.lakeSubTypes = nextSet;
        else state.settlementSubTypes = nextSet;
        renderScopeModalGrid();
        if (typeof refreshPoiMapLayer === "function") refreshPoiMapLayer();
        if (state.isHost && state.roomCode) onHostSettingChange(`${catLabel}分類`);
      }
    });
  });

  document.getElementById("chk-raw-rail-tile")?.addEventListener("change", (e) => {
    state.showRawOpenRailwayTile = e.target.checked;
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    updateRoadAndRailwayTileOverlays();
  });

  document.getElementById("btn-apply-scope").addEventListener("click", () => {
    if (state.roomCode && !state.isHost) {
      document.getElementById("modal-scope").classList.add("hidden");
      return;
    }

    if (!state.stationQuizEnabled) {
      state.quizStationLines.clear();
    }
    if (typeof syncLegacyQuizTargetMode === "function") syncLegacyQuizTargetMode();

    const activeGroups = _getActivePackGroups();
    const activeItems = _getActivePackEligibleItems();
    const unitLabels = _getActivePackUnitLabels();
    const features = _getActivePackFeatures();
    const pack = _getActivePack();
    const firstGroupName = activeGroups.length > 0 ? activeGroups[0].name : "臺北市";

    const hasActivePoi = (features.supportsPoiQuiz || features.supportsCapitalQuiz) && typeof hasAnyPoiQuizActive === "function" && hasAnyPoiQuizActive();
    const hasActiveStation = features.supportsTransportQuiz && Boolean(state.stationQuizEnabled && state.quizStationLines.size > 0);
    const hasAnyRegionSelected = Boolean(state.regionQuizEnabled && state.selectedTownIds && state.selectedTownIds.size > 0);
    if (!hasAnyRegionSelected && !hasActiveStation && !hasActivePoi) {
      setFeedback("⚠️ 請至少選擇 1 項挑戰題庫！", "warn");
      state.regionQuizEnabled = true;
      state.selectedCounties = new Set([firstGroupName]);
      state.selectedTownIds = new Set(activeItems.filter((t) => t.countyName === firstGroupName).map((t) => t.id));
    }

    if (features.supportsTransportQuiz && state.stationQuizEnabled && state.quizStationLines.size > 0) {
      state.stationQuizEnabled = true;
      // Default to pure rail overlay (no hw_freeway / highway tiles that spoil airports & ports)
      state.selectedTransportLines = new Set(state.quizStationLines);
      if (
        (state.transportMode === "off" || state.transportMode === "lines_and_stations") &&
        state.p2pRailRule !== "ban_rail" &&
        state.p2pRailRule !== "force_lines"
      ) {
        state.transportMode = "rail_only";
      }
    } else {
      state.stationQuizEnabled = false;
      if (!state.roomCode || state.p2pRailRule === "free") {
        state.transportMode = "off";
      }
    }

    const totalTowns = getScopeTowns().length;
    const totalPackItems = activeItems.length;
    const activeSt = features.supportsTransportQuiz && typeof getActiveQuizStations === "function" ? getActiveQuizStations() : [];
    const sumParts = [];
    if (state.regionQuizEnabled && totalTowns > 0) {
      const isWorldStd =
        pack &&
        pack.id === "world_countries" &&
        state.packOptions &&
        state.packOptions.worldIncludeMicrostates === false;
      const fullLabel = isWorldStd
        ? `標準版 ${totalPackItems} ${unitLabels.itemShort}`
        : (unitLabels.fullScopeLabel || `全部 ${totalPackItems} ${unitLabels.itemShort}`);
      sumParts.push(
        totalTowns === totalPackItems
          ? fullLabel
          : state.selectedCounties.size === 1
          ? `${Array.from(state.selectedCounties)[0]} (${totalTowns}${unitLabels.itemShort})`
          : `${totalTowns} ${unitLabels.itemShort}`
      );
    }
    if (activeSt.length > 0) sumParts.push(`${activeSt.length}站`);
    if ((features.supportsPoiQuiz || features.supportsCapitalQuiz) && typeof isPoiCategoryActive === "function" && typeof getActiveQuizPois === "function") {
      const capShortLbl = typeof getPoiCategoryLabel === "function" ? getPoiCategoryLabel("capital") : "首都";
      [["airport", "機場"], ["port", "港"], ["reservoir", "水庫"], ["lake", "湖"], ["settlement", "聚落"], ["capital", capShortLbl]].forEach(([cat, lbl]) => {
        if (isPoiCategoryActive(cat)) {
          const cnt = getActiveQuizPois(cat).length;
          if (cnt > 0) sumParts.push(`${cnt}${lbl}`);
        }
      });
    }
    const fallbackSummary = _uiIsTaiwanModernPack() ? "台灣地理" : ((pack && (pack.shortLabel || pack.displayName)) || "地圖挑戰");
    const summaryLabel = sumParts.length > 0 ? sumParts.join(" + ") : fallbackSummary;
    document.getElementById("scope-summary-label").textContent = summaryLabel;
    document.getElementById("modal-scope").classList.add("hidden");
    resetGame();
    if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();

    if (state.selectedCounties.size === 0 && activeSt.length > 0 && map) {
      const bounds = L.latLngBounds(activeSt.map((s) => [s.lat, s.lng]));
      if (bounds.isValid()) {
        map.flyToBounds(bounds.pad(0.18), { duration: 0.28, maxZoom: 13 });
      }
      setFeedback(`🚉 已開啟車站挑戰 (共 ${state.quizStationLines.size} 條路線、${activeSt.length} 座車站)！`, "tier");
    }

    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
    if (state.playMode !== "pin_drop" && state.playMode !== "study" && state.role !== "spectator") {
      const inp = document.getElementById("answer-input");
      if (inp && typeof inp.focus === "function") inp.focus({ preventScroll: true });
    }

    // Only broadcast if local user is Host in an active room and config changed on apply! Solo mode never broadcasts!
    if (state.isHost && state.roomCode) {
      const currentSig = JSON.stringify(getHostSyncConfig(false));
      if (state._lastBroadcastConfigJson !== currentSig) {
        onHostSettingChange("題庫範圍", summaryLabel);
      }
    }
  });

  // ============================================================================
  // P2P LOBBY, DUAL INVITE LINKS, NICKNAME SYNC & VOTE CONTROLS
  // ============================================================================
  document.getElementById("btn-p2p-host").addEventListener("click", () => hostP2PRoom());
  document.getElementById("btn-p2p-join").addEventListener("click", () => joinP2PRoom());
  document.getElementById("btn-p2p-leave")?.addEventListener("click", () => leaveP2PRoom());

  document.getElementById("btn-p2p-switch-role")?.addEventListener("click", () => toggleSpectatorRole());
  document.getElementById("btn-spectator-join-next")?.addEventListener("click", () => toggleSpectatorRole());
  document.getElementById("spectator-player-select")?.addEventListener("change", (e) => {
    setSpectatingTarget(e.target.value);
  });

  const onHostPasswordInput = (e) => {
    e.target.classList.remove("border-rose-500");
    if (state.isHost && state.roomCode) {
      state.roomPassword = e.target.value.trim();
      const roomTag = document.getElementById("p2p-room-tag");
      if (roomTag) roomTag.textContent = `房號: ${state.roomCode} (Host${state.roomPassword ? " 🔒" : ""})`;
      updateRoomShareLinksUI();
      saveActiveSessionToStorage();
    }
  };
  document.getElementById("p2p-password-input")?.addEventListener("input", onHostPasswordInput);
  document.getElementById("p2p-host-password-input")?.addEventListener("input", onHostPasswordInput);

  document.getElementById("p2p-room-code-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinP2PRoom();
  });
  document.getElementById("p2p-password-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinP2PRoom();
  });
  document.getElementById("p2p-host-password-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") hostP2PRoom();
  });

  const bindShareCopyButton = (btnId, inputId, labelText) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener("click", () => {
      const input = document.getElementById(inputId);
      if (!input || !input.value || input.value.includes("尚未建立")) {
        setFeedback("⚠️ 請先建立或加入房間後再複製邀請連結！", "warn");
        return;
      }
      const origText = btn.textContent;
      const done = () => {
        btn.textContent = "✓ 已複製!";
        setTimeout(() => { btn.textContent = origText; }, 1400);
      };
      try {
        navigator.clipboard.writeText(input.value).then(done).catch(() => {
          done();
        });
      } catch (_) {
        done();
      }
      const statusEl = document.getElementById("p2p-modal-status");
      if (statusEl) statusEl.textContent = `已複製「${labelText}」！發送給好友即可進入`;
      setFeedback(`🔗 已複製「${labelText}」至剪貼簿！`, "success");
    });
  };

  bindShareCopyButton("btn-copy-p2p-url-spectate", "p2p-share-url-spectate", "👁️ 觀戰邀請連結");
  bindShareCopyButton("btn-copy-p2p-url-play", "p2p-share-url-play", "🎮 參賽邀請連結");
  bindShareCopyButton("btn-copy-p2p-url", "p2p-share-url", "房間邀請連結");

  document.getElementById("btn-toggle-p2p-qr")?.addEventListener("click", () => {
    if (typeof syncRoomQrDrawerUI === "function") {
      const btn = document.getElementById("btn-toggle-p2p-qr");
      const expanded = btn?.getAttribute("aria-expanded") === "true";
      syncRoomQrDrawerUI(!expanded);
    }
  });
  document.getElementById("btn-p2p-qr-mode-play")?.addEventListener("click", () => {
    if (typeof syncRoomQrDrawerUI === "function") syncRoomQrDrawerUI(true, "player");
  });
  document.getElementById("btn-p2p-qr-mode-spectate")?.addEventListener("click", () => {
    if (typeof syncRoomQrDrawerUI === "function") syncRoomQrDrawerUI(true, "spectate");
  });

  document.getElementById("btn-p2p-toggle-ready").addEventListener("click", () => {
    toggleP2PReady();
  });

  // Live Synced Nickname Inputs (Top Bar & Room Connect Box)
  ["top-nickname-input", "p2p-nickname-input"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("compositionstart", () => { state.isImeComposing = true; });
    el.addEventListener("compositionend", (e) => {
      state.isImeComposing = false;
      updateLocalNicknameAndSync(e.target.value);
    });
    el.addEventListener("input", (e) => {
      if (e.isComposing || state.isImeComposing) return;
      updateLocalNicknameAndSync(e.target.value);
    });
    el.addEventListener("change", (e) => {
      updateLocalNicknameAndSync(e.target.value);
    });
  });

  // Fair Rules Change Listeners (Host Room Window)
  const handleLayerRuleChange = (label, autoLock = false) => {
    if (!canLocalModifyGameConfig()) return;
    const lruleEl = document.getElementById("p2p-layer-rule-select");
    const flayerEl = document.getElementById("p2p-forced-layer-select");
    const rruleEl = document.getElementById("p2p-rail-rule-select");
    const bruleEl = document.getElementById("p2p-border-rule-select");
    // Picking a specific basemap implies locking to it so both host and guests actually switch.
    if (autoLock && lruleEl && lruleEl.value !== "locked") {
      lruleEl.value = "locked";
    }
    const lrule = lruleEl ? lruleEl.value : state.p2pLayerRule;
    const flayer = flayerEl ? flayerEl.value : state.p2pForcedLayer;
    const rrule = rruleEl ? rruleEl.value : state.p2pRailRule;
    const brule = bruleEl ? bruleEl.value : state.p2pBorderRule;
    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange({ layerRule: lrule, forcedLayer: flayer, railRule: rrule, borderRule: brule }, label);
      return;
    }
    applyP2PLayerRule(lrule, flayer, rrule, brule);
    if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
  };
  document.getElementById("p2p-layer-rule-select")?.addEventListener("change", () => handleLayerRuleChange("底圖限制", false));
  document.getElementById("p2p-forced-layer-select")?.addEventListener("change", () => handleLayerRuleChange("指定底圖", true));
  document.getElementById("p2p-rail-rule-select")?.addEventListener("change", () => handleLayerRuleChange("路網規則", false));
  document.getElementById("p2p-border-rule-select")?.addEventListener("change", () => handleLayerRuleChange("區界限制", false));


  // Host Start Battle
  document.getElementById("btn-p2p-sync-start").addEventListener("click", () => {
    if (!state.isHost) return;
    const nonHostPlayers = typeof getNonHostBattlePlayers === "function" ? getNonHostBattlePlayers() : [];
    const spectators = typeof getSpectators === "function" ? getSpectators() : [];
    const hasOpponents = nonHostPlayers.length > 0 || state.aiRivalActive;
    const isSpectatedSolo = !hasOpponents && spectators.length > 0;
    if (!hasOpponents && !isSpectatedSolo) {
      setFeedback("⚠️ 請等待至少一位參賽選手或觀戰者加入房間！", "warn");
      return;
    }
    const allReady =
      isSpectatedSolo ||
      (nonHostPlayers.length > 0 && nonHostPlayers.every((p) => p.isReady)) ||
      (state.aiRivalActive && state.opponent.isReady);
    if (!allReady) {
      setFeedback("⚠️ 請等待所有參賽選手點擊「準備」，再開始對戰！", "warn");
      return;
    }
    const payload = getHostSyncConfig(false, "", "", true);
    startSynchronizedP2PCountdown(payload, true);
  });
  document.getElementById("btn-quick-sim-rival").addEventListener("click", () => toggleAiRivalSimulation());

  // Settlement & Report Card Modal Events
  document.getElementById("btn-download-settlement")?.addEventListener("click", () => downloadSettlementCard());
  document.getElementById("btn-share-settlement")?.addEventListener("click", () => shareSettlementCard());
  document.getElementById("btn-return-lobby-settlement")?.addEventListener("click", () => {
    if (typeof requestReturnToLobby === "function") {
      requestReturnToLobby();
    }
  });
  document.getElementById("btn-reconfig-settlement")?.addEventListener("click", () => {
    document.getElementById("modal-settlement")?.classList.add("hidden");
    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
    if (typeof openModeSettingsModal === "function") openModeSettingsModal("simple");
  });
  document.getElementById("btn-rematch-settlement")?.addEventListener("click", () => requestP2PRematch());
  document.getElementById("btn-close-settlement")?.addEventListener("click", () => {
    document.getElementById("modal-settlement")?.classList.add("hidden");
    if (state.isGameOver) document.getElementById("btn-reopen-settlement")?.classList.remove("hidden");
    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
  });
  document.getElementById("btn-review-map")?.addEventListener("click", () => {
    document.getElementById("modal-settlement")?.classList.add("hidden");
    if (state.isGameOver) document.getElementById("btn-reopen-settlement")?.classList.remove("hidden");
    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
  });
  document.getElementById("btn-reopen-settlement")?.addEventListener("click", () => {
    if (state.playMode === "pin_drop" && typeof reopenPinDropSummaryModal === "function") {
      reopenPinDropSummaryModal();
    } else {
      showSettlementModal();
    }
  });

  // Opponent Finished Choice Dialog
  document.getElementById("btn-opp-finish-continue")?.addEventListener("click", () => {
    document.getElementById("modal-opponent-finished")?.classList.add("hidden");
    setFeedback("⚔️ 其他選手已結束，你可繼續作答衝刺高分，或隨時點擊上方【結束看答案】結算勝負！", "info");
  });
  document.getElementById("btn-opp-finish-settle")?.addEventListener("click", () => {
    document.getElementById("modal-opponent-finished")?.classList.add("hidden");
    finishGame("giveup");
  });

  // Rematch Confirmation Dialog
  document.getElementById("btn-rematch-accept")?.addEventListener("click", () => respondP2PRematch(true));
  document.getElementById("btn-rematch-decline")?.addEventListener("click", () => respondP2PRematch(false));

  // Timer Modal
  document.getElementById("btn-timer-mode").addEventListener("click", () => {
    if (!canLocalModifyGameConfig()) {
      setFeedback("🔒 多人連線模式下，僅房主可調整計時模式！", "warn");
      return;
    }
    document.getElementById("modal-timer").classList.remove("hidden");
  });
  document.getElementById("btn-close-timer").addEventListener("click", () => {
    document.getElementById("modal-timer").classList.add("hidden");
  });
  document.querySelectorAll(".timer-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!canLocalModifyGameConfig()) return;
      const mode = btn.getAttribute("data-timermode");
      const sec = parseInt(btn.getAttribute("data-sec"), 10) || 300;
      document.getElementById("modal-timer").classList.add("hidden");
      if (state.isHost && state.roomCode) {
        requestOrApplyConfigChange({ timerMode: mode, countdownTotalSec: sec }, "計時模式");
        return;
      }
      state.timerMode = mode;
      state.countdownTotalSec = sec;
      document.getElementById("btn-timer-mode").textContent =
        mode === "up" ? "正計時" : `倒數 ${Math.round(sec / 60)}m`;
      syncConfigButtonsUI();
      resetGame();
      if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
      if (state.isHost && state.roomCode) onHostSettingChange("計時模式");
    });
  });
  document.getElementById("btn-apply-custom-timer").addEventListener("click", () => {
    if (!canLocalModifyGameConfig()) return;
    const mins = Math.max(1, parseInt(document.getElementById("custom-countdown-min").value, 10) || 5);
    document.getElementById("modal-timer").classList.add("hidden");
    if (state.isHost && state.roomCode) {
      requestOrApplyConfigChange({ timerMode: "down", countdownTotalSec: mins * 60 }, "自訂倒數時間");
      return;
    }
    state.timerMode = "down";
    state.countdownTotalSec = mins * 60;
    document.getElementById("btn-timer-mode").textContent = `倒數 ${mins}m`;
    syncConfigButtonsUI();
    resetGame();
    if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
    if (state.isHost && state.roomCode) onHostSettingChange("自訂倒數時間");
  });

  // Audio & Info Modals
  document.getElementById("btn-audio-toggle").addEventListener("click", (e) => {
    state.soundEnabled = !state.soundEnabled;
    if (typeof saveDeviceDisplayPrefs === "function") saveDeviceDisplayPrefs();
    const icon = document.getElementById("audio-toggle-icon");
    if (icon) {
      icon.textContent = state.soundEnabled ? "🔊" : "🔇";
    }
    e.currentTarget.className = state.soundEnabled
      ? "px-2 py-1 sm:py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-bold text-sky-400 border border-sky-500/40 flex items-center justify-center transition"
      : "px-2 py-1 sm:py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-bold text-slate-300 border border-slate-700 flex items-center justify-center transition";
    setFeedback(state.soundEnabled ? "🔊 已開啟音效" : "🔇 已靜音關閉音效", "info");
    if (window.lucide) lucide.createIcons();
  });
  document.getElementById("btn-toggle-unlocked-list").addEventListener("click", () => openUnlockedAndHelpModal("list"));
  document.getElementById("btn-open-help").addEventListener("click", () => openUnlockedAndHelpModal("help"));
  document.getElementById("btn-close-info").addEventListener("click", () => {
    document.getElementById("modal-info").classList.add("hidden");
  });

  initPwaAndFullscreenController();
}

function initPwaAndFullscreenController() {
  const isStandalone = () =>
    Boolean(
      window.navigator.standalone === true ||
      (window.matchMedia &&
        (window.matchMedia("(display-mode: standalone)").matches ||
          window.matchMedia("(display-mode: fullscreen)").matches))
    );

  const syncStandaloneClass = () => {
    document.body.classList.toggle("pwa-standalone", isStandalone());
  };
  syncStandaloneClass();

  if (window.matchMedia) {
    ["(display-mode: standalone)", "(display-mode: fullscreen)"].forEach((query) => {
      const mql = window.matchMedia(query);
      if (typeof mql.addEventListener === "function") {
        mql.addEventListener("change", syncStandaloneClass);
      }
    });
  }

  // Register minimal SW on HTTPS/localhost only (keeps file:// 100% error-free)
  const canUseSw =
    "serviceWorker" in navigator &&
    (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
  if (canUseSw) {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
  }

  // Android / Desktop PWA Add-to-Home-Screen prompt
  let deferredInstallPrompt = null;
  const installBtn = document.getElementById("btn-pwa-install");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installBtn && !isStandalone()) {
      installBtn.classList.remove("hidden");
    }
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (installBtn) installBtn.classList.add("hidden");
    syncStandaloneClass();
    if (typeof setFeedback === "function") {
      setFeedback("📲 已將 GeoMaster TW 加入主畫面（從桌面開啟無網址列）", "success");
    }
  });
  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } catch (_) {}
      deferredInstallPrompt = null;
      installBtn.classList.add("hidden");
    });
  }

  // Mobile & Desktop Fullscreen Mode Controller
  const fsBtn = document.getElementById("btn-fullscreen-toggle");
  if (!fsBtn) return;

  const rootEl = document.documentElement;
  const getNativeFullscreenEl = () =>
    document.fullscreenElement || document.webkitFullscreenElement || null;
  const hasNativeFullscreenApi = () =>
    Boolean(
      (document.fullscreenEnabled !== false && typeof rootEl.requestFullscreen === "function") ||
      (document.webkitFullscreenEnabled !== false && typeof rootEl.webkitRequestFullscreen === "function")
    );

  const resyncViewportAfterFs = () => {
    if (typeof window.syncMobileViewportLayout === "function") {
      window.syncMobileViewportLayout(false);
      setTimeout(() => window.syncMobileViewportLayout(false), 120);
      setTimeout(() => window.syncMobileViewportLayout(false), 320);
    }
  };

  const syncFullscreenUI = () => {
    const nativeActive = Boolean(getNativeFullscreenEl());
    const pseudoActive = document.body.classList.contains("app-pseudo-fullscreen");
    const active = nativeActive || pseudoActive;

    document.body.classList.toggle("app-fullscreen", nativeActive);
    fsBtn.setAttribute("aria-pressed", active ? "true" : "false");
    fsBtn.setAttribute(
      "data-tip",
      active ? "退出全螢幕模式" : "切換全螢幕模式（隱藏網址列並最大化地圖空間）"
    );
    fsBtn.className = active
      ? "px-2 py-1 sm:py-1.5 rounded-xl bg-sky-500/25 hover:bg-sky-500/35 text-xs font-bold text-sky-300 border border-sky-400/50 flex items-center justify-center transition"
      : "px-2 py-1 sm:py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700 flex items-center justify-center transition";

    const iconEl = document.createElement("i");
    iconEl.id = "fullscreen-toggle-icon";
    iconEl.setAttribute("data-lucide", active ? "minimize" : "maximize");
    iconEl.className = "w-3.5 h-3.5";
    fsBtn.replaceChildren(iconEl);
    if (window.lucide) lucide.createIcons();
    resyncViewportAfterFs();
  };

  const togglePseudoFullscreen = () => {
    const entering = !document.body.classList.contains("app-pseudo-fullscreen");
    document.body.classList.toggle("app-pseudo-fullscreen", entering);
    if (entering) {
      window.scrollTo(0, 1);
    }
    syncFullscreenUI();
    if (typeof setFeedback === "function") {
      if (entering) {
        setFeedback(
          isStandalone()
            ? "⛶ 已切換沉浸式全螢幕檢視（再按一次恢復）"
            : "📱 已切換精簡全螢幕！iOS 可點「分享 ➔ 加入主畫面」完全隱藏網址列",
          "info"
        );
      } else {
        setFeedback("已恢復一般檢視模式", "info");
      }
    }
  };

  fsBtn.addEventListener("click", async () => {
    const nativeEl = getNativeFullscreenEl();
    if (nativeEl) {
      try {
        if (typeof document.exitFullscreen === "function") {
          await document.exitFullscreen();
        } else if (typeof document.webkitExitFullscreen === "function") {
          document.webkitExitFullscreen();
        }
      } catch (_) {}
      document.body.classList.remove("app-pseudo-fullscreen");
      syncFullscreenUI();
      return;
    }

    if (document.body.classList.contains("app-pseudo-fullscreen")) {
      togglePseudoFullscreen();
      return;
    }

    if (hasNativeFullscreenApi()) {
      try {
        if (typeof rootEl.requestFullscreen === "function") {
          try {
            await rootEl.requestFullscreen({ navigationUI: "hide" });
          } catch (_) {
            await rootEl.requestFullscreen();
          }
        } else if (typeof rootEl.webkitRequestFullscreen === "function") {
          rootEl.webkitRequestFullscreen();
        }
        syncFullscreenUI();
        if (typeof setFeedback === "function") {
          setFeedback("⛶ 已進入全螢幕模式", "info");
        }
        return;
      } catch (_) {
        // Fall back to immersive pseudo-fullscreen when browser blocks native fullscreen (e.g. iOS Safari)
      }
    }

    togglePseudoFullscreen();
  });

  document.addEventListener("fullscreenchange", syncFullscreenUI);
  document.addEventListener("webkitfullscreenchange", syncFullscreenUI);
}

// ============================================================================
// URL QUERY PARAMETER GAME OPTIONS ENGINE
// Supports setting country/map pack, play mode, difficulty, scope/region,
// topics, question limit, countdown, and pack options (e.g. world locale & strict full name)
// Example: ?pack=world&mode=target_random&locale=tw&fullname=1&region=europe&limit=20
// ============================================================================
const URL_PACK_ALIASES = {
  tw: "tw_modern",
  taiwan: "tw_modern",
  tw_modern: "tw_modern",
  jp: "jp_pref",
  japan: "jp_pref",
  jp_pref: "jp_pref",
  cn: "cn_prov",
  china: "cn_prov",
  cn_prov: "cn_prov",
  roc: "roc_1949",
  roc1949: "roc_1949",
  roc_1949: "roc_1949",
  "1945": "roc_1949",
  "1949": "roc_1949",
  world: "world_countries",
  global: "world_countries",
  world_countries: "world_countries"
};

const URL_PACK_SHORT_NAME = {
  tw_modern: "tw",
  jp_pref: "jp",
  cn_prov: "cn",
  roc_1949: "roc",
  world_countries: "world"
};

const URL_PLAY_MODE_ALIASES = {
  free: "free",
  recall: "free",
  random: "target_random",
  target: "target_random",
  target_random: "target_random",
  quiz: "target_random",
  click: "target_click",
  target_click: "target_click",
  satellite: "satellite_quiz",
  sat: "satellite_quiz",
  satellite_quiz: "satellite_quiz",
  pindrop: "pin_drop",
  pin: "pin_drop",
  pin_drop: "pin_drop",
  drop: "pin_drop",
  study: "study",
  memorize: "study",
  review: "study",
  "背題": "study"
};

const URL_DIFFICULTY_ALIASES = {
  casual: "casual",
  easy: "casual",
  county: "county_only",
  county_only: "county_only",
  suffix: "hard_suffix",
  hard_suffix: "hard_suffix",
  full: "hard_full",
  hard_full: "hard_full",
  hard: "hard_full",
  master: "master_hierarchy",
  master_hierarchy: "master_hierarchy"
};

function _parseUrlBool(raw) {
  if (raw == null) return undefined;
  const s = String(raw).trim().toLowerCase();
  if (["1", "true", "yes", "on", "y"].includes(s)) return true;
  if (["0", "false", "no", "off", "n"].includes(s)) return false;
  return undefined;
}

function parseUrlGameOptions(searchStr = "", hashStr = "") {
  const params = new URLSearchParams(searchStr || "");
  const hashParams = new URLSearchParams(String(hashStr || "").replace(/^#/, ""));
  const getParam = (...keys) => {
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (params.has(k)) return params.get(k);
      if (hashParams.has(k)) return hashParams.get(k);
    }
    return null;
  };

  // Never hijack P2P room invite URLs (?room=XXXX&mode=player)
  const urlRoom = (getParam("room", "p2p") || "").trim();
  if (urlRoom) return { hasOptions: false };

  const out = { hasOptions: false, packOptions: {} };

  const hostRoomBool = _parseUrlBool(getParam("hostRoom", "createRoom", "autoHost", "host"));
  if (hostRoomBool === true) {
    out.hostRoom = true;
    out.hasOptions = true;
  }

  const rawPack = getParam("pack", "map", "country", "packs");
  if (rawPack && rawPack.trim()) {
    const tokens = rawPack.trim().toLowerCase().split(/[\s,+]+/).filter(Boolean);
    const mapped = tokens.map((t) => URL_PACK_ALIASES[t]).filter(Boolean);
    if (mapped.length > 0) {
      const normalized =
        typeof normalizeCompositeMapPackId === "function"
          ? normalizeCompositeMapPackId(mapped)
          : mapped.join("+");
      out.packId = normalized;
      out.hasOptions = true;
    }
  }

  const rawLevels = getParam("levels", "packLevels");
  if (rawLevels && rawLevels.trim()) {
    const parsedLevels = {};
    rawLevels.trim().split(/[;|]+/).forEach((entry) => {
      const idx = entry.indexOf(":");
      if (idx <= 0) return;
      const pKey = entry.slice(0, idx).trim().toLowerCase();
      const pid = URL_PACK_ALIASES[pKey] || pKey;
      const lvls = entry.slice(idx + 1).trim().toLowerCase().split(/[\s.,/+]+/).filter(Boolean);
      if (pid && lvls.length > 0) parsedLevels[pid] = lvls;
    });
    if (Object.keys(parsedLevels).length > 0) {
      out.packLevels = parsedLevels;
      out.hasOptions = true;
    }
  }

  const rawDiffMode = getParam("diffMode", "packDifficultyMode");
  if (rawDiffMode && ["unified", "max_per_pack", "custom"].includes(rawDiffMode.trim().toLowerCase())) {
    out.packDifficultyMode = rawDiffMode.trim().toLowerCase();
    out.hasOptions = true;
  }

  const rawPackDiffs = getParam("packDiffs", "packDifficulties");
  if (rawPackDiffs && rawPackDiffs.trim()) {
    const pdMap = {};
    rawPackDiffs.trim().split(/[;|]+/).forEach((entry) => {
      const idx = entry.indexOf(":");
      if (idx <= 0) return;
      const pKey = entry.slice(0, idx).trim().toLowerCase();
      const pid = URL_PACK_ALIASES[pKey] || pKey;
      const df = URL_DIFFICULTY_ALIASES[entry.slice(idx + 1).trim().toLowerCase()];
      if (pid && df) pdMap[pid] = df;
    });
    if (Object.keys(pdMap).length > 0) {
      out.packDifficulties = pdMap;
      out.hasOptions = true;
    }
  }

  const rawMode = getParam("playMode", "play", "mode", "quiz");
  if (rawMode && rawMode.trim()) {
    const pm = URL_PLAY_MODE_ALIASES[rawMode.trim().toLowerCase()];
    if (pm) {
      out.playMode = pm;
      out.hasOptions = true;
    }
  }

  const rawDiff = getParam("difficulty", "diff");
  if (rawDiff && rawDiff.trim()) {
    const df = URL_DIFFICULTY_ALIASES[rawDiff.trim().toLowerCase()];
    if (df) {
      out.difficulty = df;
      out.hasOptions = true;
    }
  }

  const rawRegion = getParam("region", "scope", "regions");
  if (rawRegion && rawRegion.trim()) {
    const regs = rawRegion.split(/[,+]+/).map((s) => s.trim()).filter(Boolean);
    if (regs.length > 0) {
      out.regions = regs;
      out.hasOptions = true;
    }
  }

  const rawTowns = getParam("towns", "townIds");
  if (rawTowns && rawTowns.trim()) {
    const tids = rawTowns.split(/[,+]+/).map((s) => s.trim()).filter(Boolean);
    if (tids.length > 0) {
      out.townIds = tids;
      out.hasOptions = true;
    }
  }

  const rawTopics = getParam("topics", "topic");
  if (rawTopics && rawTopics.trim()) {
    const tps = rawTopics.toLowerCase().split(/[\s,+]+/).map((s) => s.trim()).filter(Boolean);
    if (tps.length > 0) {
      out.topics = tps;
      out.hasOptions = true;
    }
  }

  const rawLines = getParam("lines", "stationLines", "quizStationLines");
  if (rawLines && rawLines.trim()) {
    const lns = rawLines.split(/[\s,+]+/).map((s) => s.trim()).filter(Boolean);
    if (lns.length > 0) {
      out.quizStationLines = lns;
      out.hasOptions = true;
    }
  }

  const terminusBool = _parseUrlBool(getParam("terminus", "showStationTerminusHints"));
  if (terminusBool !== undefined) {
    out.showStationTerminusHints = terminusBool;
    out.hasOptions = true;
  }

  const filterStationsBool = _parseUrlBool(getParam("filterStations", "filterStationsByRegion"));
  if (filterStationsBool !== undefined) {
    out.filterStationsByRegion = filterStationsBool;
    out.hasOptions = true;
  }

  const poiSubParams = [
    ["airportSub", "airportSubTypes"],
    ["portSub", "portSubTypes"],
    ["reservoirSub", "reservoirSubTypes"],
    ["lakeSub", "lakeSubTypes"],
    ["settlementSub", "settlementSubTypes"]
  ];
  poiSubParams.forEach(([paramKey, stateKey]) => {
    const rawSub = getParam(paramKey, stateKey);
    if (rawSub && rawSub.trim()) {
      const subs = rawSub.split(/[\s,+]+/).map((s) => s.trim()).filter(Boolean);
      if (subs.length > 0) {
        out[stateKey] = subs;
        out.hasOptions = true;
      }
    }
  });

  const rawLimit = getParam("limit", "questions", "n", "rounds");
  if (rawLimit != null && String(rawLimit).trim() !== "") {
    const num = parseInt(rawLimit, 10);
    if (Number.isFinite(num) && num >= 0) {
      out.limit = num;
      out.hasOptions = true;
    }
  }

  const rawCountdown = getParam("countdown", "cd");
  if (rawCountdown != null && String(rawCountdown).trim() !== "") {
    const bVal = _parseUrlBool(rawCountdown);
    if (bVal === false) {
      out.questionCountdownEnabled = false;
      out.hasOptions = true;
    } else if (bVal === true) {
      out.questionCountdownEnabled = true;
      out.hasOptions = true;
    } else {
      const sec = parseInt(rawCountdown, 10);
      if (Number.isFinite(sec) && sec > 0) {
        out.questionCountdownEnabled = true;
        out.countdownSec = Math.max(3, Math.min(120, sec));
        out.hasOptions = true;
      }
    }
  }

  const rawCdMode = getParam("countdownMode", "cdMode", "rush");
  if (rawCdMode && rawCdMode.trim()) {
    const cm = rawCdMode.trim().toLowerCase();
    if (cm === "normal" || cm === "rush") {
      out.questionCountdownMode = cm;
      out.hasOptions = true;
    } else if (_parseUrlBool(cm) === true) {
      out.questionCountdownMode = "rush";
      out.hasOptions = true;
    } else if (_parseUrlBool(cm) === false) {
      out.questionCountdownMode = "normal";
      out.hasOptions = true;
    }
  }

  const rawGrace = getParam("grace", "rushGraceSec");
  if (rawGrace != null && String(rawGrace).trim() !== "") {
    const g = parseInt(rawGrace, 10);
    if (Number.isFinite(g) && g >= 2) {
      out.rushGraceSec = Math.min(30, g);
      out.hasOptions = true;
    }
  }

  const rawTimer = getParam("timer", "countdownTotalSec");
  if (rawTimer != null && String(rawTimer).trim() !== "") {
    const ts = String(rawTimer).trim().toLowerCase();
    if (ts === "up" || ts === "0") {
      out.timerMode = "up";
      out.hasOptions = true;
    } else {
      const sec = parseInt(ts, 10);
      if (Number.isFinite(sec) && sec >= 10) {
        out.timerMode = "down";
        out.countdownTotalSec = Math.min(7200, sec);
        out.hasOptions = true;
      }
    }
  }

  const passBool = _parseUrlBool(getParam("pass", "allowPass"));
  if (passBool !== undefined) {
    out.allowPass = passBool;
    out.hasOptions = true;
  }

  const hideBool = _parseUrlBool(getParam("hideGuessed", "hide"));
  if (hideBool !== undefined) {
    out.hideGuessedOthers = hideBool;
    out.hasOptions = true;
  }

  const hintsBool = _parseUrlBool(getParam("hints", "allowTargetHints"));
  if (hintsBool !== undefined) {
    out.allowTargetHints = hintsBool;
    out.hasOptions = true;
  }

  // Pin-drop mode detail options
  const rawPinLayer = getParam("pinLayer", "pinDropBaseLayer");
  if (rawPinLayer && ["satellite", "terrain", "vector"].includes(rawPinLayer.trim().toLowerCase())) {
    out.pinDropBaseLayer = rawPinLayer.trim().toLowerCase();
    out.hasOptions = true;
  }
  const pinLockLayerBool = _parseUrlBool(getParam("pinLockLayer", "pinDropLockBaseLayer"));
  if (pinLockLayerBool !== undefined) {
    out.pinDropLockBaseLayer = pinLockLayerBool;
    out.hasOptions = true;
  }
  const pinOutlineBool = _parseUrlBool(getParam("pinOutline", "pinDropShowTargetOutline"));
  if (pinOutlineBool !== undefined) {
    out.pinDropShowTargetOutline = pinOutlineBool;
    out.hasOptions = true;
  }
  const pinBordersBool = _parseUrlBool(getParam("pinBorders", "pinDropShowBorders"));
  if (pinBordersBool !== undefined) {
    out.pinDropShowBorders = pinBordersBool;
    out.hasOptions = true;
  }
  const pinHideGuessedBool = _parseUrlBool(getParam("pinHideGuessed", "pinDropHideGuessed"));
  if (pinHideGuessedBool !== undefined) {
    out.pinDropHideGuessed = pinHideGuessedBool;
    out.hasOptions = true;
  }
  const pinHideCountyBool = _parseUrlBool(getParam("pinHideCounty", "pinDropHideCounty", "hideCounty"));
  if (pinHideCountyBool !== undefined) {
    out.pinDropHideCounty = pinHideCountyBool;
    out.hasOptions = true;
  }
  const pinBonusBool = _parseUrlBool(getParam("pinBonus", "pinDropCountdownBonus"));
  if (pinBonusBool !== undefined) {
    out.pinDropCountdownBonus = pinBonusBool;
    out.hasOptions = true;
  }

  // Satellite mode detail options
  const rawSatStyle = getParam("satStyle", "satelliteStyle");
  if (rawSatStyle && ["day", "night", "hybrid"].includes(rawSatStyle.trim().toLowerCase())) {
    out.satelliteStyle = rawSatStyle.trim().toLowerCase();
    out.hasOptions = true;
  }

  const satLockViewBool = _parseUrlBool(getParam("satLockView", "satelliteLockViewport"));
  if (satLockViewBool !== undefined) {
    out.satelliteLockViewport = satLockViewBool;
    out.hasOptions = true;
  }

  const rawSatPenalty = getParam("satPenalty", "satelliteWrongPenalty");
  if (rawSatPenalty !== null && rawSatPenalty.trim() !== "") {
    const b = _parseUrlBool(rawSatPenalty);
    const n = parseInt(rawSatPenalty, 10);
    if (b !== undefined) {
      out.satelliteWrongPenaltyEnabled = b;
      out.hasOptions = true;
    } else if (Number.isFinite(n) && n >= 10) {
      out.satelliteWrongPenaltyEnabled = true;
      out.satelliteWrongPenaltyPoints = Math.min(1000, n);
      out.hasOptions = true;
    }
  }

  const rawSatTries = getParam("satMaxTries", "satAttempts", "satelliteAttemptLimit");
  if (rawSatTries !== null && rawSatTries.trim() !== "") {
    const b = _parseUrlBool(rawSatTries);
    const n = parseInt(rawSatTries, 10);
    if (rawSatTries.trim() === "0" || b === false) {
      out.satelliteAttemptLimitEnabled = false;
      out.hasOptions = true;
    } else if (Number.isFinite(n) && n >= 1) {
      out.satelliteAttemptLimitEnabled = true;
      out.satelliteAttemptLimit = Math.min(50, n);
      out.hasOptions = true;
    } else if (b === true) {
      out.satelliteAttemptLimitEnabled = true;
      out.hasOptions = true;
    }
  }

  const satNoAutoBool = _parseUrlBool(getParam("satNoAuto", "satEnterOnly", "satelliteDisableAutoMatch"));
  if (satNoAutoBool !== undefined) {
    out.satelliteDisableAutoMatch = satNoAutoBool;
    out.hasOptions = true;
  }

  // Pack-specific options (World translation locale, strict full name, microstates, etc.)
  const rawLocale = getParam("locale", "translation", "worldLocale", "lang");
  if (rawLocale && rawLocale.trim()) {
    const parts = rawLocale.trim().toLowerCase().split(/[\s,+]+/).filter((x) => ["all", "tw", "cn", "hk"].includes(x));
    if (parts.length > 0) {
      out.packOptions.worldNameLocale = parts.includes("all") ? "all" : Array.from(new Set(parts)).join(",");
      out.hasOptions = true;
    }
  }

  const fullNameBool = _parseUrlBool(getParam("fullname", "fullName", "strictFullName", "strict"));
  if (fullNameBool !== undefined) {
    out.packOptions.worldStrictFullName = fullNameBool;
    out.hasOptions = true;
  }

  const microBool = _parseUrlBool(getParam("microstates", "micro"));
  if (microBool !== undefined) {
    out.packOptions.worldIncludeMicrostates = microBool;
    out.hasOptions = true;
  }

  const singleCharBool = _parseUrlBool(getParam("singleChar", "cnSingleChar"));
  if (singleCharBool !== undefined) {
    out.packOptions.cnAllowSingleCharAlias = singleCharBool;
    out.hasOptions = true;
  }

  const mngBool = _parseUrlBool(getParam("mongolia", "rocMongolia"));
  if (mngBool !== undefined) {
    out.packOptions.rocTerritoryVariant = mngBool ? "begonia_full" : "no_mongolia";
    out.hasOptions = true;
  }

  const muniBool = _parseUrlBool(getParam("municipalities", "rocMuni"));
  if (muniBool !== undefined) {
    out.packOptions.includeMunicipalities = muniBool;
    out.hasOptions = true;
  }

  const disputedBool = _parseUrlBool(getParam("disputed", "showDisputedBorders"));
  if (disputedBool !== undefined) {
    out.packOptions.showDisputedBorders = disputedBool;
    out.hasOptions = true;
  }

  const disputedNoBorderBool = _parseUrlBool(getParam("disputedNoBorder", "showDisputedBordersInNoBorderMode"));
  if (disputedNoBorderBool !== undefined) {
    out.packOptions.showDisputedBordersInNoBorderMode = disputedNoBorderBool;
    out.hasOptions = true;
  }

  // Room layer / rail / border restriction rules
  const rawLayerRule = getParam("layerRule", "p2pLayerRule");
  if (rawLayerRule && ["free", "locked"].includes(rawLayerRule.trim().toLowerCase())) {
    out.p2pLayerRule = rawLayerRule.trim().toLowerCase();
    out.hasOptions = true;
  }
  const rawForcedLayer = getParam("forcedLayer", "p2pForcedLayer");
  if (rawForcedLayer && ["vector", "terrain", "satellite"].includes(rawForcedLayer.trim().toLowerCase())) {
    out.p2pForcedLayer = rawForcedLayer.trim().toLowerCase();
    out.hasOptions = true;
  }
  const rawRailRule = getParam("railRule", "p2pRailRule");
  if (rawRailRule && ["free", "ban_roads_only", "ban_rail", "force_lines", "force_rail_only"].includes(rawRailRule.trim().toLowerCase())) {
    out.p2pRailRule = rawRailRule.trim().toLowerCase();
    out.hasOptions = true;
  }
  const rawBorderRule = getParam("borderRule", "p2pBorderRule");
  if (rawBorderRule && ["free", "force_off"].includes(rawBorderRule.trim().toLowerCase())) {
    out.p2pBorderRule = rawBorderRule.trim().toLowerCase();
    out.hasOptions = true;
  }

  const startBool = _parseUrlBool(getParam("start", "autostart"));
  if (startBool !== undefined) {
    out.autoStart = startBool;
  } else {
    out.autoStart = true;
  }

  return out;
}

function _applyUrlRegionsToState(regions, townIds = null) {
  const pack = _getActivePack();
  const eligibleItems = _getActivePackEligibleItems();
  const groups = _getActivePackGroups();
  const eligMap = new Map(eligibleItems.map((it) => [it.id, it]));

  if (Array.isArray(townIds) && townIds.length > 0) {
    const matchedItemIds = new Set();
    const matchedGroupNames = new Set();
    townIds.forEach((tid) => {
      const it = eligMap.get(tid);
      if (it) {
        matchedItemIds.add(it.id);
        if (it.countyName) matchedGroupNames.add(it.countyName);
      }
    });
    if (matchedItemIds.size > 0) {
      state.selectedTownIds = matchedItemIds;
      state.selectedCounties = matchedGroupNames;
      return;
    }
  }

  if (!Array.isArray(regions) || regions.length === 0) return;
  const norm = (s) => (typeof normalizeActiveInput === "function" ? normalizeActiveInput(s) : String(s || "").trim().toLowerCase());
  const lowerSet = new Set(regions.map((r) => r.toLowerCase()));

  if (lowerSet.has("all")) {
    state.selectedTownIds = new Set(eligibleItems.map((it) => it.id));
    state.selectedCounties = new Set(groups.map((g) => g.name));
    return;
  }

  const matchedItemIds = new Set();
  const matchedGroupNames = new Set();

  const filters = (pack && Array.isArray(pack.regionFilters)) ? pack.regionFilters : [];
  const twIslands = new Set(["澎湖縣", "金門縣", "連江縣"]);
  const twSimplePresets = _uiIsTaiwanModernPack()
    ? {
        ...(typeof SIMPLE_REGION_MAP !== "undefined"
          ? Object.fromEntries(
              Object.keys(SIMPLE_REGION_MAP)
                .filter((k) => k !== "all")
                .map((k) => [
                  k,
                  () => {
                    const idSet = new Set(SIMPLE_REGION_MAP[k]());
                    return eligibleItems.filter((t) => idSet.has(t.id));
                  }
                ])
            )
          : {}),
        west: () => eligibleItems.filter((t) => !twIslands.has(t.countyName) && !["花蓮縣", "臺東縣", "宜蘭縣"].includes(t.countyName)),
        mainland: () => eligibleItems.filter((t) => !twIslands.has(t.countyName)),
        six_cities: () => eligibleItems.filter((t) => ["臺北市", "新北市", "桃園市", "臺中市", "臺南市", "高雄市"].includes(t.countyName))
      }
    : null;

  regions.forEach((rawToken) => {
    const low = rawToken.toLowerCase();
    const normTok = norm(rawToken);
    let hit = false;

    // 1. Pack regionFilters match
    const f = filters.find((rf) =>
      String(rf.id || "").toLowerCase() === low ||
      norm(rf.shortLabel) === normTok ||
      norm(rf.label) === normTok
    );
    if (f) {
      hit = true;
      if (Array.isArray(f.itemIds)) {
        f.itemIds.forEach((id) => {
          const it = eligMap.get(id);
          if (it) {
            matchedItemIds.add(it.id);
            if (it.countyName) matchedGroupNames.add(it.countyName);
          }
        });
      } else if (Array.isArray(f.groupNames)) {
        const gnSet = new Set(f.groupNames);
        eligibleItems.forEach((it) => {
          if (gnSet.has(it.countyName)) {
            matchedItemIds.add(it.id);
            matchedGroupNames.add(it.countyName);
          }
        });
      }
    }

    // 2. Taiwan simple region presets
    if (!hit && twSimplePresets && typeof twSimplePresets[low] === "function") {
      hit = true;
      twSimplePresets[low]().forEach((it) => {
        matchedItemIds.add(it.id);
        if (it.countyName) matchedGroupNames.add(it.countyName);
      });
    }

    // 3. Group name / code / alias match
    if (!hit) {
      const grp = groups.find((g) =>
        norm(g.name) === normTok ||
        (g.short && norm(g.short) === normTok) ||
        (g.code && String(g.code).toLowerCase() === low) ||
        (Array.isArray(g.aliases) && g.aliases.some((a) => norm(a) === normTok))
      );
      if (grp) {
        hit = true;
        matchedGroupNames.add(grp.name);
        eligibleItems.forEach((it) => {
          if (it.countyName === grp.name) matchedItemIds.add(it.id);
        });
      }
    }
  });

  if (matchedItemIds.size > 0) {
    state.selectedTownIds = matchedItemIds;
    state.selectedCounties = matchedGroupNames;
  }
}

async function applyUrlGameOptions(parsed) {
  if (!parsed || !parsed.hasOptions) return false;
  if (state.roomCode) return false;

  // 1. Pre-apply packOptions, packLevels, and packDifficulties before pack switch
  if (parsed.packOptions && Object.keys(parsed.packOptions).length > 0) {
    state.packOptions = {
      ...(state.packOptions || {}),
      ...parsed.packOptions
    };
  }
  if (parsed.packDifficultyMode) {
    state.packDifficultyMode = parsed.packDifficultyMode;
  }
  if (parsed.packDifficulties && Object.keys(parsed.packDifficulties).length > 0) {
    state.packDifficulties = {
      ...(state.packDifficulties || {}),
      ...parsed.packDifficulties
    };
  }
  let levelsChanged = false;
  if (parsed.packLevels && Object.keys(parsed.packLevels).length > 0) {
    const prevJson = JSON.stringify(state.packLevels || {});
    state.packLevels = { ...(state.packLevels || {}), ...parsed.packLevels };
    if (JSON.stringify(state.packLevels) !== prevJson) {
      levelsChanged = true;
      if (typeof _leveledSinglePackCache !== "undefined" && _leveledSinglePackCache?.clear) _leveledSinglePackCache.clear();
      if (typeof _compositePackCache !== "undefined" && _compositePackCache?.clear) _compositePackCache.clear();
    }
  }

  // 2. Switch map pack if specified or if packLevels changed
  const targetPackId = parsed.packId || state.activeMapPackId || "tw_modern";
  const needsPackSwitch = Boolean(
    typeof switchActiveMapPack === "function" &&
      ((parsed.packId && parsed.packId !== state.activeMapPackId) || levelsChanged)
  );
  if (needsPackSwitch) {
    const res = await switchActiveMapPack(targetPackId, {
      skipReset: true,
      skipScopeReset: false,
      flyToFullView: targetPackId !== state.activeMapPackId,
      keepExplicitLevels: Boolean(parsed.packLevels)
    });
    if (!res || !res.ok) return false;
  }

  // Re-ensure packOptions survive switch & sync eligible scope
  if (parsed.packOptions && Object.keys(parsed.packOptions).length > 0) {
    state.packOptions = {
      ...(state.packOptions || {}),
      ...parsed.packOptions
    };
    if (typeof syncScopeWithPackOptions === "function") syncScopeWithPackOptions(false);
    if (typeof renderDisputedBordersLayer === "function") renderDisputedBordersLayer();
  }

  const features = _getActivePackFeatures();

  // 3. Apply play mode
  if (parsed.playMode) {
    state.playMode = parsed.playMode;
  }
  if (parsed.hostRoom && (state.playMode === "pin_drop" || state.playMode === "study")) {
    state.playMode = "free";
  }

  // 4. Apply difficulty (respecting pack supportedDifficulties)
  if (parsed.difficulty) {
    const supDiffs = Array.isArray(features.supportedDifficulties) ? features.supportedDifficulties : ["casual"];
    if (supDiffs.includes(parsed.difficulty)) {
      state.difficulty = parsed.difficulty;
    }
  }

  // 5. Apply pin-drop, satellite, countdown, timer & general quiz detail options
  if (parsed.pinDropBaseLayer) state.pinDropBaseLayer = parsed.pinDropBaseLayer;
  if (parsed.pinDropLockBaseLayer !== undefined) state.pinDropLockBaseLayer = parsed.pinDropLockBaseLayer;
  if (parsed.pinDropShowTargetOutline !== undefined) state.pinDropShowTargetOutline = parsed.pinDropShowTargetOutline;
  if (parsed.pinDropShowBorders !== undefined) state.pinDropShowBorders = parsed.pinDropShowBorders;
  if (parsed.pinDropHideGuessed !== undefined) state.pinDropHideGuessed = parsed.pinDropHideGuessed;
  if (parsed.pinDropHideCounty !== undefined) state.pinDropHideCounty = parsed.pinDropHideCounty;
  if (parsed.pinDropCountdownBonus !== undefined) state.pinDropCountdownBonus = parsed.pinDropCountdownBonus;

  if (parsed.satelliteStyle) {
    state.satelliteStyle = parsed.satelliteStyle;
  }
  if (parsed.satelliteLockViewport !== undefined) {
    state.satelliteLockViewport = parsed.satelliteLockViewport;
  }
  if (parsed.satelliteWrongPenaltyEnabled !== undefined) {
    state.satelliteWrongPenaltyEnabled = parsed.satelliteWrongPenaltyEnabled;
  }
  if (parsed.satelliteWrongPenaltyPoints !== undefined) {
    state.satelliteWrongPenaltyPoints = parsed.satelliteWrongPenaltyPoints;
  }
  if (parsed.satelliteAttemptLimitEnabled !== undefined) {
    state.satelliteAttemptLimitEnabled = parsed.satelliteAttemptLimitEnabled;
  }
  if (parsed.satelliteAttemptLimit !== undefined) {
    state.satelliteAttemptLimit = parsed.satelliteAttemptLimit;
  }
  if (parsed.satelliteDisableAutoMatch !== undefined) {
    state.satelliteDisableAutoMatch = parsed.satelliteDisableAutoMatch;
  }
  if (parsed.limit !== undefined) {
    if (state.playMode === "pin_drop") {
      state.pinDropRounds = parsed.limit;
    } else {
      state.targetQuestionLimit = parsed.limit;
      if (parsed.hideGuessedOthers === undefined && parsed.limit > 0) {
        state.hideGuessedOthers = true;
      }
    }
  }
  if (parsed.allowPass !== undefined) state.allowPass = parsed.allowPass;
  if (parsed.hideGuessedOthers !== undefined) state.hideGuessedOthers = parsed.hideGuessedOthers;
  if (parsed.allowTargetHints !== undefined) {
    state.allowTargetHints = parsed.allowTargetHints;
    ["chk-allow-target-hints", "chk-room-allow-target-hints"].forEach((cid) => {
      const el = document.getElementById(cid);
      if (el) el.checked = state.allowTargetHints;
    });
  }
  if (parsed.questionCountdownEnabled !== undefined) {
    state.questionCountdownEnabled = parsed.questionCountdownEnabled;
  }
  if (parsed.countdownSec !== undefined) {
    state.questionCountdownSec = parsed.countdownSec;
  }
  if (parsed.questionCountdownMode) {
    state.questionCountdownMode = parsed.questionCountdownMode;
  }
  if (parsed.rushGraceSec !== undefined) {
    state.rushGraceSec = parsed.rushGraceSec;
  }
  if (parsed.timerMode) {
    state.timerMode = parsed.timerMode;
  }
  if (parsed.countdownTotalSec !== undefined) {
    state.countdownTotalSec = parsed.countdownTotalSec;
  }
  const timerBtn = document.getElementById("btn-timer-mode");
  if (timerBtn && (parsed.timerMode || parsed.countdownTotalSec !== undefined)) {
    timerBtn.textContent = state.timerMode === "up" ? "正計時" : `倒數 ${Math.round(state.countdownTotalSec / 60)}m`;
  }

  // 6. Apply topics, station lines, and POI subtypes
  if (parsed.showStationTerminusHints !== undefined) {
    state.showStationTerminusHints = parsed.showStationTerminusHints;
    ["chk-station-terminus-hints", "chk-transport-terminus-hints"].forEach((cid) => {
      const el = document.getElementById(cid);
      if (el) el.checked = state.showStationTerminusHints;
    });
  }
  if (parsed.filterStationsByRegion !== undefined) {
    state.filterStationsByRegion = parsed.filterStationsByRegion;
    ["chk-mixed-filter-station-region", "chk-simple-filter-station-region", "chk-adv-filter-station-region"].forEach((cid) => {
      const el = document.getElementById(cid);
      if (el) el.checked = state.filterStationsByRegion;
    });
  }
  if (Array.isArray(parsed.airportSubTypes)) state.airportSubTypes = new Set(parsed.airportSubTypes);
  if (Array.isArray(parsed.portSubTypes)) state.portSubTypes = new Set(parsed.portSubTypes);
  if (Array.isArray(parsed.reservoirSubTypes)) state.reservoirSubTypes = new Set(parsed.reservoirSubTypes);
  if (Array.isArray(parsed.lakeSubTypes)) state.lakeSubTypes = new Set(parsed.lakeSubTypes);
  if (Array.isArray(parsed.settlementSubTypes)) state.settlementSubTypes = new Set(parsed.settlementSubTypes);

  if (Array.isArray(parsed.topics) && parsed.topics.length > 0) {
    const tSet = new Set(parsed.topics);
    state.regionQuizEnabled = tSet.has("region") || tSet.has("admin") || tSet.has("country");
    if (features.supportsCapitalQuiz) state.capitalQuizEnabled = tSet.has("capital") || tSet.has("capitals");
    if (features.supportsLandmarkQuiz) state.landmarkQuizEnabled = tSet.has("landmark") || tSet.has("landmarks");
    if (features.supportsPoiQuiz) {
      state.airportQuizEnabled = tSet.has("airport") || tSet.has("airports");
      state.portQuizEnabled = tSet.has("port") || tSet.has("ports");
      state.reservoirQuizEnabled = tSet.has("reservoir") || tSet.has("reservoirs");
      state.lakeQuizEnabled = tSet.has("lake") || tSet.has("lakes");
      state.settlementQuizEnabled = tSet.has("settlement") || tSet.has("settlements");
    }
    if (features.supportsTransportQuiz) {
      if (tSet.has("station") || tSet.has("rail")) {
        state.stationQuizEnabled = true;
      } else {
        state.stationQuizEnabled = false;
        state.quizStationLines.clear();
      }
    }
  }
  if (features.supportsTransportQuiz && Array.isArray(parsed.quizStationLines) && parsed.quizStationLines.length > 0) {
    const validLines = new Set((typeof getActivePackRailLines === "function" ? getActivePackRailLines() : []).map((l) => l.id));
    const filtered = validLines.size > 0 ? parsed.quizStationLines.filter((id) => validLines.has(id)) : parsed.quizStationLines;
    if (filtered.length > 0) {
      state.stationQuizEnabled = true;
      state.quizStationLines = new Set(filtered);
    }
  } else if (features.supportsTransportQuiz && state.stationQuizEnabled && (!state.quizStationLines || state.quizStationLines.size === 0)) {
    const lines = typeof getActivePackRailLines === "function" ? getActivePackRailLines() : [];
    state.quizStationLines = new Set(lines.filter((l) => !l.isHighway).map((l) => l.id));
  }

  // 7. Apply regions / explicit towns if provided
  if ((Array.isArray(parsed.townIds) && parsed.townIds.length > 0) || (Array.isArray(parsed.regions) && parsed.regions.length > 0)) {
    _applyUrlRegionsToState(parsed.regions || [], parsed.townIds || null);
  }

  // 8. Apply room restriction rules to state & room DOM selects
  if (parsed.p2pLayerRule) state.p2pLayerRule = parsed.p2pLayerRule;
  if (parsed.p2pForcedLayer) state.p2pForcedLayer = parsed.p2pForcedLayer;
  if (parsed.p2pRailRule) state.p2pRailRule = parsed.p2pRailRule;
  if (parsed.p2pBorderRule) state.p2pBorderRule = parsed.p2pBorderRule;
  const lruleEl = document.getElementById("p2p-layer-rule-select");
  const flayerEl = document.getElementById("p2p-forced-layer-select");
  const rruleEl = document.getElementById("p2p-rail-rule-select");
  const bruleEl = document.getElementById("p2p-border-rule-select");
  if (lruleEl && parsed.p2pLayerRule) lruleEl.value = parsed.p2pLayerRule;
  if (flayerEl && parsed.p2pForcedLayer) flayerEl.value = parsed.p2pForcedLayer;
  if (rruleEl && parsed.p2pRailRule) rruleEl.value = parsed.p2pRailRule;
  if (bruleEl && parsed.p2pBorderRule) bruleEl.value = parsed.p2pBorderRule;

  if (typeof syncLegacyQuizTargetMode === "function") syncLegacyQuizTargetMode();
  if (typeof rebuildActivePackLookupSets === "function") rebuildActivePackLookupSets();
  applyActivePackFeatureGatingUI();
  syncPackOptionsUI();
  renderMapPackSwitcherUI();
  renderScopeModalGrid();
  updatePrefixDropdownUI();
  syncConfigButtonsUI();

  const pack = _getActivePack();
  const sumEl = document.getElementById("scope-summary-label");
  if (sumEl && pack) {
    sumEl.textContent = pack.shortLabel || pack.displayName || "地理挑戰";
  }

  // Sync transport overlay when station quiz is active
  if (features.supportsTransportQuiz && state.stationQuizEnabled && state.quizStationLines.size > 0) {
    state.selectedTransportLines = new Set(state.quizStationLines);
    if (
      (state.transportMode === "off" || state.transportMode === "lines_and_stations") &&
      state.p2pRailRule !== "ban_rail" &&
      state.p2pRailRule !== "force_lines"
    ) {
      state.transportMode = "rail_only";
    }
  }

  if (parsed.hostRoom) {
    const modal = document.getElementById("modal-scope");
    if (modal) modal.classList.add("hidden");
    resetGame();
    if (typeof hostP2PRoom === "function") {
      hostP2PRoom();
    }
    if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
    if (typeof openRoomModal === "function") openRoomModal();
    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
    setFeedback(`👑 已依設定連結自動建立房間 ${state.roomCode || ""} 並套用完整設定！`, "tier");
    return true;
  }

  if (parsed.autoStart !== false) {
    const modal = document.getElementById("modal-scope");
    if (modal) modal.classList.add("hidden");
    resetGame();
    if (typeof renderRoomConciseSettingsSummary === "function") renderRoomConciseSettingsSummary();
    if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
    const modeNames = {
      free: "自由輸入",
      target_random: "隨機點名",
      target_click: "點選猜名",
      satellite_quiz: "衛星視角",
      pin_drop: "標點模式",
      study: "背題模式"
    };
    const msgParts = [(pack && (pack.shortLabel || pack.displayName)) || state.activeMapPackId];
    msgParts.push(modeNames[state.playMode] || state.playMode);
    if (state.activeMapPackId === "world_countries") {
      const locLbl = { tw: "限台灣譯名", cn: "限中國譯名", hk: "限香港譯名" };
      if (state.packOptions.worldNameLocale && state.packOptions.worldNameLocale !== "all") {
        msgParts.push(locLbl[state.packOptions.worldNameLocale] || state.packOptions.worldNameLocale);
      }
      if (state.packOptions.worldStrictFullName) msgParts.push("限制全名");
    }
    setFeedback(`🔗 已套用網址設定：${msgParts.join(" · ")}`, "tier");
  } else if (typeof openModeSettingsModal === "function") {
    openModeSettingsModal("simple");
    setFeedback("🔗 已載入連結設定！可自行細調後點擊「🚀 確認套用設定」開始", "info");
  }

  return true;
}

function buildCurrentGameOptionsUrl(options = {}) {
  const hostRoom = Boolean(options && options.hostRoom);
  const autoStart = options && options.autoStart !== undefined ? Boolean(options.autoStart) : true;
  const baseHref = String(window.location.href || "").split(/[?#]/)[0] || "index.html";
  const params = new URLSearchParams();
  if (hostRoom) params.set("hostRoom", "1");

  const ids =
    typeof parseMapPackIds === "function"
      ? parseMapPackIds(state.activeMapPackId || "tw_modern")
      : [state.activeMapPackId || "tw_modern"];
  const shortPack = ids.map((id) => URL_PACK_SHORT_NAME[id] || id).join(",");
  params.set("pack", shortPack);

  // Non-default pack administrative levels
  if (state.packLevels && typeof DEFAULT_PACK_LEVELS !== "undefined") {
    const lvlEntries = [];
    ids.forEach((pid) => {
      const cur = Array.isArray(state.packLevels[pid]) ? state.packLevels[pid] : (DEFAULT_PACK_LEVELS[pid] || []);
      const def = DEFAULT_PACK_LEVELS[pid] || [];
      if (cur.length > 0 && cur.join(",") !== def.join(",")) {
        lvlEntries.push(`${URL_PACK_SHORT_NAME[pid] || pid}:${cur.join(".")}`);
      }
    });
    if (lvlEntries.length > 0) params.set("levels", lvlEntries.join(";"));
  }

  const effectivePlayMode =
    hostRoom && (state.playMode === "pin_drop" || state.playMode === "study")
      ? "free"
      : (state.playMode || "free");
  params.set("mode", effectivePlayMode);

  if (state.difficulty && state.difficulty !== "casual") {
    params.set("difficulty", state.difficulty);
  }
  if (state.packDifficultyMode && state.packDifficultyMode !== "unified") {
    params.set("diffMode", state.packDifficultyMode);
    if (state.packDifficultyMode === "custom" && state.packDifficulties) {
      const pdEntries = ids
        .filter((pid) => state.packDifficulties[pid])
        .map((pid) => `${URL_PACK_SHORT_NAME[pid] || pid}:${state.packDifficulties[pid]}`);
      if (pdEntries.length > 0) params.set("packDiffs", pdEntries.join(";"));
    }
  }

  if (effectivePlayMode === "satellite_quiz") {
    if (state.satelliteStyle && state.satelliteStyle !== "day") {
      params.set("satStyle", state.satelliteStyle);
    }
    if (state.satelliteLockViewport === false) {
      params.set("satLockView", "0");
    }
    if (state.satelliteWrongPenaltyEnabled) {
      const penPts = Math.max(10, Math.min(1000, parseInt(state.satelliteWrongPenaltyPoints, 10) || 100));
      params.set("satPenalty", penPts === 100 ? "1" : String(penPts));
    }
    if (state.satelliteAttemptLimitEnabled === false) {
      params.set("satMaxTries", "0");
    } else {
      const maxAtt = Math.max(1, Math.min(50, parseInt(state.satelliteAttemptLimit, 10) || 5));
      if (maxAtt !== 5) params.set("satMaxTries", String(maxAtt));
    }
    if (state.satelliteDisableAutoMatch === false) {
      params.set("satNoAuto", "0");
    }
  }

  if (effectivePlayMode === "pin_drop") {
    if (state.pinDropRounds !== 10) params.set("limit", String(state.pinDropRounds));
    if (state.pinDropBaseLayer && state.pinDropBaseLayer !== "satellite") params.set("pinLayer", state.pinDropBaseLayer);
    if (state.pinDropLockBaseLayer) params.set("pinLockLayer", "1");
    if (state.pinDropShowTargetOutline) params.set("pinOutline", "1");
    if (state.pinDropShowBorders) params.set("pinBorders", "1");
    if (state.pinDropHideGuessed === false) params.set("pinHideGuessed", "0");
    if (state.pinDropHideCounty) params.set("pinHideCounty", "1");
    if (state.pinDropCountdownBonus === false) params.set("pinBonus", "0");
  } else {
    if (state.targetQuestionLimit > 0) {
      params.set("limit", String(state.targetQuestionLimit));
      if (!state.hideGuessedOthers) params.set("hideGuessed", "0");
    } else if (state.hideGuessedOthers) {
      params.set("hideGuessed", "1");
    }
  }

  if (state.questionCountdownEnabled) {
    params.set("countdown", String(state.questionCountdownSec || 15));
    if (state.questionCountdownMode && state.questionCountdownMode !== "rush") {
      params.set("countdownMode", state.questionCountdownMode);
    }
    if (hostRoom && Number(state.rushGraceSec) && Number(state.rushGraceSec) !== 5) {
      params.set("grace", String(state.rushGraceSec));
    }
  }
  if (state.allowPass === false) params.set("pass", "0");
  if (state.allowTargetHints) params.set("hints", "1");
  if (state.timerMode === "down" && Number(state.countdownTotalSec) >= 10) {
    params.set("timer", String(Math.round(Number(state.countdownTotalSec))));
  }

  // Pack options
  const hasPack = (id) => (typeof hasActiveMapPack === "function" ? hasActiveMapPack(id) : state.activeMapPackId === id);
  if (hasPack("world_countries") && state.packOptions) {
    if (state.packOptions.worldIncludeMicrostates === false) params.set("microstates", "0");
    if (state.packOptions.worldNameLocale && state.packOptions.worldNameLocale !== "all") {
      params.set("locale", state.packOptions.worldNameLocale);
    }
    if (state.packOptions.worldStrictFullName) params.set("fullname", "1");
  }
  if (hasPack("cn_prov") && state.packOptions && state.packOptions.cnAllowSingleCharAlias) {
    params.set("singleChar", "1");
  }
  if (hasPack("roc_1949") && state.packOptions) {
    if (state.packOptions.rocTerritoryVariant === "no_mongolia") params.set("mongolia", "0");
    if (state.packOptions.includeMunicipalities === false) params.set("municipalities", "0");
    if (state.packOptions.showDisputedBorders === false) params.set("disputed", "0");
    if (state.packOptions.showDisputedBordersInNoBorderMode) params.set("disputedNoBorder", "1");
  }

  // Partial region scope (if not full pack)
  const eligible = _getActivePackEligibleItems();
  const scopeCount = state.selectedTownIds ? state.selectedTownIds.size : 0;
  if (state.regionQuizEnabled && scopeCount > 0 && scopeCount < eligible.length) {
    const pack = _getActivePack();
    const filters = (pack && Array.isArray(pack.regionFilters)) ? pack.regionFilters : [];
    const matchedFilterIds = [];
    const coveredIds = new Set();
    filters.forEach((f) => {
      if (!f || f.id === "all" || !Array.isArray(f.itemIds) || f.itemIds.length === 0) return;
      const eligInFilter = f.itemIds.filter((id) => eligible.some((it) => it.id === id));
      if (eligInFilter.length > 0 && eligInFilter.every((id) => state.selectedTownIds.has(id))) {
        matchedFilterIds.push(f.id);
        eligInFilter.forEach((id) => coveredIds.add(id));
      }
    });
    let regionEncoded = false;
    if (matchedFilterIds.length > 0 && coveredIds.size === scopeCount) {
      params.set("region", matchedFilterIds.join(","));
      regionEncoded = true;
    }
    // Check Taiwan simple region presets (north, central, south, east, islands, mountain, west_plain, east_plain, west_coast, east_coast)
    if (!regionEncoded && _uiIsTaiwanModernPack() && typeof SIMPLE_REGION_MAP !== "undefined") {
      const twKeys = Object.keys(SIMPLE_REGION_MAP).filter((k) => k !== "all");
      for (let i = 0; i < twKeys.length; i++) {
        const k = twKeys[i];
        const presetIds = SIMPLE_REGION_MAP[k]().filter((id) => eligible.some((it) => it.id === id));
        if (presetIds.length === scopeCount && presetIds.every((id) => state.selectedTownIds.has(id))) {
          params.set("region", k);
          regionEncoded = true;
          break;
        }
      }
    }
    // Check if selection is an exact set of whole counties/groups
    if (!regionEncoded && state.selectedCounties && state.selectedCounties.size > 0) {
      const wholeGroupItems = eligible.filter((it) => state.selectedCounties.has(it.countyName));
      if (wholeGroupItems.length === scopeCount && wholeGroupItems.every((it) => state.selectedTownIds.has(it.id))) {
        params.set("region", Array.from(state.selectedCounties).join(","));
        regionEncoded = true;
      }
    }
    // Fallback: explicit item IDs (capped to keep URL practical)
    if (!regionEncoded && scopeCount <= 120) {
      params.set("towns", Array.from(state.selectedTownIds).join(","));
    } else if (!regionEncoded && state.selectedCounties && state.selectedCounties.size > 0) {
      params.set("region", Array.from(state.selectedCounties).join(","));
    }
  }

  // Non-default topics & detailed station / POI subtypes
  const activeTopics = [];
  if (state.regionQuizEnabled) activeTopics.push("region");
  if (state.capitalQuizEnabled) activeTopics.push("capital");
  if (state.landmarkQuizEnabled) activeTopics.push("landmark");
  if (state.stationQuizEnabled && state.quizStationLines && state.quizStationLines.size > 0) activeTopics.push("station");
  if (state.airportQuizEnabled) activeTopics.push("airport");
  if (state.portQuizEnabled) activeTopics.push("port");
  if (state.reservoirQuizEnabled) activeTopics.push("reservoir");
  if (state.lakeQuizEnabled) activeTopics.push("lake");
  if (state.settlementQuizEnabled) activeTopics.push("settlement");
  if (!(activeTopics.length === 1 && activeTopics[0] === "region") && activeTopics.length > 0) {
    params.set("topics", activeTopics.join(","));
  }

  if (state.stationQuizEnabled && state.quizStationLines && state.quizStationLines.size > 0) {
    const allLines = (typeof getActivePackRailLines === "function" ? getActivePackRailLines() : []).filter((l) => !l.isHighway);
    if (allLines.length === 0 || state.quizStationLines.size < allLines.length) {
      params.set("lines", Array.from(state.quizStationLines).join(","));
    }
    if (state.showStationTerminusHints) params.set("terminus", "1");
    if (state.filterStationsByRegion) params.set("filterStations", "1");
  }

  const sameSet = (setObj, defArr) => {
    if (!setObj || setObj.size !== defArr.length) return false;
    return defArr.every((v) => setObj.has(v));
  };
  if (state.airportQuizEnabled && state.airportSubTypes && !sameSet(state.airportSubTypes, ["intl", "domestic", "military"])) {
    params.set("airportSub", Array.from(state.airportSubTypes).join(","));
  }
  if (state.portQuizEnabled && state.portSubTypes && !sameSet(state.portSubTypes, ["intl_commercial", "intl_aux", "fishery_cat1"])) {
    params.set("portSub", Array.from(state.portSubTypes).join(","));
  }
  if (state.reservoirQuizEnabled && state.reservoirSubTypes && !sameSet(state.reservoirSubTypes, ["res_major"])) {
    params.set("reservoirSub", Array.from(state.reservoirSubTypes).join(","));
  }
  if (state.lakeQuizEnabled && state.lakeSubTypes && !sameSet(state.lakeSubTypes, ["lake_scenic"])) {
    params.set("lakeSub", Array.from(state.lakeSubTypes).join(","));
  }
  if (state.settlementQuizEnabled && state.settlementSubTypes && !sameSet(state.settlementSubTypes, ["signage_major"])) {
    params.set("settlementSub", Array.from(state.settlementSubTypes).join(","));
  }

  // Room layer / rail / border restriction rules (always checked from DOM or state when hosting/room preset)
  const lrule = document.getElementById("p2p-layer-rule-select")?.value || state.p2pLayerRule || "free";
  const flayer = document.getElementById("p2p-forced-layer-select")?.value || state.p2pForcedLayer || "vector";
  const rrule = document.getElementById("p2p-rail-rule-select")?.value || state.p2pRailRule || "free";
  const brule = document.getElementById("p2p-border-rule-select")?.value || state.p2pBorderRule || "free";
  if (hostRoom || lrule !== "free" || rrule !== "free" || brule !== "free") {
    if (lrule !== "free") {
      params.set("layerRule", lrule);
      if (flayer) params.set("forcedLayer", flayer);
    }
    if (rrule !== "free") params.set("railRule", rrule);
    if (brule !== "free") params.set("borderRule", brule);
  }

  if (!hostRoom) {
    params.set("start", autoStart ? "1" : "0");
  }

  return `${baseHref}?${params.toString()}`;
}

let _appBootstrapped = false;
function bootstrapGeoMasterApp() {
  if (_appBootstrapped) return;
  _appBootstrapped = true;
  if (window.lucide) lucide.createIcons();
  bindAllUIEvents();
  if (typeof syncDisplayPrefsUI === "function") syncDisplayPrefsUI();
  initMap();
  initPrecisionRailAndStationEngine();
  if (typeof initPoiMapEngine === "function") initPoiMapEngine();
  initP2PEngine();
  applyActivePackFeatureGatingUI();
  renderMapPackSwitcherUI();
  renderScopeModalGrid();
  updatePrefixDropdownUI();
  syncConfigButtonsUI();
  updateScoreAndProgressUI();
  if (typeof setUiLocale === "function") {
    setUiLocale(state.uiLocale || (typeof detectInitialUiLocale === "function" ? detectInitialUiLocale() : "zh-TW"), {
      persist: false,
      skipRefresh: true
    });
  }
  const urlGameOpts = parseUrlGameOptions(window.location.search, window.location.hash);
  if (urlGameOpts && urlGameOpts.hasOptions) {
    applyUrlGameOptions(urlGameOpts);
  }
  if (typeof applyDomI18n === "function" && typeof getUiLocale === "function" && getUiLocale() !== "zh-TW") {
    applyDomI18n();
  }
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", bootstrapGeoMasterApp);
} else {
  bootstrapGeoMasterApp();
}
