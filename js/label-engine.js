// =========================================================================
// 5. OPTIMIZED VIEWPORT-CULLED, ZOOM-SCALED LABELS & LEADER LINES ENGINE
//    - Strictly culls out-of-viewport regions (地圖外區域不顯示名稱)
//    - Hides tiny regions when zoomed out (縮小到一定程度小的區域不顯示)
//    - Scales font size down smoothly at lower zoom levels
//    - Unified smart floating label layout for Stations & POIs:
//      zoom-adaptive dot gap, 8-direction offset, dot/label collision avoidance,
//      auto-shrink, and clean hide when crowded (留點就好)
// =========================================================================
let lastRenderCenter = null;
let lastRenderZoom = null;

function computeFloatingLabelGapPx(zoom, baseZoom = 8, gapScale = 1.0) {
  const z = Number.isFinite(zoom) ? zoom : 8;
  const bz = Number.isFinite(baseZoom) ? baseZoom : 8;
  const scale = Number.isFinite(Number(gapScale)) ? Math.max(0, Math.min(2.0, Number(gapScale))) : 1.0;
  const dz = z - bz;
  let baseGap;
  if (dz <= -1) baseGap = 0.8;
  else if (dz <= 0) baseGap = 1.4;
  else if (dz <= 1) baseGap = 2.0;
  else if (dz <= 2) baseGap = 2.8;
  else if (dz <= 3) baseGap = 3.5;
  else baseGap = 4.2;
  return Math.round(baseGap * scale * 10) / 10;
}

function normalizeLabelDedupName(str) {
  let s = String(str || "").trim().replace(/臺/g, "台");
  if (!s) return "";
  const noSt = s.replace(/(車站|火車站|站)$/, "").trim();
  if (noSt.length >= 2) s = noSt;
  const noAdmin = s.replace(/(市|縣|區|鄉|鎮)$/, "").trim();
  if (noAdmin.length >= 2) s = noAdmin;
  return s;
}

function estimateFloatingLabelBox(text, fontSizePx, padXPx = 0, padYPx = 0, isSignboard = false) {
  const str = String(text || "");
  let width = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    // ASCII / half-width vs CJK / full-width
    width += code < 128 ? fontSizePx * 0.62 : fontSizePx * 1.02;
  }
  const extraBorder = isSignboard ? 2 : 0;
  const extraOptPad = isSignboard ? 1 : 0;
  return {
    w: Math.max(fontSizePx * 1.4, width + padXPx * 2 + extraBorder + 2),
    h: Math.max(fontSizePx * 1.08 + padYPx * 2 + extraBorder + extraOptPad, 10)
  };
}

function boxesOverlap(a, b, margin = 1.5) {
  return !(
    a.right + margin <= b.left ||
    a.left - margin >= b.right ||
    a.bottom + margin <= b.top ||
    a.top - margin >= b.bottom
  );
}

function minDistPointToBox(px, py, box) {
  const closestX = Math.max(box.left, Math.min(px, box.right));
  const closestY = Math.max(box.top, Math.min(py, box.bottom));
  return Math.hypot(px - closestX, py - closestY);
}

function circleIntersectsBox(cx, cy, r, box, margin = 1.0) {
  const rr = r + margin;
  const closestX = Math.max(box.left, Math.min(cx, box.right));
  const closestY = Math.max(box.top, Math.min(cy, box.bottom));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < rr * rr;
}

function segmentIntersectsCircle(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 1e-6) {
    t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  }
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  const ex = cx - px;
  const ey = cy - py;
  return ex * ex + ey * ey < r * r;
}

function buildFloatingLabelCandidates(ptX, ptY, anchorR, gapPx, boxW, boxH, extraGap = 0) {
  const d = anchorR + gapPx + extraGap;
  const diagX = Math.max(anchorR * 0.72 + (gapPx + extraGap) * 0.75, d * 0.76);
  const diagY = Math.max(anchorR * 0.62 + (gapPx + extraGap) * 0.65, d * 0.62);
  // Consistent preferred orientation: Right (E) & Top (N) first, then NE, S, SE, W, NW, SW
  return [
    // E (Right)
    { dir: "e", left: ptX + d, top: ptY - boxH / 2, right: ptX + d + boxW, bottom: ptY + boxH / 2 },
    // N (Top)
    { dir: "n", left: ptX - boxW / 2, top: ptY - d - boxH, right: ptX + boxW / 2, bottom: ptY - d },
    // NE (Top-Right)
    { dir: "ne", left: ptX + diagX, top: ptY - diagY - boxH, right: ptX + diagX + boxW, bottom: ptY - diagY },
    // S (Bottom)
    { dir: "s", left: ptX - boxW / 2, top: ptY + d, right: ptX + boxW / 2, bottom: ptY + d + boxH },
    // SE (Bottom-Right)
    { dir: "se", left: ptX + diagX, top: ptY + diagY, right: ptX + diagX + boxW, bottom: ptY + diagY + boxH },
    // W (Left)
    { dir: "w", left: ptX - d - boxW, top: ptY - boxH / 2, right: ptX - d, bottom: ptY + boxH / 2 },
    // NW (Top-Left)
    { dir: "nw", left: ptX - diagX - boxW, top: ptY - diagY - boxH, right: ptX - diagX, bottom: ptY - diagY },
    // SW (Bottom-Left)
    { dir: "sw", left: ptX - diagX - boxW, top: ptY + diagY, right: ptX - diagX, bottom: ptY + diagY + boxH }
  ];
}

function computeLeaderSegmentForBox(ptX, ptY, anchorR, box) {
  const x2 = Math.max(box.left + 2, Math.min(ptX, box.right - 2));
  const y2 = Math.max(box.top + 2, Math.min(ptY, box.bottom - 2));
  const dx = x2 - ptX;
  const dy = y2 - ptY;
  const dist = Math.hypot(dx, dy);
  if (dist <= anchorR + 1.5) return null;
  const startOffset = anchorR + 0.8;
  return {
    x1: ptX + (dx / dist) * startOffset,
    y1: ptY + (dy / dist) * startOffset,
    x2,
    y2
  };
}

function layoutFloatingPointLabels(items, pointObstacles, occupiedBoxes, viewport, options = {}) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const mode = options.overlapMode || "auto";
  const baseFontPx = Number.isFinite(options.fontSizePx) ? options.fontSizePx : 9;
  const baseGapPx = Number.isFinite(options.gapPx) ? options.gapPx : 1.5;
  const allowLeaderFallback = options.allowLeaderFallback !== false;
  const vpLeft = Number.isFinite(viewport.left) ? viewport.left : 6;
  const vpTop = Number.isFinite(viewport.top) ? viewport.top : 42;
  const vpRight = Number.isFinite(viewport.right) ? viewport.right : 950;
  const vpBottom = Number.isFinite(viewport.bottom) ? viewport.bottom : 560;

  // Spatial hash for fast O(1) obstacle lookup
  const cellSize = 64;
  const obstacleGrid = new Map();
  if (Array.isArray(pointObstacles)) {
    for (let i = 0; i < pointObstacles.length; i++) {
      const ob = pointObstacles[i];
      const cx = Math.floor(ob.x / cellSize);
      const cy = Math.floor(ob.y / cellSize);
      const key = `${cx},${cy}`;
      let bucket = obstacleGrid.get(key);
      if (!bucket) {
        bucket = [];
        obstacleGrid.set(key, bucket);
      }
      bucket.push(ob);
    }
  }

  const hitsAnyObstacle = (box, selfKey, margin = 2.4) => {
    const minCx = Math.floor((box.left - 14) / cellSize);
    const maxCx = Math.floor((box.right + 14) / cellSize);
    const minCy = Math.floor((box.top - 14) / cellSize);
    const maxCy = Math.floor((box.bottom + 14) / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = obstacleGrid.get(`${cx},${cy}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const ob = bucket[i];
          if (ob.id === selfKey) continue;
          if (circleIntersectsBox(ob.x, ob.y, ob.r, box, margin)) return true;
        }
      }
    }
    return false;
  };

  // Reject placements where another dot is closer (or nearly as close) to the label's visual center than its own dot
  const isAmbiguousWithOtherDot = (box, selfKey, coLocatedIds, ptX, ptY) => {
    const boxCx = (box.left + box.right) / 2;
    const boxCy = (box.top + box.bottom) / 2;
    const ownCenterDist = Math.hypot(ptX - boxCx, ptY - boxCy);
    const maxAmbigDist = ownCenterDist * 1.15 + 2;
    const minCx = Math.floor((boxCx - maxAmbigDist - 12) / cellSize);
    const maxCx = Math.floor((boxCx + maxAmbigDist + 12) / cellSize);
    const minCy = Math.floor((boxCy - maxAmbigDist - 12) / cellSize);
    const maxCy = Math.floor((boxCy + maxAmbigDist + 12) / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = obstacleGrid.get(`${cx},${cy}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const ob = bucket[i];
          if (ob.id === selfKey) continue;
          if (coLocatedIds && coLocatedIds.has(ob.id)) continue;
          const otherCenterDist = Math.hypot(ob.x - boxCx, ob.y - boxCy);
          if (otherCenterDist <= maxAmbigDist) return true;
        }
      }
    }
    return false;
  };

  const leaderHitsAnyObstacle = (seg, selfKey, coLocatedIds) => {
    if (!seg) return false;
    const minX = Math.min(seg.x1, seg.x2) - 10;
    const maxX = Math.max(seg.x1, seg.x2) + 10;
    const minY = Math.min(seg.y1, seg.y2) - 10;
    const maxY = Math.max(seg.y1, seg.y2) + 10;
    const minCx = Math.floor(minX / cellSize);
    const maxCx = Math.floor(maxX / cellSize);
    const minCy = Math.floor(minY / cellSize);
    const maxCy = Math.floor(maxY / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = obstacleGrid.get(`${cx},${cy}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const ob = bucket[i];
          if (ob.id === selfKey) continue;
          if (coLocatedIds && coLocatedIds.has(ob.id)) continue;
          if (segmentIntersectsCircle(seg.x1, seg.y1, seg.x2, seg.y2, ob.x, ob.y, ob.r + 1.5)) return true;
        }
      }
    }
    return false;
  };

  const hitsAnyLabel = (box) => {
    for (let i = 0; i < occupiedBoxes.length; i++) {
      if (boxesOverlap(box, occupiedBoxes[i], 1.8)) return true;
    }
    return false;
  };

  const insideViewport = (box) =>
    box.left >= vpLeft && box.top >= vpTop && box.right <= vpRight && box.bottom <= vpBottom;

  // Deterministic priority order: higher priority first, then north-to-south, then id
  const sorted = [...items].sort((a, b) => {
    if ((b.priority || 0) !== (a.priority || 0)) return (b.priority || 0) - (a.priority || 0);
    if (Math.abs((a.pt.y || 0) - (b.pt.y || 0)) > 1) return (a.pt.y || 0) - (b.pt.y || 0);
    return String(a.id || "").localeCompare(String(b.id || ""));
  });

  const placed = [];
  const scalePasses =
    mode === "auto" || mode === "shrink_only"
      ? [1.0, 0.84, 0.76]
      : [1.0];

  for (let idx = 0; idx < sorted.length; idx++) {
    const item = sorted[idx];
    const anchorR = Number.isFinite(item.anchorR) ? item.anchorR : 4.5;
    const basePadX = Number.isFinite(item.padX) ? item.padX : 0;
    const basePadY = Number.isFinite(item.padY) ? item.padY : 0;
    const isSign = item.kind === "station";
    const selfObsId = item.obstacleId || item.id;

    if (mode === "show_all") {
      const dims = estimateFloatingLabelBox(item.label, baseFontPx, basePadX, basePadY, isSign);
      const cand = buildFloatingLabelCandidates(item.pt.x, item.pt.y, anchorR, baseGapPx, dims.w, dims.h)[0];
      occupiedBoxes.push(cand);
      placed.push({
        item,
        left: cand.left,
        top: cand.top,
        fontSizePx: baseFontPx,
        padXPx: basePadX,
        padYPx: basePadY,
        scale: 1.0,
        dir: cand.dir,
        leader: null
      });
      continue;
    }

    // Pass 1: Clean direct placement (no leader line), preferring consistent E / N, strictly unambiguous
    let chosen = null;
    for (let p = 0; p < scalePasses.length && !chosen; p++) {
      const sc = scalePasses[p];
      const fPx = Math.max(6.5, Math.round(baseFontPx * sc * 10) / 10);
      if (p > 0 && fPx >= baseFontPx - 0.3) continue;
      const pX = Math.round(basePadX * sc * 10) / 10;
      const pY = Math.round(basePadY * sc * 10) / 10;
      const gPx = p === 0 ? baseGapPx : Math.round(baseGapPx * 0.8 * 10) / 10;
      const dims = estimateFloatingLabelBox(item.label, fPx, pX, pY, isSign);
      const cands = buildFloatingLabelCandidates(item.pt.x, item.pt.y, anchorR, gPx, dims.w, dims.h, 0);

      for (let c = 0; c < cands.length; c++) {
        const box = cands[c];
        if (!insideViewport(box)) continue;
        if (hitsAnyLabel(box)) continue;
        if (hitsAnyObstacle(box, selfObsId, 2.4)) continue;
        if (isAmbiguousWithOtherDot(box, selfObsId, item.coLocatedIds, item.pt.x, item.pt.y)) continue;
        chosen = { item, left: box.left, top: box.top, right: box.right, bottom: box.bottom, fontSizePx: fPx, padXPx: pX, padYPx: pY, scale: sc, dir: box.dir, leader: null };
        break;
      }
    }

    // Pass 2: Short crisp leader stem fallback (for sandwiched stations when zoomed in enough)
    if (!chosen && allowLeaderFallback && (mode === "auto" || mode === "shrink_only")) {
      const leaderScales = [1.0, 0.84];
      for (let p = 0; p < leaderScales.length && !chosen; p++) {
        const sc = leaderScales[p];
        const fPx = Math.max(6.8, Math.round(baseFontPx * sc * 10) / 10);
        const pX = Math.round(basePadX * sc * 10) / 10;
        const pY = Math.round(basePadY * sc * 10) / 10;
        const dims = estimateFloatingLabelBox(item.label, fPx, pX, pY, isSign);
        const cands = buildFloatingLabelCandidates(item.pt.x, item.pt.y, anchorR, baseGapPx, dims.w, dims.h, 7.5);
        for (let c = 0; c < cands.length; c++) {
          const box = cands[c];
          if (!insideViewport(box)) continue;
          if (hitsAnyLabel(box)) continue;
          if (hitsAnyObstacle(box, selfObsId, 2.4)) continue;
          const seg = computeLeaderSegmentForBox(item.pt.x, item.pt.y, anchorR, box);
          if (!seg || leaderHitsAnyObstacle(seg, selfObsId, item.coLocatedIds)) continue;
          chosen = { item, left: box.left, top: box.top, right: box.right, bottom: box.bottom, fontSizePx: fPx, padXPx: pX, padYPx: pY, scale: sc, dir: box.dir, leader: seg };
          break;
        }
      }
    }

    // Pass 3: In 'shrink_only' mode, if still blocked by dots, allow touching dots as long as it doesn't overlap another label
    if (!chosen && mode === "shrink_only") {
      const sc = 0.76;
      const fPx = Math.max(6.5, Math.round(baseFontPx * sc * 10) / 10);
      const pX = Math.round(basePadX * sc * 10) / 10;
      const pY = Math.round(basePadY * sc * 10) / 10;
      const dims = estimateFloatingLabelBox(item.label, fPx, pX, pY, isSign);
      const cands = buildFloatingLabelCandidates(item.pt.x, item.pt.y, anchorR, baseGapPx * 0.6, dims.w, dims.h, 0);
      for (let c = 0; c < cands.length; c++) {
        const box = cands[c];
        if (!insideViewport(box)) continue;
        if (hitsAnyLabel(box)) continue;
        chosen = { item, left: box.left, top: box.top, right: box.right, bottom: box.bottom, fontSizePx: fPx, padXPx: pX, padYPx: pY, scale: sc, dir: box.dir, leader: null };
        break;
      }
    }

    if (chosen) {
      occupiedBoxes.push({ left: chosen.left, top: chosen.top, right: chosen.right, bottom: chosen.bottom });
      placed.push(chosen);
    }
  }

  return placed;
}

function renderSmartLabelsAndLeaderLines() {
  const svgEl = document.getElementById("leader-overlay-svg");
  const domEl = document.getElementById("labels-overlay-dom");
  if (!svgEl || !domEl || !map) return;

  // Reset GPU transform before laying out crisp labels at the current zoom & center
  svgEl.style.transition = "none";
  domEl.style.transition = "none";
  svgEl.style.transform = "translate3d(0px, 0px, 0) scale(1)";
  domEl.style.transform = "translate3d(0px, 0px, 0) scale(1)";

  lastRenderCenter = map.getCenter();
  lastRenderZoom = map.getZoom();

  svgEl.replaceChildren();
  domEl.replaceChildren();
  if (state.playMode === "pin_drop") return;
  const _lblViewState = typeof getActiveViewState === "function" ? getActiveViewState() : state;
  if (typeof isHideGuessedOthersActive === "function" && isHideGuessedOthersActive(_lblViewState)) return;

  const mapSize = map.getSize();
  const zoom = lastRenderZoom;

  // Margin inside viewport so labels near the edges or outside map never render
  const padX = 16;
  const padY = 48;

  const itemsToLabel = [];
  const vState = typeof getActiveViewState === "function" ? getActiveViewState() : state;
  const activePack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  const activeGroups = typeof getActiveGroups === "function" ? getActiveGroups() : TAIWAN_ADMIN_DATA;
  const activeItems = typeof getActiveItems === "function" ? getActiveItems() : ALL_TOWNS;
  const mv = typeof getActivePackMapView === "function" ? getActivePackMapView() : { defaultZoom: 8, targetFocusZoom: 11, center: [23.75, 120.95] };
  const baseZoom = Number.isFinite(mv.defaultZoom) ? mv.defaultZoom : 8;
  const isSingleLayer = typeof isActivePackSingleLayer === "function" ? isActivePackSingleLayer() : false;
  const lngOffsets =
    mv && mv.worldCopyJump
      ? (typeof getActiveWorldWrapOffsets === "function" ? getActiveWorldWrapOffsets() : [-360, 0, 360])
      : [0];

  if (state.difficulty === "county_only") {
    const isLimitedRound = typeof isLimitedQuestionRoundActive === "function" && isLimitedQuestionRoundActive();
    const missedCountyNames = new Set();
    if (vState.missedTowns && vState.missedTowns.size > 0) {
      activeItems.forEach((t) => {
        if (vState.missedTowns.has(t.id)) missedCountyNames.add(t.countyName);
      });
    }
    activeGroups.forEach((c) => {
      if (!state.selectedCounties.has(c.name)) return;
      const isUnlockedCounty = vState.unlockedCounties.has(c.name);
      const isMissedCounty = !isUnlockedCounty && (missedCountyNames.has(c.name) || (!isLimitedRound && vState.isGameOver));
      if (!isUnlockedCounty && !isMissedCounty) return;
      for (let oi = 0; oi < lngOffsets.length; oi++) {
        const lngWithOffset = c.lng + lngOffsets[oi];
        const pt = map.latLngToContainerPoint([c.lat, lngWithOffset]);
        // Strict Viewport Culling (地圖外不顯示)
        if (pt.x < padX || pt.y < padY || pt.x > mapSize.x - padX || pt.y > mapSize.y - padY) continue;
        const dispCounty = typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(c.name) : c.name;
        const dispProv = c.province && typeof getLocalizedGroupName === "function" ? getLocalizedGroupName(c.province) : c.province;
        itemsToLabel.push({
          id: c.name,
          label: dispCounty,
          fullTitle: dispProv ? `${dispProv} · ${dispCounty}` : dispCounty,
          pt,
          pxWidth: zoom >= baseZoom ? 68 : 38,
          pxHeight: zoom >= baseZoom ? 30 : 18,
          isMissed: !isUnlockedCounty,
          lat: c.lat,
          lng: lngWithOffset
        });
      }
    });
  } else {
    activeItems.forEach((t) => {
      if (!isTownInScope(t)) return;
      // Avoid cluttering zoomed-in sub-region views with giant coarser-tier overlay labels
      if (t._isCoarserOverlay && zoom >= baseZoom + 2) return;
      const unlocked = vState.unlockedTowns.has(t.id);
      const missed = vState.missedTowns.has(t.id);
      if (!unlocked && !missed) return;

      let pxWidth = 20;
      let pxHeight = 14;
      if (t.bounds && t.bounds.isValid()) {
        const nw = map.latLngToContainerPoint(t.bounds.getNorthWest());
        const se = map.latLngToContainerPoint(t.bounds.getSouthEast());
        pxWidth = Math.abs(se.x - nw.x);
        pxHeight = Math.abs(se.y - nw.y);
      }

      // When zoomed out relative to pack default zoom, hide tiny polygons below threshold
      const minPx = zoom <= baseZoom - 1 ? state.minPolygonPixelSize + 8 : zoom <= baseZoom ? state.minPolygonPixelSize : zoom <= baseZoom + 1 ? Math.max(12, state.minPolygonPixelSize - 6) : 0;
      if (zoom <= baseZoom + 1 && pxWidth < minPx && pxHeight < minPx && state.leaderLineMode !== "all_callout") {
        return;
      }

      const resolvedItemName =
        typeof getPackItemDisplayName === "function"
          ? getPackItemDisplayName(t, state)
          : t.townName;
      const shortItemName =
        typeof getLocalizedItemShortName === "function"
          ? getLocalizedItemShortName(t, null, state)
          : (t.baseName || resolvedItemName);
      const dispCountyShort =
        t.countyName && typeof getLocalizedGroupName === "function"
          ? (typeof getUiLocale === "function" && getUiLocale() !== "zh-TW" ? getLocalizedGroupName(t.countyName) : (t.countyShort || t.countyName))
          : (t.countyShort || "");
      const displayLabel = isSingleLayer || t._isSyntheticTier
        ? resolvedItemName
        : (zoom >= baseZoom + 4 && dispCountyShort
            ? `${dispCountyShort}·${resolvedItemName}`
            : zoom <= baseZoom
            ? shortItemName
            : resolvedItemName);

      for (let oi = 0; oi < lngOffsets.length; oi++) {
        const lngWithOffset = t.lng + lngOffsets[oi];
        const pt = map.latLngToContainerPoint([t.lat, lngWithOffset]);
        // Strict Viewport Culling (地圖外區域不顯示名稱)
        if (pt.x < padX || pt.y < padY || pt.x > mapSize.x - padX || pt.y > mapSize.y - 90) continue;

        const fullTitle =
          typeof getLocalizedFullItemName === "function" && typeof getUiLocale === "function" && getUiLocale() !== "zh-TW"
            ? getLocalizedFullItemName(t, null, state)
            : (isSingleLayer ? resolvedItemName : (t.fullHierarchyName || t.fullCountyTown || resolvedItemName));
        itemsToLabel.push({
          id: t.id,
          label: displayLabel,
          fullTitle,
          pt,
          pxWidth,
          pxHeight,
          isMissed: missed,
          lat: t.lat,
          lng: lngWithOffset
        });
      }
    });
  }

  // Dynamic Font Size based on Zoom Level (先稍微縮小字，隨放大變大)
  const zoomMetrics = typeof computeMapZoomScaleMetrics === "function"
    ? computeMapZoomScaleMetrics(zoom)
    : {
        labelFontPx: zoom >= 12 ? 12.5 : zoom === 11 ? 11.5 : zoom === 10 ? 10.5 : zoom === 9 ? 9.5 : 8.5,
        poiHaloPx: 14.5,
        stTipPadYPx: 0.5,
        stTipPadXPx: 4
      };
  const fontSizePx = zoomMetrics.labelFontPx;
  const charPx = fontSizePx * 0.92;

  const calloutQueue = [];
  const docFrag = document.createDocumentFragment();
  const occupiedLabelBoxes = [];
  const placedRegionLabels = [];

  itemsToLabel.forEach((item) => {
    const requiredWidth = item.label.length * charPx + 4;
    const fitsInside =
      state.leaderLineMode === "inline_only" ||
      (state.leaderLineMode === "smart" && item.pxWidth >= requiredWidth && item.pxHeight >= fontSizePx + 2);

    if (fitsInside) {
      const div = document.createElement("div");
      div.className = "map-inline-label";
      const cx = Math.round(item.pt.x);
      const cy = Math.round(item.pt.y);
      div.style.left = `${cx}px`;
      div.style.top = `${cy}px`;
      div.style.fontSize = `${fontSizePx}px`;
      if (item.isMissed) {
        div.style.color = "#fda4af";
      }
      div.textContent = item.label;
      docFrag.appendChild(div);
      const est = estimateFloatingLabelBox(item.label, fontSizePx, 1, 1);
      occupiedLabelBoxes.push({
        left: cx - est.w / 2,
        top: cy - est.h / 2,
        right: cx + est.w / 2,
        bottom: cy + est.h / 2
      });
      const rNorm = normalizeLabelDedupName(item.label);
      if (rNorm) placedRegionLabels.push({ norm: rNorm, x: cx, y: cy });
    } else if (state.leaderLineMode !== "inline_only") {
      calloutQueue.push(item);
    }
  });

  // Respect user's Max Visible Callouts setting for smooth performance
  const maxCallouts = Math.min(state.maxVisibleCallouts, zoom <= baseZoom - 1 ? 12 : zoom <= baseZoom ? 24 : state.maxVisibleCallouts);
  const placedBoxes = [];

  // Sort callouts by polygon size descending so larger/more prominent ones get labeled first
  calloutQueue.sort((a, b) => b.pxWidth - a.pxWidth);

  const calloutFocusZoom = Number.isFinite(mv.targetFocusZoom) ? mv.targetFocusZoom : 11;
  calloutQueue.slice(0, maxCallouts).forEach((item, idx) => {
    const isEastSide = !activePack || activePack.id === "tw_modern"
      ? item.lng >= 121.15
      : item.pt.x >= mapSize.x / 2;
    const dirX = isEastSide ? 1 : -1;
    const baseOffsetX = dirX * (34 + (idx % 3) * 22);
    let targetX = Math.max(46, Math.min(mapSize.x - 46, Math.round(item.pt.x + baseOffsetX)));
    let targetY = Math.round(item.pt.y + ((idx % 5) - 2) * 13);

    for (let pass = 0; pass < 6; pass++) {
      const hit = placedBoxes.find(
        (b) => Math.abs(b.x - targetX) < 58 && Math.abs(b.y - targetY) < 19
      );
      if (!hit) break;
      targetY += pass % 2 === 0 ? 20 : -20;
    }
    targetY = Math.max(58, Math.min(mapSize.y - 108, targetY));
    placedBoxes.push({ x: targetX, y: targetY });
    const estCallout = estimateFloatingLabelBox(item.label, fontSizePx, zoomMetrics.stTipPadXPx || 5, zoomMetrics.stTipPadYPx || 1);
    occupiedLabelBoxes.push({
      left: targetX - estCallout.w / 2,
      top: targetY - estCallout.h / 2,
      right: targetX + estCallout.w / 2,
      bottom: targetY + estCallout.h / 2
    });
    const cNorm = normalizeLabelDedupName(item.label);
    if (cNorm) placedRegionLabels.push({ norm: cNorm, x: item.pt.x, y: item.pt.y });

    const elbowX = Math.round(item.pt.x + dirX * 12);
    const strokeColor = item.isMissed ? "rgba(251, 113, 133, 0.72)" : "rgba(56, 189, 248, 0.72)";

    const path = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    path.setAttribute("points", `${Math.round(item.pt.x)},${Math.round(item.pt.y)} ${elbowX},${targetY} ${targetX},${targetY}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", strokeColor);
    path.setAttribute("stroke-width", "1.2");
    svgEl.appendChild(path);

    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("cx", Math.round(item.pt.x));
    dot.setAttribute("cy", Math.round(item.pt.y));
    dot.setAttribute("r", "2.2");
    dot.setAttribute("fill", item.isMissed ? "#fb7185" : "#38bdf8");
    svgEl.appendChild(dot);

    const pill = document.createElement("div");
    pill.className = `map-callout-label ${item.isMissed ? "missed" : ""}`;
    pill.style.left = `${targetX}px`;
    pill.style.top = `${targetY}px`;
    pill.textContent = item.label;
    pill.title = `${item.fullTitle} (點擊放大定位)`;
    pill.addEventListener("click", () => {
      map.flyTo([item.lat, item.lng], Math.max(map.getZoom(), calloutFocusZoom), { duration: 0.5 });
    });
    docFrag.appendChild(pill);
  });

  // =========================================================================
  // FLOATING POINT LABELS (STATIONS & POIS) — Zoom-Adaptive Gap & Collision Avoidance
  // =========================================================================
  const pointLabelItems = [];
  const pointObstacles = [];
  const viewPad = 24;

  // 1. Collect visible station dots & unlocked/missed station labels
  const isStationQuizActive =
    state.quizTargetMode !== "region" &&
    state.stationQuizEnabled &&
    state.quizStationLines instanceof Set &&
    state.quizStationLines.size > 0;
  if (state.transportMode !== "off" && typeof getVisualOverlayStations === "function") {
    const activeStations = getVisualOverlayStations();
    const stPadX = Number.isFinite(zoomMetrics.stTipPadXPx) ? zoomMetrics.stTipPadXPx : 4;
    const stPadY = Number.isFinite(zoomMetrics.stTipPadYPx) ? zoomMetrics.stTipPadYPx : 0.5;
    for (let i = 0; i < activeStations.length; i++) {
      const st = activeStations[i];
      const pt = map.latLngToContainerPoint([st.lat, st.lng]);
      if (pt.x < -viewPad || pt.y < -viewPad || pt.x > mapSize.x + viewPad || pt.y > mapSize.y + viewPad) continue;
      const isUnlocked = isStationQuizActive && vState.unlockedStations && vState.unlockedStations.has(st.key);
      const isMissed = isStationQuizActive && !isUnlocked && Boolean(vState.missedStations && vState.missedStations.has(st.key));
      const isTarget = isStationQuizActive && vState.targetStationKey === st.key;
      const dotR = isTarget ? 7.0 : isUnlocked ? (st.stKind === "thsr" ? 5.2 : 4.4) : isMissed ? 4.6 : (st.stKind === "thsr" ? 4.8 : 3.8);
      const obsId = `st:${st.key}`;
      pointObstacles.push({ id: obsId, x: pt.x, y: pt.y, r: dotR });

      if (isUnlocked || isMissed) {
        if (pt.x < 4 || pt.y < 36 || pt.x > mapSize.x - 4 || pt.y > mapSize.y - 40) continue;
        const signStyle = isUnlocked && typeof getStationSignboardStyle === "function" ? getStationSignboardStyle(st) : null;
        const isTransfer = Array.isArray(st.lineIds) && st.lineIds.length > 1;
        const priority =
          (isUnlocked ? 60 : 30) +
          (st.stKind === "thsr" ? 25 : st.stKind === "tra" ? 10 : 0) +
          (isTransfer ? 12 : 0) +
          (st.isTerminus ? 8 : 0);
        pointLabelItems.push({
          id: obsId,
          obstacleId: obsId,
          kind: "station",
          label: st.displayName || st.baseName,
          pt,
          anchorR: dotR,
          padX: stPadX,
          padY: stPadY,
          isMissed,
          signStyle,
          priority
        });
      }
    }
  }

  // 2. Collect visible POI markers & unlocked/missed POI labels
  if (typeof getActiveQuizPois === "function") {
    const activePois = typeof activePoiListCache !== "undefined" && Array.isArray(activePoiListCache) && activePoiListCache.length > 0
      ? activePoiListCache
      : getActiveQuizPois();
    const poiHaloR = (Number.isFinite(zoomMetrics.poiHaloPx) ? zoomMetrics.poiHaloPx : 14.5) / 2;
    for (let i = 0; i < activePois.length; i++) {
      const poi = activePois[i];
      const pt = map.latLngToContainerPoint([poi.lat, poi.lng]);
      if (pt.x < -viewPad || pt.y < -viewPad || pt.x > mapSize.x + viewPad || pt.y > mapSize.y + viewPad) continue;
      const isUnlocked = Boolean(vState.unlockedPois && vState.unlockedPois.has(poi.id));
      const isMissed = !isUnlocked && Boolean(vState.missedPois && vState.missedPois.has(poi.id));
      const displayCat = typeof getPoiDisplayCategory === "function" ? getPoiDisplayCategory(poi) : poi.category;
      const isCap = displayCat === "capital";
      const isNationalCap = isCap && Array.isArray(poi.subTypes) && poi.subTypes.includes("national_capital");
      const anchorR = isCap ? (isNationalCap ? 6.2 : 4.2) : Math.max(4.5, poiHaloR * 0.85);
      const obsId = `poi:${poi.id}`;
      pointObstacles.push({ id: obsId, x: pt.x, y: pt.y, r: anchorR });

      if (isUnlocked || isMissed) {
        if (pt.x < 4 || pt.y < 36 || pt.x > mapSize.x - 4 || pt.y > mapSize.y - 40) continue;
        const dispPoi = typeof getLocalizedPoiName === "function" && typeof getUiLocale === "function" && getUiLocale() !== "zh-TW"
          ? getLocalizedPoiName(poi)
          : poi.shortName;
        const priority =
          (isUnlocked ? 65 : 35) +
          (isNationalCap ? 30 : isCap ? 18 : 0) +
          (displayCat === "airport" ? 14 : displayCat === "landmark" ? 10 : 0);
        pointLabelItems.push({
          id: obsId,
          obstacleId: obsId,
          kind: "poi",
          label: dispPoi || poi.shortName || poi.name,
          pt,
          anchorR,
          padX: 1,
          padY: 0.5,
          isMissed,
          priority
        });
      }
    }
  }

  if (pointLabelItems.length > 0) {
    // Deduplicate same-name labels when zoomed out or co-located (e.g. 松山 TRA+MRT, 南港, 台北; region block has priority when zoomed out)
    const overlapMode = state.floatingLabelOverlapMode || "auto";
    let dedupedItems = pointLabelItems;
    if (overlapMode !== "show_all") {
      const regionDedupRadius = zoom <= baseZoom + 1 ? 84 : zoom <= baseZoom + 3 ? 60 : 0;
      const sameNamePointRadius = zoom <= baseZoom + 2 ? 68 : 52;
      const byPriority = [...pointLabelItems].sort((a, b) => (b.priority || 0) - (a.priority || 0));
      const kept = [];
      for (let i = 0; i < byPriority.length; i++) {
        const it = byPriority[i];
        const norm = normalizeLabelDedupName(it.label);
        if (norm && regionDedupRadius > 0 && placedRegionLabels.length > 0) {
          const hitRegion = placedRegionLabels.some(
            (r) => r.norm === norm && Math.hypot(r.x - it.pt.x, r.y - it.pt.y) <= regionDedupRadius
          );
          if (hitRegion) continue;
        }
        if (norm) {
          const twin = kept.find(
            (k) => k._dedupNorm === norm && Math.hypot(k.pt.x - it.pt.x, k.pt.y - it.pt.y) <= sameNamePointRadius
          );
          if (twin) {
            if (!twin.coLocatedIds) twin.coLocatedIds = new Set();
            twin.coLocatedIds.add(it.obstacleId || it.id);
            continue;
          }
        }
        it._dedupNorm = norm;
        kept.push(it);
      }
      dedupedItems = kept;
    }

    const gapPx = computeFloatingLabelGapPx(zoom, baseZoom, state.floatingLabelGapScale);
    const placedPointLabels = layoutFloatingPointLabels(
      dedupedItems,
      pointObstacles,
      occupiedLabelBoxes,
      { left: 6, top: 40, right: mapSize.x - 6, bottom: mapSize.y - 44 },
      {
        overlapMode,
        fontSizePx,
        gapPx,
        allowLeaderFallback: zoom >= baseZoom + 2
      }
    );

    for (let i = 0; i < placedPointLabels.length; i++) {
      const p = placedPointLabels[i];
      const it = p.item;

      if (p.leader) {
        const halo = document.createElementNS("http://www.w3.org/2000/svg", "line");
        halo.setAttribute("x1", p.leader.x1.toFixed(1));
        halo.setAttribute("y1", p.leader.y1.toFixed(1));
        halo.setAttribute("x2", p.leader.x2.toFixed(1));
        halo.setAttribute("y2", p.leader.y2.toFixed(1));
        halo.setAttribute("stroke", "rgba(2, 6, 23, 0.85)");
        halo.setAttribute("stroke-width", "2.6");
        halo.setAttribute("stroke-linecap", "round");
        svgEl.appendChild(halo);

        const stem = document.createElementNS("http://www.w3.org/2000/svg", "line");
        stem.setAttribute("x1", p.leader.x1.toFixed(1));
        stem.setAttribute("y1", p.leader.y1.toFixed(1));
        stem.setAttribute("x2", p.leader.x2.toFixed(1));
        stem.setAttribute("y2", p.leader.y2.toFixed(1));
        stem.setAttribute(
          "stroke",
          it.isMissed ? "rgba(251, 113, 133, 0.9)" : it.kind === "poi" ? "rgba(167, 243, 208, 0.9)" : "rgba(255, 255, 255, 0.88)"
        );
        stem.setAttribute("stroke-width", "1.2");
        stem.setAttribute("stroke-linecap", "round");
        svgEl.appendChild(stem);
      }

      const el = document.createElement("div");
      el.style.left = `${Math.round(p.left * 10) / 10}px`;
      el.style.top = `${Math.round(p.top * 10) / 10}px`;
      el.style.fontSize = `${p.fontSizePx}px`;
      el.textContent = it.label;

      if (it.kind === "station") {
        if (it.isMissed) {
          el.className = "map-point-label map-station-sign missed";
        } else {
          el.className = "map-point-label map-station-sign";
          if (it.signStyle) {
            el.style.background = it.signStyle.bg;
            el.style.borderColor = it.signStyle.border;
            el.style.color = it.signStyle.fg;
          }
        }
        // Optical vertical centering for CJK signboards with Noto Sans TC at line-height: 1
        const padTop = Math.round(Math.max(1, p.padYPx) * 10) / 10;
        const padBot = Math.round(Math.max(1.5, p.padYPx + 0.5) * 10) / 10;
        el.style.padding = `${padTop}px ${p.padXPx}px ${padBot}px ${p.padXPx}px`;
      } else {
        el.className = `map-point-label map-poi-tag${it.isMissed ? " missed" : ""}`;
      }
      docFrag.appendChild(el);
    }
  }

  domEl.appendChild(docFrag);
}
