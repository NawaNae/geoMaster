// =========================================================================
// PIN-DROP ENGINE (TRACK-B: 給地名標座標模式 — Pure JS Geometry, Scoring & State Machine)
// Strictly zero .innerHTML, file:// compatible, zero external dependencies.
// =========================================================================

let pinDropLayerGroup = null;
let pinDropHistoryLayerGroup = null;
let pinPreviewMarker = null;
let pinTargetRevealLayer = null;
let pinDashPolyline = null;
let pinMidpointMarker = null;

// -------------------------------------------------------------------------
// 1. PURE JS GEOMETRY & SCORING ENGINE (Exported Globally for Unit Tests)
// -------------------------------------------------------------------------
function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371.0088;
  const toRad = Math.PI / 180;
  const p1 = Number(lat1) * toRad;
  const p2 = Number(lat2) * toRad;
  const dp = (Number(lat2) - Number(lat1)) * toRad;
  const dl = (Number(lng2) - Number(lng1)) * toRad;
  const sinDp = Math.sin(dp / 2);
  const sinDl = Math.sin(dl / 2);
  const a = sinDp * sinDp + Math.cos(p1) * Math.cos(p2) * sinDl * sinDl;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return R * c;
}

function isPointInRing(lng, lat, ring) {
  if (!Array.isArray(ring) || ring.length < 3 || !Number.isFinite(lng) || !Number.isFinite(lat)) {
    return false;
  }
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const pi = ring[i];
    const pj = ring[j];
    if (!Array.isArray(pi) || !Array.isArray(pj) || pi.length < 2 || pj.length < 2) continue;
    const xi = Number(pi[0]);
    const yi = Number(pi[1]);
    const xj = Number(pj[0]);
    const yj = Number(pj[1]);
    if (!Number.isFinite(xi) || !Number.isFinite(yi) || !Number.isFinite(xj) || !Number.isFinite(yj)) continue;
    const intersects =
      ((yi > lat) !== (yj > lat)) &&
      (lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

function isPointInPolygonRings(lng, lat, rings) {
  if (!Array.isArray(rings) || rings.length === 0) return false;
  if (!isPointInRing(lng, lat, rings[0])) return false;
  // Must NOT be inside any interior hole ring (rings[1..])
  for (let k = 1; k < rings.length; k++) {
    if (isPointInRing(lng, lat, rings[k])) {
      return false;
    }
  }
  return true;
}

function isPointInGeoJsonGeometry(lng, lat, geometry) {
  if (!geometry || !Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  const geom = geometry.type === "Feature" ? geometry.geometry : geometry;
  if (!geom) return false;

  if (geom.type === "Polygon" && Array.isArray(geom.coordinates)) {
    return isPointInPolygonRings(lng, lat, geom.coordinates);
  }
  if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
    for (let i = 0; i < geom.coordinates.length; i++) {
      if (isPointInPolygonRings(lng, lat, geom.coordinates[i])) {
        return true;
      }
    }
    return false;
  }
  if (geom.type === "GeometryCollection" && Array.isArray(geom.geometries)) {
    return geom.geometries.some((g) => isPointInGeoJsonGeometry(lng, lat, g));
  }
  return false;
}

function nearestPointOnSegment(px, py, ax, ay, bx, by) {
  let pLng = Number(px);
  const pLat = Number(py);
  const aLng = Number(ax);
  const aLat = Number(ay);
  const bLng = Number(bx);
  const bLat = Number(by);
  const segMidLng = (aLng + bLng) / 2;
  if (Number.isFinite(pLng) && Number.isFinite(segMidLng) && Math.abs(pLng - segMidLng) > 180) {
    pLng = segMidLng + (((((pLng - segMidLng + 180) % 360) + 360) % 360) - 180);
  }

  const cosLat = Math.cos((pLat * Math.PI) / 180);
  const dx = (bLng - aLng) * cosLat;
  const dy = bLat - aLat;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 1e-16) {
    const pdx = (pLng - aLng) * cosLat;
    const pdy = pLat - aLat;
    t = (pdx * dx + pdy * dy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const nearestLng = aLng + t * (bLng - aLng);
  const nearestLat = aLat + t * (bLat - aLat);
  const distanceKm = haversineDistanceKm(pLat, pLng, nearestLat, nearestLng);
  return {
    lat: nearestLat,
    lng: nearestLng,
    nearestLat,
    nearestLng,
    distanceKm,
    t
  };
}

function collectGeoJsonRings(geometry, outRings = []) {
  if (!geometry) return outRings;
  const geom = geometry.type === "Feature" ? geometry.geometry : geometry;
  if (!geom) return outRings;

  if (geom.type === "Polygon" && Array.isArray(geom.coordinates)) {
    geom.coordinates.forEach((ring) => {
      if (Array.isArray(ring) && ring.length >= 2) outRings.push(ring);
    });
  } else if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
    geom.coordinates.forEach((poly) => {
      if (Array.isArray(poly)) {
        poly.forEach((ring) => {
          if (Array.isArray(ring) && ring.length >= 2) outRings.push(ring);
        });
      }
    });
  } else if (geom.type === "GeometryCollection" && Array.isArray(geom.geometries)) {
    geom.geometries.forEach((g) => collectGeoJsonRings(g, outRings));
  }
  return outRings;
}

function computeDistanceToGeoJson(lat, lng, geometry) {
  const qLat = Number(lat);
  const rawLng = Number(lng);
  if (!Number.isFinite(qLat) || !Number.isFinite(rawLng) || !geometry) {
    return { inside: false, distanceKm: Infinity, nearestLat: qLat, nearestLng: rawLng };
  }
  const qLng = rawLng > 180 || rawLng < -180
    ? ((((rawLng + 180) % 360) + 360) % 360) - 180
    : rawLng;

  if (isPointInGeoJsonGeometry(qLng, qLat, geometry)) {
    return {
      inside: true,
      distanceKm: 0,
      nearestLat: qLat,
      nearestLng: qLng
    };
  }

  const rings = collectGeoJsonRings(geometry, []);
  let minDistanceKm = Infinity;
  let bestLat = qLat;
  let bestLng = qLng;

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    const len = ring.length;
    if (len < 2) continue;
    for (let i = 0; i < len; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % len];
      if (!Array.isArray(a) || !Array.isArray(b) || a.length < 2 || b.length < 2) continue;
      if (i === len - 1 && a[0] === b[0] && a[1] === b[1]) continue;
      const cand = nearestPointOnSegment(qLng, qLat, a[0], a[1], b[0], b[1]);
      if (cand.distanceKm < minDistanceKm) {
        minDistanceKm = cand.distanceKm;
        bestLat = cand.nearestLat;
        bestLng = cand.nearestLng;
      }
    }
  }

  return {
    inside: false,
    distanceKm: Number.isFinite(minDistanceKm) ? minDistanceKm : 0,
    nearestLat: bestLat,
    nearestLng: bestLng
  };
}

function computePinDropScore(distanceKm, scaleKm = 25, perfectRadiusKm = 0) {
  const d = Number(distanceKm);
  if (!Number.isFinite(d) || d < 0) return 0;
  const pRad = Number.isFinite(Number(perfectRadiusKm)) && Number(perfectRadiusKm) >= 0 ? Number(perfectRadiusKm) : 0;
  if (d <= pRad) return 5000;
  const s = Number.isFinite(Number(scaleKm)) && Number(scaleKm) > 0 ? Number(scaleKm) : 25;
  const raw = 5000 * Math.exp(-(d - pRad) / s);
  return Math.max(0, Math.min(5000, Math.round(raw)));
}

// Official GeoGuessr map-size diagonal & distance scoring algorithm:
// score = round(5000 * exp(-10 * distanceKm / mapDiagonalKm))
function computeGeoGuessrMapDiagonalKm(boundsPair = null) {
  let b = boundsPair;
  if (!b && typeof getActiveMapPack === "function") {
    const pack = getActiveMapPack();
    b = pack && pack.mapView ? pack.mapView.fullViewBounds : null;
  }
  if (Array.isArray(b) && b.length >= 2 && Array.isArray(b[0]) && Array.isArray(b[1])) {
    const diag = haversineDistanceKm(Number(b[0][0]), Number(b[0][1]), Number(b[1][0]), Number(b[1][1]));
    if (Number.isFinite(diag) && diag > 1) return diag;
  }
  // Default Taiwan full-view diagonal (~420 km)
  return 420;
}

function computeGeoGuessrDistanceScore(distanceKm, mapDiagonalKm = null, perfectRadiusKm = 0) {
  const d = Number(distanceKm);
  if (!Number.isFinite(d) || d < 0) return 0;
  const pRad = Number.isFinite(Number(perfectRadiusKm)) && Number(perfectRadiusKm) >= 0 ? Number(perfectRadiusKm) : 0;
  if (d <= pRad) return 5000;
  const diag = Number.isFinite(Number(mapDiagonalKm)) && Number(mapDiagonalKm) > 1
    ? Number(mapDiagonalKm)
    : computeGeoGuessrMapDiagonalKm();
  // GeoGuessr official exponential decay: 5000 * e^(-10 * d / D)
  const raw = 5000 * Math.exp((-10 * (d - pRad)) / diag);
  return Math.max(0, Math.min(5000, Math.round(raw)));
}

function computeMultiplayerPinDropRoundScore(opts = {}) {
  const timedOut = Boolean(opts.timedOut);
  const hasPin = opts.hasPin !== false;
  if (timedOut && !hasPin) {
    return { baseScore: 0, speedBonus: 0, score: 0, passed: true, timedOut: true };
  }
  const distanceKm = Number(opts.distanceKm);
  const inside = Boolean(opts.inside);
  const perfectRadiusKm = Number(opts.perfectRadiusKm) || 0;
  const baseScore = inside
    ? 5000
    : Number.isFinite(Number(opts.mapDiagonalKm)) && Number(opts.mapDiagonalKm) > 1
    ? computeGeoGuessrDistanceScore(distanceKm, Number(opts.mapDiagonalKm), perfectRadiusKm)
    : computePinDropScore(distanceKm, Number(opts.scaleKm) || 25, perfectRadiusKm);

  const mode = opts.countdownMode === "normal" ? "normal" : "rush";
  const bonusEnabled = opts.bonusEnabled !== false;
  const isFirstPlacer = opts.isFirstPlacer !== false;
  let speedBonus = 0;
  if (!timedOut && mode === "rush" && bonusEnabled && baseScore > 0) {
    const rawBonus = computePinDropCountdownBonus(baseScore, opts.remainingMs, opts.totalMs, true);
    // First accurate placer earns full speed bonus; slower accurate placers STILL earn full GeoGuessr distance score + 60% time bonus
    speedBonus = isFirstPlacer ? rawBonus : Math.round(rawBonus * 0.6);
  }
  return {
    baseScore,
    speedBonus,
    score: baseScore + speedBonus,
    passed: false,
    timedOut
  };
}

function computePinDropCountdownBonus(baseScore, remainingMs, totalMs, enabled = true) {
  if (!enabled) return 0;
  const base = Number(baseScore);
  const rem = Number(remainingMs);
  const tot = Number(totalMs);
  if (!Number.isFinite(base) || base <= 0) return 0;
  if (!Number.isFinite(rem) || !Number.isFinite(tot) || tot <= 0 || rem <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, rem / tot));
  return Math.round(base * 0.2 * ratio);
}

function isPinDropCountdownBonusActive() {
  return Boolean(
    typeof state !== "undefined" &&
      state.questionCountdownEnabled &&
      state.questionCountdownMode !== "normal" &&
      state.pinDropCountdownBonus !== false
  );
}

function getPinDropMaxRoundScore(history = null) {
  if (isPinDropCountdownBonusActive()) return 6000;
  if (Array.isArray(history) && history.some((r) => Number(r && r.speedBonus) > 0)) return 6000;
  return 5000;
}

function cancelPinDropAutoNext() {
  if (typeof state !== "undefined" && state.questionTimer && state.questionTimer.autoNextTimerId) {
    clearTimeout(state.questionTimer.autoNextTimerId);
    state.questionTimer.autoNextTimerId = null;
  }
}

function schedulePinDropAutoNext(delayMs = 2000) {
  cancelPinDropAutoNext();
  if (typeof state === "undefined" || !state.questionCountdownEnabled || state.playMode !== "pin_drop") return;
  if (!state.pinDrop || state.pinDrop.phase !== "revealed") return;
  if (!state.questionTimer) return;
  state.questionTimer.autoNextTimerId = setTimeout(() => {
    if (state.questionTimer) state.questionTimer.autoNextTimerId = null;
    if (state.playMode === "pin_drop" && state.pinDrop && state.pinDrop.phase === "revealed") {
      nextPinDropRound();
    }
  }, delayMs);
}

function getPinDropScaleKm(target = null) {
  const itemScale = target && target.ref && Number.isFinite(target.ref._pinDropScaleKm)
    ? target.ref._pinDropScaleKm
    : null;
  const packScale =
    typeof getActiveMapPack === "function"
      ? getActiveMapPack()?.mapView?.pinDropScaleKm
      : null;
  const isCounty =
    (target && target.kind === "county") ||
    (!target && typeof state !== "undefined" && state.difficulty === "county_only");
  if (Number.isFinite(itemScale) && itemScale > 0) {
    return isCounty && itemScale === 25 ? 40 : itemScale;
  }
  if (Number.isFinite(packScale) && packScale > 0) {
    return isCounty && packScale === 25 ? 40 : packScale;
  }
  return isCounty ? 40 : 25;
}

function getPinDropPerfectRadiusKm(target) {
  if (!target) return 0;
  if (target.kind === "town" || target.kind === "county") return 0;
  if (target.kind === "poi") {
    const isAirport =
      target.poiCategory === "airport" ||
      target.ref?.category === "airport" ||
      (Array.isArray(target.ref?.categories) && target.ref.categories.includes("airport"));
    return isAirport ? 1.5 : 0.5;
  }
  if (target.kind === "station") {
    return 0.5;
  }
  return 0.5;
}

// -------------------------------------------------------------------------
// 2. CANDIDATE POOL & QUEUE GENERATION
// -------------------------------------------------------------------------
function getDuplicateTownNameSet() {
  const items =
    typeof getActiveItems === "function"
      ? getActiveItems()
      : typeof ALL_TOWNS !== "undefined" && Array.isArray(ALL_TOWNS)
      ? ALL_TOWNS
      : [];
  const counts = new Map();
  for (let i = 0; i < items.length; i++) {
    const n = String((items[i] && items[i].townName) || "").trim();
    if (!n) continue;
    counts.set(n, (counts.get(n) || 0) + 1);
  }
  const dups = new Set();
  counts.forEach((cnt, name) => {
    if (cnt > 1) dups.add(name);
  });
  return dups;
}

function getDuplicatePoiNameSet() {
  const twPois =
    typeof TAIWAN_POI_DATA !== "undefined" && Array.isArray(TAIWAN_POI_DATA)
      ? TAIWAN_POI_DATA
      : [];
  const capPois =
    typeof getActiveCapitalPois === "function"
      ? getActiveCapitalPois(false)
      : [];
  const pois = capPois.length > 0 ? twPois.concat(capPois) : twPois;
  const counts = new Map();
  for (let i = 0; i < pois.length; i++) {
    const n = String((pois[i] && pois[i].name) || "").trim();
    if (!n) continue;
    counts.set(n, (counts.get(n) || 0) + 1);
  }
  const dups = new Set();
  counts.forEach((cnt, name) => {
    if (cnt > 1) dups.add(name);
  });
  return dups;
}

function formatPinDropTownPrompt(countyName, townName, isSingle, hideCounty, dupTownNames) {
  const dispCounty = countyName && typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(countyName) : countyName;
  let raw;
  if (isSingle || !dispCounty) raw = `📍 請在地圖上標出：${townName}`;
  else if (hideCounty) {
    const isDup = dupTownNames instanceof Set && dupTownNames.has(townName);
    raw = isDup
      ? `📍 請在地圖上標出：${dispCounty} ${townName}（重名指定）`
      : `📍 請在地圖上標出：${townName}`;
  } else {
    raw = `📍 請在地圖上標出：${dispCounty} ${townName}`;
  }
  return typeof translateUiString === "function" ? translateUiString(raw) : raw;
}

function getPinDropTargetPlaceName(target) {
  if (!target) return "";
  if (target.kind === "town") {
    const isSubLayer = Boolean(target.ref && target.ref._isSubLayerItem);
    const isSingle = isSubLayer ? false : (typeof isActivePackSingleLayer === "function" && isActivePackSingleLayer());
    const hideCounty = typeof state !== "undefined" && Boolean(state.pinDropHideCounty);
    const dispName =
      target.ref && typeof getPackItemDisplayName === "function"
        ? getPackItemDisplayName(target.ref, typeof state !== "undefined" ? state : null)
        : target.townName;
    const dispCounty =
      target.countyName && typeof getLocalizedGroupName === "function"
        ? getLocalizedGroupName(target.countyName)
        : target.countyName;
    if (isSingle || !dispCounty) return dispName || "";
    if (hideCounty) {
      const dups = target._isDuplicateTownName ? new Set([dispName]) : getDuplicateTownNameSet();
      const isDup = dups instanceof Set && (dups.has(dispName) || dups.has(target.townName));
      return isDup ? `${dispCounty} ${dispName}` : dispName;
    }
    return `${dispCounty} ${dispName}`;
  }
  if (target.kind === "county" && target.countyName) {
    return typeof getLocalizedGroupName === "function"
      ? getLocalizedGroupName(target.countyName)
      : target.countyName;
  }
  if (target.kind === "station" && target.ref) {
    const disp = String(target.ref.displayName || "");
    const stWithSuffix = disp.endsWith("站") ? disp : `${disp}站`;
    return `${target.ref.lineName ? target.ref.lineName + " " : ""}${stWithSuffix}`;
  }
  if (target.kind === "poi" && target.ref) {
    const rawTitle = String(target.promptTitle || "");
    const idx = rawTitle.indexOf("：");
    return idx >= 0 ? rawTitle.slice(idx + 1).trim() : (target.shortLabel || target.ref.name || "");
  }
  const rawTitle = String(target.promptTitle || target.shortLabel || "");
  const idx = rawTitle.indexOf("：");
  return idx >= 0 ? rawTitle.slice(idx + 1).trim() : rawTitle;
}

function getPinDropDisplayPromptTitle(target) {
  if (!target) return typeof translateUiString === "function" ? translateUiString("📍 給地名標座標挑戰") : "📍 給地名標座標挑戰";
  if (target.kind === "town") {
    const isSubLayer = Boolean(target.ref && target.ref._isSubLayerItem);
    const isSingle = isSubLayer ? false : (typeof isActivePackSingleLayer === "function" && isActivePackSingleLayer());
    const hideCounty = typeof state !== "undefined" && Boolean(state.pinDropHideCounty);
    const dispName =
      target.ref && typeof getPackItemDisplayName === "function"
        ? getPackItemDisplayName(target.ref, typeof state !== "undefined" ? state : null)
        : target.townName;
    const dups = target._isDuplicateTownName ? new Set([dispName]) : getDuplicateTownNameSet();
    return formatPinDropTownPrompt(target.countyName, dispName, isSingle, hideCounty, dups);
  }
  if (target.kind === "county" && target.countyName) {
    const dispCounty = typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(target.countyName) : target.countyName;
    const raw = `📍 請在地圖上標出：${dispCounty}`;
    return typeof translateUiString === "function" ? translateUiString(raw) : raw;
  }
  return typeof translateUiString === "function" ? translateUiString(target.promptTitle || "📍 給地名標座標挑戰") : (target.promptTitle || "📍 給地名標座標挑戰");
}

function buildPinDropTargetFromTown(t, dupTownNames = null) {
  if (!t) return null;
  const pt = t.mainPoint && Number.isFinite(t.mainPoint.lat) ? t.mainPoint : { lat: t.lat, lng: t.lng };
  const isSingle = t._isSubLayerItem ? false : (typeof isActivePackSingleLayer === "function" && isActivePackSingleLayer());
  const uLabels = typeof getActivePackUnitLabels === "function" ? getActivePackUnitLabels() : { item: "鄉鎮市區" };
  const dups = dupTownNames instanceof Set ? dupTownNames : getDuplicateTownNameSet();
  const hideCounty = typeof state !== "undefined" && Boolean(state.pinDropHideCounty);
  const dispName =
    typeof getPackItemDisplayName === "function"
      ? getPackItemDisplayName(t, typeof state !== "undefined" ? state : null)
      : t.townName;
  const dispCounty = t.countyName && typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(t.countyName) : t.countyName;
  return {
    kind: "town",
    id: `town:${t.id}`,
    rawId: t.id,
    countyName: t.countyName,
    townName: dispName,
    _isDuplicateTownName: dups.has(t.townName) || dups.has(dispName),
    promptTitle: formatPinDropTownPrompt(t.countyName, dispName, isSingle, hideCounty, dups),
    shortLabel: isSingle ? dispName : `${dispCounty}${dispName}`,
    categoryLabel: uLabels.item || "鄉鎮市區",
    badgeText: dispCounty,
    lat: Number(pt.lat),
    lng: Number(pt.lng),
    ref: t
  };
}

function buildPinDropTargetFromCounty(c) {
  if (!c) return null;
  const pt = c.mainPoint && Number.isFinite(c.mainPoint.lat) ? c.mainPoint : { lat: c.lat, lng: c.lng };
  const pack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  const isTw = !pack || pack.id === "tw_modern";
  const uLabels = typeof getActivePackUnitLabels === "function" ? getActivePackUnitLabels() : { group: "縣市" };
  const dispCounty = typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(c.name) : c.name;
  const rawPrompt = `📍 請在地圖上標出：${dispCounty}`;
  return {
    kind: "county",
    id: `county:${c.name}`,
    rawId: c.name,
    countyName: c.name,
    promptTitle: typeof translateUiString === "function" ? translateUiString(rawPrompt) : rawPrompt,
    shortLabel: dispCounty,
    categoryLabel: isTw ? "縣市行政區" : (uLabels.group || "縣市行政區"),
    badgeText: c.province || (isTw ? "22縣市" : (uLabels.group || "分區")),
    lat: Number(pt.lat),
    lng: Number(pt.lng),
    ref: c
  };
}

function buildPinDropTargetFromStation(st) {
  if (!st) return null;
  const disp = String(st.displayName || "");
  const stWithSuffix = disp.endsWith("站") ? disp : `${disp}站`;
  return {
    kind: "station",
    id: `station:${st.key}`,
    rawId: st.key,
    promptTitle: `🚉 請在地圖上標出：${st.lineName} ${stWithSuffix}`,
    shortLabel: `${st.lineName} · ${stWithSuffix}`,
    categoryLabel: "軌道車站",
    badgeText: `🚉 ${st.lineName}`,
    lat: Number(st.lat),
    lng: Number(st.lng),
    ref: st
  };
}

function buildPinDropTargetFromPoi(p, dupPoiNames = null) {
  if (!p) return null;
  const displayCat = typeof getPoiDisplayCategory === "function" ? getPoiDisplayCategory(p) : p.category;
  const catMeta =
    (typeof POI_CATEGORY_META !== "undefined" && POI_CATEGORY_META[displayCat]) || {
      icon: "📍",
      label: "地標"
    };
  const catIcon = typeof getPoiCategoryIcon === "function" ? getPoiCategoryIcon(displayCat, p) : catMeta.icon;
  const catLabel = typeof getPoiCategoryLabel === "function" ? getPoiCategoryLabel(displayCat) : catMeta.label;
  const dups = dupPoiNames instanceof Set ? dupPoiNames : getDuplicatePoiNameSet();
  const isDup = dups.has(String(p.name || "").trim());
  const locStr = typeof formatPoiLocationText === "function" ? formatPoiLocationText(p) : `${p.countyName || ""}${p.townName || ""}`;
  const locPrefix = isDup && locStr ? `${locStr} · ` : "";
  const displayName = `${locPrefix}${p.name}`;
  return {
    kind: "poi",
    poiCategory: displayCat,
    id: `poi:${p.id}`,
    rawId: p.id,
    promptTitle: `${catIcon} 請在地圖上標出：${displayName}`,
    shortLabel: isDup ? displayName : (p.shortName || p.name),
    categoryLabel: catLabel,
    badgeText: `${catIcon} ${catLabel}`,
    lat: Number(p.lat),
    lng: Number(p.lng),
    ref: p
  };
}

function buildPinDropCandidatePool() {
  if (typeof syncLegacyQuizTargetMode === "function") {
    syncLegacyQuizTargetMode();
  }
  const pool = [];
  if (state.regionQuizEnabled) {
    if (state.difficulty === "county_only") {
      const counties = typeof getScopeCounties === "function" ? getScopeCounties() : [];
      counties.forEach((c) => {
        const item = buildPinDropTargetFromCounty(c);
        if (item) pool.push(item);
      });
    } else {
      const towns = typeof getScopeTowns === "function" ? getScopeTowns() : [];
      const dupTowns = getDuplicateTownNameSet();
      towns.forEach((t) => {
        const item = buildPinDropTargetFromTown(t, dupTowns);
        if (item) pool.push(item);
      });
    }
  }

  if (state.stationQuizEnabled && state.quizStationLines && state.quizStationLines.size > 0 && typeof getActiveQuizStations === "function") {
    getActiveQuizStations().forEach((st) => {
      const item = buildPinDropTargetFromStation(st);
      if (item) pool.push(item);
    });
  }

  if (typeof hasAnyPoiQuizActive === "function" && hasAnyPoiQuizActive() && typeof getActiveQuizPois === "function") {
    const dupPois = getDuplicatePoiNameSet();
    getActiveQuizPois().forEach((p) => {
      const item = buildPinDropTargetFromPoi(p, dupPois);
      if (item) pool.push(item);
    });
  }

  return pool;
}

function shufflePinDropArray(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

// -------------------------------------------------------------------------
// 3. LEAFLET OVERLAY MANAGEMENT (pinDropLayerGroup)
// -------------------------------------------------------------------------
function ensurePinDropLayerGroup() {
  if (typeof map === "undefined" || !map || typeof L === "undefined") return null;
  if (!pinDropLayerGroup) {
    pinDropLayerGroup = L.layerGroup().addTo(map);
  } else if (typeof map.hasLayer === "function" && !map.hasLayer(pinDropLayerGroup)) {
    pinDropLayerGroup.addTo(map);
  }
  return pinDropLayerGroup;
}

function clearPinDropLayers() {
  if (pinPreviewMarker) {
    try { pinPreviewMarker.remove(); } catch (_) {}
    pinPreviewMarker = null;
  }
  if (pinTargetRevealLayer) {
    try { pinTargetRevealLayer.remove(); } catch (_) {}
    pinTargetRevealLayer = null;
  }
  if (pinDashPolyline) {
    try { pinDashPolyline.remove(); } catch (_) {}
    pinDashPolyline = null;
  }
  if (pinMidpointMarker) {
    try { pinMidpointMarker.remove(); } catch (_) {}
    pinMidpointMarker = null;
  }
  if (pinDropLayerGroup && typeof pinDropLayerGroup.clearLayers === "function") {
    pinDropLayerGroup.clearLayers();
  }
}

function renderPinDropPreviewPin(lat, lng) {
  const group = ensurePinDropLayerGroup();
  if (!group || typeof L === "undefined") return null;

  if (pinPreviewMarker && typeof pinPreviewMarker.setLatLng === "function") {
    pinPreviewMarker.setLatLng([lat, lng]);
    return pinPreviewMarker;
  }

  const wrap = document.createElement("div");
  wrap.className = "pindrop-preview-pin";
  const pulse = document.createElement("span");
  pulse.className = "pindrop-preview-pin-pulse";
  const head = document.createElement("span");
  head.className = "pindrop-preview-pin-head";
  head.textContent = "📍";
  wrap.appendChild(pulse);
  wrap.appendChild(head);

  const icon = L.divIcon({
    className: "pindrop-pin-icon-wrapper",
    html: wrap,
    iconSize: [34, 34],
    iconAnchor: [17, 30]
  });

  pinPreviewMarker = L.marker([lat, lng], {
    icon,
    interactive: false,
    keyboard: false,
    zIndexOffset: 950
  }).addTo(group);

  return pinPreviewMarker;
}

function ensurePinDropHistoryLayerGroup() {
  if (typeof map === "undefined" || !map || typeof L === "undefined") return null;
  if (!pinDropHistoryLayerGroup) {
    pinDropHistoryLayerGroup = L.layerGroup().addTo(map);
  } else if (typeof map.hasLayer === "function" && !map.hasLayer(pinDropHistoryLayerGroup)) {
    pinDropHistoryLayerGroup.addTo(map);
  }
  return pinDropHistoryLayerGroup;
}

function clearPinDropHistoryLayers() {
  if (pinDropHistoryLayerGroup && typeof pinDropHistoryLayerGroup.clearLayers === "function") {
    pinDropHistoryLayerGroup.clearLayers();
  }
}

function renderPinDropGuessedHistoryMarkers() {
  clearPinDropHistoryLayers();
  if (
    typeof state === "undefined" ||
    state.playMode !== "pin_drop" ||
    !state.pinDrop ||
    !Array.isArray(state.pinDrop.history)
  ) {
    return;
  }
  const isFinished = state.pinDrop.phase === "finished";
  if (state.pinDropHideGuessed !== false && !isFinished) {
    return;
  }
  const group = ensurePinDropHistoryLayerGroup();
  if (!group || typeof L === "undefined") return;
  const curTargetId =
    state.pinDrop.phase === "revealed" && state.pinDrop.currentTarget
      ? state.pinDrop.currentTarget.id
      : null;
  state.pinDrop.history.forEach((rec) => {
    if (!rec) return;
    if (!isFinished && rec.kind !== "poi" && rec.kind !== "station") return;
    if (curTargetId && rec.targetId === curTargetId) return;
    if (!Number.isFinite(rec.nearestLat) || !Number.isFinite(rec.nearestLng)) return;
    const dot = document.createElement("div");
    dot.className = isFinished
      ? "w-3 h-3 rounded-full bg-amber-400 border-2 border-white shadow-md"
      : "w-2.5 h-2.5 rounded-full bg-sky-400/80 border border-sky-200 shadow";
    dot.title = rec.title || "";
    const icon = L.divIcon({
      className: "pindrop-history-dot-wrapper",
      html: dot,
      iconSize: isFinished ? [12, 12] : [10, 10],
      iconAnchor: isFinished ? [6, 6] : [5, 5]
    });
    const marker = L.marker([rec.nearestLat, rec.nearestLng], {
      icon,
      interactive: isFinished,
      keyboard: false,
      zIndexOffset: 900
    });
    if (isFinished) {
      const distTxt = rec.distanceKm === null ? "超時" : `${Number(rec.distanceKm).toFixed(1)} km`;
      marker.bindTooltip(`#${rec.round} ${rec.title} (${distTxt} · +${Number(rec.score || 0).toLocaleString()})`, {
        permanent: state.pinDrop.history.length <= 20,
        direction: "top",
        offset: [0, -8],
        className: "tw-st-tip-unlocked"
      });
    }
    marker.addTo(group);
  });
}

function isPinDropTargetPolygon(townObj) {
  if (
    typeof state === "undefined" ||
    state.playMode !== "pin_drop" ||
    !state.pinDrop ||
    state.pinDrop.phase !== "revealed" ||
    !state.pinDrop.currentTarget ||
    !townObj
  ) {
    return false;
  }
  const target = state.pinDrop.currentTarget;
  if (target.kind === "town") {
    return townObj.id === target.rawId;
  }
  if (target.kind === "county") {
    return townObj.countyName === target.rawId;
  }
  return false;
}

function isPinDropGuessedPolygon(townObj) {
  if (
    typeof state === "undefined" ||
    state.playMode !== "pin_drop" ||
    !state.pinDrop ||
    !Array.isArray(state.pinDrop.history) ||
    !townObj
  ) {
    return false;
  }
  if (state.pinDropHideGuessed !== false && state.pinDrop.phase !== "finished") {
    return false;
  }
  const curTargetId =
    state.pinDrop.phase === "revealed" && state.pinDrop.currentTarget
      ? state.pinDrop.currentTarget.id
      : null;
  for (let i = 0; i < state.pinDrop.history.length; i++) {
    const rec = state.pinDrop.history[i];
    if (!rec || (curTargetId && rec.targetId === curTargetId)) continue;
    if (rec.kind === "town" && rec.rawId === townObj.id) return true;
    if (rec.kind === "county" && rec.rawId === townObj.countyName) return true;
  }
  return false;
}

function renderPinDropTargetOutlinePreview(target) {
  const host = document.getElementById("pindrop-target-outline-preview");
  if (!host) return false;
  const shouldShow = Boolean(
    typeof state !== "undefined" &&
      state.playMode === "pin_drop" &&
      Boolean(state.pinDropShowTargetOutline) &&
      target &&
      (target.kind === "town" || target.kind === "county") &&
      target.ref &&
      target.ref.geojsonGeometry
  );
  if (!shouldShow) {
    host.classList.add("hidden");
    host.replaceChildren();
    return false;
  }
  const rings = collectGeoJsonRings(target.ref.geojsonGeometry, []);
  if (!rings.length) {
    host.classList.add("hidden");
    host.replaceChildren();
    return false;
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let latSum = 0, latCnt = 0;
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    for (let i = 0; i < ring.length; i++) {
      const x = Number(ring[i][0]);
      const y = Number(ring[i][1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      latSum += y;
      latCnt++;
    }
  }
  if (latCnt === 0) {
    host.classList.add("hidden");
    host.replaceChildren();
    return false;
  }
  const cosLat = Math.cos(((latSum / latCnt) * Math.PI) / 180);
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    for (let i = 0; i < ring.length; i++) {
      const px = Number(ring[i][0]) * cosLat;
      const py = Number(ring[i][1]);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);
  const pad = 4;
  const box = 48;
  const scale = (box - pad * 2) / Math.max(spanX, spanY);
  const offX = (box - spanX * scale) / 2;
  const offY = (box - spanY * scale) / 2;
  const pathParts = [];
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    if (ring.length < 3) continue;
    let seg = "";
    for (let i = 0; i < ring.length; i++) {
      const sx = offX + (Number(ring[i][0]) * cosLat - minX) * scale;
      const sy = box - (offY + (Number(ring[i][1]) - minY) * scale);
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
      seg += `${i === 0 ? "M" : "L"}${sx.toFixed(1)},${sy.toFixed(1)}`;
    }
    if (seg) pathParts.push(`${seg}Z`);
  }
  if (!pathParts.length) {
    host.classList.add("hidden");
    host.replaceChildren();
    return false;
  }
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${box} ${box}`);
  svg.setAttribute("class", "w-full h-full");
  svg.setAttribute("aria-hidden", "true");
  const pathEl = document.createElementNS(svgNS, "path");
  pathEl.setAttribute("d", pathParts.join(" "));
  pathEl.setAttribute("fill", "rgba(251, 191, 36, 0.22)");
  pathEl.setAttribute("stroke", "#fcd34d");
  pathEl.setAttribute("stroke-width", "1.6");
  pathEl.setAttribute("stroke-linejoin", "round");
  svg.appendChild(pathEl);
  host.replaceChildren(svg);
  host.classList.remove("hidden");
  return true;
}

function renderPinDropRevealLayers(target, record) {
  const group = ensurePinDropLayerGroup();
  if (!group || typeof L === "undefined" || !target || !record) return;

  const hasGuess = Number.isFinite(record.guessLat) && Number.isFinite(record.guessLng);
  const packMv = typeof getActivePackMapView === "function" ? getActivePackMapView() : null;
  const useWorldWrap = Boolean(packMv && packMv.worldCopyJump);
  const displayGuessLng = hasGuess ? record.guessLng : record.nearestLng;
  const displayNearestLng =
    useWorldWrap && hasGuess && typeof getClosestWrappedLng === "function"
      ? getClosestWrappedLng(record.nearestLng, displayGuessLng)
      : record.nearestLng;
  const targetLngShift = displayNearestLng - record.nearestLng;

  // 1. Target highlight (polygon style refresh for admin areas; glowing emerald marker for point targets)
  if (target.kind === "town" || target.kind === "county") {
    if (typeof refreshAllPolygonStyles === "function") {
      refreshAllPolygonStyles();
    }
  } else {
    const tWrap = document.createElement("div");
    tWrap.className = "pindrop-target-reveal-pin";
    const tCore = document.createElement("span");
    tCore.className = "pindrop-target-reveal-core";
    tCore.textContent = "🎯";
    const tLbl = document.createElement("span");
    tLbl.className = "pindrop-target-reveal-label";
    tLbl.textContent = target.shortLabel;
    tWrap.appendChild(tCore);
    tWrap.appendChild(tLbl);

    const tIcon = L.divIcon({
      className: "pindrop-pin-icon-wrapper",
      html: tWrap,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });
    pinTargetRevealLayer = L.marker([target.lat, target.lng + targetLngShift], {
      icon: tIcon,
      interactive: false,
      keyboard: false,
      zIndexOffset: 940
    }).addTo(group);
  }

  // 2. Amber dashed polyline from player's guess to nearest boundary point / target point
  if (hasGuess) {
    pinDashPolyline = L.polyline(
      [
        [record.guessLat, displayGuessLng],
        [record.nearestLat, displayNearestLng]
      ],
      {
        renderer: typeof canvasRenderer !== "undefined" && canvasRenderer ? canvasRenderer : undefined,
        color: "#f59e0b",
        weight: 3,
        dashArray: "8, 6",
        opacity: 0.95,
        interactive: false
      }
    ).addTo(group);
  }

  // 3. Midpoint pill badge showing distance km & score (floated above midpoint so it never covers pins)
  const midLat = hasGuess ? (record.guessLat + record.nearestLat) / 2 : target.lat;
  const midLng = hasGuess ? (displayGuessLng + displayNearestLng) / 2 : target.lng + targetLngShift;
  const pill = document.createElement("div");
  pill.className = record.inside
    ? "pindrop-midpoint-pill pindrop-midpoint-perfect"
    : "pindrop-midpoint-pill";
  const bonusStr = Number(record.speedBonus) > 0 ? ` (含⚡+${Number(record.speedBonus).toLocaleString()})` : "";
  if (!hasGuess && record.timedOut) {
    pill.textContent = `⌛ 超時未標記 · +0 分`;
  } else if (record.inside && (target.kind === "town" || target.kind === "county")) {
    pill.textContent = `🎯 命中境內！0.0 km · +${record.score.toLocaleString()} 分${bonusStr}`;
  } else if (record.inside) {
    pill.textContent = `🎯 精準命中！${record.distanceKm.toFixed(2)} km · +${record.score.toLocaleString()} 分${bonusStr}`;
  } else {
    pill.textContent = `${record.distanceKm.toFixed(1)} km · +${record.score.toLocaleString()} 分${bonusStr}`;
  }

  const pillIcon = L.divIcon({
    className: "pindrop-midpoint-icon-wrapper",
    html: pill,
    iconSize: [210, 28],
    iconAnchor: [105, 38]
  });
  pinMidpointMarker = L.marker([midLat, midLng], {
    icon: pillIcon,
    interactive: false,
    keyboard: false,
    zIndexOffset: 960
  }).addTo(group);

  // 4. Auto fitBounds framing player pin + target (snappy 0.25s)
  if (typeof map !== "undefined" && map && typeof L.latLngBounds === "function") {
    const frameBounds = hasGuess
      ? L.latLngBounds([record.guessLat, displayGuessLng], [record.nearestLat, displayNearestLng])
      : L.latLngBounds([target.lat, target.lng + targetLngShift], [target.lat, target.lng + targetLngShift]);
    const refObj = target.ref;
    if (refObj) {
      const tb =
        refObj.mainBounds && typeof refObj.mainBounds.isValid === "function" && refObj.mainBounds.isValid()
          ? refObj.mainBounds
          : refObj.bounds && typeof refObj.bounds.isValid === "function" && refObj.bounds.isValid()
          ? refObj.bounds
          : null;
      if (tb) {
        if (targetLngShift !== 0) {
          const sw = tb.getSouthWest();
          const ne = tb.getNorthEast();
          frameBounds.extend([sw.lat, sw.lng + targetLngShift]);
          frameBounds.extend([ne.lat, ne.lng + targetLngShift]);
        } else {
          frameBounds.extend(tb);
        }
      } else if (Number.isFinite(target.lat) && Number.isFinite(target.lng)) {
        frameBounds.extend([target.lat, target.lng + targetLngShift]);
      }
    }
    if (frameBounds.isValid()) {
      const maxZ = target.kind === "county" ? 10 : 12;
      map.fitBounds(frameBounds.pad(0.18), { padding: [60, 60], maxZoom: maxZ, animate: true, duration: 0.25 });
    }
  }
}

// -------------------------------------------------------------------------
// 4. ANTI-SPOILER ENVIRONMENT & STATE MACHINE
// -------------------------------------------------------------------------
function isPinDropPlayMode(pm = typeof state !== "undefined" ? state.playMode : "free") {
  return pm === "pin_drop";
}

function isPinDropPlacing() {
  return Boolean(
    typeof state !== "undefined" &&
      state.playMode === "pin_drop" &&
      state.pinDrop &&
      state.pinDrop.phase === "placing"
  );
}

function syncPinDropLayerLockUI() {
  const isPin = typeof state !== "undefined" && state.playMode === "pin_drop";
  const locked = Boolean(isPin && state.pinDropLockBaseLayer);
  const switcher = document.getElementById("layer-switcher-pill");
  const badge = document.getElementById("layer-lock-badge");

  if (switcher) {
    switcher.classList.toggle("opacity-60", locked);
  }
  if (badge) {
    if (locked) {
      const layerNames = { satellite: "衛星", terrain: "地形", vector: "純輪廓" };
      const lbl = layerNames[state.pinDropBaseLayer || "satellite"] || "底圖";
      badge.className = "apple-glass-pill px-2.5 py-1 rounded-xl text-[11px] font-bold text-rose-300 border border-rose-500/40 pointer-events-auto";
      badge.textContent = `🔒 強制${lbl}`;
      badge.classList.remove("hidden");
    } else if (state.p2pLayerRule !== "locked") {
      badge.classList.add("hidden");
    }
  }
}

function syncPinDropDoubleClickZoom() {
  if (typeof map === "undefined" || !map || !map.doubleClickZoom) return;
  const shouldDisableZoom = Boolean(
    typeof state !== "undefined" &&
      state &&
      state.playMode === "pin_drop" &&
      state.pinDropDoubleClickSubmit === true
  );
  if (shouldDisableZoom && typeof map.doubleClickZoom.disable === "function") {
    map.doubleClickZoom.disable();
  } else if (!shouldDisableZoom && typeof map.doubleClickZoom.enable === "function") {
    map.doubleClickZoom.enable();
  }
}

function ensurePinDropEnvironment() {
  if (typeof state === "undefined" || state.playMode !== "pin_drop") return;

  if (state.pinDropSavedBaseLayer === null) {
    const cur = state.mapLayer || "vector";
    state.pinDropSavedBaseLayer = ["vector", "terrain", "satellite"].includes(cur) ? cur : "vector";
  }
  if (state.pinDropSavedDistrictBorders === null) {
    state.pinDropSavedDistrictBorders = Boolean(state.showDistrictBorders);
  }

  // 1. Force label-free basemap (default: satellite; preserves player's last chosen basemap across rounds)
  const desiredBase = ["vector", "terrain", "satellite"].includes(state.pinDropBaseLayer)
    ? state.pinDropBaseLayer
    : "satellite";
  state.pinDropBaseLayer = desiredBase;
  if (state.mapLayer !== desiredBase) {
    if (typeof setMapBaseLayer === "function") {
      setMapBaseLayer(desiredBase, true);
    } else {
      state.mapLayer = desiredBase;
    }
  }
  syncPinDropLayerLockUI();

  // 2. Show township district borders by default unless explicitly toggled off in Pin-Drop settings
  const showBorders = Boolean(state.pinDropShowBorders);
  if (typeof window !== "undefined" && typeof window.setDistrictBordersVisible === "function") {
    window.setDistrictBordersVisible(showBorders, true);
  } else {
    state.showDistrictBorders = showBorders;
  }
  syncPinDropDoubleClickZoom();
  if (typeof renderDisputedBordersLayer === "function") {
    renderDisputedBordersLayer();
  }

  // 3. Hide floating hover tooltips & declutter non-applicable Free-Mode toolbar/dashboard controls
  const tipEl = document.getElementById("floating-tip-popover");
  if (tipEl) tipEl.classList.add("hidden");
  const hoverTip = document.getElementById("hover-tip");
  if (hoverTip) {
    hoverTip.classList.add("hidden");
    hoverTip.textContent = "";
  }
  document.getElementById("map-rail-control-pill")?.classList.add("hidden");
  document.getElementById("btn-leader-mode")?.classList.add("hidden");
  document.getElementById("multi-category-progress-bars")?.classList.add("hidden");
  document.getElementById("quick-zoom-counties-section")?.classList.add("hidden");

  // 4. Refresh overlays so labels, station dots, and POI pins are hidden during pin_drop
  if (typeof updateRoadAndRailwayTileOverlays === "function") {
    updateRoadAndRailwayTileOverlays();
  }
  if (typeof refreshPoiMapLayer === "function") {
    refreshPoiMapLayer();
  }
  renderPinDropGuessedHistoryMarkers();
  if (typeof refreshAllPolygonStyles === "function") {
    refreshAllPolygonStyles();
  }
}

function restorePinDropEnvironment() {
  cancelPinDropAutoNext();
  if (typeof stopQuestionCountdown === "function") stopQuestionCountdown();
  clearPinDropLayers();
  clearPinDropHistoryLayers();
  document.getElementById("pindrop-target-outline-preview")?.classList.add("hidden");
  if (typeof state === "undefined") return;

  if (state.pinDrop) {
    state.pinDrop.active = false;
    state.pinDrop.phase = "idle";
    state.pinDrop.currentTarget = null;
    state.pinDrop.guessLatLng = null;
    state.pinDrop.lastReveal = null;
  }

  document.getElementById("modal-pindrop-summary")?.classList.add("hidden");
  document.getElementById("pindrop-dock-bar")?.classList.add("hidden");
  document.getElementById("answer-form")?.classList.remove("hidden");
  document.getElementById("input-occludable-footer")?.classList.remove("hidden");
  document.getElementById("map-rail-control-pill")?.classList.remove("hidden");
  document.getElementById("btn-leader-mode")?.classList.remove("hidden");
  document.getElementById("multi-category-progress-bars")?.classList.remove("hidden");
  document.getElementById("quick-zoom-counties-section")?.classList.remove("hidden");
  if (state.p2pLayerRule !== "locked") {
    document.getElementById("layer-switcher-pill")?.classList.remove("opacity-60");
    document.getElementById("layer-lock-badge")?.classList.add("hidden");
  }

  if (state.pinDropSavedBaseLayer !== null) {
    const prevBase = state.pinDropSavedBaseLayer;
    state.pinDropSavedBaseLayer = null;
    if (typeof setMapBaseLayer === "function") {
      setMapBaseLayer(prevBase, true);
    } else {
      state.mapLayer = prevBase;
    }
  }

  if (state.pinDropSavedDistrictBorders !== null) {
    const prevBorders = Boolean(state.pinDropSavedDistrictBorders);
    state.pinDropSavedDistrictBorders = null;
    if (typeof window !== "undefined" && typeof window.setDistrictBordersVisible === "function") {
      window.setDistrictBordersVisible(prevBorders, true);
    } else {
      state.showDistrictBorders = prevBorders;
    }
  }

  resetPinDropViewportToFullView();
  if (typeof map !== "undefined" && map && map.doubleClickZoom && typeof map.doubleClickZoom.enable === "function") {
    map.doubleClickZoom.enable();
  }
  if (typeof updateRoadAndRailwayTileOverlays === "function") updateRoadAndRailwayTileOverlays();
  if (typeof refreshPoiMapLayer === "function") refreshPoiMapLayer();
  if (typeof renderDisputedBordersLayer === "function") renderDisputedBordersLayer();
  if (typeof refreshAllPolygonStyles === "function") refreshAllPolygonStyles();
  if (typeof updateScoreAndProgressUI === "function") updateScoreAndProgressUI();
  if (typeof setFeedback === "function") {
    setFeedback("已切回自由輸入模式，請開始作答！", "info");
  }
}

function resetPinDropViewportToFullView() {
  if (typeof map === "undefined" || !map) return;
  const pack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  const mv = pack && pack.mapView ? pack.mapView : null;
  const packBounds =
    mv && mv.fullViewBounds
      ? L.latLngBounds(mv.fullViewBounds)
      : (!pack || pack.id === "tw_modern") && typeof TAIWAN_FULL_VIEW_BOUNDS !== "undefined"
      ? TAIWAN_FULL_VIEW_BOUNDS
      : null;
  if (packBounds && typeof map.fitBounds === "function") {
    map.fitBounds(packBounds, { padding: [20, 20], animate: false });
  } else if (mv && Array.isArray(mv.center) && typeof map.setView === "function") {
    map.setView(mv.center, Number.isFinite(mv.defaultZoom) ? mv.defaultZoom : 3, { animate: false });
  }
}

function startPinDropGame() {
  if (typeof state === "undefined") return false;
  state.playMode = "pin_drop";
  document.getElementById("modal-pindrop-summary")?.classList.add("hidden");
  if (typeof syncHistoricalBasemapControlUI === "function") syncHistoricalBasemapControlUI();
  if (typeof renderDisputedBordersLayer === "function") renderDisputedBordersLayer();
  if (typeof syncStudyModeUI === "function") syncStudyModeUI();

  const pool = buildPinDropCandidatePool();
  if (pool.length === 0) {
    const activeGroups = typeof getActiveGroups === "function" ? getActiveGroups() : TAIWAN_ADMIN_DATA;
    const activeItems = typeof getActiveItems === "function" ? getActiveItems() : ALL_TOWNS;
    if (typeof setFeedback === "function") {
      setFeedback("⚠️ 目前未啟用任何題庫，已自動載入全部區域題庫！", "warn");
    }
    state.regionQuizEnabled = true;
    state.selectedCounties = new Set(activeGroups.map((c) => c.name));
    state.selectedTownIds = new Set(activeItems.map((t) => t.id));
  }

  const activePool = buildPinDropCandidatePool();
  const shuffled = shufflePinDropArray(activePool);
  const cfgRounds = Number.isFinite(Number(state.pinDropRounds)) ? Number(state.pinDropRounds) : 10;
  const totalRounds = cfgRounds === 0 ? 0 : Math.min(Math.max(1, cfgRounds), Math.max(1, shuffled.length));
  const queue = totalRounds > 0 ? shuffled.slice(0, totalRounds) : shuffled;

  clearPinDropHistoryLayers();
  state.pinDrop = {
    active: true,
    totalRounds,
    currentRound: 0,
    phase: "idle",
    queue,
    currentTarget: null,
    guessLatLng: null,
    lastReveal: null,
    history: [],
    totalScore: 0
  };

  ensurePinDropEnvironment();
  beginPinDropRound();
  return true;
}

function beginPinDropRound() {
  if (!state.pinDrop || !state.pinDrop.active) return false;

  cancelPinDropAutoNext();
  clearPinDropLayers();
  state.pinDrop.guessLatLng = null;
  state.pinDrop.lastReveal = null;

  if (state.pinDrop.queue.length === 0) {
    if (state.pinDrop.totalRounds === 0) {
      const refilled = shufflePinDropArray(buildPinDropCandidatePool());
      if (refilled.length === 0) {
        finishPinDropGame();
        return false;
      }
      state.pinDrop.queue.push(...refilled);
    } else {
      finishPinDropGame();
      return false;
    }
  }

  const nextTarget = state.pinDrop.queue.shift();
  state.pinDrop.currentRound += 1;
  state.pinDrop.currentTarget = nextTarget;
  state.pinDrop.phase = "placing";

  // Strictly reset viewport to full view at the start of every new round
  resetPinDropViewportToFullView();
  ensurePinDropEnvironment();
  updatePinDropBannerAndDockUI();
  if (typeof startQuestionCountdown === "function") {
    if (state.questionCountdownEnabled) startQuestionCountdown();
    else if (typeof stopQuestionCountdown === "function") stopQuestionCountdown();
  }
  if (typeof updateScoreAndProgressUI === "function") {
    updateScoreAndProgressUI();
  }
  if (typeof setFeedback === "function") {
    const isNormalCd = state.questionCountdownMode === "normal";
    const rushNote = state.questionCountdownEnabled
      ? isNormalCd
        ? `（⏳ ${state.questionCountdownSec || 15}秒一般倒數 · GeoGuessr 距離計分）`
        : `（⚡ ${state.questionCountdownSec || 15}秒倒數搶答${state.pinDropCountdownBonus !== false ? " · 越快越多加成" : ""}）`
      : "";
    const actionHint = state.pinDropDoubleClickSubmit
      ? "點擊地圖放預覽圖釘或雙擊直接送出"
      : "點擊地圖放預覽圖釘後按確認（雙擊可放大）";
    setFeedback(`📍 第 ${state.pinDrop.currentRound} 題：${actionHint}${rushNote}`, "info");
  }
  return true;
}

function handlePinDropMapDoubleClick(latlng) {
  if (typeof state === "undefined" || state.playMode !== "pin_drop") return false;
  if (state.pinDropDoubleClickSubmit !== true) return false;
  if (state.role === "spectator" || !state.pinDrop || state.pinDrop.phase !== "placing") return false;
  if (!handlePinDropMapClick(latlng)) return false;
  return confirmPinDropGuess();
}

function handlePinDropMapClick(latlng) {
  if (typeof state === "undefined" || state.playMode !== "pin_drop") return false;
  if (state.role === "spectator" || !state.pinDrop || state.pinDrop.phase !== "placing") return false;
  if (!latlng) return false;

  const lat = Number(latlng.lat ?? (Array.isArray(latlng) ? latlng[0] : NaN));
  const lng = Number(latlng.lng ?? (Array.isArray(latlng) ? latlng[1] : NaN));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;

  if (!state.timerRunning && state.elapsedSec === 0 && typeof startTimer === "function") {
    startTimer();
  }

  state.pinDrop.guessLatLng = { lat, lng };
  renderPinDropPreviewPin(lat, lng);
  updatePinDropBannerAndDockUI();
  if (typeof setFeedback === "function") {
    const dispLng =
      (lng > 180 || lng < -180) && typeof normalizeWorldLng === "function"
        ? normalizeWorldLng(lng)
        : lng;
    setFeedback(
      `📍 已放置預覽標記 (${lat.toFixed(4)}°N, ${dispLng.toFixed(4)}°E)，可微調或按「確認標記」送出！`,
      "info"
    );
  }
  return true;
}

function handlePinDropCountdownTimeout() {
  if (typeof state === "undefined" || state.playMode !== "pin_drop" || !state.pinDrop) return false;
  if (state.pinDrop.phase !== "placing" || !state.pinDrop.currentTarget) return false;

  if (state.pinDrop.guessLatLng) {
    return confirmPinDropGuess({ timedOut: true, remainingMs: 0 });
  }

  const target = state.pinDrop.currentTarget;
  if (typeof stopQuestionCountdown === "function") stopQuestionCountdown();
  const record = {
    round: state.pinDrop.currentRound,
    targetId: target.id,
    rawId: target.rawId,
    kind: target.kind,
    poiCategory: target.poiCategory || null,
    title: target.shortLabel,
    promptTitle: target.promptTitle,
    guessLat: null,
    guessLng: null,
    nearestLat: target.lat,
    nearestLng: target.lng,
    inside: false,
    distanceKm: null,
    baseScore: 0,
    speedBonus: 0,
    score: 0,
    timedOut: true
  };

  state.pinDrop.phase = "revealed";
  state.pinDrop.lastReveal = record;
  state.pinDrop.history.push(record);

  if (state.stats) {
    state.stats.totalAttempts++;
    state.stats.wrongAttempts++;
    state.stats.streak = 0;
  }
  if (typeof playTone === "function") playTone("error");

  renderPinDropRevealLayers(target, record);
  updatePinDropBannerAndDockUI();
  if (typeof updateScoreAndProgressUI === "function") updateScoreAndProgressUI();
  if (typeof setFeedback === "function") {
    const modePrefix = state.questionCountdownMode === "normal" ? "⌛ 倒數時間到" : "⌛ 搶答時間到";
    setFeedback(`${modePrefix}！未標記座標 · 0 分（視同 Pass，目標：【${target.shortLabel}】）`, "error");
  }
  schedulePinDropAutoNext(2000);
  return true;
}

function confirmPinDropGuess(opts = {}) {
  if (typeof state === "undefined" || state.playMode !== "pin_drop" || !state.pinDrop) return false;
  if (state.pinDrop.phase !== "placing" || !state.pinDrop.currentTarget || !state.pinDrop.guessLatLng) {
    return false;
  }

  const timedOut = Boolean(opts && opts.timedOut);
  const totalMs =
    (state.questionTimer && Number(state.questionTimer.totalMs)) ||
    (Math.max(5, parseInt(state.questionCountdownSec, 10) || 15) * 1000);
  const remainingMs = timedOut
    ? 0
    : typeof opts.remainingMs === "number"
    ? opts.remainingMs
    : typeof getQuestionCountdownRemainingMs === "function"
    ? getQuestionCountdownRemainingMs()
    : 0;
  if (typeof stopQuestionCountdown === "function") stopQuestionCountdown();

  const target = state.pinDrop.currentTarget;
  const guess = state.pinDrop.guessLatLng;
  const scaleKm = getPinDropScaleKm(target);
  const perfectRadiusKm = getPinDropPerfectRadiusKm(target);

  let distRes;
  if ((target.kind === "town" || target.kind === "county") && target.ref && target.ref.geojsonGeometry) {
    distRes = computeDistanceToGeoJson(guess.lat, guess.lng, target.ref.geojsonGeometry);
  } else {
    const dKm = haversineDistanceKm(guess.lat, guess.lng, target.lat, target.lng);
    distRes = {
      inside: dKm <= perfectRadiusKm,
      distanceKm: dKm,
      nearestLat: target.lat,
      nearestLng: target.lng
    };
  }

  const baseScore = distRes.inside
    ? 5000
    : computePinDropScore(distRes.distanceKm, scaleKm, perfectRadiusKm);
  const speedBonus =
    !timedOut && isPinDropCountdownBonusActive()
      ? computePinDropCountdownBonus(baseScore, remainingMs, totalMs, true)
      : 0;
  const score = baseScore + speedBonus;

  const record = {
    round: state.pinDrop.currentRound,
    targetId: target.id,
    rawId: target.rawId,
    kind: target.kind,
    poiCategory: target.poiCategory || null,
    title: target.shortLabel,
    promptTitle: target.promptTitle,
    guessLat: guess.lat,
    guessLng: guess.lng,
    nearestLat: distRes.nearestLat,
    nearestLng: distRes.nearestLng,
    inside: Boolean(distRes.inside),
    distanceKm: Number(distRes.distanceKm),
    baseScore: Number(baseScore),
    speedBonus: Number(speedBonus),
    score: Number(score),
    timedOut
  };

  state.pinDrop.phase = "revealed";
  state.pinDrop.totalScore += record.score;
  state.pinDrop.lastReveal = record;
  state.pinDrop.history.push(record);

  if (state.stats) {
    state.stats.totalAttempts++;
    if (record.baseScore >= 2500) {
      state.stats.correctAttempts++;
      state.stats.streak++;
      if (state.stats.streak > state.stats.maxStreak) {
        state.stats.maxStreak = state.stats.streak;
      }
    } else {
      state.stats.streak = 0;
    }
  }

  if (typeof playTone === "function") {
    playTone(record.baseScore >= 4500 ? "tier" : record.baseScore >= 2000 ? "unlock" : "error");
  }

  renderPinDropRevealLayers(target, record);
  updatePinDropBannerAndDockUI();
  if (typeof updateScoreAndProgressUI === "function") {
    updateScoreAndProgressUI();
  }

  if (typeof setFeedback === "function") {
    const isPolyTarget = target.kind === "town" || target.kind === "county";
    const bonusTxt = record.speedBonus > 0 ? `（含倒數加成 ⚡+${record.speedBonus.toLocaleString()}）` : "";
    const prefixTxt = timedOut ? "⌛ 時間到自動送出 · " : "";
    const msg = record.inside
      ? isPolyTarget
        ? `${prefixTxt}🎯 滿分命中【${target.shortLabel}】境內！距離 0.0 km · +${record.score.toLocaleString()} 分${bonusTxt}`
        : `${prefixTxt}🎯 精準命中【${target.shortLabel}】！距離 ${record.distanceKm.toFixed(2)} km · +${record.score.toLocaleString()} 分${bonusTxt}`
      : isPolyTarget
      ? `${prefixTxt}📏 揭曉【${target.shortLabel}】：距離最近邊界 ${record.distanceKm.toFixed(1)} km · +${record.score.toLocaleString()} 分${bonusTxt}`
      : `${prefixTxt}📏 揭曉【${target.shortLabel}】：距離 ${record.distanceKm.toFixed(1)} km · +${record.score.toLocaleString()} 分${bonusTxt}`;
    setFeedback(msg, record.baseScore >= 3500 ? "success" : "tier");
  }
  schedulePinDropAutoNext(2000);
  return true;
}

function nextPinDropRound() {
  cancelPinDropAutoNext();
  if (typeof state === "undefined" || state.playMode !== "pin_drop" || !state.pinDrop) return false;
  if (state.pinDrop.phase !== "revealed") return false;

  const isLastFixedRound =
    state.pinDrop.totalRounds > 0 && state.pinDrop.currentRound >= state.pinDrop.totalRounds;
  if (isLastFixedRound) {
    return finishPinDropGame();
  }
  return beginPinDropRound();
}

function getPinDropGradeInfo(pctNum) {
  const p = Number.isFinite(Number(pctNum)) ? Number(pctNum) : 0;
  if (p >= 96) return { grade: "SSS", color: "text-amber-300" };
  if (p >= 90) return { grade: "SS", color: "text-amber-300" };
  if (p >= 82) return { grade: "S", color: "text-emerald-300" };
  if (p >= 70) return { grade: "A", color: "text-sky-300" };
  if (p >= 55) return { grade: "B", color: "text-indigo-300" };
  if (p >= 40) return { grade: "C", color: "text-slate-200" };
  if (p >= 25) return { grade: "D", color: "text-orange-300" };
  return { grade: "F", color: "text-rose-400" };
}

function computePinDropSummaryStats() {
  const pd = (typeof state !== "undefined" && state.pinDrop) || { history: [], totalScore: 0, totalRounds: 10 };
  const history = Array.isArray(pd.history) ? pd.history : [];
  const roundsPlayed = history.length;
  const totalRounds = Number(pd.totalRounds || 0);
  const totalScore = Number(pd.totalScore || 0);
  const totalSpeedBonus = history.reduce((acc, r) => acc + Number(r.speedBonus || 0), 0);
  const maxPerRound = getPinDropMaxRoundScore(history);
  const maxPossibleScore = (totalRounds > 0 ? totalRounds : Math.max(1, roundsPlayed)) * maxPerRound;
  const pctNum = maxPossibleScore > 0 ? Math.min(100, (totalScore / maxPossibleScore) * 100) : 0;
  const validDistRounds = history.filter((r) => Number.isFinite(Number(r.distanceKm)) && r.distanceKm !== null);
  const avgDist =
    validDistRounds.length > 0
      ? validDistRounds.reduce((acc, r) => acc + Number(r.distanceKm || 0), 0) / validDistRounds.length
      : 0;
  let bestRound = null;
  for (let i = 0; i < history.length; i++) {
    const r = history[i];
    if (
      !bestRound ||
      r.score > bestRound.score ||
      (r.score === bestRound.score &&
        Number.isFinite(r.distanceKm) &&
        (!Number.isFinite(bestRound.distanceKm) || r.distanceKm < bestRound.distanceKm))
    ) {
      bestRound = r;
    }
  }
  return {
    roundsPlayed,
    totalRounds,
    totalScore,
    totalSpeedBonus,
    maxPerRound,
    maxPossibleScore,
    pctNum,
    gradeInfo: getPinDropGradeInfo(pctNum),
    elapsedSec: typeof state !== "undefined" ? Number(state.elapsedSec || 0) : 0,
    averageDistanceKm: avgDist,
    bestRound,
    history
  };
}

function reopenPinDropSummaryModal() {
  const modal = document.getElementById("modal-pindrop-summary");
  if (modal) modal.classList.remove("hidden");
  document.getElementById("btn-reopen-settlement")?.classList.add("hidden");
  if (typeof syncModalBodyScrollLock === "function") syncModalBodyScrollLock();
}

function sharePinDropSummary() {
  const stats = computePinDropSummaryStats();
  const pack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  const packName = (pack && (pack.displayName || pack.shortLabel)) || "台灣地理";
  const roundText =
    stats.totalRounds > 0
      ? `${stats.roundsPlayed} / ${stats.totalRounds} 題`
      : `無盡模式 ${stats.roundsPlayed} 題`;
  const timeText = typeof formatTime === "function" ? formatTime(stats.elapsedSec) : `${stats.elapsedSec}s`;
  const bestText = stats.bestRound
    ? `${stats.bestRound.title} (${stats.bestRound.distanceKm === null ? "超時" : `${Number(stats.bestRound.distanceKm).toFixed(1)} km`} · +${stats.bestRound.score.toLocaleString()} 分)`
    : "尚無紀錄";
  const text = [
    `📍 【GeoMaster TW · ${packName} 標座標挑戰成績單】`,
    `🏆 評級：【${stats.gradeInfo.grade}】(${stats.pctNum.toFixed(1)}%)`,
    `📊 累積總分：${stats.totalScore.toLocaleString()} / ${stats.maxPossibleScore.toLocaleString()} 分 (${roundText})`,
    `⏱️ 總計耗時：${timeText}`,
    `📏 平均誤差：${stats.averageDistanceKm.toFixed(1)} km`,
    `🎯 最準一題：${bestText}`
  ].join("\n");
  if (typeof copyToClipboard === "function") {
    copyToClipboard(text);
  } else if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(text).catch(() => {});
  }
}

function finishPinDropGame(reason = "complete") {
  cancelPinDropAutoNext();
  if (typeof stopQuestionCountdown === "function") stopQuestionCountdown();
  if (typeof state === "undefined" || !state.pinDrop) return false;
  if (typeof stopTimer === "function") stopTimer();

  const wasPlacing = state.pinDrop.phase === "placing";
  state.pinDrop.phase = "finished";
  state.isGameOver = true;
  state.finished = true;
  if (typeof syncHistoricalBasemapControlUI === "function") syncHistoricalBasemapControlUI();
  if (typeof renderDisputedBordersLayer === "function") renderDisputedBordersLayer();
  if (wasPlacing) {
    clearPinDropLayers();
    state.pinDrop.guessLatLng = null;
  }

  const stats = computePinDropSummaryStats();
  const modal = document.getElementById("modal-pindrop-summary");
  const titleEl = document.getElementById("pindrop-summary-title");
  const modeBadgeEl = document.getElementById("pindrop-summary-mode-badge");
  const scoreEl = document.getElementById("pindrop-summary-total-score");
  const maxEl = document.getElementById("pindrop-summary-max-score");
  const pctEl = document.getElementById("pindrop-summary-pct");
  const gradeEl = document.getElementById("pindrop-summary-grade");
  const timeEl = document.getElementById("pindrop-summary-time");
  const avgEl = document.getElementById("pindrop-summary-avg-dist");
  const bestEl = document.getElementById("pindrop-summary-best-round");
  const listEl = document.getElementById("pindrop-summary-list");

  if (titleEl) {
    titleEl.textContent =
      reason === "timeout"
        ? "⏰ 時間到 · 標座標結算"
        : reason === "giveup"
        ? "🏁 標座標提前結算"
        : "🏆 給地名標座標 · 挑戰結算";
  }
  if (modeBadgeEl) {
    modeBadgeEl.textContent =
      stats.totalRounds > 0
        ? `${stats.totalRounds} 題挑戰 · 已完成 ${stats.roundsPlayed} / ${stats.totalRounds} 題`
        : `無盡模式 · 已完成 ${stats.roundsPlayed} 題`;
  }
  if (scoreEl) scoreEl.textContent = stats.totalScore.toLocaleString();
  if (maxEl) {
    const bonusNote = stats.totalSpeedBonus > 0 ? `（含⚡+${stats.totalSpeedBonus.toLocaleString()}）` : "";
    maxEl.textContent = `/ ${stats.maxPossibleScore.toLocaleString()} 分${bonusNote}`;
  }
  if (pctEl) pctEl.textContent = `${stats.pctNum.toFixed(1)}%`;
  if (gradeEl) {
    gradeEl.textContent = stats.gradeInfo.grade;
    gradeEl.className = `text-2xl sm:text-3xl font-black font-mono-num ${stats.gradeInfo.color}`;
  }
  if (timeEl) {
    timeEl.textContent = typeof formatTime === "function" ? formatTime(stats.elapsedSec) : "00:00";
  }
  if (avgEl) avgEl.textContent = `${stats.averageDistanceKm.toFixed(1)} km`;
  if (bestEl) {
    bestEl.textContent = stats.bestRound
      ? `${stats.bestRound.title} (${stats.bestRound.distanceKm === null ? "超時" : `${Number(stats.bestRound.distanceKm).toFixed(1)} km`} · +${stats.bestRound.score.toLocaleString()} 分)`
      : "尚無紀錄";
  }

  if (listEl) {
    listEl.replaceChildren();
    if (stats.history.length === 0) {
      const emptyEl = document.createElement("div");
      emptyEl.className = "text-xs text-slate-400 italic p-3 text-center rounded-xl bg-slate-950/60 border border-slate-800";
      emptyEl.textContent = "本局尚未完成任何作答題目。";
      listEl.appendChild(emptyEl);
    } else {
      const tpl = document.getElementById("tpl-pindrop-history-row");
      stats.history.forEach((item) => {
        const isPolyItem = item.kind === "town" || item.kind === "county";
        const distLabel =
          item.distanceKm === null
            ? "⌛ 超時"
            : item.inside
            ? isPolyItem
              ? "🎯 0.0 km (境內)"
              : `🎯 ${Number(item.distanceKm).toFixed(2)} km (精準)`
            : `${Number(item.distanceKm).toFixed(1)} km`;
        const scoreLabel =
          Number(item.speedBonus) > 0
            ? `+${item.score.toLocaleString()} (⚡+${item.speedBonus})`
            : `+${item.score.toLocaleString()} 分`;
        let row;
        if (tpl && tpl.content && tpl.content.firstElementChild) {
          row = tpl.content.firstElementChild.cloneNode(true);
          const rNum = row.querySelector(".pindrop-row-round");
          const rTitle = row.querySelector(".pindrop-row-title");
          const rDist = row.querySelector(".pindrop-row-dist");
          const rScore = row.querySelector(".pindrop-row-score");
          if (rNum) rNum.textContent = `#${item.round}`;
          if (rTitle) rTitle.textContent = item.title;
          if (rDist) rDist.textContent = distLabel;
          if (rScore) rScore.textContent = scoreLabel;
        } else {
          row = document.createElement("div");
          row.textContent = `#${item.round} ${item.title} · ${distLabel} · ${scoreLabel}`;
        }
        listEl.appendChild(row);
      });
    }
  }

  // Reveal ONLY already-guessed rounds on map for post-game review (never unseen queue items)
  renderPinDropGuessedHistoryMarkers();
  if (typeof refreshAllPolygonStyles === "function") {
    refreshAllPolygonStyles();
  }

  if (typeof playTone === "function") {
    playTone(reason === "complete" ? "tier" : "unlock");
  }

  if (modal) {
    modal.classList.remove("hidden");
  }
  document.getElementById("btn-reopen-settlement")?.classList.add("hidden");
  if (typeof syncModalBodyScrollLock === "function") {
    syncModalBodyScrollLock();
  }
  updatePinDropBannerAndDockUI();
  if (typeof updateScoreAndProgressUI === "function") {
    updateScoreAndProgressUI();
  }
  if (typeof setFeedback === "function") {
    const roundSummary =
      stats.totalRounds > 0
        ? `${stats.roundsPlayed}/${stats.totalRounds} 題`
        : `${stats.roundsPlayed} 題`;
    setFeedback(
      `🏁 標座標挑戰結算完成！共完成 ${roundSummary}，總分 ${stats.totalScore.toLocaleString()} / ${stats.maxPossibleScore.toLocaleString()} 分 (${stats.pctNum.toFixed(1)}% · ${stats.gradeInfo.grade})`,
      "tier"
    );
  }
  return true;
}

function exitPinDropMode() {
  if (typeof setPlayMode === "function") {
    setPlayMode("free");
  } else {
    state.playMode = "free";
    restorePinDropEnvironment();
  }
}

function setPinDropRounds(rounds) {
  const r = parseInt(rounds, 10);
  if (![0, 5, 10, 20].includes(r)) return;
  if (typeof canLocalModifyGameConfig === "function" && !canLocalModifyGameConfig()) return;
  state.pinDropRounds = r;
  if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
  if (state.playMode === "pin_drop") {
    if (typeof resetGame === "function") resetGame();
    else startPinDropGame();
  }
}

function setPinDropBaseLayer(layerKey) {
  if (!["vector", "terrain", "satellite"].includes(layerKey)) return;
  state.pinDropBaseLayer = layerKey;
  if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
  if (state.playMode === "pin_drop") {
    if (typeof setMapBaseLayer === "function") {
      setMapBaseLayer(layerKey, true);
    }
    syncPinDropLayerLockUI();
  }
}

function setPinDropLockBaseLayer(locked) {
  state.pinDropLockBaseLayer = Boolean(locked);
  if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
  if (state.playMode === "pin_drop") {
    ensurePinDropEnvironment();
  }
}

function setPinDropShowTargetOutline(visible) {
  state.pinDropShowTargetOutline = Boolean(visible);
  if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
  if (state.playMode === "pin_drop") {
    updatePinDropBannerAndDockUI();
  }
}

function setPinDropShowBorders(visible) {
  const nextVal = Boolean(visible);
  state.pinDropShowBorders = nextVal;
  if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
  if (state.playMode === "pin_drop") {
    if (typeof window !== "undefined" && typeof window.setDistrictBordersVisible === "function") {
      window.setDistrictBordersVisible(nextVal, true);
    } else {
      state.showDistrictBorders = nextVal;
      if (typeof refreshAllPolygonStyles === "function") refreshAllPolygonStyles();
    }
  }
}

function setPinDropHideGuessed(hidden) {
  state.pinDropHideGuessed = Boolean(hidden);
  if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
  if (state.playMode === "pin_drop") {
    renderPinDropGuessedHistoryMarkers();
    if (typeof refreshAllPolygonStyles === "function") refreshAllPolygonStyles();
  }
}

function setPinDropHideCounty(hidden) {
  state.pinDropHideCounty = Boolean(hidden);
  if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
  if (state.playMode === "pin_drop") {
    updatePinDropBannerAndDockUI();
  }
}

function setPinDropCountdownBonus(enabled) {
  state.pinDropCountdownBonus = Boolean(enabled);
  if (typeof syncConfigButtonsUI === "function") syncConfigButtonsUI();
  if (state.playMode === "pin_drop") {
    updatePinDropBannerAndDockUI();
    if (typeof updateScoreAndProgressUI === "function") updateScoreAndProgressUI();
  }
}

// -------------------------------------------------------------------------
// 5. UI SYNCHRONIZATION (Target Banner, Bottom Control Bar & Dashboard)
// -------------------------------------------------------------------------
function updatePinDropBannerAndDockUI() {
  if (typeof state === "undefined") return;
  const isPin = state.playMode === "pin_drop";
  const ansForm = document.getElementById("answer-form");
  const footerEl = document.getElementById("input-occludable-footer");
  const pinBar = document.getElementById("pindrop-dock-bar");

  const banner = document.getElementById("target-quiz-banner");
  const bannerDot = document.getElementById("target-banner-dot");
  const headerRow = document.getElementById("target-banner-header-row");
  const titleEl = document.getElementById("target-banner-title");
  const badgeEl = document.getElementById("target-hint-badge");
  const descEl = document.getElementById("target-banner-desc");
  const actionsEl = document.getElementById("target-banner-actions");

  if (!isPin) {
    if (pinBar) pinBar.classList.add("hidden");
    if (state.playMode !== "study") {
      if (ansForm) ansForm.classList.remove("hidden");
      if (footerEl) footerEl.classList.remove("hidden");
    }
    if (banner) {
      banner.classList.add("right-2", "px-3", "py-2", "sm:px-3.5", "sm:py-2.5");
      banner.classList.remove("right-auto", "w-fit", "max-w-[calc(100%-1rem)]", "px-3.5", "py-1.5", "sm:px-4", "sm:py-2");
    }
    if (bannerDot) bannerDot.classList.remove("hidden");
    if (headerRow) {
      headerRow.className = "text-xs font-bold text-amber-300 uppercase tracking-wider flex flex-wrap items-center gap-1.5";
    }
    if (titleEl) {
      titleEl.className = "whitespace-nowrap";
    }
    if (badgeEl) badgeEl.classList.remove("hidden");
    if (descEl) descEl.classList.remove("hidden");
    if (actionsEl) actionsEl.classList.remove("hidden");
    renderPinDropTargetOutlinePreview(null);
    return;
  }

  if (ansForm) ansForm.classList.add("hidden");
  if (footerEl) footerEl.classList.add("hidden");
  if (pinBar) pinBar.classList.remove("hidden");

  const pd = state.pinDrop || {};
  const target = pd.currentTarget;

  // Update compact target banner (#target-quiz-banner) — focus solely on place name
  if (banner) {
    const isFinished = pd.phase === "finished";
    if (isFinished || !target) {
      banner.classList.add("hidden");
      renderPinDropTargetOutlinePreview(null);
    } else {
      banner.classList.remove("hidden", "right-2", "px-3", "py-2", "sm:px-3.5", "sm:py-2.5");
      banner.classList.add("right-auto", "w-fit", "max-w-[calc(100%-1rem)]", "px-3.5", "py-1.5", "sm:px-4", "sm:py-2");
      if (bannerDot) bannerDot.classList.add("hidden");
      if (badgeEl) badgeEl.classList.add("hidden");
      if (descEl) descEl.classList.add("hidden");
      if (actionsEl) actionsEl.classList.add("hidden");
      if (headerRow) {
        headerRow.className = "flex flex-wrap items-center gap-2";
      }
      renderPinDropTargetOutlinePreview(target);
      if (titleEl) {
        titleEl.className = "flex items-baseline gap-1.5 leading-tight";
        const prefixText = typeof translateUiString === "function" ? translateUiString("標出：") : "標出：";
        const placeName = getPinDropTargetPlaceName(target);
        const prefixSpan = document.createElement("span");
        prefixSpan.className = "text-sm sm:text-base font-extrabold text-amber-300 shrink-0";
        prefixSpan.textContent = prefixText;
        const nameSpan = document.createElement("span");
        nameSpan.className = "text-lg sm:text-2xl font-black text-white tracking-tight break-words";
        nameSpan.textContent = placeName;
        titleEl.replaceChildren(prefixSpan, nameSpan);
      }
    }
  }

  // Update bottom dock bar (#pindrop-dock-bar)
  const statusEl = document.getElementById("pindrop-coord-status");
  const confirmBtn = document.getElementById("btn-pindrop-confirm");
  const nextBtn = document.getElementById("btn-pindrop-next");
  const finishEndlessBtn = document.getElementById("btn-pindrop-finish-endless");

  if (statusEl) {
    if (pd.phase === "placing") {
      statusEl.textContent = pd.guessLatLng
        ? `📍 預覽座標：${pd.guessLatLng.lat.toFixed(4)}°N, ${pd.guessLatLng.lng.toFixed(4)}°E`
        : state.pinDropDoubleClickSubmit
        ? "👆 點擊放預覽圖釘，或雙擊地圖直接送出"
        : "👆 點擊地圖放預覽圖釘，確認後送出（雙擊可放大）";
    } else if (pd.phase === "revealed" && pd.lastReveal) {
      const r = pd.lastReveal;
      const isPolyReveal = r.kind === "town" || r.kind === "county";
      const bonusTxt = Number(r.speedBonus) > 0 ? ` (⚡+${r.speedBonus.toLocaleString()})` : "";
      statusEl.textContent = r.distanceKm === null && r.timedOut
        ? `⌛ 搶答超時 · +0 分`
        : r.inside
        ? isPolyReveal
          ? `🎯 命中境內！0.0 km · +${r.score.toLocaleString()} 分${bonusTxt}`
          : `🎯 精準命中！${Number(r.distanceKm).toFixed(2)} km · +${r.score.toLocaleString()} 分${bonusTxt}`
        : `📏 誤差 ${r.distanceKm.toFixed(1)} km · +${r.score.toLocaleString()} 分${bonusTxt}`;
    } else {
      statusEl.textContent = `🏁 挑戰結束 · 總分 ${(pd.totalScore || 0).toLocaleString()} 分`;
    }
  }

  if (confirmBtn) {
    const showConfirm = pd.phase === "placing";
    confirmBtn.classList.toggle("hidden", !showConfirm);
    confirmBtn.disabled = !pd.guessLatLng;
  }

  if (nextBtn) {
    const showNext = pd.phase === "revealed";
    nextBtn.classList.toggle("hidden", !showNext);
    const isLastRound = pd.totalRounds > 0 && pd.currentRound >= pd.totalRounds;
    nextBtn.textContent = isLastRound ? "🏁 查看結算 (Space / Enter)" : "➡️ 下一題 (Space / Enter)";
  }

  if (finishEndlessBtn) {
    const showFinishBtn = pd.history && pd.history.length > 0 && pd.phase !== "finished";
    finishEndlessBtn.classList.toggle("hidden", !showFinishBtn);
  }

  const isFinished = pd.phase === "finished";
  document.getElementById("btn-pindrop-view-summary")?.classList.toggle("hidden", !isFinished);
  document.getElementById("btn-pindrop-dock-reconfig")?.classList.toggle("hidden", !isFinished);
  document.getElementById("btn-pindrop-dock-replay")?.classList.toggle("hidden", !isFinished);
}

function renderPinDropDashboardUI() {
  if (typeof state === "undefined" || state.playMode !== "pin_drop" || !state.pinDrop) return false;
  const pd = state.pinDrop;
  const completed = Array.isArray(pd.history) ? pd.history.length : 0;
  const totalRounds = pd.totalRounds || 0;
  const maxPerRound = getPinDropMaxRoundScore(pd.history);
  const maxScore = (totalRounds > 0 ? totalRounds : Math.max(1, completed)) * maxPerRound;
  const scorePct = maxScore > 0 ? ((pd.totalScore / maxScore) * 100).toFixed(1) : "0.0";
  const roundPct = totalRounds > 0 ? ((completed / totalRounds) * 100).toFixed(1) : "100.0";
  const validDistHistory = Array.isArray(pd.history)
    ? pd.history.filter((r) => r.distanceKm !== null && Number.isFinite(Number(r.distanceKm)))
    : [];
  const avgDist =
    validDistHistory.length > 0
      ? (validDistHistory.reduce((s, r) => s + Number(r.distanceKm || 0), 0) / validDistHistory.length).toFixed(1)
      : "0.0";

  // Top Header
  const topLabel = document.getElementById("top-metric-label");
  const topScore = document.getElementById("top-score-display");
  const topPct = document.getElementById("top-percent-display");
  const topBar = document.getElementById("top-main-progress-bar");
  if (topLabel) topLabel.textContent = "標座標得分";
  if (topScore) {
    topScore.textContent = totalRounds > 0
      ? `${pd.totalScore.toLocaleString()} / ${(totalRounds * maxPerRound).toLocaleString()}`
      : `${pd.totalScore.toLocaleString()} 分`;
  }
  if (topPct) {
    topPct.textContent = totalRounds > 0
      ? `第 ${pd.currentRound} / ${totalRounds} 題`
      : `第 ${pd.currentRound} 題 (無盡)`;
  }
  if (topBar) {
    topBar.style.width = `${Math.min(100, parseFloat(roundPct))}%`;
  }

  // Dual Cards
  const cLabel = document.getElementById("stat-county-label");
  const cCount = document.getElementById("stat-county-count");
  const cPct = document.getElementById("stat-county-pct");
  const cBar = document.getElementById("stat-county-bar");
  if (cLabel) cLabel.textContent = "🎯 回合進度";
  if (cCount) {
    cCount.textContent = totalRounds > 0
      ? `第 ${pd.currentRound} / ${totalRounds} 題`
      : `第 ${pd.currentRound} 題 · 無盡`;
  }
  if (cPct) cPct.textContent = `${roundPct}%`;
  if (cBar) cBar.style.width = `${Math.min(100, parseFloat(roundPct))}%`;

  const tLabel = document.getElementById("stat-town-label");
  const tCount = document.getElementById("stat-town-count");
  const tPct = document.getElementById("stat-town-pct");
  const tBar = document.getElementById("stat-town-bar");
  if (tLabel) tLabel.textContent = "🏆 累積總分";
  if (tCount) tCount.textContent = `${pd.totalScore.toLocaleString()} 分`;
  if (tPct) tPct.textContent = `均誤 ${avgDist} km`;
  if (tBar) tBar.style.width = `${Math.min(100, parseFloat(scorePct))}%`;

  // Hide quick-jump county chips and multi-category bars during pin_drop so no Free-Mode clutter or county hints show
  const qBar = document.getElementById("quick-zoom-counties-bar");
  const mBar = document.getElementById("map-jump-counties-bar");
  if (qBar) qBar.replaceChildren();
  if (mBar) mBar.replaceChildren();
  document.getElementById("multi-category-progress-bars")?.classList.add("hidden");
  document.getElementById("quick-zoom-counties-section")?.classList.add("hidden");

  // Sidebar breakdown list: ONLY show already-revealed round history (NEVER upcoming queue items!)
  const listTitle = document.getElementById("breakdown-list-title");
  const container = document.getElementById("county-progress-list");
  if (listTitle) listTitle.textContent = "📍 已揭曉回合紀錄";
  if (container) {
    container.replaceChildren();
    const tpl = document.getElementById("tpl-pindrop-history-row");
    if (completed === 0) {
      const emptyEl = document.createElement("div");
      emptyEl.className = "text-xs text-slate-400 italic p-3 text-center";
      emptyEl.textContent = "尚無已揭曉題目（確認標記送出後將顯示每題誤差距離與得分）";
      container.appendChild(emptyEl);
    } else {
      pd.history.slice().reverse().forEach((item) => {
        let row;
        if (tpl && tpl.content && tpl.content.firstElementChild) {
          row = tpl.content.firstElementChild.cloneNode(true);
          const rNum = row.querySelector(".pindrop-row-round");
          const rTitle = row.querySelector(".pindrop-row-title");
          const rDist = row.querySelector(".pindrop-row-dist");
          const rScore = row.querySelector(".pindrop-row-score");
          if (rNum) rNum.textContent = `#${item.round}`;
          if (rTitle) rTitle.textContent = item.title;
          if (rDist) {
            const isPolyItem = item.kind === "town" || item.kind === "county";
            rDist.textContent = item.distanceKm === null
              ? "⌛ 超時"
              : item.inside
              ? isPolyItem ? "🎯 0.0 km" : `🎯 ${Number(item.distanceKm).toFixed(2)} km`
              : `${Number(item.distanceKm).toFixed(1)} km`;
          }
          if (rScore) {
            rScore.textContent = Number(item.speedBonus) > 0
              ? `+${item.score.toLocaleString()} (⚡+${item.speedBonus})`
              : `+${item.score.toLocaleString()} 分`;
          }
        } else {
          row = document.createElement("div");
          row.className = "flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs";
          const distStr = item.distanceKm === null ? "⌛ 超時" : `${Number(item.distanceKm).toFixed(1)} km`;
          row.textContent = `#${item.round} ${item.title} · ${distStr} · +${item.score} 分`;
        }
        container.appendChild(row);
      });
    }
  }
  return true;
}
