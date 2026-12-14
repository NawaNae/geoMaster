// =========================================================================
// MAP PACK REGISTRY & LIFECYCLE CORE (TRACK-M0)
// Standard MapPack contract, tw_modern default adapter, lazy <script> loader,
// and switchActiveMapPack() lifecycle. Compatible with file:// and Node VM.
// =========================================================================

window.GEOMASTER_PACKS = window.GEOMASTER_PACKS || {};

const DEFAULT_MAP_PACK_ID = "tw_modern";

const MULTI_PACK_CANONICAL_ORDER = [
  "tw_modern",
  "jp_pref",
  "cn_prov",
  "roc_1949",
  "world_countries"
];
const MULTI_PACK_COMBINABLE_IDS = new Set(["tw_modern", "jp_pref", "cn_prov", "roc_1949", "world_countries"]);
const MULTI_PACK_EXCLUSIVE_SOLO_IDS = new Set();
const MULTI_PACK_CONFLICT_PAIRS = [["cn_prov", "roc_1949"]];
const MULTI_PACK_DISAMBIG_PREFIX = {
  tw_modern: "臺灣",
  jp_pref: "日本",
  cn_prov: "中國",
  roc_1949: "民國",
  world_countries: "世界"
};

// Per-pack selectable administrative levels (Items #3, #4, #5)
const MAP_PACK_LEVEL_SPECS = {
  tw_modern: [
    { id: "country", label: "國", tip: "臺灣／中華民國（國家層級）" },
    { id: "province", label: "省／六都", tip: "現代臺灣省（去除六都）、六都直轄市（單獨開台灣另含福建省）" },
    { id: "county", label: "22縣市", tip: "現代臺灣 22 縣市與直轄市" },
    { id: "town", label: "368鄉鎮", tip: "現代臺灣 368 鄉鎮市區" }
  ],
  jp_pref: [
    { id: "country", label: "國", tip: "日本（國家層級）" },
    { id: "sub1", label: "47都道府縣", tip: "日本 47 都道府縣" },
    { id: "sub2", label: "1739市區町村", tip: "日本 1,739 市區町村（國土數值資訊 N03 精準行政區邊界）" }
  ],
  cn_prov: [
    { id: "country", label: "國", tip: "中國（國家層級）" },
    { id: "sub1", label: "33省級", tip: "中國 33 省級行政區" },
    { id: "sub2", label: "475地級市區", tip: "中國 475 地級市、自治州、盟與直轄市／港澳市轄區精準邊界" }
  ],
  roc_1949: [
    { id: "country", label: "國", tip: "中華民國（國家層級）" },
    { id: "sub1", label: "50省市", tip: "中華民國1945 省／院轄市／地方／特區" }
  ],
  world_countries: [
    { id: "country", label: "196國", tip: "世界各國" }
  ]
};

const DEFAULT_PACK_LEVELS = {
  tw_modern: ["town"],
  jp_pref: ["sub1"],
  cn_prov: ["sub1"],
  roc_1949: ["sub1"],
  world_countries: ["country"]
};

const PACK_COUNTRY_TIER_META = {
  tw_modern: {
    id: "tier_country_tw_modern",
    worldCode: "TWN",
    townName: "臺灣",
    baseName: "臺灣",
    lat: 23.75,
    lng: 120.95,
    aliases: ["臺灣", "台灣", "中華民國", "中華民國台灣", "中華民國臺灣", "Taiwan", "ROC", "Republic of China"],
    exactAliases: ["臺灣", "台灣", "中華民國"]
  },
  jp_pref: {
    id: "tier_country_jp_pref",
    worldCode: "JPN",
    townName: "日本",
    baseName: "日本",
    lat: 36.2,
    lng: 138.25,
    aliases: ["日本", "日本國", "Japan", "Nippon", "Nihon"],
    exactAliases: ["日本", "日本國"]
  },
  cn_prov: {
    id: "tier_country_cn_prov",
    worldCode: "CHN",
    townName: "中國",
    baseName: "中國",
    lat: 35.5,
    lng: 104.0,
    aliases: ["中國", "中華人民共和國", "中國大陸", "China", "PRC"],
    exactAliases: ["中國", "中華人民共和國"]
  },
  roc_1949: {
    id: "tier_country_roc_1949",
    worldCode: "CHN",
    townName: "中華民國",
    baseName: "中華民國",
    lat: 35.5,
    lng: 104.0,
    aliases: ["中華民國", "中國", "民國", "ROC", "Republic of China", "China"],
    exactAliases: ["中華民國", "中國"]
  }
};

function _safeGetGlobalState(st = null) {
  if (st) return st;
  try {
    return typeof state !== "undefined" ? state : null;
  } catch (_e) {
    return null;
  }
}

function getPackLevelSpecs(packId) {
  return MAP_PACK_LEVEL_SPECS[packId] || [];
}

function getFinestPackLevel(packId) {
  const specs = getPackLevelSpecs(packId);
  return specs.length > 0 ? specs[specs.length - 1].id : null;
}

function getPackActiveLevels(packId, st = null) {
  const specs = getPackLevelSpecs(packId);
  if (specs.length === 0) return [];
  const validOrder = specs.map((s) => s.id);
  const targetState = _safeGetGlobalState(st);
  const raw = targetState && targetState.packLevels && Array.isArray(targetState.packLevels[packId])
    ? targetState.packLevels[packId]
    : (DEFAULT_PACK_LEVELS[packId] || [validOrder[validOrder.length - 1]]);
  const filtered = validOrder.filter((id) => raw.includes(id));
  if (filtered.length === 0) {
    return [...(DEFAULT_PACK_LEVELS[packId] || [validOrder[validOrder.length - 1]])];
  }
  return filtered;
}

// Upward ancestor levels implied when selecting a finer level.
// Country tier is only auto-included when World Map is active (or explicitly selected).
function getUpwardAncestorLevels(packId, baseLevels, opts = {}) {
  const specs = getPackLevelSpecs(packId);
  if (specs.length === 0) return [];
  const validOrder = specs.map((s) => s.id);
  const base = Array.isArray(baseLevels) && baseLevels.length > 0 ? baseLevels : getPackActiveLevels(packId);
  const includeCountry = Boolean(opts.includeCountry);
  let maxIdx = -1;
  base.forEach((id) => {
    const idx = validOrder.indexOf(id);
    if (idx > maxIdx) maxIdx = idx;
  });
  if (maxIdx < 0) return [...base];
  const out = new Set(base);
  for (let i = 0; i < maxIdx; i++) {
    const lvlId = validOrder[i];
    if (lvlId === "country" && !includeCountry) continue;
    out.add(lvlId);
  }
  if (includeCountry && validOrder.includes("country")) {
    out.add("country");
  }
  return validOrder.filter((id) => out.has(id));
}

function isPackUsingDefaultLevels(packId, st = null) {
  const cur = getPackActiveLevels(packId, st);
  const def = DEFAULT_PACK_LEVELS[packId] || [];
  return cur.length === def.length && cur.every((v, i) => v === def[i]);
}

function getMaxDifficultyForPack(packId, st = null, activeMemberIds = null) {
  const targetState = _safeGetGlobalState(st);
  const levels = getPackActiveLevels(packId, targetState);
  const members = Array.isArray(activeMemberIds)
    ? activeMemberIds
    : (typeof getActiveMapPackIds === "function" ? getActiveMapPackIds() : [packId]);
  if (packId === "tw_modern") {
    if (levels.includes("town") || levels.includes("county") || levels.length > 1 || members.includes("world_countries")) {
      return "master_hierarchy";
    }
    return "hard_suffix";
  }
  if (packId === "world_countries") {
    return members.length > 1 ? "master_hierarchy" : "casual";
  }
  if (levels.includes("sub2") || levels.length > 1 || members.includes("world_countries")) {
    return "master_hierarchy";
  }
  return "hard_suffix";
}

function getSupportedDifficultiesForPack(packId, st = null, activeMemberIds = null) {
  const targetState = _safeGetGlobalState(st);
  const levels = getPackActiveLevels(packId, targetState);
  const members = Array.isArray(activeMemberIds)
    ? activeMemberIds
    : (typeof getActiveMapPackIds === "function" ? getActiveMapPackIds() : [packId]);
  if (packId === "tw_modern") {
    if (levels.includes("town")) {
      return ["casual", "hard_suffix", "hard_full", "master_hierarchy"];
    }
    if (levels.includes("county") || levels.length > 1 || members.includes("world_countries")) {
      return ["casual", "hard_suffix", "master_hierarchy"];
    }
    return ["casual", "hard_suffix"];
  }
  if (packId === "world_countries") {
    return members.length > 1 ? ["casual", "master_hierarchy"] : ["casual"];
  }
  const hasMultiTier = levels.includes("sub2") || levels.length > 1 || members.includes("world_countries");
  return hasMultiTier ? ["casual", "hard_suffix", "hard_full", "master_hierarchy"] : ["casual", "hard_suffix"];
}

function getEffectiveDifficultyForPack(packId, st = null, activeMemberIds = null) {
  const targetState = _safeGetGlobalState(st);
  if (!targetState) return "casual";
  const members = Array.isArray(activeMemberIds) ? activeMemberIds : getActiveMapPackIds();
  const mode = targetState.packDifficultyMode || "unified";
  if (mode === "max_per_pack") {
    return getMaxDifficultyForPack(packId, targetState, members);
  }
  const supported = getSupportedDifficultiesForPack(packId, targetState, members);
  const rawDiff = mode === "custom" && targetState.packDifficulties && targetState.packDifficulties[packId]
    ? targetState.packDifficulties[packId]
    : (targetState.difficulty || "casual");
  if (rawDiff === "county_only") return "county_only";
  if (supported.includes(rawDiff)) return rawDiff;
  if (rawDiff === "master_hierarchy" || rawDiff === "hard_full") {
    if (supported.includes("hard_full")) return "hard_full";
    if (supported.includes("hard_suffix")) return "hard_suffix";
  }
  return supported[0] || "casual";
}

// Effective levels actually materialized as quiz items for a pack:
// - Casual / Suffix / Full: only user-selected level(s) (upper ancestors are pre-unlocked/implied; World supplies country when active)
// - Master Hierarchy: auto-expands sub-national ancestor levels upward so player unlocks layer by layer
//   (Note: solo tw_modern ["town"] keeps native Case C 3-tier unlock without synthetic overlay duplication)
function getEffectivePackLevels(packId, st = null, activeMemberIds = null) {
  const targetState = _safeGetGlobalState(st);
  const baseLevels = getPackActiveLevels(packId, targetState);
  if (!targetState || packId === "world_countries") return baseLevels;
  const members = Array.isArray(activeMemberIds)
    ? activeMemberIds
    : (typeof getActiveMapPackIds === "function" ? getActiveMapPackIds() : [packId]);
  const effDiff = getEffectiveDifficultyForPack(packId, targetState, members);
  if (effDiff !== "master_hierarchy") return baseLevels;

  const isSoloTwTown =
    packId === "tw_modern" &&
    members.length === 1 &&
    members[0] === "tw_modern" &&
    baseLevels.length === 1 &&
    baseLevels[0] === "town";
  if (isSoloTwTown) return baseLevels;

  // Expand sub-national ancestors upward; country tier is handled by world_countries when active
  // (or preserved if user explicitly selected "country").
  return getUpwardAncestorLevels(packId, baseLevels, {
    includeCountry: baseLevels.includes("country")
  });
}

function getEffectiveDifficultyForItem(item, st = null) {
  const targetState = _safeGetGlobalState(st);
  if (!targetState) return "casual";
  const pid = (item && item._sourcePackId) || targetState.activeMapPackId || DEFAULT_MAP_PACK_ID;
  if (!targetState.packDifficultyMode || targetState.packDifficultyMode === "unified") {
    return targetState.difficulty || "casual";
  }
  return getEffectiveDifficultyForPack(pid, targetState);
}

function _buildLevelsCacheSignature(memberIds, st = null) {
  const targetState = _safeGetGlobalState(st);
  return memberIds.map((id) => `${id}:${getEffectivePackLevels(id, targetState, memberIds).join(",")}`).join("|");
}

function _mergeFeatureGeometriesToMultiPolygon(features) {
  const polys = [];
  (features || []).forEach((f) => {
    const g = f && f.geometry;
    if (!g || !Array.isArray(g.coordinates)) return;
    if (g.type === "Polygon") polys.push(g.coordinates);
    else if (g.type === "MultiPolygon") polys.push(...g.coordinates);
  });
  if (polys.length === 0) return null;
  return { type: "MultiPolygon", coordinates: polys };
}

function _buildTaiwanCountyGeoMap(norm) {
  const byCountyGeoFeat = new Map();
  if (!norm || !norm.countiesGeo || !Array.isArray(norm.countiesGeo.features)) return byCountyGeoFeat;
  const adminList = typeof TAIWAN_ADMIN_DATA !== "undefined" ? TAIWAN_ADMIN_DATA : [];
  const normName = (s) => (typeof normTw === "function" ? normTw(s) : String(s || "").trim().replace(/台/g, "臺"));
  norm.countiesGeo.features.forEach((f) => {
    if (!f || !f.geometry) return;
    const p = f.properties || {};
    const rawC = p.COUNTYNAME || p.county || p.COUNTY || p.name || "";
    const cCode = String(p.COUNTYCODE || p.COUNTYID || "");
    const cNorm = normName(rawC);
    const matched = adminList.find((c) => normName(c.name) === cNorm || (cCode && c.code === cCode));
    if (matched) {
      byCountyGeoFeat.set(matched.name, f);
    }
  });
  return byCountyGeoFeat;
}

function _resolveTaiwanTierGeometry(it, norm, byCountyGeoFeat, byCountyTownFeats) {
  if (!it || !norm) return null;
  const memberCounties = Array.isArray(it._memberCounties) ? it._memberCounties : [];

  // 1. Country tier: prefer dissolved nationGeo directly (zero internal borders!)
  if (it._tierKind === "country") {
    if (norm.nationGeo && Array.isArray(norm.nationGeo.features) && norm.nationGeo.features.length > 0) {
      const f0 = norm.nationGeo.features[0];
      if (f0 && f0.geometry) return f0.geometry;
    }
    if (byCountyGeoFeat && byCountyGeoFeat.size > 0) {
      return _mergeFeatureGeometriesToMultiPolygon(Array.from(byCountyGeoFeat.values()));
    }
    return norm.townsGeo ? _mergeFeatureGeometriesToMultiPolygon(norm.townsGeo.features) : null;
  }

  // 2. Single county / special municipality: prefer clean dissolved county polygon from countiesGeo (zero internal township borders!)
  if (memberCounties.length === 1 && byCountyGeoFeat && byCountyGeoFeat.has(memberCounties[0])) {
    const cf = byCountyGeoFeat.get(memberCounties[0]);
    if (cf && cf.geometry) return cf.geometry;
  }

  // 3. Multi-county province tier: try topojson.merge on rawTopology.objects.counties to dissolve internal borders cleanly
  if (
    memberCounties.length > 1 &&
    norm.rawTopology &&
    norm.rawTopology.objects &&
    norm.rawTopology.objects.counties &&
    typeof topojson !== "undefined" &&
    typeof topojson.merge === "function"
  ) {
    try {
      const adminList = typeof TAIWAN_ADMIN_DATA !== "undefined" ? TAIWAN_ADMIN_DATA : [];
      const normName = (s) => (typeof normTw === "function" ? normTw(s) : String(s || "").trim().replace(/台/g, "臺"));
      const memberSet = new Set(memberCounties.map(normName));
      const memberCodes = new Set(adminList.filter((c) => memberSet.has(normName(c.name))).map((c) => c.code));
      const geoms = (norm.rawTopology.objects.counties.geometries || []).filter((g) => {
        const p = (g && g.properties) || {};
        const rawC = p.COUNTYNAME || p.county || p.COUNTY || p.name || "";
        const cCode = String(p.COUNTYCODE || p.COUNTYID || "");
        return memberSet.has(normName(rawC)) || (cCode && memberCodes.has(cCode));
      });
      if (geoms.length > 0) {
        const dissolved = topojson.merge(norm.rawTopology, geoms);
        if (dissolved) return dissolved;
      }
    } catch (_) {}
  }

  // 4. Fallback: merge clean county features first (no township lines), then town features if countiesGeo unavailable
  if (memberCounties.length > 0 && byCountyGeoFeat && byCountyGeoFeat.size > 0) {
    const cFeats = memberCounties.map((cn) => byCountyGeoFeat.get(cn)).filter(Boolean);
    if (cFeats.length > 0) return _mergeFeatureGeometriesToMultiPolygon(cFeats);
  }
  const srcTownFeats = [];
  memberCounties.forEach((cn) => {
    if (byCountyTownFeats && byCountyTownFeats.has(cn)) srcTownFeats.push(...byCountyTownFeats.get(cn));
  });
  return _mergeFeatureGeometriesToMultiPolygon(srcTownFeats);
}

function _buildTaiwanTierItems(levels, opts = {}) {
  const hasRoc = Boolean(opts.hasRoc);
  const hasWorld = Boolean(opts.hasWorld);
  const hasCountry = levels.includes("country");
  const hasProvince = levels.includes("province");
  const hasCounty = levels.includes("county");
  const hasTown = levels.includes("town");
  const adminList = typeof TAIWAN_ADMIN_DATA !== "undefined" ? TAIWAN_ADMIN_DATA : [];
  const allTowns = typeof ALL_TOWNS !== "undefined" ? ALL_TOWNS : [];
  const out = [];

  const countryParentId = hasWorld ? "TWN" : (hasCountry ? "tier_country_tw_modern" : null);
  const countryParentName = hasWorld ? "台灣" : (hasCountry ? "臺灣" : "");

  if (hasCountry && !hasWorld) {
    const cm = PACK_COUNTRY_TIER_META.tw_modern;
    out.push({
      id: cm.id,
      code: "TW",
      countyName: "國家層級",
      townName: cm.townName,
      baseName: cm.baseName,
      suffix: "",
      fullCountyTown: cm.townName,
      lat: cm.lat,
      lng: cm.lng,
      aliases: [...cm.aliases],
      exactAliases: [...cm.exactAliases],
      _isSyntheticTier: true,
      _tierKind: "country",
      _isCoarserOverlay: hasProvince || hasCounty || hasTown,
      _sourcePackId: "tw_modern",
      _sourceCountyName: "國家層級",
      _pinDropScaleKm: 80
    });
  }

  const modernTwProvCounties = adminList.filter((c) => !c.isSpecial && c.province === "臺灣省").map((c) => c.name);
  const sixMunis = adminList.filter((c) => c.isSpecial);

  if (hasProvince) {
    // 現代臺灣省（去除六都！）
    const twProvAliases = hasWorld || hasCountry
      ? ["臺灣省", "台灣省", "現代臺灣省", "現代台灣省", "taiwanprovince"]
      : ["臺灣省", "台灣省", "現代臺灣省", "現代台灣省", "臺灣", "台灣", "taiwanprovince"];
    out.push({
      id: "tw_prov_modern",
      code: "TW-PROV",
      countyName: "臺灣省（現代）",
      townName: "臺灣省",
      baseName: "臺灣",
      suffix: "省",
      fullCountyTown: "臺灣省",
      lat: 23.75,
      lng: 120.95,
      aliases: twProvAliases,
      exactAliases: ["臺灣省", "台灣省"],
      _isSyntheticTier: true,
      _tierKind: "province",
      _isModernTaiwanProvince: true,
      _isCoarserOverlay: hasCounty || hasTown,
      _memberCounties: modernTwProvCounties,
      _parentTierId: countryParentId,
      _parentTierName: countryParentName,
      _sourcePackId: "tw_modern",
      _sourceCountyName: "臺灣省（現代）",
      _pinDropScaleKm: 60
    });

    // 六都直轄市（現代直轄市，與現代臺灣省並列！）
    sixMunis.forEach((c) => {
      out.push({
        id: `tw_muni_${c.code}`,
        code: c.code,
        countyName: c.name,
        townName: c.name,
        baseName: c.short || c.name.replace(/[縣市]$/, ""),
        suffix: "市",
        fullCountyTown: c.name,
        lat: c.lat,
        lng: c.lng,
        aliases: [c.name, c.short || c.name.replace(/[縣市]$/, "")],
        exactAliases: [c.name],
        _isSyntheticTier: true,
        _tierKind: "province",
        _isSixMunicipality: true,
        _isCoarserOverlay: hasTown,
        _memberCounties: [c.name],
        _parentTierId: countryParentId,
        _parentTierName: countryParentName,
        _sourcePackId: "tw_modern",
        _sourceCountyName: c.name,
        _pinDropScaleKm: 25
      });
    });

    // 福建省（金門、連江）僅在未與中華民國1945並開時加入（避免與 roc_fujian 重複）
    if (!hasRoc) {
      out.push({
        id: "tw_prov_fujian",
        code: "FJ-PROV",
        countyName: "福建省",
        townName: "福建省",
        baseName: "福建",
        suffix: "省",
        fullCountyTown: "福建省",
        lat: 24.44,
        lng: 118.37,
        aliases: ["福建省", "福建", "金馬", "fujian"],
        exactAliases: ["福建省"],
        _isSyntheticTier: true,
        _tierKind: "province",
        _isCoarserOverlay: hasCounty || hasTown,
        _memberCounties: ["金門縣", "連江縣"],
        _parentTierId: countryParentId,
        _parentTierName: countryParentName,
        _sourcePackId: "tw_modern",
        _sourceCountyName: "福建省",
        _pinDropScaleKm: 40
      });
    }
  }

  if (hasCounty) {
    adminList.forEach((c) => {
      // Avoid duplicating 六都 when both province and county levels are active
      if (hasProvince && c.isSpecial) return;
      const parentId = hasProvince
        ? (c.province === "福建省" ? (hasRoc ? "roc_fujian" : "tw_prov_fujian") : "tw_prov_modern")
        : countryParentId;
      const parentName = hasProvince
        ? (c.province === "福建省" ? "福建省" : "臺灣省")
        : countryParentName;
      out.push({
        id: `tw_county_${c.code}`,
        code: c.code,
        countyName: c.name,
        province: c.province,
        isSpecial: Boolean(c.isSpecial),
        townName: c.name,
        baseName: c.short || c.name.replace(/[縣市]$/, ""),
        suffix: c.name.slice(-1),
        fullCountyTown: c.name,
        fullHierarchyName: c.isSpecial ? c.name : `${c.province || ""}${c.name}`,
        lat: c.lat,
        lng: c.lng,
        aliases: [c.name, c.short || c.name.replace(/[縣市]$/, "")],
        exactAliases: [c.name],
        _isSyntheticTier: true,
        _tierKind: "county",
        _isCoarserOverlay: hasTown,
        _memberCounties: [c.name],
        _parentTierId: parentId,
        _parentTierName: parentName,
        _sourcePackId: "tw_modern",
        _sourceCountyName: c.name,
        _pinDropScaleKm: 25
      });
    });
  }

  if (hasTown) {
    allTowns.forEach((t) => {
      let parentId = countryParentId;
      let parentName = countryParentName;
      if (hasCounty) {
        const cObj = adminList.find((c) => c.name === t.countyName);
        if (cObj) {
          parentId = hasProvince && cObj.isSpecial ? `tw_muni_${cObj.code}` : `tw_county_${cObj.code}`;
          parentName = cObj.name;
        }
      } else if (hasProvince) {
        const cObj = adminList.find((c) => c.name === t.countyName);
        if (cObj && cObj.isSpecial) {
          parentId = `tw_muni_${cObj.code}`;
          parentName = cObj.name;
        } else if (t.province === "福建省") {
          parentId = hasRoc ? "roc_fujian" : "tw_prov_fujian";
          parentName = "福建省";
        } else {
          parentId = "tw_prov_modern";
          parentName = "臺灣省";
        }
      }
      out.push({
        ...t,
        layers: [],
        bounds: null,
        mainBounds: null,
        mainPoint: null,
        geojsonGeometry: null,
        _tierKind: "town",
        _parentTierId: parentId,
        _parentTierName: parentName,
        _sourcePackId: "tw_modern",
        _sourceItemId: t.id,
        _sourceCountyName: t.countyName,
        _pinDropScaleKm: 25,
        _isSubLayerItem: true
      });
    });
  }

  return out;
}

const _compositePackCache = new Map();
const _leveledSinglePackCache = new Map();

const PACK_SUB2_SCRIPT_URLS = {
  cn_prov: "data/packs/cn-sub2-pack.js",
  jp_pref: "data/packs/jp-sub2-pack.js"
};

function getPackSub2Data(packId) {
  if (!packId) return null;
  return (typeof window !== "undefined" && window.GEOMASTER_SUB2_DATA && window.GEOMASTER_SUB2_DATA[packId]) || null;
}

async function ensurePackSub2Loaded(packId) {
  const existing = getPackSub2Data(packId);
  if (existing) return existing;
  const url = PACK_SUB2_SCRIPT_URLS[packId];
  if (!url) return null;
  if (typeof loadMapPackScript === "function") {
    await loadMapPackScript(url);
  }
  _compositePackCache.clear();
  _leveledSinglePackCache.clear();
  return getPackSub2Data(packId);
}

function _buildSub2RegionFilters(basePack, sub2Items, sub1Items, activeItems) {
  const baseFilters = Array.isArray(basePack && basePack.regionFilters) ? basePack.regionFilters : [];
  if (baseFilters.length === 0) return [];
  const sub1ById = new Map();
  (sub1Items || []).forEach((it) => { if (it && it.id) sub1ById.set(it.id, it); });
  const sub2ByParent = new Map();
  (sub2Items || []).forEach((it) => {
    if (!it || !it.parentSub1Id) return;
    if (!sub2ByParent.has(it.parentSub1Id)) sub2ByParent.set(it.parentSub1Id, []);
    sub2ByParent.get(it.parentSub1Id).push(it.id);
  });
  const activeIdSet = new Set((activeItems || []).map((it) => it.id));
  return baseFilters.map((f) => {
    if (!f) return f;
    if (f.id === "all") {
      return { ...f, itemIds: (activeItems || []).map((it) => it.id) };
    }
    const baseSub1Ids = Array.isArray(f.itemIds)
      ? f.itemIds
      : (Array.isArray(f.groupNames)
          ? (sub1Items || []).filter((it) => f.groupNames.includes(it.countyName)).map((it) => it.id)
          : []);
    const expanded = [];
    baseSub1Ids.forEach((s1id) => {
      if (activeIdSet.has(s1id)) expanded.push(s1id);
      const kids = sub2ByParent.get(s1id);
      if (kids && kids.length > 0) expanded.push(...kids);
    });
    return { ...f, itemIds: expanded };
  });
}

function isCompositeMapPackId(packId) {
  return typeof packId === "string" && packId.indexOf("+") !== -1;
}

function isMapPackCombinable(packId) {
  return MULTI_PACK_COMBINABLE_IDS.has(packId);
}

function _canonicalSortPackIds(ids) {
  return [...ids].sort((a, b) => {
    const ia = MULTI_PACK_CANONICAL_ORDER.indexOf(a);
    const ib = MULTI_PACK_CANONICAL_ORDER.indexOf(b);
    const oa = ia >= 0 ? ia : 999;
    const ob = ib >= 0 ? ib : 999;
    if (oa !== ob) return oa - ob;
    return String(a).localeCompare(String(b));
  });
}

function parseMapPackIds(packIdOrArray) {
  let rawList = [];
  if (Array.isArray(packIdOrArray)) {
    rawList = packIdOrArray.map((x) => String(x || "").trim()).filter(Boolean);
  } else if (typeof packIdOrArray === "string") {
    rawList = packIdOrArray.split("+").map((x) => x.trim()).filter(Boolean);
  }
  if (rawList.length === 0) return [DEFAULT_MAP_PACK_ID];

  // Deduplicate keeping last occurrence order so conflict resolution prefers the latest choice
  const ordered = [];
  rawList.forEach((id) => {
    const idx = ordered.indexOf(id);
    if (idx !== -1) ordered.splice(idx, 1);
    ordered.push(id);
  });

  // Exclusive solo packs (world_countries) cannot coexist with any other pack
  const lastId = ordered[ordered.length - 1];
  if (MULTI_PACK_EXCLUSIVE_SOLO_IDS.has(lastId)) {
    return [lastId];
  }
  const filtered = ordered.filter((id) => !MULTI_PACK_EXCLUSIVE_SOLO_IDS.has(id));
  if (filtered.length === 0) return [DEFAULT_MAP_PACK_ID];

  // Enforce mutual-exclusion conflict pairs (cn_prov <-> roc_1949), keeping whichever appeared later
  let resolved = [...filtered];
  MULTI_PACK_CONFLICT_PAIRS.forEach(([a, b]) => {
    const ia = resolved.indexOf(a);
    const ib = resolved.indexOf(b);
    if (ia !== -1 && ib !== -1) {
      if (ia < ib) resolved.splice(ia, 1);
      else resolved.splice(ib, 1);
    }
  });

  return _canonicalSortPackIds(resolved);
}

function formatCompositeMapPackId(packIds) {
  const ids = parseMapPackIds(packIds);
  return ids.length === 1 ? ids[0] : ids.join("+");
}

function resolveToggleMapPackIds(currentIds, targetPackId) {
  const target = String(targetPackId || "").trim();
  const cur = parseMapPackIds(currentIds);
  if (!target) return cur;

  // Clicking an exclusive solo pack (world_countries) always switches exclusively to it
  if (MULTI_PACK_EXCLUSIVE_SOLO_IDS.has(target)) {
    return [target];
  }

  // If currently on an exclusive solo pack (or non-combinable pack), switch to target
  if (cur.some((id) => !isMapPackCombinable(id)) || !isMapPackCombinable(target)) {
    return [target];
  }

  // If already active: toggle OFF only if >1 packs remain active
  if (cur.includes(target)) {
    if (cur.length <= 1) return cur;
    return _canonicalSortPackIds(cur.filter((id) => id !== target));
  }

  // Adding target: strip any mutually-exclusive conflict partner (cn_prov <-> roc_1949)
  let next = [...cur];
  MULTI_PACK_CONFLICT_PAIRS.forEach(([a, b]) => {
    if (target === a) next = next.filter((id) => id !== b);
    else if (target === b) next = next.filter((id) => id !== a);
  });
  next.push(target);
  return _canonicalSortPackIds(next);
}

function getActiveMapPackIds() {
  try {
    if (typeof state !== "undefined" && state) {
      if (Array.isArray(state.activeMapPackIds) && state.activeMapPackIds.length > 0) {
        return parseMapPackIds(state.activeMapPackIds);
      }
      if (state.activeMapPackId) {
        return parseMapPackIds(state.activeMapPackId);
      }
    }
  } catch (_) {}
  return [DEFAULT_MAP_PACK_ID];
}

function hasActiveMapPack(packId) {
  if (!packId) return false;
  return getActiveMapPackIds().includes(packId);
}

function _unionLatLngBoundsPair(boundsList) {
  let minLat = Infinity;
  let minLng = Infinity;
  let maxLat = -Infinity;
  let maxLng = -Infinity;
  boundsList.forEach((b) => {
    if (!Array.isArray(b) || b.length < 2 || !Array.isArray(b[0]) || !Array.isArray(b[1])) return;
    minLat = Math.min(minLat, Number(b[0][0]), Number(b[1][0]));
    minLng = Math.min(minLng, Number(b[0][1]), Number(b[1][1]));
    maxLat = Math.max(maxLat, Number(b[0][0]), Number(b[1][0]));
    maxLng = Math.max(maxLng, Number(b[0][1]), Number(b[1][1]));
  });
  if (!Number.isFinite(minLat) || !Number.isFinite(maxLat)) return null;
  return [[minLat, minLng], [maxLat, maxLng]];
}

function _getCompositeShortLabel(memberIds, members) {
  const key = memberIds.join("+");
  if (key === "tw_modern+jp_pref+cn_prov") return "🇹🇼🇯🇵🇨🇳 台日中";
  if (key === "tw_modern+jp_pref+roc_1949") return "🇹🇼🇯🇵🇹🇼 台日民國";
  const compactMap = {
    tw_modern: "🇹🇼台",
    jp_pref: "🇯🇵日",
    cn_prov: "🇨🇳中",
    roc_1949: "🇹🇼民國",
    world_countries: "🌍世界"
  };
  return memberIds.map((id, i) => compactMap[id] || (members[i] && members[i].shortLabel) || id).join("＋");
}

function buildLeveledSinglePack(basePack, st = null) {
  if (!basePack || !basePack.id) return basePack;
  const pid = basePack.id;
  const levels = getEffectivePackLevels(pid, st, [pid]);
  const def = DEFAULT_PACK_LEVELS[pid] || [];
  const isDefaultEff = levels.length === def.length && levels.every((v, i) => v === def[i]);
  if (pid === "world_countries" || isDefaultEff) {
    return basePack;
  }
  const hasSub2 = levels.includes("sub2");
  const sub2Data = hasSub2 ? getPackSub2Data(pid) : null;
  const cacheKey = `${pid}|${levels.join(",")}|${basePack._isFullPack ? "1" : "0"}|s2:${sub2Data ? sub2Data.count : "0"}`;
  if (_leveledSinglePackCache.has(cacheKey)) {
    return _leveledSinglePackCache.get(cacheKey);
  }

  const baseGroups = typeof basePack.getGroups === "function" ? basePack.getGroups() : [];
  const baseItems = typeof basePack.getItems === "function" ? basePack.getItems() : [];
  let items = [];
  let groups = [...baseGroups];
  const groupColors = {};
  groups.forEach((g) => {
    groupColors[g.name] = typeof basePack.getGroupColor === "function" ? basePack.getGroupColor(g.name) : "#38bdf8";
  });

  if (pid === "tw_modern") {
    items = _buildTaiwanTierItems(levels, { hasRoc: false, hasWorld: false });
    if (levels.includes("province")) {
      if (!groups.some((g) => g.name === "臺灣省（現代）")) {
        groups = [{ name: "臺灣省（現代）", short: "臺灣省", lat: 23.75, lng: 120.95, towns: [] }, ...groups];
        groupColors["臺灣省（現代）"] = "#34d399";
      }
      if (!groups.some((g) => g.name === "福建省")) {
        groups = [...groups, { name: "福建省", short: "福建省", lat: 24.44, lng: 118.37, towns: [] }];
        groupColors["福建省"] = "#f59e0b";
      }
    }
    if (levels.includes("country") && !groups.some((g) => g.name === "國家層級")) {
      groups = [{ name: "國家層級", short: "國家", lat: 23.75, lng: 120.95, towns: [] }, ...groups];
      groupColors["國家層級"] = "#38bdf8";
    }
  } else {
    const hasCountry = levels.includes("country");
    const hasSub1 = levels.includes("sub1");
    const cm = PACK_COUNTRY_TIER_META[pid];

    // When sub2 is active, group items by their parent sub1 province/prefecture (33 CN / 47 JP)
    if (hasSub2 && sub2Data && Array.isArray(sub2Data.items)) {
      const sub2TownsByParent = new Map();
      sub2Data.items.forEach((s2) => {
        if (!sub2TownsByParent.has(s2.countyName)) sub2TownsByParent.set(s2.countyName, []);
        sub2TownsByParent.get(s2.countyName).push(s2.townName);
      });
      groups = baseItems.map((bIt, idx) => {
        const parentColor =
          typeof basePack.getGroupColor === "function"
            ? basePack.getGroupColor(bIt.countyName)
            : DEFAULT_PACK_COLORS[idx % DEFAULT_PACK_COLORS.length];
        groupColors[bIt.townName] = parentColor;
        return {
          name: bIt.townName,
          short: bIt.baseName || bIt.townName,
          code: bIt.code || bIt.id,
          id: bIt.id,
          macroRegion: bIt.countyName,
          lat: bIt.lat,
          lng: bIt.lng,
          towns: sub2TownsByParent.get(bIt.townName) || [],
          aliases: Array.isArray(bIt.aliases) ? [...bIt.aliases] : []
        };
      });
    }

    if (hasCountry && cm) {
      if (!groups.some((g) => g.name === "國家層級")) {
        groups = [{ name: "國家層級", short: "國家", lat: cm.lat, lng: cm.lng, towns: [cm.townName] }, ...groups];
        groupColors["國家層級"] = "#38bdf8";
      }
      items.push({
        id: cm.id,
        code: cm.worldCode || pid.toUpperCase(),
        countyName: "國家層級",
        townName: cm.townName,
        baseName: cm.baseName,
        suffix: "",
        fullCountyTown: cm.townName,
        lat: cm.lat,
        lng: cm.lng,
        aliases: [...cm.aliases],
        exactAliases: [...cm.exactAliases],
        _isSyntheticTier: true,
        _tierKind: "country",
        _isCoarserOverlay: hasSub1 || hasSub2,
        _sourcePackId: pid,
        _sourceCountyName: "國家層級",
        _pinDropScaleKm: (basePack.mapView && basePack.mapView.pinDropScaleKm) || 150
      });
    }
    if (hasSub1) {
      baseItems.forEach((it) => {
        items.push({
          ...it,
          countyName: hasSub2 ? it.townName : it.countyName,
          layers: [],
          bounds: null,
          mainBounds: null,
          mainPoint: null,
          geojsonGeometry: null,
          _isSyntheticTier: hasSub2,
          _isCoarserOverlay: hasSub2,
          _tierKind: "sub1",
          _parentTierId: hasCountry && cm ? cm.id : null,
          _parentTierName: hasCountry && cm ? cm.townName : "",
          _sourcePackId: pid,
          _sourceItemId: it.id,
          _sourceCountyName: hasSub2 ? it.townName : it.countyName
        });
      });
    }
    if (hasSub2 && sub2Data && Array.isArray(sub2Data.items)) {
      sub2Data.items.forEach((s2) => {
        items.push({
          ...s2,
          layers: [],
          bounds: null,
          mainBounds: null,
          mainPoint: null,
          geojsonGeometry: null,
          _tierKind: "sub2",
          _parentTierId: hasSub1 ? s2.parentSub1Id : (hasCountry && cm ? cm.id : null),
          _parentTierName: hasSub1 ? s2.countyName : (hasCountry && cm ? cm.townName : ""),
          _sourcePackId: pid,
          _sourceItemId: s2.id,
          _sourceCountyName: s2.countyName,
          _pinDropScaleKm: sub2Data.pinDropScaleKm || 40,
          _isSubLayerItem: true
        });
      });
    }
  }

  const itemById = new Map(items.map((it) => [it.id, it]));
  const supportedDiffs = getSupportedDifficultiesForPack(pid, st, [pid]);
  const hasTwTowns = pid === "tw_modern" && levels.includes("town");
  const isTwoLayerSub = hasTwTowns || hasSub2;
  let customUnitLabels = basePack.unitLabels;
  if (pid === "tw_modern" && !hasTwTowns) {
    if (levels.length === 1 && levels[0] === "county") {
      customUnitLabels = {
        group: "縣市",
        item: "縣市",
        itemShort: "縣市",
        fullScopeLabel: `全台 ${items.length} 縣市`
      };
    } else if (levels.length === 1 && levels[0] === "province") {
      customUnitLabels = {
        group: "省級",
        item: "省與直轄市",
        itemShort: "區",
        fullScopeLabel: `現代臺灣省級 ${items.length} 區`
      };
    } else if (levels.length === 1 && levels[0] === "country") {
      customUnitLabels = {
        group: "國家",
        item: "國家",
        itemShort: "國",
        fullScopeLabel: "臺灣（國家層級）"
      };
    } else {
      customUnitLabels = {
        group: "行政區",
        item: "行政區",
        itemShort: "區",
        fullScopeLabel: `臺灣多層級 ${items.length} 區`
      };
    }
  } else if (hasSub2) {
    if (pid === "cn_prov") {
      customUnitLabels = {
        group: "省市",
        item: "地級市區",
        itemShort: "區",
        fullScopeLabel: `中國 ${items.length} 地級市區`
      };
    } else if (pid === "jp_pref") {
      customUnitLabels = {
        group: "都道府縣",
        item: "市區町村",
        itemShort: "區",
        fullScopeLabel: `日本 ${items.length} 市區町村`
      };
    }
  }

  const customQuickSuffixes = (() => {
    const baseSuf = (basePack.features && Array.isArray(basePack.features.quickSuffixes)) ? basePack.features.quickSuffixes : [];
    if (!hasSub2 || !sub2Data || !Array.isArray(sub2Data.quickSuffixes)) return baseSuf;
    if (levels.includes("sub1")) {
      return Array.from(new Set([...sub2Data.quickSuffixes, ...baseSuf]));
    }
    return [...sub2Data.quickSuffixes];
  })();

  const customRegionFilters = hasSub2 && sub2Data
    ? _buildSub2RegionFilters(basePack, sub2Data.items, baseItems, items)
    : basePack.regionFilters;

  const wrapped = normalizeMapPackDefinition({
    ...basePack,
    _isLeveledWrapper: true,
    _activeLevels: [...levels],
    hierarchyDepth: isTwoLayerSub ? 2 : 1,
    unitLabels: customUnitLabels,
    regionFilters: customRegionFilters,
    mapView: hasSub2 && sub2Data
      ? {
          ...(basePack.mapView || {}),
          pinDropScaleKm: sub2Data.pinDropScaleKm || (basePack.mapView && basePack.mapView.pinDropScaleKm) || 50,
          targetFocusZoom: pid === "jp_pref" ? 10 : 8,
          targetMaxZoom: pid === "jp_pref" ? 13 : 11
        }
      : basePack.mapView,
    features: {
      ...(basePack.features || {}),
      quickSuffixes: customQuickSuffixes,
      supportsMasterHierarchy: supportedDiffs.includes("master_hierarchy"),
      supportedDifficulties: supportedDiffs
    },
    async ensureLoaded() {
      const p1 = typeof basePack.ensureLoaded === "function" ? Promise.resolve(basePack.ensureLoaded()) : Promise.resolve();
      const p2 = hasSub2 ? ensurePackSub2Loaded(pid) : Promise.resolve();
      await Promise.all([p1, p2]);
      const freshBase = window.GEOMASTER_PACKS[pid] || basePack;
      return buildLeveledSinglePack(freshBase, st);
    },
    getGroups: () => groups,
    getItems: () => items,
    getGroupByName: (name) => groups.find((g) => g.name === name) || null,
    getGroupColor: (name) => groupColors[name] || (typeof basePack.getGroupColor === "function" ? basePack.getGroupColor(name) : "#38bdf8"),
    matchFeatureToItem(props, feat) {
      const p = props || (feat && feat.properties) || {};
      if (p.__syntheticItemId && itemById.has(p.__syntheticItemId)) {
        return itemById.get(p.__syntheticItemId);
      }
      if (hasSub2 && sub2Data && typeof sub2Data.matchFeatureToItem === "function") {
        const m2 = sub2Data.matchFeatureToItem(p, feat);
        if (m2 && m2.id && itemById.has(m2.id)) {
          return itemById.get(m2.id);
        }
      }
      const matched = typeof basePack.matchFeatureToItem === "function" ? basePack.matchFeatureToItem(p, feat) : null;
      if (matched && matched.id && itemById.has(matched.id)) {
        return itemById.get(matched.id);
      }
      return null;
    },
    async loadTopoData() {
      if (hasSub2) {
        const s2 = await ensurePackSub2Loaded(pid);
        let baseTopo = basePack.topoData || null;
        if (!baseTopo && typeof getCachedPackTopoData === "function") baseTopo = getCachedPackTopoData(pid);
        if (!baseTopo && typeof basePack.loadTopoData === "function") baseTopo = await basePack.loadTopoData();
        const sub1Norm = baseTopo && typeof _normalizePackTopoInput === "function" ? _normalizePackTopoInput(baseTopo, basePack) : null;
        if (s2 && s2.topoData && typeof _normalizePackTopoInput === "function") {
          const s2Norm = _normalizePackTopoInput(s2.topoData, { topoObjectKeys: { items: s2.topoObjectKey || "regions" } });
          if (s2Norm && s2Norm.townsGeo) {
            return {
              townsGeo: s2Norm.townsGeo,
              countiesGeo: sub1Norm && sub1Norm.townsGeo ? sub1Norm.townsGeo : null
            };
          }
        }
      }
      let rawTopo = basePack.topoData || null;
      if (!rawTopo && typeof getCachedPackTopoData === "function") {
        rawTopo = getCachedPackTopoData(pid);
      }
      if (!rawTopo && typeof basePack.loadTopoData === "function") {
        rawTopo = await basePack.loadTopoData();
      }
      if (!rawTopo) return null;
      const norm = typeof _normalizePackTopoInput === "function" ? _normalizePackTopoInput(rawTopo, basePack) : rawTopo;
      if (!norm || !norm.townsGeo || !Array.isArray(norm.townsGeo.features)) return norm;

      if (pid === "tw_modern" && !levels.includes("town")) {
        // Use clean dissolved county / province / nation polygons (no internal township borders!)
        const synthFeatures = [];
        const byCountyGeoFeat = _buildTaiwanCountyGeoMap(norm);
        const byCountyFeats = new Map();
        norm.townsGeo.features.forEach((f) => {
          const tObj = typeof basePack.matchFeatureToItem === "function" ? basePack.matchFeatureToItem(f.properties, f) : null;
          if (!tObj) return;
          if (!byCountyFeats.has(tObj.countyName)) byCountyFeats.set(tObj.countyName, []);
          byCountyFeats.get(tObj.countyName).push(f);
        });
        items.forEach((it) => {
          if (it._isCoarserOverlay) return;
          const mergedGeom = _resolveTaiwanTierGeometry(it, norm, byCountyGeoFeat, byCountyFeats);
          if (mergedGeom) {
            synthFeatures.push({
              type: "Feature",
              properties: { __syntheticItemId: it.id, name: it.townName },
              geometry: mergedGeom
            });
          }
        });
        return {
          townsGeo: { type: "FeatureCollection", features: synthFeatures },
          countiesGeo: levels.includes("county") ? (norm.countiesGeo || null) : null
        };
      }

      if (pid !== "tw_modern" && !levels.includes("sub1") && levels.includes("country")) {
        const cm = PACK_COUNTRY_TIER_META[pid];
        const mergedGeom = _mergeFeatureGeometriesToMultiPolygon(norm.townsGeo.features);
        if (cm && mergedGeom) {
          return {
            townsGeo: {
              type: "FeatureCollection",
              features: [{ type: "Feature", properties: { __syntheticItemId: cm.id, name: cm.townName }, geometry: mergedGeom }]
            },
            countiesGeo: null
          };
        }
      }

      return norm;
    }
  });

  _leveledSinglePackCache.set(cacheKey, wrapped);
  return wrapped;
}

function buildCompositeMapPack(rawPackIds) {
  const memberIds = parseMapPackIds(rawPackIds);
  if (memberIds.length <= 1) {
    const single = window.GEOMASTER_PACKS[memberIds[0]] || null;
    return single ? buildLeveledSinglePack(single) : null;
  }
  const members = memberIds.map((id) => window.GEOMASTER_PACKS[id]);
  if (members.some((m) => !m)) return null;

  const canonicalId = memberIds.join("+");
  const levelsSig = _buildLevelsCacheSignature(memberIds);
  const sub2Sig = memberIds.map((id) => (getPackSub2Data(id) ? "1" : "0")).join("");
  const cacheKey = `${canonicalId}|${levelsSig}|${members.map((m) => (m._isFullPack ? "1" : "0")).join("")}|s2:${sub2Sig}`;
  if (_compositePackCache.has(cacheKey)) {
    return _compositePackCache.get(cacheKey);
  }

  const hasWorld = memberIds.includes("world_countries");
  const hasTw = memberIds.includes("tw_modern");
  const hasRoc = memberIds.includes("roc_1949");
  const excludeRocTaiwan = hasTw && hasRoc;

  // Map World ISO codes covered by active sub-packs
  const coveredWorldCodes = new Map();
  if (hasWorld) {
    if (hasTw) coveredWorldCodes.set("TWN", "tw_modern");
    if (memberIds.includes("jp_pref")) coveredWorldCodes.set("JPN", "jp_pref");
    if (memberIds.includes("cn_prov")) coveredWorldCodes.set("CHN", "cn_prov");
    if (hasRoc) {
      coveredWorldCodes.set("CHN", "roc_1949");
      coveredWorldCodes.set("MNG", "roc_1949");
    }
  }

  // Detect group name collisions across constituent packs (e.g. '東北' in jp_pref & cn_prov/roc_1949)
  const groupNameCounts = new Map();
  members.forEach((m) => {
    const gs = typeof m.getGroups === "function" ? m.getGroups() : [];
    const seenInPack = new Set();
    gs.forEach((g) => {
      if (!g || !g.name || seenInPack.has(g.name)) return;
      seenInPack.add(g.name);
      groupNameCounts.set(g.name, (groupNameCounts.get(g.name) || 0) + 1);
    });
  });

  const mergedGroups = [];
  const mergedItems = [];
  const mergedGroupColors = {};
  const groupByName = new Map();
  const itemBySourceKey = new Map();
  const itemById = new Map();
  const memberItemIdsMap = new Map();

  const ensureGroup = (name, short, color, sourcePackId, extra = {}) => {
    if (groupByName.has(name)) return groupByName.get(name);
    const grp = { name, short: short || name, _sourcePackId: sourcePackId, _sourceGroupName: name, ...extra };
    mergedGroups.push(grp);
    groupByName.set(name, grp);
    mergedGroupColors[name] = color || "#38bdf8";
    return grp;
  };

  members.forEach((m) => {
    const rawGroups = typeof m.getGroups === "function" ? m.getGroups() : [];
    const rawItems = typeof m.getItems === "function" ? m.getItems() : [];
    const groupRenameMap = new Map();
    const prefix = MULTI_PACK_DISAMBIG_PREFIX[m.id] || m.shortLabel || m.id;
    const levels = getEffectivePackLevels(m.id, null, memberIds);

    rawGroups.forEach((g) => {
      if (!g || !g.name) return;
      const collides = (groupNameCounts.get(g.name) || 0) > 1;
      const nextName = collides ? `${prefix}${g.name}` : g.name;
      const nextShort = collides ? `${prefix}${g.short || g.name}` : (g.short || g.name);
      groupRenameMap.set(g.name, nextName);
      const col = typeof m.getGroupColor === "function" ? m.getGroupColor(g.name) : "#38bdf8";
      ensureGroup(nextName, nextShort, col, m.id, { ...g, name: nextName, short: nextShort, _sourceGroupName: g.name });
    });

    const packItemIds = [];
    const srcScaleKm = m.mapView && Number.isFinite(m.mapView.pinDropScaleKm) ? m.mapView.pinDropScaleKm : 25;
    const isSubLayer = Number.isFinite(m.hierarchyDepth) && m.hierarchyDepth > 1;

    if (m.id === "tw_modern") {
      // Build modern Taiwan items honoring packLevels (country / modern Taiwan province excl. 六都 + 六都 / 22 counties / 368 towns)
      const twLeveledItems = _buildTaiwanTierItems(levels, { hasRoc, hasWorld });
      if (levels.includes("province")) {
        ensureGroup("臺灣省（現代）", "臺灣省", "#34d399", "tw_modern", { lat: 23.75, lng: 120.95 });
        if (!hasRoc) ensureGroup("福建省", "福建省", "#f59e0b", "tw_modern", { lat: 24.44, lng: 118.37 });
      }
      if (levels.includes("country") && !hasWorld) {
        ensureGroup("國家層級", "國家", "#38bdf8", "tw_modern", { lat: 23.75, lng: 120.95 });
      }
      twLeveledItems.forEach((twIt) => {
        const mappedCounty = groupRenameMap.get(twIt.countyName) || twIt.countyName;
        const cloned = { ...twIt, countyName: mappedCounty, layers: [], bounds: null, mainBounds: null, mainPoint: null, geojsonGeometry: null };
        mergedItems.push(cloned);
        itemById.set(cloned.id, cloned);
        itemBySourceKey.set(`tw_modern::${cloned._sourceItemId || cloned.id}`, cloned);
        packItemIds.push(cloned.id);
      });
      memberItemIdsMap.set(m.id, packItemIds);
      return;
    }

    if (m.id === "world_countries") {
      rawItems.forEach((it) => {
        if (!it || !it.id) return;
        const coveringPackId = coveredWorldCodes.get(it.id) || null;
        // If ROC 1945 is active, CHN also accepts 中華民國/ROC so players can unlock ROC's country tier
        const extraAliases =
          it.id === "CHN" && hasRoc
            ? Array.from(new Set([...(it.aliases || []), "中華民國", "ROC", "Republic of China"]))
            : (Array.isArray(it.aliases) ? [...it.aliases] : []);
        const mappedCounty = groupRenameMap.get(it.countyName) || it.countyName;
        const clonedItem = {
          ...it,
          countyName: mappedCounty,
          aliases: extraAliases,
          layers: [],
          bounds: null,
          mainBounds: null,
          mainPoint: null,
          geojsonGeometry: null,
          _tierKind: "country",
          _coveredByPackId: coveringPackId,
          _isCoarserOverlay: Boolean(coveringPackId),
          _sourcePackId: "world_countries",
          _sourceItemId: it.id,
          _sourceCountyName: it.countyName,
          _pinDropScaleKm: srcScaleKm,
          _isSubLayerItem: false
        };
        mergedItems.push(clonedItem);
        itemById.set(clonedItem.id, clonedItem);
        itemBySourceKey.set(`world_countries::${it.id}`, clonedItem);
        packItemIds.push(clonedItem.id);
      });
      memberItemIdsMap.set(m.id, packItemIds);
      return;
    }

    // jp_pref / cn_prov / roc_1949
    const hasCountry = levels.includes("country");
    const hasSub1 = levels.includes("sub1");
    const hasSub2 = levels.includes("sub2");
    const sub2Data = hasSub2 ? getPackSub2Data(m.id) : null;
    const cm = PACK_COUNTRY_TIER_META[m.id];
    let parentCountryId = null;
    let parentCountryName = "";
    if (hasWorld && cm && cm.worldCode) {
      parentCountryId = cm.worldCode;
      parentCountryName = m.id === "roc_1949" ? "中華民國／中國" : cm.townName;
    } else if (hasCountry && cm) {
      ensureGroup("國家層級", "國家", "#38bdf8", m.id, { lat: cm.lat, lng: cm.lng });
      const cItem = {
        id: cm.id,
        code: cm.worldCode || m.id.toUpperCase(),
        countyName: "國家層級",
        townName: cm.townName,
        baseName: cm.baseName,
        suffix: "",
        fullCountyTown: cm.townName,
        lat: cm.lat,
        lng: cm.lng,
        aliases: [...cm.aliases],
        exactAliases: [...cm.exactAliases],
        layers: [],
        bounds: null,
        mainBounds: null,
        mainPoint: null,
        geojsonGeometry: null,
        _isSyntheticTier: true,
        _tierKind: "country",
        _isCoarserOverlay: hasSub1 || hasSub2,
        _sourcePackId: m.id,
        _sourceCountyName: "國家層級",
        _pinDropScaleKm: srcScaleKm
      };
      mergedItems.push(cItem);
      itemById.set(cItem.id, cItem);
      itemBySourceKey.set(`${m.id}::${cItem.id}`, cItem);
      packItemIds.push(cItem.id);
      parentCountryId = cItem.id;
      parentCountryName = cItem.townName;
    }

    if (hasSub2 && sub2Data && Array.isArray(sub2Data.items)) {
      rawItems.forEach((bIt) => {
        if (!bIt || !bIt.townName) return;
        const pColor = typeof m.getGroupColor === "function" ? m.getGroupColor(bIt.countyName) : "#38bdf8";
        ensureGroup(bIt.townName, bIt.baseName || bIt.townName, pColor, m.id, { lat: bIt.lat, lng: bIt.lng });
      });
    }

    if (hasSub1) {
      rawItems.forEach((it) => {
        if (!it || !it.id) return;
        if (excludeRocTaiwan && m.id === "roc_1949" && it.id === "roc_taiwan") {
          return;
        }
        const mappedCounty = hasSub2 ? it.townName : (groupRenameMap.get(it.countyName) || it.countyName);
        const clonedItem = {
          ...it,
          countyName: mappedCounty,
          layers: [],
          bounds: null,
          mainBounds: null,
          mainPoint: null,
          geojsonGeometry: null,
          _isSyntheticTier: hasSub2,
          _isCoarserOverlay: hasSub2,
          _tierKind: "sub1",
          _parentTierId: parentCountryId,
          _parentTierName: parentCountryName,
          _sourcePackId: m.id,
          _sourceItemId: it.id,
          _sourceCountyName: hasSub2 ? it.townName : it.countyName,
          _pinDropScaleKm: srcScaleKm,
          _isSubLayerItem: isSubLayer
        };
        mergedItems.push(clonedItem);
        itemById.set(clonedItem.id, clonedItem);
        itemBySourceKey.set(`${m.id}::${it.id}`, clonedItem);
        packItemIds.push(clonedItem.id);
      });
    }

    if (hasSub2 && sub2Data && Array.isArray(sub2Data.items)) {
      sub2Data.items.forEach((s2) => {
        const clonedSub2 = {
          ...s2,
          layers: [],
          bounds: null,
          mainBounds: null,
          mainPoint: null,
          geojsonGeometry: null,
          _tierKind: "sub2",
          _parentTierId: hasSub1 ? s2.parentSub1Id : parentCountryId,
          _parentTierName: hasSub1 ? s2.countyName : parentCountryName,
          _sourcePackId: m.id,
          _sourceItemId: s2.id,
          _sourceCountyName: s2.countyName,
          _pinDropScaleKm: sub2Data.pinDropScaleKm || 40,
          _isSubLayerItem: true
        };
        mergedItems.push(clonedSub2);
        itemById.set(clonedSub2.id, clonedSub2);
        itemBySourceKey.set(`${m.id}::${s2.id}`, clonedSub2);
        packItemIds.push(clonedSub2.id);
      });
    }
    memberItemIdsMap.set(m.id, packItemIds);
  });

  // Deduplicated quick suffixes across members
  const quickSuffixes = [];
  members.forEach((m) => {
    const sufs = m.features && Array.isArray(m.features.quickSuffixes) ? m.features.quickSuffixes : [];
    sufs.forEach((s) => {
      if (s && !quickSuffixes.includes(s)) quickSuffixes.push(s);
    });
    const mLevels = getEffectivePackLevels(m.id, null, memberIds);
    if (mLevels.includes("sub2")) {
      const s2 = getPackSub2Data(m.id);
      if (s2 && Array.isArray(s2.quickSuffixes)) {
        s2.quickSuffixes.forEach((s) => {
          if (s && !quickSuffixes.includes(s)) quickSuffixes.push(s);
        });
      }
    }
  });

  // Region filters: All + one quick card per active pack
  const packShortNames = {
    tw_modern: { label: "全台灣", shortLabel: "台灣", emoji: "🇹🇼" },
    jp_pref: { label: "全日本", shortLabel: "日本", emoji: "🇯🇵" },
    cn_prov: { label: "全中國", shortLabel: "中國", emoji: "🇨🇳" },
    roc_1949: { label: "中華民國1945", shortLabel: "民國1945", emoji: "🇹🇼" },
    world_countries: { label: "世界各國", shortLabel: "世界", emoji: "🌍" }
  };
  const regionFilters = [
    {
      id: "all",
      label: "全部組合",
      shortLabel: `全部 ${mergedItems.length} 區`,
      emoji: "🌏",
      itemIds: mergedItems.map((it) => it.id)
    }
  ];
  members.forEach((m) => {
    const meta = packShortNames[m.id] || { label: m.displayName, shortLabel: m.shortLabel, emoji: "🗺️" };
    regionFilters.push({
      id: `pack_${m.id}`,
      label: meta.label,
      shortLabel: meta.shortLabel,
      emoji: meta.emoji,
      itemIds: memberItemIdsMap.get(m.id) || []
    });
  });

  // Union mapView bounds & zoom ranges
  const fullViewBounds = hasWorld
    ? [[-55, -165], [72, 175]]
    : (_unionLatLngBoundsPair(members.map((m) => m.mapView && m.mapView.fullViewBounds)) || [[18.0, 73.5], [53.6, 145.9]]);
  const maxBounds = hasWorld
    ? [[-85, -3600], [85, 3600]]
    : (_unionLatLngBoundsPair(members.map((m) => m.mapView && m.mapView.maxBounds)) || [[2.0, 65.0], [60.0, 152.0]]);
  const center = hasWorld
    ? [24, 105]
    : [
        (fullViewBounds[0][0] + fullViewBounds[1][0]) / 2,
        (fullViewBounds[0][1] + fullViewBounds[1][1]) / 2
      ];
  const minZoom = hasWorld
    ? 2
    : Math.min(...members.map((m) => (m.mapView && Number.isFinite(m.mapView.minZoom) ? m.mapView.minZoom : 4)));
  const maxZoom = Math.max(...members.map((m) => (m.mapView && Number.isFinite(m.mapView.maxZoom) ? m.mapView.maxZoom : 18)));
  const hasChinaScale = memberIds.includes("cn_prov") || memberIds.includes("roc_1949");
  const defaultZoom = hasWorld ? 2 : (hasChinaScale ? 4 : 5);
  const quickJumps = members.map((m) => ({
    id: `jump_${m.id}`,
    label: m.shortLabel || m.displayName || m.id,
    center: (m.mapView && m.mapView.center) || center,
    zoom: (m.mapView && m.mapView.defaultZoom) || 5
  }));

  const rocMember = hasRoc ? window.GEOMASTER_PACKS["roc_1949"] : null;
  const memberDisplayNames = {
    tw_modern: "台灣",
    jp_pref: "日本",
    cn_prov: "中國",
    roc_1949: "中華民國1945",
    world_countries: "世界"
  };
  const comboTitle = memberIds.map((id) => memberDisplayNames[id] || id).join(" ＋ ");
  const shortLabel = _getCompositeShortLabel(memberIds, members);
  const attributions = [...new Set(members.map((m) => m.attribution).filter(Boolean))];
  const dataNotes = members.map((m) => m.dataNote).filter(Boolean);
  if (excludeRocTaiwan) {
    dataNotes.push("中華民國1945 與現代台灣並開時，臺灣省自動改以現代臺灣省（去除六都）呈現，六都亦可列入題目。");
  }
  if (hasWorld) {
    dataNotes.push("世界＋地區並開時，一般模式可直接猜國家與子行政區，階層模式須先猜出國家再解鎖該國子行政區。");
  }

  // Deterministic input normalizer chain
  const normChainOrder = ["jp_pref", "world_countries", "cn_prov", "roc_1949", "tw_modern"].filter((id) => memberIds.includes(id));

  const hasMultiHierarchy = Boolean(
    hasWorld ||
      hasTw ||
      memberIds.some((id) => {
        const lvs = getPackActiveLevels(id);
        return lvs.length > 1 || lvs.includes("sub2");
      })
  );
  const hasSuffixMember = members.some((m) => Boolean(m.features && m.features.supportsSuffixDifficulty));
  const compositeDiffs = ["casual"];
  if (hasSuffixMember) compositeDiffs.push("hard_suffix");
  if (hasMultiHierarchy) {
    compositeDiffs.push("hard_full");
    compositeDiffs.push("master_hierarchy");
  }

  const compositePack = normalizeMapPackDefinition({
    id: canonicalId,
    _isCompositePack: true,
    _isFullPack: members.every((m) => Boolean(m._isFullPack)),
    memberPackIds: [...memberIds],
    displayName: `${comboTitle}（${mergedItems.length} 區）`,
    shortLabel,
    badgeText: `${mergedItems.length}區`,
    attribution: attributions.join(" · "),
    dataNote: dataNotes.join(" "),
    version: "1.0",
    hierarchyDepth: 1,
    unitLabels: {
      group: "分區",
      item: "行政區",
      itemShort: "區",
      fullScopeLabel: `${shortLabel} 共 ${mergedItems.length} 區`
    },
    mapView: {
      center,
      defaultZoom,
      minZoom,
      maxZoom,
      maxBounds,
      fullViewBounds,
      pinDropScaleKm: hasWorld ? 800 : (hasChinaScale ? 200 : 80),
      targetFocusZoom: 8,
      groupFocusZoom: 6,
      targetMaxZoom: 12,
      satelliteFallbackDelta: { group: 0.5, item: 0.25 },
      mainPolygonDistThresholdDeg: hasWorld ? 3.0 : (hasChinaScale ? 1.5 : 0.6),
      groupMainDistThresholdDeg: hasWorld ? 3.0 : (hasChinaScale ? 1.5 : 0.6),
      worldCopyJump: hasWorld,
      quickJumps
    },
    features: {
      supportsTransportQuiz: members.some((m) => Boolean(m.features && m.features.supportsTransportQuiz)),
      supportsPoiQuiz: hasTw,
      supportsCapitalQuiz: members.some((m) => Boolean(m.features && m.features.supportsCapitalQuiz)),
      supportsLandmarkQuiz: members.some((m) => Boolean(m.features && m.features.supportsLandmarkQuiz)),
      capitalLabel: (() => {
        const lbls = [...new Set(members.map((m) => m.features && m.features.capitalLabel).filter(Boolean))];
        return lbls.length > 1 ? lbls.join("／") : (lbls[0] || "");
      })(),
      supportsMasterHierarchy: hasMultiHierarchy,
      supportsSuffixDifficulty: hasSuffixMember,
      supportsHistoricalBasemap: hasRoc,
      quickSuffixes,
      supportedDifficulties: compositeDiffs
    },
    historicalBasemap: rocMember && rocMember.historicalBasemap ? rocMember.historicalBasemap : null,
    disputedBordersGeo: rocMember && rocMember.disputedBordersGeo ? rocMember.disputedBordersGeo : null,
    regionFilters,
    normalizeInput(rawStr) {
      if (!rawStr) return "";
      let s = String(rawStr);
      for (let i = 0; i < normChainOrder.length; i++) {
        const mp = window.GEOMASTER_PACKS[normChainOrder[i]];
        if (mp && typeof mp.normalizeInput === "function") {
          s = mp.normalizeInput(s);
        }
      }
      return s;
    },
    getItemDisplayName(item, st) {
      if (!item) return "";
      const srcPack = item._sourcePackId ? window.GEOMASTER_PACKS[item._sourcePackId] : null;
      if (srcPack && typeof srcPack.getItemDisplayName === "function") {
        const custom = srcPack.getItemDisplayName(item, st);
        if (custom) return custom;
      }
      return item.townName || "";
    },
    getItemAcceptedNames(item, st) {
      if (!item) return null;
      const srcPack = item._sourcePackId ? window.GEOMASTER_PACKS[item._sourcePackId] : null;
      if (srcPack && typeof srcPack.getItemAcceptedNames === "function") {
        const res = srcPack.getItemAcceptedNames(item, st);
        if (Array.isArray(res)) {
          if (item.id === "CHN" && hasRoc) {
            return Array.from(new Set([...res, "中華民國", "ROC", "Republic of China"]));
          }
          return res;
        }
      }
      return null;
    },
    isItemEnabledByOptions(item, st) {
      if (!item) return false;
      if (item._isSyntheticTier) return true;
      const srcPack = item._sourcePackId ? window.GEOMASTER_PACKS[item._sourcePackId] : null;
      if (srcPack && typeof srcPack.isItemEnabledByOptions === "function") {
        return Boolean(srcPack.isItemEnabledByOptions(item, st));
      }
      return true;
    },
    getItemAliases(item, st) {
      if (!item) return [];
      const srcPack = item._sourcePackId ? window.GEOMASTER_PACKS[item._sourcePackId] : null;
      if (srcPack && typeof srcPack.getItemAliases === "function") {
        const res = srcPack.getItemAliases(item, st);
        if (Array.isArray(res)) return res;
      }
      return Array.isArray(item.aliases) ? item.aliases : [];
    },
    async ensureLoaded() {
      await Promise.all(
        memberIds.map((id) => {
          const mp = window.GEOMASTER_PACKS[id];
          const p1 = mp && typeof mp.ensureLoaded === "function" ? Promise.resolve(mp.ensureLoaded()) : Promise.resolve();
          const mLevels = getEffectivePackLevels(id, null, memberIds);
          const p2 = mLevels.includes("sub2") ? ensurePackSub2Loaded(id) : Promise.resolve();
          return Promise.all([p1, p2]);
        })
      );
      return buildCompositeMapPack(memberIds);
    },
    getGroups() {
      return mergedGroups;
    },
    getItems() {
      return mergedItems;
    },
    getGroupByName(name) {
      return groupByName.get(name) || null;
    },
    getGroupColor(groupName) {
      return mergedGroupColors[groupName] || "#38bdf8";
    },
    matchFeatureToItem(props, feat) {
      const p = props || (feat && feat.properties) || {};
      if (p.__syntheticItemId && itemById.has(p.__syntheticItemId)) {
        return itemById.get(p.__syntheticItemId);
      }
      const srcId = p.__sourcePackId;
      if (srcId) {
        if (p.__sourcePackTier === "sub2") {
          const s2 = getPackSub2Data(srcId);
          if (s2 && typeof s2.matchFeatureToItem === "function") {
            const m2 = s2.matchFeatureToItem(p, feat);
            if (m2 && m2.id) {
              return itemBySourceKey.get(`${srcId}::${m2.id}`) || itemById.get(m2.id) || null;
            }
          }
        }
        const srcPack = window.GEOMASTER_PACKS[srcId];
        if (srcPack && typeof srcPack.matchFeatureToItem === "function") {
          const matched = srcPack.matchFeatureToItem(p, feat);
          if (matched && matched.id) {
            return itemBySourceKey.get(`${srcId}::${matched.id}`) || itemById.get(matched.id) || null;
          }
        }
      }
      return null;
    },
    async loadTopoData() {
      // Draw world first (bottom), then CN/ROC, then JP, then TW last (on top)
      const drawOrder = [...memberIds].sort((a, b) => {
        const rank = (id) => (id === "tw_modern" ? 3 : id === "jp_pref" ? 2 : id === "world_countries" ? 0 : 1);
        return rank(a) - rank(b);
      });

      const mergedTownFeatures = [];
      const mergedCountyFeatures = [];

      for (let i = 0; i < drawOrder.length; i++) {
        const id = drawOrder[i];
        const mp = window.GEOMASTER_PACKS[id];
        if (!mp) continue;
        const levels = getEffectivePackLevels(id, null, memberIds);
        let rawTopo = mp.topoData || null;
        if (!rawTopo && typeof getCachedPackTopoData === "function") {
          rawTopo = getCachedPackTopoData(id);
        }
        if (!rawTopo && typeof mp.loadTopoData === "function") {
          try {
            rawTopo = await mp.loadTopoData();
          } catch (_) {
            rawTopo = null;
          }
        }
        if (!rawTopo) continue;
        const norm =
          typeof _normalizePackTopoInput === "function"
            ? _normalizePackTopoInput(rawTopo, mp)
            : (rawTopo.townsGeo ? rawTopo : null);
        if (norm && norm.townsGeo && Array.isArray(norm.townsGeo.features)) {
          if (id === "tw_modern" && !levels.includes("town")) {
            // Use clean dissolved county / modern province (+六都) / nation polygons
            const byCountyGeoFeat = _buildTaiwanCountyGeoMap(norm);
            const byCountyFeats = new Map();
            norm.townsGeo.features.forEach((f) => {
              const tObj = typeof mp.matchFeatureToItem === "function" ? mp.matchFeatureToItem(f.properties, f) : null;
              if (!tObj) return;
              if (!byCountyFeats.has(tObj.countyName)) byCountyFeats.set(tObj.countyName, []);
              byCountyFeats.get(tObj.countyName).push(f);
            });
            mergedItems.forEach((it) => {
              if (it._sourcePackId !== "tw_modern" || it._isCoarserOverlay) return;
              const mergedGeom = _resolveTaiwanTierGeometry(it, norm, byCountyGeoFeat, byCountyFeats);
              if (mergedGeom) {
                mergedTownFeatures.push({
                  type: "Feature",
                  properties: { __sourcePackId: "tw_modern", __syntheticItemId: it.id, name: it.townName },
                  geometry: mergedGeom
                });
              }
            });
          } else if (id !== "tw_modern" && id !== "world_countries" && levels.includes("sub2")) {
            const s2 = await ensurePackSub2Loaded(id);
            const s2Norm =
              s2 && s2.topoData && typeof _normalizePackTopoInput === "function"
                ? _normalizePackTopoInput(s2.topoData, { topoObjectKeys: { items: s2.topoObjectKey || "regions" } })
                : null;
            if (s2Norm && s2Norm.townsGeo && Array.isArray(s2Norm.townsGeo.features)) {
              s2Norm.townsGeo.features.forEach((f) => {
                if (!f) return;
                mergedTownFeatures.push({
                  ...f,
                  properties: { ...(f.properties || {}), __sourcePackId: id, __sourcePackTier: "sub2" }
                });
              });
            }
            norm.townsGeo.features.forEach((cf) => {
              if (!cf) return;
              mergedCountyFeatures.push({
                ...cf,
                properties: { ...(cf.properties || {}), __sourcePackId: id }
              });
            });
          } else if (id !== "tw_modern" && id !== "world_countries" && !levels.includes("sub1") && levels.includes("country") && !hasWorld) {
            const cm = PACK_COUNTRY_TIER_META[id];
            const mergedGeom = _mergeFeatureGeometriesToMultiPolygon(norm.townsGeo.features);
            if (cm && mergedGeom) {
              mergedTownFeatures.push({
                type: "Feature",
                properties: { __sourcePackId: id, __syntheticItemId: cm.id, name: cm.townName },
                geometry: mergedGeom
              });
            }
          } else {
            norm.townsGeo.features.forEach((f) => {
              if (!f) return;
              const fp = f.properties || {};
              const fid = fp.id || f.id;
              if (excludeRocTaiwan && id === "roc_1949" && String(fid) === "roc_taiwan") {
                return;
              }
              mergedTownFeatures.push({
                ...f,
                properties: { ...fp, __sourcePackId: id }
              });
            });
          }
        }
        if (
          norm &&
          norm.countiesGeo &&
          Array.isArray(norm.countiesGeo.features) &&
          (id !== "tw_modern" || levels.includes("town") || levels.includes("county"))
        ) {
          norm.countiesGeo.features.forEach((cf) => {
            if (!cf) return;
            mergedCountyFeatures.push({
              ...cf,
              properties: { ...(cf.properties || {}), __sourcePackId: id }
            });
          });
        }
      }

      return {
        townsGeo: { type: "FeatureCollection", features: mergedTownFeatures },
        countiesGeo: mergedCountyFeatures.length > 0 ? { type: "FeatureCollection", features: mergedCountyFeatures } : null
      };
    }
  });

  _compositePackCache.set(cacheKey, compositePack);
  return compositePack;
}

const DEFAULT_PACK_COLORS = [
  "#38bdf8", "#60a5fa", "#818cf8", "#fb923c", "#f472b6", "#34d399",
  "#2dd4bf", "#a78bfa", "#c084fc", "#e879f9", "#facc15", "#4ade80",
  "#a3e635", "#fb7185", "#f87171", "#22d3ee", "#6ee7b7", "#fbbf24",
  "#93c5fd", "#fca5a5", "#fdba74"
];

const _loadedPackScripts = new Map();
let _mapPackSwitchSeq = 0;
let _pendingMapPackId = null;

function getLoadingMapPackId() {
  return _pendingMapPackId;
}

function _yieldToBrowserPaint(options) {
  if (options && options.skipPaintYield) return Promise.resolve();
  if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    requestAnimationFrame(() => requestAnimationFrame(done));
    // Fallback ensures background tabs (or headless test mocks with no-op rAF) never stall
    setTimeout(done, 48);
  });
}

function loadMapPackScript(src) {
  if (!src) return Promise.resolve();
  if (_loadedPackScripts.has(src)) return _loadedPackScripts.get(src);
  if (typeof document === "undefined" || !document.createElement) {
    return Promise.resolve();
  }
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = () => resolve();
    script.onerror = (err) => {
      _loadedPackScripts.delete(src);
      reject(new Error(`Failed to load map pack script: ${src}${err ? "" : ""}`));
    };
    const parent = document.head || document.body || document.documentElement;
    if (parent && typeof parent.appendChild === "function") {
      parent.appendChild(script);
    } else {
      resolve();
    }
  });
  _loadedPackScripts.set(src, promise);
  return promise;
}

function defaultNormalizePackInput(rawStr) {
  if (!rawStr) return "";
  return String(rawStr)
    .trim()
    .toLowerCase()
    .replace(/[\s\-_.'’·・,，()（）[\]【】]+/g, "");
}

function normalizeMapPackDefinition(raw) {
  if (!raw || !raw.id) {
    throw new Error("MapPack must define a non-empty string 'id'");
  }
  const hierarchyDepth = Number.isFinite(raw.hierarchyDepth) ? raw.hierarchyDepth : 2;
  const rawFeatures = raw.features || {};
  const defaultDiffs =
    hierarchyDepth <= 1
      ? (rawFeatures.supportsSuffixDifficulty ? ["casual", "hard_suffix"] : ["casual"])
      : ["casual", "county_only", "hard_suffix", "hard_full"];

  const features = {
    supportsTransportQuiz: Boolean(rawFeatures.supportsTransportQuiz),
    supportsPoiQuiz: Boolean(rawFeatures.supportsPoiQuiz),
    supportsCapitalQuiz: Boolean(rawFeatures.supportsCapitalQuiz),
    supportsLandmarkQuiz: Boolean(rawFeatures.supportsLandmarkQuiz),
    capitalLabel: typeof rawFeatures.capitalLabel === "string" ? rawFeatures.capitalLabel : "",
    supportsMasterHierarchy: Boolean(rawFeatures.supportsMasterHierarchy),
    supportsSuffixDifficulty: Boolean(rawFeatures.supportsSuffixDifficulty),
    supportsHistoricalBasemap: Boolean(rawFeatures.supportsHistoricalBasemap),
    quickSuffixes: Array.isArray(rawFeatures.quickSuffixes) ? [...rawFeatures.quickSuffixes] : [],
    supportedDifficulties:
      Array.isArray(rawFeatures.supportedDifficulties) && rawFeatures.supportedDifficulties.length > 0
        ? [...rawFeatures.supportedDifficulties]
        : defaultDiffs
  };

  const rawView = raw.mapView || {};
  const mapView = {
    center: Array.isArray(rawView.center) ? rawView.center : [23.75, 120.95],
    defaultZoom: Number.isFinite(rawView.defaultZoom) ? rawView.defaultZoom : 8,
    minZoom: Number.isFinite(rawView.minZoom) ? rawView.minZoom : 2,
    maxZoom: Number.isFinite(rawView.maxZoom) ? rawView.maxZoom : 18,
    maxBounds: rawView.maxBounds === undefined ? null : rawView.maxBounds,
    fullViewBounds: rawView.fullViewBounds || null,
    pinDropScaleKm: Number.isFinite(rawView.pinDropScaleKm) ? rawView.pinDropScaleKm : 25,
    targetFocusZoom: Number.isFinite(rawView.targetFocusZoom) ? rawView.targetFocusZoom : Math.max(4, (rawView.defaultZoom || 8) + 2),
    groupFocusZoom: Number.isFinite(rawView.groupFocusZoom) ? rawView.groupFocusZoom : Math.max(3, (rawView.defaultZoom || 8) + 1),
    targetMaxZoom: Number.isFinite(rawView.targetMaxZoom) ? rawView.targetMaxZoom : Math.min(14, (rawView.defaultZoom || 8) + 4),
    satelliteFallbackDelta: rawView.satelliteFallbackDelta || { group: 0.5, item: 0.25 },
    mainPolygonDistThresholdDeg: Number.isFinite(rawView.mainPolygonDistThresholdDeg) ? rawView.mainPolygonDistThresholdDeg : 0.35,
    groupMainDistThresholdDeg: Number.isFinite(rawView.groupMainDistThresholdDeg) ? rawView.groupMainDistThresholdDeg : 0.45,
    pureIslandGroups: Array.isArray(rawView.pureIslandGroups) ? rawView.pureIslandGroups : [],
    offshoreExclusionSet: rawView.offshoreExclusionSet || null,
    worldCopyJump: Boolean(rawView.worldCopyJump),
    quickJumps: Array.isArray(rawView.quickJumps) ? rawView.quickJumps : []
  };

  const rawLabels = raw.unitLabels || {};
  const unitLabels = {
    group: rawLabels.group || (hierarchyDepth <= 1 ? "分區" : "縣市"),
    item: rawLabels.item || (hierarchyDepth <= 1 ? "地區" : "行政區"),
    itemShort: rawLabels.itemShort || "區",
    fullScopeLabel: rawLabels.fullScopeLabel || ""
  };

  const getGroups = typeof raw.getGroups === "function" ? raw.getGroups : () => (Array.isArray(raw.groups) ? raw.groups : []);
  const getItems = typeof raw.getItems === "function" ? raw.getItems : () => (Array.isArray(raw.items) ? raw.items : []);
  const normalizeInput = typeof raw.normalizeInput === "function" ? raw.normalizeInput : defaultNormalizePackInput;

  const getGroupByName =
    typeof raw.getGroupByName === "function"
      ? raw.getGroupByName
      : (name) => {
          const groups = getGroups();
          return groups.find((g) => g.name === name) || null;
        };

  const getGroupColor =
    typeof raw.getGroupColor === "function"
      ? raw.getGroupColor
      : (groupName) => {
          if (raw.groupColors && raw.groupColors[groupName]) return raw.groupColors[groupName];
          const groups = getGroups();
          const idx = groups.findIndex((g) => g.name === groupName);
          return DEFAULT_PACK_COLORS[(idx >= 0 ? idx : 0) % DEFAULT_PACK_COLORS.length];
        };

  const ensureLoaded =
    typeof raw.ensureLoaded === "function"
      ? raw.ensureLoaded
      : async () => {
          const existing = window.GEOMASTER_PACKS[raw.id];
          if (existing && existing._isFullPack) {
            return existing;
          }
          if (raw.scriptUrl && !raw._scriptLoaded) {
            await loadMapPackScript(raw.scriptUrl);
            raw._scriptLoaded = true;
          }
          return window.GEOMASTER_PACKS[raw.id] || pack;
        };

  const matchFeatureToItem =
    typeof raw.matchFeatureToItem === "function"
      ? raw.matchFeatureToItem
      : (props, feat) => {
          const items = getItems();
          const p = props || (feat && feat.properties) || {};
          const featId = feat && feat.id != null ? String(feat.id) : "";
          const propId = p.id != null ? String(p.id) : (p.code != null ? String(p.code) : "");
          if (propId) {
            const byPropId = items.find((it) => String(it.id) === propId || String(it.code || "") === propId);
            if (byPropId) return byPropId;
          }
          if (featId) {
            const byFeatId = items.find((it) => String(it.id) === featId || String(it.isoNumeric || "") === featId || String(it.code || "") === featId);
            if (byFeatId) return byFeatId;
          }
          const rawName = p.name || p.townName || p.NAME || "";
          if (rawName) {
            const norm = normalizeInput(rawName);
            const byName = items.find(
              (it) =>
                normalizeInput(it.townName) === norm ||
                normalizeInput(it.baseName) === norm ||
                (Array.isArray(it.aliases) && it.aliases.some((al) => normalizeInput(al) === norm))
            );
            if (byName) return byName;
          }
          return null;
        };

  const pack = {
    ...raw,
    id: String(raw.id),
    displayName: raw.displayName || String(raw.id),
    shortLabel: raw.shortLabel || raw.displayName || String(raw.id),
    version: raw.version || "1.0",
    hierarchyDepth,
    unitLabels,
    mapView,
    features,
    regionFilters: Array.isArray(raw.regionFilters) ? raw.regionFilters : [],
    normalizeInput,
    ensureLoaded,
    getGroups,
    getItems,
    getGroupByName,
    getGroupColor,
    matchFeatureToItem
  };

  return pack;
}

function registerMapPack(rawPack) {
  const prev = rawPack && rawPack.id ? window.GEOMASTER_PACKS[rawPack.id] : null;
  const mergedRaw =
    prev && prev._isLazyStub && rawPack && !rawPack._isLazyStub
      ? {
          badgeText: prev.badgeText,
          dataNote: prev.dataNote,
          ...rawPack
        }
      : rawPack;
  const pack = normalizeMapPackDefinition(mergedRaw);
  window.GEOMASTER_PACKS[pack.id] = pack;
  _compositePackCache.clear();
  _leveledSinglePackCache.clear();
  if (typeof renderMapPackSwitcherUI === "function") {
    try {
      renderMapPackSwitcherUI();
    } catch (_) {}
  }
  return pack;
}

function unregisterMapPack(packId) {
  if (!packId || packId === DEFAULT_MAP_PACK_ID) return false;
  if (!window.GEOMASTER_PACKS[packId]) return false;
  delete window.GEOMASTER_PACKS[packId];
  _compositePackCache.clear();
  _leveledSinglePackCache.clear();
  if (typeof renderMapPackSwitcherUI === "function") {
    try {
      renderMapPackSwitcherUI();
    } catch (_) {}
  }
  return true;
}

function getRegisteredMapPacks() {
  return Object.values(window.GEOMASTER_PACKS);
}

function getMapPackById(packId) {
  if (!packId) return null;
  if (Array.isArray(packId)) {
    const ids = parseMapPackIds(packId);
    return ids.length > 1 ? buildCompositeMapPack(ids) : (window.GEOMASTER_PACKS[ids[0]] ? buildLeveledSinglePack(window.GEOMASTER_PACKS[ids[0]]) : null);
  }
  if (window.GEOMASTER_PACKS[packId]) {
    return buildLeveledSinglePack(window.GEOMASTER_PACKS[packId]);
  }
  if (isCompositeMapPackId(packId)) {
    const ids = parseMapPackIds(packId);
    if (ids.length > 1) return buildCompositeMapPack(ids);
    if (ids.length === 1 && window.GEOMASTER_PACKS[ids[0]]) return buildLeveledSinglePack(window.GEOMASTER_PACKS[ids[0]]);
  }
  return null;
}

function _getSafeActiveMapPackId() {
  try {
    if (typeof state !== "undefined" && state && state.activeMapPackId) {
      return state.activeMapPackId;
    }
  } catch (_) {}
  return DEFAULT_MAP_PACK_ID;
}

function getActiveMapPack() {
  const activeId = _getSafeActiveMapPackId();
  return getMapPackById(activeId) || window.GEOMASTER_PACKS[DEFAULT_MAP_PACK_ID] || getRegisteredMapPacks()[0] || null;
}

function getActiveGroups() {
  const pack = getActiveMapPack();
  if (pack && typeof pack.getGroups === "function") return pack.getGroups();
  return typeof TAIWAN_ADMIN_DATA !== "undefined" ? TAIWAN_ADMIN_DATA : [];
}

function getActiveItems() {
  const pack = getActiveMapPack();
  if (pack && typeof pack.getItems === "function") return pack.getItems();
  return typeof ALL_TOWNS !== "undefined" ? ALL_TOWNS : [];
}

function getPackItemDisplayName(item, st = typeof state !== "undefined" ? state : null, pack = null) {
  if (!item) return "";
  if (typeof getLocalizedItemName === "function") {
    const localized = getLocalizedItemName(item, null, st);
    if (localized) return localized;
  }
  const p = pack || getActiveMapPack();
  if (p && typeof p.getItemDisplayName === "function") {
    const custom = p.getItemDisplayName(item, st);
    if (custom) return custom;
  }
  return item.townName || "";
}

function getPackItemAcceptedNames(item, st = typeof state !== "undefined" ? state : null, pack = null) {
  if (!item) return null;
  const p = pack || getActiveMapPack();
  if (p && typeof p.getItemAcceptedNames === "function") {
    const res = p.getItemAcceptedNames(item, st);
    if (Array.isArray(res)) {
      const wl = st && st.packOptions && st.packOptions.worldNameLocale ? String(st.packOptions.worldNameLocale).trim().toLowerCase() : "all";
      const strictFull = Boolean(st && st.packOptions && st.packOptions.worldStrictFullName);
      if (wl === "all" && !strictFull && typeof getLocalizedAcceptedItemNames === "function") {
        const extra = getLocalizedAcceptedItemNames(item, st);
        if (extra && extra.length > 0) return Array.from(new Set([...res, ...extra]));
      }
      return res;
    }
  }
  return null;
}

function getActiveGroupByName(name) {
  const pack = getActiveMapPack();
  if (pack && typeof pack.getGroupByName === "function") return pack.getGroupByName(name);
  return typeof COUNTY_BY_NAME !== "undefined" ? COUNTY_BY_NAME[name] || null : null;
}

function getActiveGroupColor(groupName) {
  const pack = getActiveMapPack();
  if (pack && typeof pack.getGroupColor === "function") return pack.getGroupColor(groupName);
  return typeof COUNTY_COLORS !== "undefined" && COUNTY_COLORS[groupName] ? COUNTY_COLORS[groupName] : "#38bdf8";
}

function normalizeActiveInput(rawStr) {
  const pack = getActiveMapPack();
  if (pack && typeof pack.normalizeInput === "function") return pack.normalizeInput(rawStr);
  return typeof normTw === "function" ? normTw(rawStr) : defaultNormalizePackInput(rawStr);
}

function getActiveRegionFilters() {
  const pack = getActiveMapPack();
  return pack && Array.isArray(pack.regionFilters) ? pack.regionFilters : [];
}

function getActivePackFeatures() {
  const pack = getActiveMapPack();
  return (
    (pack && pack.features) || {
      supportsTransportQuiz: true,
      supportsPoiQuiz: true,
      supportsMasterHierarchy: true,
      supportsSuffixDifficulty: true,
      quickSuffixes: ["區", "鄉", "鎮", "市"],
      supportedDifficulties: ["casual", "county_only", "hard_suffix", "hard_full", "master_hierarchy"]
    }
  );
}

function getActivePackMapView() {
  const pack = getActiveMapPack();
  return (
    (pack && pack.mapView) || {
      center: [23.75, 120.95],
      defaultZoom: 8,
      minZoom: 7,
      maxZoom: 18,
      maxBounds: [[20.2, 116.5], [27.4, 123.8]],
      fullViewBounds: [[21.82, 119.25], [25.38, 122.08]],
      pinDropScaleKm: 25,
      targetFocusZoom: 10,
      groupFocusZoom: 9,
      targetMaxZoom: 12,
      satelliteFallbackDelta: { group: 0.18, item: 0.06 },
      mainPolygonDistThresholdDeg: 0.35,
      groupMainDistThresholdDeg: 0.45,
      pureIslandGroups: ["澎湖縣", "金門縣", "連江縣"],
      offshoreExclusionSet: typeof TAIWAN_MAINLAND_OFFSHORE_SET !== "undefined" ? TAIWAN_MAINLAND_OFFSHORE_SET : null,
      worldCopyJump: false,
      quickJumps: []
    }
  );
}

function getActivePackUnitLabels() {
  const pack = getActiveMapPack();
  return (
    (pack && pack.unitLabels) || {
      group: "縣市",
      item: "鄉鎮市區",
      itemShort: "區",
      fullScopeLabel: "全台 368 區"
    }
  );
}

function isActivePackSingleLayer() {
  const pack = getActiveMapPack();
  return Boolean(pack && pack.hierarchyDepth === 1);
}

function getPackEligibleItems(pack = null, st = null) {
  const p = pack || getActiveMapPack();
  const items = p && typeof p.getItems === "function" ? p.getItems() : getActiveItems();
  if (!Array.isArray(items)) return [];
  const targetState = st || (typeof state !== "undefined" ? state : null);
  if (p && typeof p.isItemEnabledByOptions === "function") {
    return items.filter((it) => Boolean(p.isItemEnabledByOptions(it, targetState)));
  }
  return items;
}

function resolveRegionFilterItemIds(filter, items, st = null) {
  if (!filter) return [];
  const pack = getActiveMapPack();
  const targetState = st || (typeof state !== "undefined" ? state : null);
  const rawItems = Array.isArray(items) ? items : getActiveItems();
  const eligibleItems =
    pack && typeof pack.isItemEnabledByOptions === "function"
      ? rawItems.filter((it) => Boolean(pack.isItemEnabledByOptions(it, targetState)))
      : rawItems;
  const eligibleIdSet = new Set(eligibleItems.map((it) => it.id));

  let resolvedIds;
  if (typeof filter.getItemIds === "function") {
    resolvedIds = Array.from(filter.getItemIds(eligibleItems) || []);
  } else if (Array.isArray(filter.itemIds)) {
    resolvedIds = filter.itemIds;
  } else if (filter.itemIds instanceof Set) {
    resolvedIds = Array.from(filter.itemIds);
  } else if (Array.isArray(filter.groupNames)) {
    const gSet = new Set(filter.groupNames);
    resolvedIds = eligibleItems.filter((it) => gSet.has(it.countyName)).map((it) => it.id);
  } else {
    resolvedIds = eligibleItems.map((it) => it.id);
  }
  return resolvedIds.filter((id) => eligibleIdSet.has(id));
}

// =========================================================================
// DEFAULT PACK: tw_modern (Wraps existing Taiwan globals with zero mutation)
// =========================================================================
function buildTaiwanModernRegionFilters() {
  if (typeof ALL_TOWNS === "undefined") return [];
  const byCounties = (names) => ALL_TOWNS.filter((t) => names.includes(t.countyName)).map((t) => t.id);
  const byFullSet = (setObj) =>
    setObj ? ALL_TOWNS.filter((t) => setObj.has(t.fullCountyTown)).map((t) => t.id) : [];

  return [
    { id: "all", label: "全台灣", shortLabel: "全臺", emoji: "🇹🇼", itemIds: ALL_TOWNS.map((t) => t.id) },
    { id: "north", label: "北部", emoji: "🏙️", itemIds: byCounties(["臺北市", "新北市", "基隆市", "桃園市", "新竹市", "新竹縣", "宜蘭縣"]) },
    { id: "central", label: "中部", emoji: "⛰️", itemIds: byCounties(["苗栗縣", "臺中市", "彰化縣", "南投縣", "雲林縣"]) },
    { id: "south", label: "南部", emoji: "☀️", itemIds: byCounties(["嘉義市", "嘉義縣", "臺南市", "高雄市", "屏東縣", "澎湖縣"]) },
    { id: "east", label: "東部", emoji: "🌊", itemIds: byCounties(["花蓮縣", "臺東縣"]) },
    { id: "islands", label: "離島", emoji: "🏝️", itemIds: byCounties(["澎湖縣", "金門縣", "連江縣"]) },
    { id: "mountain", label: "山區鄉鎮", shortLabel: "山區", emoji: "🏔️", itemIds: byFullSet(typeof TAIWAN_MOUNTAIN_SET !== "undefined" ? TAIWAN_MOUNTAIN_SET : null) },
    { id: "west_plain", label: "西部平原", emoji: "🌾", itemIds: byFullSet(typeof TAIWAN_WEST_PLAIN_SET !== "undefined" ? TAIWAN_WEST_PLAIN_SET : null) },
    { id: "east_plain", label: "東部平原", emoji: "🌿", itemIds: byFullSet(typeof TAIWAN_EAST_PLAIN_SET !== "undefined" ? TAIWAN_EAST_PLAIN_SET : null) },
    { id: "west_coast", label: "西部濱海", emoji: "🏖️", itemIds: byFullSet(typeof TAIWAN_WEST_COAST_SET !== "undefined" ? TAIWAN_WEST_COAST_SET : null) },
    { id: "east_coast", label: "東部濱海", emoji: "🌅", itemIds: byFullSet(typeof TAIWAN_EAST_COAST_SET !== "undefined" ? TAIWAN_EAST_COAST_SET : null) }
  ];
}

function matchTaiwanModernFeature(props) {
  if (!props || typeof ALL_TOWNS === "undefined") return null;
  const cRaw = props.COUNTYNAME || props.county || props.COUNTY || props.C_Name || "";
  const tRaw = props.TOWNNAME || props.town || props.TOWN || props.T_Name || props.name || "";
  const tCode = String(props.TOWNCODE || props.TOWNID || "");
  const cCode = String(props.COUNTYCODE || props.COUNTYID || "");

  const cNorm = typeof normTw === "function" ? normTw(cRaw) : String(cRaw).trim();
  const tNorm = typeof normTw === "function" ? normTw(tRaw) : String(tRaw).trim();

  if (cNorm && tNorm) {
    let found = ALL_TOWNS.find((t) => normTw(t.countyName) === cNorm && normTw(t.townName) === tNorm);
    if (found) return found;
    found = ALL_TOWNS.find((t) => normTw(t.countyName) === cNorm && t.townName.slice(0, -1) === tNorm.slice(0, -1));
    if (found) return found;
  }

  if (tCode && tNorm) {
    const found = ALL_TOWNS.find(
      (t) => (tCode.startsWith(t.countyCode) || cCode === t.countyCode) && normTw(t.townName) === tNorm
    );
    if (found) return found;
  }

  if (tNorm) {
    const matches = ALL_TOWNS.filter((t) => normTw(t.townName) === tNorm);
    if (matches.length === 1) return matches[0];
    if (cCode && matches.length > 1) {
      const byCode = matches.find((t) => t.countyCode === cCode || cCode.startsWith(t.countyCode));
      if (byCode) return byCode;
    }
  }
  return null;
}

if (typeof TAIWAN_ADMIN_DATA !== "undefined" && typeof ALL_TOWNS !== "undefined") {
  registerMapPack({
    id: DEFAULT_MAP_PACK_ID,
    _isFullPack: true,
    displayName: "現代臺灣（22縣市 / 368鄉鎮）",
    shortLabel: "🇹🇼 台灣",
    badgeText: "368區",
    dataNote: "收錄臺灣 22 縣市、368 鄉鎮市區，支援鐵道車站與機場/港口/水庫/湖泊/傳統聚落地標。",
    version: "1.0",
    hierarchyDepth: 2,
    unitLabels: {
      group: "縣市",
      item: "鄉鎮市區",
      itemShort: "區",
      fullScopeLabel: "全台 368 區"
    },
    mapView: {
      center: [23.75, 120.95],
      defaultZoom: 8,
      minZoom: 7,
      maxZoom: 18,
      maxBounds: [[20.2, 116.5], [27.4, 123.8]],
      fullViewBounds: [[21.82, 119.25], [25.38, 122.08]],
      pinDropScaleKm: 25,
      targetFocusZoom: 10,
      groupFocusZoom: 9,
      targetMaxZoom: 12,
      satelliteFallbackDelta: { group: 0.18, item: 0.06 },
      mainPolygonDistThresholdDeg: 0.35,
      groupMainDistThresholdDeg: 0.45,
      pureIslandGroups: ["澎湖縣", "金門縣", "連江縣"],
      offshoreExclusionSet: typeof TAIWAN_MAINLAND_OFFSHORE_SET !== "undefined" ? TAIWAN_MAINLAND_OFFSHORE_SET : null,
      worldCopyJump: false,
      quickJumps: [
        { id: "north", label: "北北基桃", center: [25.03, 121.48], zoom: 11 },
        { id: "kinmen", label: "金門 / 烏坵", center: [24.44, 118.37], zoom: 11 },
        { id: "matsu", label: "馬祖列島", center: [26.15, 119.95], zoom: 11 },
        { id: "penghu", label: "澎湖群島", center: [23.56, 119.58], zoom: 11 }
      ]
    },
    features: {
      supportsTransportQuiz: true,
      supportsPoiQuiz: true,
      supportsMasterHierarchy: true,
      supportsSuffixDifficulty: true,
      quickSuffixes: ["區", "鄉", "鎮", "市"],
      supportedDifficulties: ["casual", "county_only", "hard_suffix", "hard_full", "master_hierarchy"]
    },
    regionFilters: buildTaiwanModernRegionFilters(),
    normalizeInput(rawStr) {
      if (typeof normalizeMultilingualInput === "function") return normalizeMultilingualInput(rawStr);
      return typeof normTw === "function" ? normTw(rawStr) : defaultNormalizePackInput(rawStr);
    },
    async ensureLoaded() {
      return window.GEOMASTER_PACKS[DEFAULT_MAP_PACK_ID];
    },
    getGroups() {
      return TAIWAN_ADMIN_DATA;
    },
    getItems() {
      return ALL_TOWNS;
    },
    getGroupByName(name) {
      return typeof COUNTY_BY_NAME !== "undefined" ? COUNTY_BY_NAME[name] || null : null;
    },
    getGroupColor(groupName) {
      return typeof COUNTY_COLORS !== "undefined" && COUNTY_COLORS[groupName] ? COUNTY_COLORS[groupName] : "#38bdf8";
    },
    matchFeatureToItem(props) {
      return typeof matchFeatureToTownObj === "function" ? matchFeatureToTownObj(props) : matchTaiwanModernFeature(props);
    },
    async loadTopoData() {
      if (typeof getCachedPackTopoData === "function") {
        const cached = getCachedPackTopoData(DEFAULT_MAP_PACK_ID);
        if (cached) return cached;
      }
      if (typeof loadRealTaiwanTopoJSON === "function") {
        return await loadRealTaiwanTopoJSON({ skipRebuild: true });
      }
      return null;
    }
  });
}

// =========================================================================
// LAZY METADATA STUBS: TRACK-D (jp_pref, cn_prov) & TRACK-C (world_countries)
// Full pack files self-register over these stubs via registerMapPack({ _isFullPack: true })
// =========================================================================
const BUILT_IN_LAZY_MAP_PACK_STUBS = [
  {
    id: "jp_pref",
    _isLazyStub: true,
    scriptUrl: "data/packs/jp-pref-pack.js",
    displayName: "日本（47 都道府縣）",
    shortLabel: "🇯🇵 日本",
    badgeText: "47區",
    dataNote: "收錄日本全國 47 都道府縣（8 大地方），支援繁體中文、日文漢字、平假名與羅馬拼音作答。",
    version: "1.0",
    hierarchyDepth: 1,
    unitLabels: {
      group: "地方",
      item: "都道府縣",
      itemShort: "區",
      fullScopeLabel: "全日本 47 都道府縣"
    },
    mapView: {
      center: [36.2, 138.0],
      defaultZoom: 5,
      minZoom: 4,
      maxZoom: 18,
      maxBounds: [[20.0, 118.0], [49.0, 152.0]],
      fullViewBounds: [[24.2, 123.0], [45.6, 145.9]],
      pinDropScaleKm: 150,
      targetFocusZoom: 8,
      groupFocusZoom: 7,
      targetMaxZoom: 10,
      mainPolygonDistThresholdDeg: 0.6,
      worldCopyJump: false
    },
    features: {
      supportsTransportQuiz: true,
      supportsPoiQuiz: false,
      supportsCapitalQuiz: true,
      supportsLandmarkQuiz: true,
      capitalLabel: "縣廳",
      supportsMasterHierarchy: false,
      supportsSuffixDifficulty: true,
      quickSuffixes: ["都", "道", "府", "縣"],
      supportedDifficulties: ["casual", "hard_suffix"]
    }
  },
  {
    id: "cn_prov",
    _isLazyStub: true,
    scriptUrl: "data/packs/cn-prov-pack.js",
    displayName: "中國（33 省級行政區）",
    shortLabel: "🇨🇳 中國",
    badgeText: "33區",
    dataNote: "收錄 31 省市自治區 + 香港、澳門（共 33 區）",
    version: "1.0",
    hierarchyDepth: 1,
    unitLabels: {
      group: "大區",
      item: "省級行政區",
      itemShort: "區",
      fullScopeLabel: "全部 33 省級區"
    },
    mapView: {
      center: [35.5, 104.0],
      defaultZoom: 4,
      minZoom: 3,
      maxZoom: 18,
      maxBounds: [[10.0, 65.0], [58.0, 145.0]],
      fullViewBounds: [[18.0, 73.5], [53.6, 135.1]],
      pinDropScaleKm: 400,
      targetFocusZoom: 6,
      groupFocusZoom: 5,
      targetMaxZoom: 9,
      mainPolygonDistThresholdDeg: 1.5,
      worldCopyJump: false
    },
    features: {
      supportsTransportQuiz: true,
      supportsPoiQuiz: false,
      supportsCapitalQuiz: true,
      supportsLandmarkQuiz: true,
      capitalLabel: "省會",
      supportsMasterHierarchy: false,
      supportsSuffixDifficulty: true,
      quickSuffixes: ["省", "市", "自治區", "特別行政區"],
      supportedDifficulties: ["casual", "hard_suffix"]
    }
  },
  {
    id: "roc_1949",
    _isLazyStub: true,
    scriptUrl: "data/packs/roc-1949-pack.js",
    displayName: "中華民國1945（50 區）",
    shortLabel: "🇹🇼 中華民國1945",
    badgeText: "50區",
    attribution: "歷史公告疆域學習測驗用途 · 圖資改作自 Wikimedia Commons (Lilauid, CC BY-SA 4.0)",
    dataNote: "依歷史公告疆域收錄 35 省 + 1 特別行政區 + 2 地方 + 12 院轄市（共 50 區；遷臺後升格之臺北、高雄直轄市併於臺灣省）。圖資改作自 Wikimedia Commons（Lilauid, CC BY-SA 4.0），僅供歷史公告疆域學習測驗用途。",
    version: "1.0",
    hierarchyDepth: 1,
    unitLabels: {
      group: "地理大區",
      item: "省／市／地方／特區",
      itemShort: "區",
      fullScopeLabel: "中華民國1945 全境 50 區"
    },
    historicalBasemap: {
      id: "ccts_1947",
      label: "📜 歷史掛圖 (1947)",
      url: "https://gis.sinica.edu.tw/ccts/file-exists.php?img=China_Map_1947-png-{z}-{x}-{y}",
      fallbackUrl: "https://gis.sinica.edu.tw/ccts/file-exists.php?img=CM300M_1959-png-{z}-{x}-{y}",
      minNativeZoom: 3,
      maxNativeZoom: 10,
      bounds: [[10.59, 59.654], [57.138, 153.41]],
      attribution: "中華民國新地圖 (1947) &copy; 中央研究院人社中心 CCTS WMTS"
    },
    mapView: {
      center: [36.5, 104.0],
      defaultZoom: 4,
      minZoom: 3,
      maxZoom: 10,
      maxBounds: [[2.0, 65.0], [60.0, 145.0]],
      fullViewBounds: [[18.0, 71.0], [54.2, 135.5]],
      pinDropScaleKm: 150,
      targetFocusZoom: 6,
      groupFocusZoom: 5,
      targetMaxZoom: 9,
      mainPolygonDistThresholdDeg: 1.5,
      worldCopyJump: false
    },
    features: {
      supportsTransportQuiz: true,
      supportsPoiQuiz: false,
      supportsCapitalQuiz: true,
      supportsLandmarkQuiz: true,
      capitalLabel: "省會",
      supportsMasterHierarchy: false,
      supportsSuffixDifficulty: true,
      supportsHistoricalBasemap: true,
      quickSuffixes: ["省", "市", "地方", "特別行政區"],
      supportedDifficulties: ["casual", "hard_suffix"]
    }
  },
  {
    id: "world_countries",
    _isLazyStub: true,
    scriptUrl: "data/packs/world-countries-pack.js",
    displayName: "世界各國（196 國）",
    shortLabel: "🌍 世界",
    badgeText: "196國",
    dataNote: "193 UN 會員國 + 梵蒂岡 + 巴勒斯坦 + 台灣（共 196 國；不含南極洲，格陵蘭歸屬丹麥標註）",
    version: "1.0",
    hierarchyDepth: 1,
    unitLabels: {
      group: "大洲",
      item: "國家",
      itemShort: "國",
      fullScopeLabel: "全部 196 國"
    },
    mapView: {
      center: [20, 15],
      defaultZoom: 2,
      minZoom: 2,
      maxZoom: 18,
      maxBounds: [[-85, -3600], [85, 3600]],
      fullViewBounds: [[-55, -165], [72, 175]],
      pinDropScaleKm: 1500,
      targetFocusZoom: 5,
      groupFocusZoom: 4,
      targetMaxZoom: 8,
      mainPolygonDistThresholdDeg: 3.0,
      worldCopyJump: true
    },
    features: {
      supportsTransportQuiz: false,
      supportsPoiQuiz: false,
      supportsCapitalQuiz: true,
      supportsLandmarkQuiz: true,
      capitalLabel: "首都",
      supportsMasterHierarchy: false,
      supportsSuffixDifficulty: false,
      quickSuffixes: [],
      supportedDifficulties: ["casual"]
    }
  }
];

BUILT_IN_LAZY_MAP_PACK_STUBS.forEach((stub) => {
  const existing = window.GEOMASTER_PACKS[stub.id];
  if (!existing || !existing._isFullPack) {
    registerMapPack(stub);
  }
});

// =========================================================================
// LIFECYCLE: switchActiveMapPack(packId, options)
// =========================================================================
async function switchActiveMapPack(packIdInput, options = {}) {
  const packId = Array.isArray(packIdInput)
    ? formatCompositeMapPackId(packIdInput)
    : (isCompositeMapPackId(packIdInput) ? formatCompositeMapPackId(packIdInput) : packIdInput);
  const initialPack = getMapPackById(packId);
  if (!initialPack) {
    return { ok: false, reason: "pack_not_found", packId };
  }

  const seq = ++_mapPackSwitchSeq;
  const prevPack = getActiveMapPack();
  let switchFailed = false;

  _pendingMapPackId = packId;
  if (typeof setMapPackLoadingUI === "function") {
    setMapPackLoadingUI(packId, initialPack);
  }
  if (typeof renderMapPackSwitcherUI === "function") {
    renderMapPackSwitcherUI();
  }

  try {
    // 1. Lazy-load script / assets immediately while yielding 1 paint frame in browsers so the spinner renders before heavy work
    const loadPromise =
      typeof initialPack.ensureLoaded === "function"
        ? Promise.resolve(initialPack.ensureLoaded())
        : null;
    const needsPaintYield =
      !(options && options.skipPaintYield) &&
      typeof window !== "undefined" &&
      typeof requestAnimationFrame === "function";

    if (loadPromise && needsPaintYield) {
      await Promise.all([loadPromise, _yieldToBrowserPaint(options)]);
    } else if (loadPromise) {
      await loadPromise;
    } else if (needsPaintYield) {
      await _yieldToBrowserPaint(options);
    }
    if (seq !== _mapPackSwitchSeq) {
      return { ok: false, reason: "superseded", packId };
    }

  // Re-fetch in case ensureLoaded() registered the full pack over a stub
  const nextPack = getMapPackById(packId) || initialPack;

  // 2. Detach previous pack's Leaflet layers & item.layers references before swap
  if (typeof clearActiveMapLayers === "function") {
    clearActiveMapLayers(prevPack);
  }

  // 3. Switch active pack ID & member IDs + auto-enable modern Taiwan Province (+六都) when tw_modern + roc_1949 are combined (#4)
  if (typeof state !== "undefined" && state) {
    const prevIds = Array.isArray(state.activeMapPackIds) ? [...state.activeMapPackIds] : [state.activeMapPackId || DEFAULT_MAP_PACK_ID];
    const nextIds = Array.isArray(nextPack.memberPackIds) && nextPack.memberPackIds.length > 0
      ? [...nextPack.memberPackIds]
      : [nextPack.id];
    const prevHadTwRoc = prevIds.includes("tw_modern") && prevIds.includes("roc_1949");
    const nextHasTwRoc = nextIds.includes("tw_modern") && nextIds.includes("roc_1949");
    if (!options.keepExplicitLevels && state.packLevels) {
      if (nextHasTwRoc && !prevHadTwRoc) {
        const curTwLv = getPackActiveLevels("tw_modern", state);
        if (!curTwLv.includes("province")) {
          state.packLevels.tw_modern = ["province", ...curTwLv];
        }
        state._autoAddedTwProvinceForRoc = true;
        _compositePackCache.clear();
        _leveledSinglePackCache.clear();
      } else if (!nextHasTwRoc && prevHadTwRoc && state._autoAddedTwProvinceForRoc) {
        const curTwLv = getPackActiveLevels("tw_modern", state).filter((x) => x !== "province");
        state.packLevels.tw_modern = curTwLv.length > 0 ? curTwLv : ["town"];
        state._autoAddedTwProvinceForRoc = false;
        _compositePackCache.clear();
        _leveledSinglePackCache.clear();
      }
    }
    state.activeMapPackId = nextPack.id;
    state.activeMapPackIds = nextIds;
  }

  // Re-resolve active pack after any automatic level adjustment (e.g. ROC+TW modern Taiwan province)
  const resolvedPack = getMapPackById(packId) || nextPack;

  // 4. Rebuild dynamic lookup tables in game-logic
  if (typeof rebuildActivePackLookupSets === "function") {
    rebuildActivePackLookupSets();
  }

  const groups = resolvedPack.getGroups() || [];
  const items = resolvedPack.getItems() || [];
  const eligibleItems = getPackEligibleItems(resolvedPack, typeof state !== "undefined" ? state : null);
  const features = resolvedPack.features || {};
  const mapView = resolvedPack.mapView || {};

  // 5. Apply feature gating & validate difficulty/quiz toggles on state
  if (typeof state !== "undefined" && state) {
    if (!features.supportsTransportQuiz) {
      state.stationQuizEnabled = false;
      if (state.quizStationLines && typeof state.quizStationLines.clear === "function") {
        state.quizStationLines.clear();
      }
      state.transportMode = "off";
      state.showRailOverlay = false;
      state.filterStationsByRegion = false;
    } else if (typeof getSelectableLinesForActivePack === "function") {
      const packLines = getSelectableLinesForActivePack();
      const validIds = new Set(packLines.map((l) => l.id));
      state.selectedTransportLines = new Set(packLines.map((l) => l.id));
      if (state.quizStationLines && typeof state.quizStationLines.forEach === "function") {
        const kept = Array.from(state.quizStationLines).filter((id) => validIds.has(id));
        if (kept.length > 0) {
          state.quizStationLines = new Set(kept);
        } else if (state.stationQuizEnabled) {
          const railOnly = packLines.filter((l) => !l.isHighway).map((l) => l.id);
          if (railOnly.length > 0) {
            state.quizStationLines = new Set(railOnly);
          } else {
            state.stationQuizEnabled = false;
            state.quizStationLines.clear();
          }
        } else {
          state.quizStationLines.clear();
        }
      }
    }
    if (!features.supportsPoiQuiz) {
      state.airportQuizEnabled = false;
      state.portQuizEnabled = false;
      state.reservoirQuizEnabled = false;
      state.lakeQuizEnabled = false;
      state.settlementQuizEnabled = false;
    }
    if (!features.supportsCapitalQuiz) {
      state.capitalQuizEnabled = false;
    }
    if (!features.supportsLandmarkQuiz) {
      state.landmarkQuizEnabled = false;
    }

    const hasAnyTopic =
      state.regionQuizEnabled ||
      (features.supportsTransportQuiz && state.stationQuizEnabled && state.quizStationLines && state.quizStationLines.size > 0) ||
      (features.supportsPoiQuiz &&
        (state.airportQuizEnabled ||
          state.portQuizEnabled ||
          state.reservoirQuizEnabled ||
          state.lakeQuizEnabled ||
          state.settlementQuizEnabled)) ||
      (features.supportsCapitalQuiz && state.capitalQuizEnabled) ||
      (features.supportsLandmarkQuiz && state.landmarkQuizEnabled);
    if (!hasAnyTopic) {
      state.regionQuizEnabled = true;
    }

    if (typeof syncLegacyQuizTargetMode === "function") {
      syncLegacyQuizTargetMode();
    }

    const supportedDiffs =
      Array.isArray(features.supportedDifficulties) && features.supportedDifficulties.length > 0
        ? features.supportedDifficulties
        : ["casual"];
    if (!supportedDiffs.includes(state.difficulty)) {
      state.difficulty = supportedDiffs[0];
    }
    if (
      state.mapLayer === "historical" &&
      !(features.supportsHistoricalBasemap && (state.isGameOver || state.playMode === "study")) &&
      typeof setMapBaseLayer === "function"
    ) {
      setMapBaseLayer("vector", true);
    }

    // 6. Re-initialize scope to the new pack's eligible groups & items (respects isItemEnabledByOptions)
    if (!options.skipScopeReset) {
      const eligibleGroupNames = new Set(eligibleItems.map((it) => it.countyName).filter(Boolean));
      state.selectedCounties = new Set(
        groups
          .filter((g) => eligibleGroupNames.size === 0 || eligibleGroupNames.has(g.name))
          .map((g) => g.name)
      );
      state.selectedTownIds = new Set(eligibleItems.map((it) => it.id));
    }

    // 7. Reset match progress unless explicitly skipped
    if (!options.skipReset) {
      if (typeof stopTimer === "function") stopTimer();
      state.unlockedTowns.clear();
      state.unlockedCounties.clear();
      state.unlockedProvinces.clear();
      state.missedTowns.clear();
      state.unlockedStations.clear();
      state.missedStations.clear();
      state.unlockedPois.clear();
      state.missedPois.clear();
      state.isGameOver = false;
      state.finished = false;
      state.promptedLastPlayer = false;
      state.finalStats = null;
      state.elapsedSec = 0;
      state.targetId = null;
      state.targetStationKey = null;
      state.targetPoiId = null;
      state.hintLevel = 0;
      state.satelliteOutlineRevealed = false;
      if (typeof clearSatelliteTargetMarker === "function") {
        clearSatelliteTargetMarker();
      }
      state.stats = {
        totalAttempts: 0,
        correctAttempts: 0,
        wrongAttempts: 0,
        streak: 0,
        maxStreak: 0
      };
      if (state.opponent) {
        state.opponent.total = eligibleItems.length;
        state.opponent.finished = false;
        state.opponent.finalStats = null;
      }
      if (typeof document !== "undefined") {
        document.getElementById("modal-settlement")?.classList.add("hidden");
        document.getElementById("modal-opponent-finished")?.classList.add("hidden");
        document.getElementById("modal-rematch-confirm")?.classList.add("hidden");
        document.getElementById("btn-reopen-settlement")?.classList.add("hidden");
        const timerEl = document.getElementById("timer-display");
        if (timerEl) {
          timerEl.textContent =
            state.timerMode === "down" && typeof formatTime === "function"
              ? formatTime(state.countdownTotalSec)
              : "00:00";
        }
      }
    }

    if (Array.isArray(mapView.center) && mapView.center.length >= 2) {
      state.lastTargetLat = mapView.center[0];
      state.lastTargetLng = mapView.center[1];
    }
  }

  // Clear prefix/suffix/answer inputs cleanly on pack switch
  if (typeof document !== "undefined") {
    const pSel = document.getElementById("prefix-select");
    if (pSel) pSel.value = "";
    const sInp = document.getElementById("suffix-input");
    if (sInp) sInp.value = "";
    const aInp = document.getElementById("answer-input");
    if (aInp) aInp.value = "";
  }

  // 8. Update Leaflet viewport bounds & zoom limits
  if (typeof applyMapPackViewport === "function") {
    applyMapPackViewport(resolvedPack, { fly: options.flyToFullView !== false });
  }

  // 9. Load / retrieve TopoJSON or GeoJSON data and rebuild map layers
  const topoCacheKey = resolvedPack._isCompositePack || resolvedPack._isLeveledWrapper
    ? `${resolvedPack.id}::${_buildLevelsCacheSignature(Array.isArray(resolvedPack.memberPackIds) ? resolvedPack.memberPackIds : [resolvedPack.id])}`
    : resolvedPack.id;
  let topoData = (!resolvedPack._isLeveledWrapper && !resolvedPack._isCompositePack && resolvedPack.topoData) || null;
  if (!topoData && typeof getCachedPackTopoData === "function") {
    topoData = getCachedPackTopoData(topoCacheKey);
  }
  if (!topoData && typeof resolvedPack.loadTopoData === "function") {
    try {
      topoData = await resolvedPack.loadTopoData();
      if (topoData && typeof setCachedPackTopoData === "function") {
        setCachedPackTopoData(topoCacheKey, topoData);
      }
    } catch (_) {
      topoData = null;
    }
    if (seq !== _mapPackSwitchSeq) {
      return { ok: false, reason: "superseded", packId };
    }
  }
  if (typeof rebuildMapLayers === "function") {
    rebuildMapLayers(topoData);
  }

  // 10. Sync transport / POI map layers (auto-clears on non-TW packs, restores on tw_modern)
  if (typeof updateRoadAndRailwayTileOverlays === "function") {
    updateRoadAndRailwayTileOverlays();
  }
  if (typeof updateTransportVisualStyles === "function") {
    updateTransportVisualStyles();
  }
  if (typeof refreshPoiMapLayer === "function") {
    refreshPoiMapLayer();
  }

  // 11. Refresh all UI surfaces for the new pack
  if (typeof applyActivePackFeatureGatingUI === "function") {
    applyActivePackFeatureGatingUI();
  }
  if (typeof updatePrefixDropdownUI === "function") {
    updatePrefixDropdownUI();
  }
  if (typeof updateSuffixControlsUI === "function") {
    updateSuffixControlsUI();
  }
  if (typeof renderScopeModalGrid === "function") {
    renderScopeModalGrid();
  }
  if (typeof syncConfigButtonsUI === "function") {
    syncConfigButtonsUI();
  }
  if (typeof updateModeBadgeText === "function") {
    updateModeBadgeText();
  }
  if (typeof updateScoreAndProgressUI === "function") {
    updateScoreAndProgressUI();
  }
  if (typeof renderSmartLabelsAndLeaderLines === "function") {
    renderSmartLabelsAndLeaderLines();
  }
    if (seq === _mapPackSwitchSeq) {
      _pendingMapPackId = null;
      if (typeof setMapPackLoadingUI === "function") {
        setMapPackLoadingUI(null, null);
      }
    }
    if (typeof renderMapPackSwitcherUI === "function") {
      renderMapPackSwitcherUI();
    }

    // 12. Pick target, apply Study Mode reveals, or restart Pin-Drop if currently in an active guided/pin-drop mode
    if (!options.skipReset && typeof state !== "undefined" && state) {
      if (state.playMode === "study") {
        if (typeof applyStudyModeReveals === "function") applyStudyModeReveals();
      } else if (state.playMode === "pin_drop") {
        if (typeof clearPinDropLayers === "function") clearPinDropLayers();
        if (typeof startPinDropGame === "function") startPinDropGame();
      } else if (state.playMode === "target_random" || state.playMode === "satellite_quiz") {
        if (typeof pickNextTargetRegion === "function") {
          pickNextTargetRegion();
        }
      } else if (typeof updateTargetBannerUI === "function") {
        updateTargetBannerUI();
      }
      if (typeof syncHistoricalBasemapControlUI === "function") {
        syncHistoricalBasemapControlUI();
      }
    }

    if (typeof applyDomI18n === "function" && typeof getUiLocale === "function" && getUiLocale() !== "zh-TW") {
      applyDomI18n();
    }

    return {
      ok: true,
      pack: nextPack,
      prevPackId: prevPack ? prevPack.id : null
    };
  } catch (err) {
    switchFailed = true;
    throw err;
  } finally {
    if (seq === _mapPackSwitchSeq && _pendingMapPackId !== null) {
      _pendingMapPackId = null;
      if (typeof setMapPackLoadingUI === "function") {
        setMapPackLoadingUI(null, null);
      }
      if (switchFailed && typeof renderMapPackSwitcherUI === "function") {
        renderMapPackSwitcherUI();
      }
    }
  }
}
