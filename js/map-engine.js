// =========================================================================
// 4. HARDWARE-ACCELERATED CANVAS LEAFLET MAP INITIALIZATION
// =========================================================================
if (typeof window.L === "undefined") {
  // Lightweight offline fallback shim when Leaflet CDN is unreachable (e.g., offline file:// mode or Node VM tests)
  const toLatLngObj = (pt) => {
    if (!pt) return null;
    if (Array.isArray(pt) && pt.length >= 2) {
      return { lat: Number(pt[0]), lng: Number(pt[1]) };
    }
    if (typeof pt === "object" && Number.isFinite(Number(pt.lat)) && Number.isFinite(Number(pt.lng))) {
      return { lat: Number(pt.lat), lng: Number(pt.lng) };
    }
    return null;
  };

  const makeLatLngBounds = (a, b) => {
    const bounds = {
      _sw: { lat: Infinity, lng: Infinity },
      _ne: { lat: -Infinity, lng: -Infinity },
      isValid() {
        return (
          Number.isFinite(this._sw.lat) &&
          Number.isFinite(this._sw.lng) &&
          Number.isFinite(this._ne.lat) &&
          Number.isFinite(this._ne.lng) &&
          this._sw.lat <= this._ne.lat &&
          this._sw.lng <= this._ne.lng
        );
      },
      extend(target) {
        if (!target) return this;
        if (typeof target.getSouthWest === "function" && typeof target.getNorthEast === "function") {
          if (typeof target.isValid === "function" && !target.isValid()) return this;
          this.extend(target.getSouthWest());
          this.extend(target.getNorthEast());
          return this;
        }
        if (Array.isArray(target) && target.length > 0 && (Array.isArray(target[0]) || (typeof target[0] === "object" && target[0] !== null))) {
          target.forEach((item) => this.extend(item));
          return this;
        }
        const pt = toLatLngObj(target);
        if (pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lng)) {
          if (pt.lat < this._sw.lat) this._sw.lat = pt.lat;
          if (pt.lng < this._sw.lng) this._sw.lng = pt.lng;
          if (pt.lat > this._ne.lat) this._ne.lat = pt.lat;
          if (pt.lng > this._ne.lng) this._ne.lng = pt.lng;
        }
        return this;
      },
      pad(bufferRatio = 0) {
        if (!this.isValid()) return makeLatLngBounds();
        const r = Number.isFinite(bufferRatio) ? bufferRatio : 0;
        const hBuffer = Math.max(0.005, (this._ne.lat - this._sw.lat) * r);
        const wBuffer = Math.max(0.005, (this._ne.lng - this._sw.lng) * r);
        return makeLatLngBounds(
          [this._sw.lat - hBuffer, this._sw.lng - wBuffer],
          [this._ne.lat + hBuffer, this._ne.lng + wBuffer]
        );
      },
      getSouthWest() { return { lat: this._sw.lat, lng: this._sw.lng }; },
      getNorthEast() { return { lat: this._ne.lat, lng: this._ne.lng }; },
      getNorthWest() { return { lat: this._ne.lat, lng: this._sw.lng }; },
      getSouthEast() { return { lat: this._sw.lat, lng: this._ne.lng }; },
      getSouth() { return this._sw.lat; },
      getNorth() { return this._ne.lat; },
      getWest() { return this._sw.lng; },
      getEast() { return this._ne.lng; },
      getCenter() {
        if (!this.isValid()) return { lat: 23.75, lng: 120.95 };
        return {
          lat: (this._sw.lat + this._ne.lat) / 2,
          lng: (this._sw.lng + this._ne.lng) / 2
        };
      },
      contains(target) {
        if (!this.isValid()) return false;
        const pt = toLatLngObj(target);
        if (!pt) return false;
        return (
          pt.lat >= this._sw.lat &&
          pt.lat <= this._ne.lat &&
          pt.lng >= this._sw.lng &&
          pt.lng <= this._ne.lng
        );
      }
    };
    if (a !== undefined && b !== undefined) {
      bounds.extend(a);
      bounds.extend(b);
    } else if (a !== undefined) {
      bounds.extend(a);
    }
    return bounds;
  };

  const extractGeoJsonBounds = (geojson) => {
    const b = makeLatLngBounds();
    const walkCoords = (coords) => {
      if (!Array.isArray(coords)) return;
      if (coords.length >= 2 && typeof coords[0] === "number" && typeof coords[1] === "number") {
        b.extend([coords[1], coords[0]]);
        return;
      }
      coords.forEach(walkCoords);
    };
    const walkObj = (obj) => {
      if (!obj) return;
      if (obj.type === "FeatureCollection" && Array.isArray(obj.features)) {
        obj.features.forEach(walkObj);
      } else if (obj.type === "Feature" && obj.geometry) {
        walkObj(obj.geometry);
      } else if (obj.coordinates) {
        walkCoords(obj.coordinates);
      }
    };
    walkObj(geojson);
    if (!b.isValid()) {
      return makeLatLngBounds([22, 120], [25, 121]);
    }
    return b;
  };

  const noopLayer = (customBounds = null) => ({
    _bounds: customBounds || makeLatLngBounds([22, 120], [25, 121]),
    addTo() { return this; },
    remove() { return this; },
    clearLayers() { return this; },
    setStyle() { return this; },
    eachLayer(fn) { if (typeof fn === "function") fn(this); return this; },
    on() { return this; },
    bindTooltip() { return this; },
    getBounds() { return this._bounds; }
  });
  window.L = {
    latLngBounds: (a, b) => makeLatLngBounds(a, b),
    canvas: () => ({}),
    svg: () => ({}),
    layerGroup: () => noopLayer(),
    featureGroup: () => noopLayer(),
    tileLayer: () => noopLayer(),
    geoJSON: (feat) => noopLayer(extractGeoJsonBounds(feat)),
    polyline: () => noopLayer(),
    circleMarker: (latlng, opts = {}) => {
      const layer = noopLayer();
      layer._latlng = toLatLngObj(latlng) || { lat: 0, lng: 0 };
      layer.options = { ...opts };
      layer.setStyle = (s) => {
        Object.assign(layer.options, s || {});
        return layer;
      };
      layer.getLatLng = () => layer._latlng;
      layer.setLatLng = (ll) => {
        const parsed = toLatLngObj(ll);
        if (parsed) layer._latlng = parsed;
        return layer;
      };
      return layer;
    },
    marker: (latlng, opts = {}) => {
      let curLatLng = toLatLngObj(latlng) || { lat: 23.75, lng: 120.95 };
      let attachedMap = null;
      return {
        options: opts,
        _latlng: curLatLng,
        addTo(m) {
          attachedMap = m || null;
          if (m && typeof m.addLayer === "function") m.addLayer(this);
          return this;
        },
        remove() {
          if (attachedMap && typeof attachedMap.removeLayer === "function") {
            attachedMap.removeLayer(this);
          }
          attachedMap = null;
          return this;
        },
        getLatLng() { return curLatLng; },
        setLatLng(ll) {
          const parsed = toLatLngObj(ll);
          if (parsed) curLatLng = parsed;
          return this;
        },
        on() { return this; },
        bindTooltip() { return this; }
      };
    },
    divIcon: (opts = {}) => ({ options: opts }),
    DomEvent: { stopPropagation() {} },
    map: (_id, opts = {}) => ({
      options: { ...opts },
      _zoom: typeof opts.zoom === "number" ? opts.zoom : 8,
      _minZoom: typeof opts.minZoom === "number" ? opts.minZoom : 7,
      _maxZoom: typeof opts.maxZoom === "number" ? opts.maxZoom : 18,
      _center: Array.isArray(opts.center) ? { lat: opts.center[0], lng: opts.center[1] } : { lat: 23.75, lng: 120.95 },
      _maxBounds: opts.maxBounds || null,
      _layers: new Set(),
      on() { return this; },
      addLayer(l) { this._layers.add(l); return this; },
      removeLayer(l) { this._layers.delete(l); return this; },
      hasLayer(l) { return this._layers.has(l); },
      getSize: () => ({ x: 960, y: 600, divideBy: () => ({ x: 480, y: 300 }) }),
      getCenter() { return this._center; },
      getZoom() { return this._zoom; },
      setZoom(z) { if (Number.isFinite(z)) this._zoom = z; return this; },
      getMinZoom() { return this._minZoom; },
      setMinZoom(z) { if (Number.isFinite(z)) this._minZoom = z; return this; },
      getMaxZoom() { return this._maxZoom; },
      setMaxZoom(z) { if (Number.isFinite(z)) this._maxZoom = z; return this; },
      getMaxBounds() { return this._maxBounds; },
      setMaxBounds(b) { this._maxBounds = b || null; return this; },
      getBounds() { return this._maxBounds || makeLatLngBounds([20.2, 116.5], [27.4, 123.8]); },
      getBoundsZoom(b) {
        if (!b || typeof b.isValid !== "function" || !b.isValid()) return this._zoom || 10;
        const sw = b.getSouthWest();
        const ne = b.getNorthEast();
        const span = Math.max(Math.abs(ne.lat - sw.lat), Math.abs(ne.lng - sw.lng));
        if (span <= 0.12) return 13;
        if (span <= 0.25) return 12;
        if (span <= 0.5) return 11;
        if (span <= 1.0) return 10;
        if (span <= 2.0) return 9;
        if (span <= 5.0) return 8;
        if (span <= 12.0) return 6;
        if (span <= 30.0) return 5;
        if (span <= 80.0) return 4;
        return 2;
      },
      getZoomScale: () => 1,
      project: () => ({ x: 480, y: 300 }),
      latLngToContainerPoint: () => ({ x: 480, y: 300 }),
      setView(c, z) {
        const pt = toLatLngObj(c);
        if (pt) this._center = pt;
        if (typeof z === "number") this._zoom = z;
        return this;
      },
      fitBounds(b, fitOpts = {}) {
        if (b && typeof b.isValid === "function" && b.isValid()) {
          this._center = b.getCenter();
          const maxZ = typeof fitOpts.maxZoom === "number" ? fitOpts.maxZoom : this._maxZoom;
          this._zoom = Math.min(maxZ, this.getBoundsZoom(b));
        }
        return this;
      },
      flyToBounds(b, fitOpts = {}) { return this.fitBounds(b, fitOpts); },
      flyTo(c, z) {
        const pt = toLatLngObj(c);
        if (pt) this._center = pt;
        if (typeof z === "number") this._zoom = z;
        return this;
      },
      panTo(c) {
        const pt = toLatLngObj(c);
        if (pt) this._center = pt;
        return this;
      },
      zoomIn() { this._zoom = Math.min(this._maxZoom, this._zoom + 1); },
      zoomOut() { this._zoom = Math.max(this._minZoom, this._zoom - 1); },
      invalidateSize() {},
      createPane: () => ({ style: {} }),
      getPane: () => ({ style: {} })
    })
  };
}
let map = null;
let canvasRenderer = null;
let activeTileLayers = [];
let railTileLayers = [];
let geoLayerGroup = null;
let countyBorderLayerGroup = null;
let microstateLayerGroup = null;
let disputedBorderLayerGroup = null;
let _packAttributionText = "";
let rafMovePending = false;

const TAIWAN_MAX_BOUNDS = L.latLngBounds([20.2, 116.5], [27.4, 123.8]);
const TAIWAN_FULL_VIEW_BOUNDS = L.latLngBounds([21.82, 119.25], [25.38, 122.08]);
const WORLD_WRAP_OFFSETS = [-360, 360];
let _activeWorldWrapBand = 0;

function getActiveWorldWrapBand() {
  const mv = typeof _mapActivePackView === "function" ? _mapActivePackView() : null;
  if (!mv || !mv.worldCopyJump || !map || typeof map.getCenter !== "function") return 0;
  const c = map.getCenter();
  if (!c || !Number.isFinite(c.lng)) return 0;
  const band = Math.round(c.lng / 360) * 360;
  return Object.is(band, -0) ? 0 : band;
}

function getActiveWorldWrapOffsets() {
  const mv = typeof _mapActivePackView === "function" ? _mapActivePackView() : null;
  if (!mv || !mv.worldCopyJump) return [0];
  const band = getActiveWorldWrapBand();
  return [band - 360, band, band + 360];
}

function resolveWorldWrapSlotOffset(curOffset, targetBand) {
  const minOff = targetBand - 360;
  const mod = ((((curOffset - minOff) % 1080) + 1080) % 1080);
  return minOff + mod;
}

function shiftLeafletLatLngsLng(latlngs, deltaLng) {
  if (!Array.isArray(latlngs)) {
    if (latlngs && Number.isFinite(latlngs.lat) && Number.isFinite(latlngs.lng)) {
      return [latlngs.lat, latlngs.lng + deltaLng];
    }
    return latlngs;
  }
  if (latlngs.length >= 2 && typeof latlngs[0] === "number" && typeof latlngs[1] === "number") {
    return [latlngs[0], latlngs[1] + deltaLng];
  }
  return latlngs.map((item) => shiftLeafletLatLngsLng(item, deltaLng));
}

function shiftLayerLng(layer, deltaLng) {
  if (!layer || !deltaLng) return;
  if (typeof layer.getLatLngs === "function" && typeof layer.setLatLngs === "function") {
    layer.setLatLngs(shiftLeafletLatLngsLng(layer.getLatLngs(), deltaLng));
    return;
  }
  if (typeof layer.getLatLng === "function" && typeof layer.setLatLng === "function") {
    const ll = layer.getLatLng();
    if (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lng)) {
      layer.setLatLng([ll.lat, ll.lng + deltaLng]);
    }
    return;
  }
  if (typeof layer.eachLayer === "function") {
    layer.eachLayer((sub) => {
      if (sub && sub !== layer) shiftLayerLng(sub, deltaLng);
    });
  }
}

function syncWorldWrapBand() {
  const mv = typeof _mapActivePackView === "function" ? _mapActivePackView() : null;
  if (!mv || !mv.worldCopyJump || !map) return false;
  const targetBand = getActiveWorldWrapBand();
  if (targetBand === _activeWorldWrapBand) return false;

  const recycleLayer = (layer) => {
    if (!layer) return;
    const curOff = Number.isFinite(layer._worldWrapOffset) ? layer._worldWrapOffset : 0;
    const nextOff = resolveWorldWrapSlotOffset(curOff, targetBand);
    const delta = nextOff - curOff;
    if (delta !== 0) {
      shiftLayerLng(layer, delta);
      layer._worldWrapOffset = nextOff;
    }
  };

  _itemLayersById.forEach((layers) => {
    if (Array.isArray(layers)) layers.forEach(recycleLayer);
  });
  if (countyBorderLayerGroup && typeof countyBorderLayerGroup.eachLayer === "function") {
    countyBorderLayerGroup.eachLayer((sub) => {
      if (sub && sub !== countyBorderLayerGroup) recycleLayer(sub);
    });
  }
  if (satelliteTargetMarker) recycleLayer(satelliteTargetMarker);
  if (satelliteTargetWrapMarkers.length > 0) satelliteTargetWrapMarkers.forEach(recycleLayer);

  _activeWorldWrapBand = targetBand;
  return true;
}

function normalizeWorldLng(lng) {
  const n = Number(lng);
  if (!Number.isFinite(n)) return 0;
  return ((((n + 180) % 360) + 360) % 360) - 180;
}

function getClosestWrappedLng(targetLng, refLng) {
  const t = Number(targetLng);
  const r = Number(refLng);
  if (!Number.isFinite(t) || !Number.isFinite(r)) return t;
  return r + normalizeWorldLng(t - r);
}

function shiftGeoJsonCoordsLng(coords, lngOffset) {
  if (!Array.isArray(coords)) return coords;
  if (coords.length >= 2 && typeof coords[0] === "number" && typeof coords[1] === "number") {
    return coords.length === 2
      ? [coords[0] + lngOffset, coords[1]]
      : [coords[0] + lngOffset, coords[1], ...coords.slice(2)];
  }
  return coords.map((item) => shiftGeoJsonCoordsLng(item, lngOffset));
}

function shiftGeoJsonFeatureLng(obj, lngOffset) {
  if (!obj || !lngOffset) return obj;
  if (obj.type === "FeatureCollection" && Array.isArray(obj.features)) {
    return {
      ...obj,
      features: obj.features.map((f) => shiftGeoJsonFeatureLng(f, lngOffset))
    };
  }
  if (obj.type === "Feature" && obj.geometry) {
    return {
      ...obj,
      geometry: shiftGeoJsonFeatureLng(obj.geometry, lngOffset)
    };
  }
  if (obj.type === "GeometryCollection" && Array.isArray(obj.geometries)) {
    return {
      ...obj,
      geometries: obj.geometries.map((g) => shiftGeoJsonFeatureLng(g, lngOffset))
    };
  }
  if (obj.coordinates) {
    return {
      ...obj,
      coordinates: shiftGeoJsonCoordsLng(obj.coordinates, lngOffset)
    };
  }
  return obj;
}

const _packTopoDataCache = new Map();
const _itemLayersById = new Map();

function getCachedPackTopoData(packId) {
  return _packTopoDataCache.get(packId) || null;
}

function setCachedPackTopoData(packId, data) {
  if (packId && data) _packTopoDataCache.set(packId, data);
}

function _mapActiveItems() {
  return typeof getActiveItems === "function" ? getActiveItems() : ALL_TOWNS;
}

function _mapActiveGroups() {
  return typeof getActiveGroups === "function" ? getActiveGroups() : TAIWAN_ADMIN_DATA;
}

function _mapActiveGroupByName(name) {
  return typeof getActiveGroupByName === "function"
    ? getActiveGroupByName(name)
    : (typeof COUNTY_BY_NAME !== "undefined" ? COUNTY_BY_NAME[name] || null : null);
}

function _mapActiveGroupColor(name) {
  return typeof getActiveGroupColor === "function"
    ? getActiveGroupColor(name)
    : (typeof COUNTY_COLORS !== "undefined" && COUNTY_COLORS[name] ? COUNTY_COLORS[name] : "#38bdf8");
}

function _mapActivePackView() {
  return typeof getActivePackMapView === "function"
    ? getActivePackMapView()
    : {
        center: [23.75, 120.95],
        defaultZoom: 8,
        minZoom: 7,
        maxZoom: 18,
        maxBounds: [[20.2, 116.5], [27.4, 123.8]],
        fullViewBounds: [[21.82, 119.25], [25.38, 122.08]],
        targetMaxZoom: 12,
        mainPolygonDistThresholdDeg: 0.35,
        groupMainDistThresholdDeg: 0.45,
        pureIslandGroups: ["澎湖縣", "金門縣", "連江縣"],
        offshoreExclusionSet: typeof TAIWAN_MAINLAND_OFFSHORE_SET !== "undefined" ? TAIWAN_MAINLAND_OFFSHORE_SET : null,
        worldCopyJump: false
      };
}

function _toLeafletBounds(rawBounds) {
  if (!rawBounds) return null;
  if (typeof rawBounds.isValid === "function") return rawBounds;
  if (Array.isArray(rawBounds) && rawBounds.length >= 2) {
    return L.latLngBounds(rawBounds[0], rawBounds[1]);
  }
  return null;
}

const GIS_TILES = {
  terrain_relief: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}",
  terrain_base: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}",
  street_dark_base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
  satellite: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  satellite_night: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png",
  gis_roads_overlay: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
  gis_railway_overlay: "https://{s}.tiles.openrailwaymap.org/signals/{z}/{x}/{y}.png"
};

function resolveSatelliteQuestionStyle(difficulty = state.difficulty, style = state.satelliteStyle, rng = Math.random) {
  if (style === "night") return "night";
  if (style === "day") return "day";
  if (style === "hybrid") {
    const r = typeof rng === "function" ? rng() : Math.random();
    const nightProb = difficulty === "county_only" ? 0.7 : 0.3;
    return r < nightProb ? "night" : "day";
  }
  return "day";
}

// Unified zoom-responsive typography & POI marker scale (shared by townships, stations, and POIs)
function computeMapZoomScaleMetrics(zoom) {
  const z = Number.isFinite(zoom) ? zoom : 8;
  const rawScale = typeof state !== "undefined" && state && Number.isFinite(Number(state.mapFontScale))
    ? Number(state.mapFontScale)
    : 1.0;
  const fontScale = Math.max(0.7, Math.min(2.0, rawScale));
  let base;
  if (z >= 12) {
    base = { labelFontPx: 12.5, poiGlyphPx: 18, poiHaloPx: 25, poiTagOffsetPx: 15, stTipPadYPx: 1.5, stTipPadXPx: 6 };
  } else if (z >= 11) {
    base = { labelFontPx: 11.5, poiGlyphPx: 16, poiHaloPx: 22, poiTagOffsetPx: 13.5, stTipPadYPx: 1, stTipPadXPx: 5.5 };
  } else if (z >= 10) {
    base = { labelFontPx: 10.5, poiGlyphPx: 14, poiHaloPx: 19, poiTagOffsetPx: 12, stTipPadYPx: 1, stTipPadXPx: 5 };
  } else if (z >= 9) {
    base = { labelFontPx: 9.5, poiGlyphPx: 12, poiHaloPx: 16.5, poiTagOffsetPx: 10.5, stTipPadYPx: 0.5, stTipPadXPx: 4.5 };
  } else if (z >= 8) {
    base = { labelFontPx: 8.5, poiGlyphPx: 10.5, poiHaloPx: 14.5, poiTagOffsetPx: 9.5, stTipPadYPx: 0.5, stTipPadXPx: 4 };
  } else {
    base = { labelFontPx: 8, poiGlyphPx: 9.5, poiHaloPx: 13, poiTagOffsetPx: 8.5, stTipPadYPx: 0.5, stTipPadXPx: 3.5 };
  }
  if (fontScale === 1.0) {
    return { ...base, hoverFontPx: 11 };
  }
  const iconScale = Math.round((0.75 + 0.25 * fontScale) * 100) / 100;
  return {
    labelFontPx: Math.round(base.labelFontPx * fontScale * 10) / 10,
    hoverFontPx: Math.round(11 * fontScale * 10) / 10,
    poiGlyphPx: Math.round(base.poiGlyphPx * iconScale * 10) / 10,
    poiHaloPx: Math.round(base.poiHaloPx * iconScale * 10) / 10,
    poiTagOffsetPx: Math.round(base.poiTagOffsetPx * iconScale * 10) / 10,
    stTipPadYPx: Math.round(base.stTipPadYPx * fontScale * 10) / 10,
    stTipPadXPx: Math.round(base.stTipPadXPx * fontScale * 10) / 10
  };
}

function applyMapZoomVisualVars(zoom, force = false) {
  const host = document.getElementById("map-container") || document.getElementById("leaflet-map");
  if (!host || !host.style) return;
  const m = computeMapZoomScaleMetrics(zoom);
  const key = `${m.labelFontPx}|${m.poiGlyphPx}|${m.poiHaloPx}|${m.poiTagOffsetPx}|${m.stTipPadYPx}|${m.stTipPadXPx}`;
  if (!force && applyMapZoomVisualVars._lastMetricsKey === key) return;
  applyMapZoomVisualVars._lastMetricsKey = key;
  host.style.setProperty("--map-label-size", `${m.labelFontPx}px`);
  host.style.setProperty("--poi-glyph-size", `${m.poiGlyphPx}px`);
  host.style.setProperty("--poi-halo-size", `${m.poiHaloPx}px`);
  host.style.setProperty("--poi-tag-offset", `${m.poiTagOffsetPx}px`);
  host.style.setProperty("--st-tip-pad-y", `${m.stTipPadYPx}px`);
  host.style.setProperty("--st-tip-pad-x", `${m.stTipPadXPx}px`);
}

function refreshMapTypographyScale() {
  const z = map && typeof map.getZoom === "function" ? map.getZoom() : 8;
  applyMapZoomVisualVars(z, true);
  if (typeof renderSmartLabelsAndLeaderLines === "function") {
    renderSmartLabelsAndLeaderLines();
  }
}

function initMap() {
  // Use HTML5 Canvas Renderer instead of 368 separate SVG DOM nodes for 60FPS performance!
  canvasRenderer = L.canvas({ padding: 0.4 });
  const mv = _mapActivePackView();
  const initMaxBounds = _toLeafletBounds(mv.maxBounds);

  map = L.map("leaflet-map", {
    center: Array.isArray(mv.center) ? mv.center : [23.75, 120.95],
    zoom: Number.isFinite(mv.defaultZoom) ? mv.defaultZoom : 8,
    minZoom: Number.isFinite(mv.minZoom) ? mv.minZoom : 7,
    maxZoom: Number.isFinite(mv.maxZoom) ? mv.maxZoom : 18,
    maxBounds: initMaxBounds || undefined,
    maxBoundsViscosity: initMaxBounds ? 0.9 : 0.0,
    // Keep Leaflet's native worldCopyJump disabled so panning across ±180° never snaps/reloads tiles or flashes canvas/labels; syncWorldWrapBand() leapfrogs off-screen copies instead.
    worldCopyJump: false,
    preferCanvas: true,
    renderer: canvasRenderer,
    zoomControl: false,
    attributionControl: true
  });

  applyMapZoomVisualVars(map.getZoom());
  geoLayerGroup = L.layerGroup().addTo(map);
  countyBorderLayerGroup = L.layerGroup().addTo(map);
  microstateLayerGroup = L.layerGroup().addTo(map);
  disputedBorderLayerGroup = L.layerGroup().addTo(map);

  updateRoadAndRailwayTileOverlays();
  const activePack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  if (activePack && activePack.id !== "tw_modern" && typeof activePack.loadTopoData === "function") {
    Promise.resolve(activePack.loadTopoData()).then((td) => rebuildMapLayers(td));
  } else {
    loadRealTaiwanTopoJSON();
  }

  const svgEl = document.getElementById("leader-overlay-svg");
  const domEl = document.getElementById("labels-overlay-dom");
  let isCssZoomAnimActive = false;

  // Apply exact sub-pixel Web Mercator affine transform (translate3d + scale) on GPU during zoom & pan!
  function applyOverlayAffineTransform(targetCenter, targetZoom, useCssTransition) {
    if (!svgEl || !domEl || !lastRenderCenter || lastRenderZoom === null) return;
    const half = map.getSize().divideBy(2);
    const scale = map.getZoomScale(targetZoom, lastRenderZoom);
    const cOld = map.project(lastRenderCenter, lastRenderZoom);
    const cNew = map.project(targetCenter, targetZoom);
    const tx = scale * (cOld.x - half.x) - cNew.x + half.x;
    const ty = scale * (cOld.y - half.y) - cNew.y + half.y;

    const transCss = useCssTransition
      ? "transform 0.25s cubic-bezier(0, 0, 0.25, 1)"
      : "none";
    const xformCss = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(5)})`;

    svgEl.style.transition = transCss;
    domEl.style.transition = transCss;
    svgEl.style.transform = xformCss;
    domEl.style.transform = xformCss;
  }

  map.on("movestart zoomstart", () => {
    if (state.dragSyncMode === "hide_on_move") {
      if (svgEl) svgEl.classList.add("overlay-moving-hidden");
      if (domEl) domEl.classList.add("overlay-moving-hidden");
    }
  });

  // Leaflet wheel / button / double-click CSS3D zoom animation hook (0.25s cubic-bezier(0,0,0.25,1))
  map.on("zoomanim", (ev) => {
    if (state.dragSyncMode === "hide_on_move") return;
    isCssZoomAnimActive = true;
    applyOverlayAffineTransform(ev.center, ev.zoom, true);
  });

  // Continuous pan / pinch-zoom / flyTo frame-by-frame hook
  map.on("move zoom", () => {
    syncWorldWrapBand();
    if (state.dragSyncMode === "hide_on_move") return;
    if (isCssZoomAnimActive) return; // Let CSS transition handle standard zoomanim smoothly
    applyOverlayAffineTransform(map.getCenter(), map.getZoom(), false);
  });

  map.on("moveend zoomend", () => {
    isCssZoomAnimActive = false;
    if (svgEl) svgEl.classList.remove("overlay-moving-hidden");
    if (domEl) domEl.classList.remove("overlay-moving-hidden");
    syncWorldWrapBand();
    applyMapZoomVisualVars(map.getZoom());
    updateTransportZoomClass();
    if (typeof syncPoiViewportMarkers === "function") syncPoiViewportMarkers(false);
    renderSmartLabelsAndLeaderLines();
  });

  map.on("click", (ev) => {
    if (state.playMode === "pin_drop" && typeof handlePinDropMapClick === "function" && ev && ev.latlng) {
      handlePinDropMapClick(ev.latlng);
    }
  });

  map.on("dblclick", (ev) => {
    if (
      state.playMode === "pin_drop" &&
      state.pinDropDoubleClickSubmit === true &&
      typeof handlePinDropMapDoubleClick === "function" &&
      ev &&
      ev.latlng
    ) {
      if (ev.originalEvent && typeof ev.originalEvent.preventDefault === "function") {
        ev.originalEvent.preventDefault();
      }
      handlePinDropMapDoubleClick(ev.latlng);
    }
  });

  map.on("dragstart", () => {
    if (state.playMode === "pin_drop" && typeof cancelPinDropAutoNext === "function") {
      cancelPinDropAutoNext();
    }
  });

  // Mobile Virtual Keyboard Detection & Dynamic Full-Bleed Viewport Controller
  // Automatically detects when mobile virtual keyboard pops up via visualViewport API:
  // - When keyboard is OPEN: hides the reservable bottom status strip, shrinks #map-container to fit 100% between header and input dock right above the keyboard, and locks scroll at top so map & buttons never drift off-screen!
  // - When keyboard is CLOSED: restores full-screen 100% map + input dock height!
  let maxMobileUnkeyboardedH = window.innerHeight;
  let lastOrientationWidth = window.innerWidth;
  let lastFullscreenActive = false;
  let kbSyncRaf = null;
  let wasMobileKbOpen = false;
  let kbSettleTimers = [];

  function refreshMapViewportAndOverlays() {
    if (!map) return;
    map.invalidateSize({ pan: false, animate: false });
    if (canvasRenderer && typeof canvasRenderer._update === "function") {
      try { canvasRenderer._update(); } catch (_) {}
    }
    renderSmartLabelsAndLeaderLines();
  }

  function scheduleKbSettleResync() {
    kbSettleTimers.forEach((id) => clearTimeout(id));
    kbSettleTimers = [120, 360].map((ms) =>
      setTimeout(() => {
        syncMobileKeyboardViewport(false);
      }, ms)
    );
  }

  function syncMobileKeyboardViewport(allowScheduleSettle = true) {
    if (kbSyncRaf) cancelAnimationFrame(kbSyncRaf);
    kbSyncRaf = requestAnimationFrame(() => {
      const mapContainerEl = document.getElementById("map-container");
      const headerEl = document.querySelector("header");
      const dockEl = document.getElementById("input-dock-card");
      const mainStageEl = document.querySelector("main");
      if (!mapContainerEl || !headerEl || !dockEl) return;

      const isFsActive = Boolean(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.body.classList.contains("app-fullscreen") ||
        document.body.classList.contains("app-pseudo-fullscreen")
      );
      const isCompactViewport =
        window.innerWidth < 640 ||
        (window.innerWidth < 1024 && window.innerHeight <= 540);

      // Desktop / Standard Tablet: clear mobile inline height overrides
      if (!isCompactViewport) {
        wasMobileKbOpen = false;
        lastFullscreenActive = isFsActive;
        document.body.classList.remove("mobile-kb-open");
        mapContainerEl.style.height = "";
        if (mainStageEl) mainStageEl.style.transform = "";
        refreshMapViewportAndOverlays();
        return;
      }

      if (Math.abs(window.innerWidth - lastOrientationWidth) > 60 || isFsActive !== lastFullscreenActive) {
        lastOrientationWidth = window.innerWidth;
        lastFullscreenActive = isFsActive;
        maxMobileUnkeyboardedH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      }

      const vv = window.visualViewport;
      const vHeight = vv ? vv.height : window.innerHeight;
      const vOffsetTop = vv ? vv.offsetTop : 0;

      if (vHeight > maxMobileUnkeyboardedH) {
        maxMobileUnkeyboardedH = vHeight;
      }

      const activeEl = document.activeElement;
      const isDockInputFocused =
        activeEl &&
        dockEl.contains(activeEl) &&
        (activeEl.tagName === "INPUT" || activeEl.tagName === "SELECT");

      const heightDrop = maxMobileUnkeyboardedH - vHeight;
      const isKbOpen = heightDrop > 105 || (isDockInputFocused && vHeight < maxMobileUnkeyboardedH * 0.78);

      document.documentElement.style.setProperty("--vvh", `${Math.round(vHeight)}px`);
      document.body.classList.toggle("mobile-kb-open", isKbOpen);

      // Measure actual header & dock height after class toggle and set exact remaining map height
      const headerH = headerEl.offsetHeight || 44;
      const dockH = dockEl.offsetHeight || 78;
      const minMapH = isKbOpen || window.innerHeight <= 540 ? 150 : 320;
      const targetMapH = Math.max(minMapH, Math.floor(vHeight - headerH - dockH));
      mapContainerEl.style.height = `${targetMapH}px`;

      if (isKbOpen || isDockInputFocused) {
        if (window.scrollY > 0) {
          window.scrollTo(0, 0);
        }
        if (mainStageEl) {
          mainStageEl.style.transform = vOffsetTop > 1 ? `translateY(${Math.round(vOffsetTop)}px)` : "";
        }
      } else {
        if (wasMobileKbOpen && window.scrollY > 0) {
          window.scrollTo(0, 0);
        }
        if (mainStageEl) {
          mainStageEl.style.transform = "";
        }
      }

      // Force synchronous layout flush before Leaflet reads container size
      void mapContainerEl.offsetHeight;
      refreshMapViewportAndOverlays();

      const kbJustClosed = wasMobileKbOpen && !isKbOpen;
      wasMobileKbOpen = isKbOpen;
      if (kbJustClosed && allowScheduleSettle) {
        scheduleKbSettleResync();
      }
    });
  }

  // Observe real container size changes (handles Android back-button keyboard close without blur)
  const mapContainerForObs = document.getElementById("map-container");
  if (mapContainerForObs && typeof ResizeObserver !== "undefined") {
    let obsRaf = null;
    const mapResizeObserver = new ResizeObserver(() => {
      if (obsRaf) cancelAnimationFrame(obsRaf);
      obsRaf = requestAnimationFrame(refreshMapViewportAndOverlays);
    });
    mapResizeObserver.observe(mapContainerForObs);
  }

  window.syncMobileViewportLayout = syncMobileKeyboardViewport;
  window.addEventListener("resize", syncMobileKeyboardViewport);
  window.addEventListener("orientationchange", () => {
    syncMobileKeyboardViewport();
    setTimeout(() => syncMobileKeyboardViewport(false), 200);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncMobileKeyboardViewport);
    window.visualViewport.addEventListener("scroll", syncMobileKeyboardViewport);
  }

  const dockInputs = [
    document.getElementById("answer-input"),
    document.getElementById("suffix-input"),
    document.getElementById("prefix-select")
  ];
  dockInputs.forEach((inp) => {
    if (!inp) return;
    inp.addEventListener("focus", () => {
      syncMobileKeyboardViewport();
      setTimeout(syncMobileKeyboardViewport, 120);
      setTimeout(syncMobileKeyboardViewport, 300);
    });
    inp.addEventListener("blur", () => {
      setTimeout(syncMobileKeyboardViewport, 100);
      setTimeout(syncMobileKeyboardViewport, 280);
    });
  });

  // Initial first-screen full-bleed sizing on mobile
  setTimeout(syncMobileKeyboardViewport, 60);
}

function applyMapPackViewport(pack, options = {}) {
  if (!map) return;
  const mv = (pack && pack.mapView) || _mapActivePackView();
  const minZ = Number.isFinite(mv.minZoom) ? mv.minZoom : 2;
  const maxZ = Number.isFinite(mv.maxZoom) ? mv.maxZoom : 18;
  const maxB = _toLeafletBounds(mv.maxBounds);
  const fullB = _toLeafletBounds(mv.fullViewBounds);

  if (typeof map.setMinZoom === "function") map.setMinZoom(minZ);
  if (typeof map.setMaxZoom === "function") map.setMaxZoom(maxZ);
  if (typeof map.setMaxBounds === "function") {
    map.setMaxBounds(maxB || null);
  }
  if (map.options) {
    map.options.maxBoundsViscosity = maxB ? 0.9 : 0.0;
    map.options.worldCopyJump = false;
  }

  state.satelliteViewportLocked = false;
  applyMapZoomVisualVars._lastMetricsKey = null;

  if (options.fly !== false) {
    if (fullB && fullB.isValid()) {
      if (typeof map.flyToBounds === "function") {
        map.flyToBounds(fullB, { padding: [20, 20], duration: 0.25 });
      } else if (typeof map.fitBounds === "function") {
        map.fitBounds(fullB, { padding: [20, 20] });
      }
    } else if (Array.isArray(mv.center)) {
      if (typeof map.setView === "function") {
        map.setView(mv.center, Number.isFinite(mv.defaultZoom) ? mv.defaultZoom : 8);
      } else if (typeof map.flyTo === "function") {
        map.flyTo(mv.center, Number.isFinite(mv.defaultZoom) ? mv.defaultZoom : 8, { duration: 0.25 });
      }
    }
  }
  if (typeof map.getZoom === "function") {
    applyMapZoomVisualVars(map.getZoom());
  }
}

function clearActiveMapLayers(prevPack = null) {
  if (geoLayerGroup && typeof geoLayerGroup.clearLayers === "function") {
    geoLayerGroup.clearLayers();
  }
  if (countyBorderLayerGroup && typeof countyBorderLayerGroup.clearLayers === "function") {
    countyBorderLayerGroup.clearLayers();
  }
  if (microstateLayerGroup && typeof microstateLayerGroup.clearLayers === "function") {
    microstateLayerGroup.clearLayers();
  }
  if (disputedBorderLayerGroup && typeof disputedBorderLayerGroup.clearLayers === "function") {
    disputedBorderLayerGroup.clearLayers();
  }
  _itemLayersById.clear();
  clearSatelliteTargetMarker();

  const items = prevPack && typeof prevPack.getItems === "function" ? prevPack.getItems() : _mapActiveItems();
  const groups = prevPack && typeof prevPack.getGroups === "function" ? prevPack.getGroups() : _mapActiveGroups();
  if (Array.isArray(items)) {
    items.forEach((t) => {
      t.layers = [];
    });
  }
  if (Array.isArray(groups)) {
    groups.forEach((g) => {
      g.bounds = null;
      g.mainBounds = null;
      g.mainPoint = null;
    });
  }
  if (typeof document !== "undefined") {
    const svgEl = document.getElementById("leader-overlay-svg");
    const domEl = document.getElementById("labels-overlay-dom");
    if (svgEl && typeof svgEl.replaceChildren === "function") svgEl.replaceChildren();
    if (domEl && typeof domEl.replaceChildren === "function") domEl.replaceChildren();
  }
}

function resetToFullPackView() {
  if (!map) return;
  const pack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  if (state.satelliteViewportLocked && state.role !== "spectator") {
    if (typeof setFeedback === "function") {
      const label = pack && pack.id !== "tw_modern" ? "全圖" : "全台灣";
      setFeedback(`🔒 衛星視野鎖定中，無法拉遠檢視${label}！`, "warn");
    }
    return;
  }
  const mv = _mapActivePackView();
  const fullB =
    _toLeafletBounds(mv.fullViewBounds) ||
    (!pack || pack.id === "tw_modern" ? TAIWAN_FULL_VIEW_BOUNDS : null);
  if (fullB && fullB.isValid()) {
    map.flyToBounds(fullB, { padding: [20, 20], duration: 0.28 });
  } else if (Array.isArray(mv.center)) {
    map.flyTo(mv.center, Number.isFinite(mv.defaultZoom) ? mv.defaultZoom : 8, { duration: 0.28 });
  }
}

function resetToFullTaiwanView() {
  return resetToFullPackView();
}

function zoomToCountyCenter(countyName) {
  const c = _mapActiveGroupByName(countyName);
  if (!c || !map) return;
  const mv = _mapActivePackView();
  const maxZ = Number.isFinite(mv.targetMaxZoom) ? mv.targetMaxZoom : 12;
  const fallbackZ = Number.isFinite(mv.groupFocusZoom) ? mv.groupFocusZoom : 11;
  const targetB = (c.mainBounds && typeof c.mainBounds.isValid === "function" && c.mainBounds.isValid())
    ? c.mainBounds
    : c.bounds;
  if (targetB && targetB.isValid()) {
    map.flyToBounds(targetB, { padding: [45, 45], maxZoom: maxZ, duration: 0.28 });
  } else if (Number.isFinite(c.lat) && Number.isFinite(c.lng)) {
    map.flyTo([c.lat, c.lng], fallbackZ, { duration: 0.28 });
  }
}

function computeMainPolygonBounds(geojsonFeature, options = {}) {
  const mv = _mapActivePackView();
  const distThresholdDeg =
    typeof options.distThresholdDeg === "number"
      ? options.distThresholdDeg
      : (Number.isFinite(mv.mainPolygonDistThresholdDeg) ? mv.mainPolygonDistThresholdDeg : 0.35);
  const geom = geojsonFeature && geojsonFeature.type === "Feature" ? geojsonFeature.geometry : geojsonFeature;
  if (!geom || !geom.coordinates) return L.latLngBounds();

  const outerRings = [];
  if (geom.type === "Polygon" && Array.isArray(geom.coordinates[0])) {
    outerRings.push(geom.coordinates[0]);
  } else if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
    geom.coordinates.forEach((poly) => {
      if (Array.isArray(poly) && Array.isArray(poly[0])) {
        outerRings.push(poly[0]);
      }
    });
  }
  if (outerRings.length === 0) return L.latLngBounds();

  const ringInfos = [];
  outerRings.forEach((ring) => {
    if (!Array.isArray(ring) || ring.length === 0) return;
    let area2 = 0;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const pt = ring[i];
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      const next = ring[(i + 1) % ring.length];
      if (Array.isArray(next) && next.length >= 2) {
        const nLng = Number(next[0]);
        const nLat = Number(next[1]);
        if (Number.isFinite(nLng) && Number.isFinite(nLat)) {
          area2 += lng * nLat - nLng * lat;
        }
      }
    }
    if (!Number.isFinite(minLat) || !Number.isFinite(minLng)) return;
    ringInfos.push({
      area: 0.5 * Math.abs(area2),
      minLat,
      maxLat,
      minLng,
      maxLng,
      centerLat: (minLat + maxLat) / 2,
      centerLng: (minLng + maxLng) / 2
    });
  });

  if (ringInfos.length === 0) return L.latLngBounds();

  let mainRing = ringInfos[0];
  for (let i = 1; i < ringInfos.length; i++) {
    if (ringInfos[i].area > mainRing.area) {
      mainRing = ringInfos[i];
    }
  }

  let outMinLat = mainRing.minLat;
  let outMaxLat = mainRing.maxLat;
  let outMinLng = mainRing.minLng;
  let outMaxLng = mainRing.maxLng;

  ringInfos.forEach((info) => {
    const dist = Math.hypot(info.centerLat - mainRing.centerLat, info.centerLng - mainRing.centerLng);
    if (dist <= distThresholdDeg) {
      if (info.minLat < outMinLat) outMinLat = info.minLat;
      if (info.maxLat > outMaxLat) outMaxLat = info.maxLat;
      if (info.minLng < outMinLng) outMinLng = info.minLng;
      if (info.maxLng > outMaxLng) outMaxLng = info.maxLng;
    }
  });

  return L.latLngBounds([outMinLat, outMinLng], [outMaxLat, outMaxLng]);
}

function computeCountyMainBounds(countyName, townList = null, options = {}) {
  const mv = _mapActivePackView();
  const distThresholdDeg =
    typeof options.distThresholdDeg === "number"
      ? options.distThresholdDeg
      : (Number.isFinite(mv.groupMainDistThresholdDeg) ? mv.groupMainDistThresholdDeg : 0.45);
  const pureIslands = Array.isArray(mv.pureIslandGroups) ? mv.pureIslandGroups : ["澎湖縣", "金門縣", "連江縣"];
  const isPureIslandCounty = pureIslands.includes(countyName);
  const allCountyTowns = Array.isArray(townList)
    ? townList
    : _mapActiveItems().filter((t) => t.countyName === countyName);

  const townsWithBounds = allCountyTowns.filter((t) => {
    const b = (t.mainBounds && typeof t.mainBounds.isValid === "function" && t.mainBounds.isValid())
      ? t.mainBounds
      : t.bounds;
    return Boolean(b && typeof b.isValid === "function" && b.isValid());
  });
  if (townsWithBounds.length === 0) return null;

  let candidates = townsWithBounds;
  const offshoreSet =
    mv.offshoreExclusionSet !== undefined
      ? mv.offshoreExclusionSet
      : (typeof TAIWAN_MAINLAND_OFFSHORE_SET !== "undefined" ? TAIWAN_MAINLAND_OFFSHORE_SET : null);
  if (!isPureIslandCounty && offshoreSet && typeof offshoreSet.has === "function") {
    const mainlandOnly = townsWithBounds.filter((t) => !offshoreSet.has(t.fullCountyTown));
    if (mainlandOnly.length > 0) {
      candidates = mainlandOnly;
    }
  }

  const items = candidates.map((t) => {
    const b = (t.mainBounds && typeof t.mainBounds.isValid === "function" && t.mainBounds.isValid())
      ? t.mainBounds
      : t.bounds;
    const sw = b.getSouthWest();
    const ne = b.getNorthEast();
    const area = Math.max(1e-9, Math.abs(ne.lat - sw.lat) * Math.abs(ne.lng - sw.lng));
    return {
      town: t,
      bounds: b,
      centerLat: (sw.lat + ne.lat) / 2,
      centerLng: (sw.lng + ne.lng) / 2,
      area
    };
  });

  let primary = items[0];
  for (let i = 1; i < items.length; i++) {
    if (items[i].area > primary.area) {
      primary = items[i];
    }
  }

  // Connected cluster BFS from primary town using distThresholdDeg (0.45 deg)
  const kept = [primary];
  const visited = new Set([primary]);
  let idx = 0;
  while (idx < kept.length) {
    const cur = kept[idx++];
    for (let i = 0; i < items.length; i++) {
      const other = items[i];
      if (visited.has(other)) continue;
      const dist = Math.hypot(other.centerLat - cur.centerLat, other.centerLng - cur.centerLng);
      if (dist <= distThresholdDeg) {
        visited.add(other);
        kept.push(other);
      }
    }
  }

  const outBounds = L.latLngBounds(
    kept[0].bounds.getSouthWest(),
    kept[0].bounds.getNorthEast()
  );
  for (let i = 1; i < kept.length; i++) {
    outBounds.extend(kept[i].bounds);
  }
  return outBounds;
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
    const intersects = ((yi > lat) !== (yj > lat)) &&
      (lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

function computeMainPolygonPoint(geojsonFeature, _options = {}) {
  const geom = geojsonFeature && geojsonFeature.type === "Feature" ? geojsonFeature.geometry : geojsonFeature;
  if (!geom || !geom.coordinates) return null;

  const outerRings = [];
  if (geom.type === "Polygon" && Array.isArray(geom.coordinates[0])) {
    outerRings.push(geom.coordinates[0]);
  } else if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
    geom.coordinates.forEach((poly) => {
      if (Array.isArray(poly) && Array.isArray(poly[0])) {
        outerRings.push(poly[0]);
      }
    });
  }
  if (outerRings.length === 0) return null;

  let mainRingInfo = null;
  outerRings.forEach((ring) => {
    if (!Array.isArray(ring) || ring.length < 3) return;
    let area2 = 0;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const pt = ring[i];
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      const next = ring[(i + 1) % ring.length];
      if (Array.isArray(next) && next.length >= 2) {
        const nLng = Number(next[0]);
        const nLat = Number(next[1]);
        if (Number.isFinite(nLng) && Number.isFinite(nLat)) {
          area2 += lng * nLat - nLng * lat;
        }
      }
    }
    if (!Number.isFinite(minLat) || !Number.isFinite(minLng)) return;
    const area = 0.5 * Math.abs(area2);
    if (!mainRingInfo || area > mainRingInfo.area) {
      mainRingInfo = { ring, area, minLat, maxLat, minLng, maxLng };
    }
  });

  if (!mainRingInfo) return null;
  const { ring, minLat, maxLat, minLng, maxLng } = mainRingInfo;
  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;

  if (isPointInRing(centerLng, centerLat, ring)) {
    return { lat: centerLat, lng: centerLng };
  }

  const latSpan = maxLat - minLat;
  if (latSpan > 1e-9) {
    const scanRatios = [0.5, 0.35, 0.65, 0.2, 0.8];
    for (let rIdx = 0; rIdx < scanRatios.length; rIdx++) {
      const scanLat = minLat + latSpan * scanRatios[rIdx];
      const xs = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const pi = ring[i];
        const pj = ring[j];
        if (!Array.isArray(pi) || !Array.isArray(pj) || pi.length < 2 || pj.length < 2) continue;
        const xi = Number(pi[0]);
        const yi = Number(pi[1]);
        const xj = Number(pj[0]);
        const yj = Number(pj[1]);
        if (!Number.isFinite(xi) || !Number.isFinite(yi) || !Number.isFinite(xj) || !Number.isFinite(yj)) continue;
        if ((yi > scanLat) !== (yj > scanLat)) {
          const xInt = xi + ((scanLat - yi) * (xj - xi)) / (yj - yi);
          if (Number.isFinite(xInt)) xs.push(xInt);
        }
      }
      xs.sort((a, b) => a - b);
      let bestMidLng = null;
      let bestSegLen = -1;
      for (let k = 0; k + 1 < xs.length; k++) {
        const segLen = xs[k + 1] - xs[k];
        if (segLen <= 1e-9) continue;
        const midLng = (xs[k] + xs[k + 1]) / 2;
        if (segLen > bestSegLen && isPointInRing(midLng, scanLat, ring)) {
          bestSegLen = segLen;
          bestMidLng = midLng;
        }
      }
      if (bestMidLng !== null) {
        return { lat: scanLat, lng: bestMidLng };
      }
    }
  }

  return { lat: centerLat, lng: centerLng };
}

function computeCountyMainPoint(countyName, townList = null) {
  const mv = _mapActivePackView();
  const pureIslands = Array.isArray(mv.pureIslandGroups) ? mv.pureIslandGroups : ["澎湖縣", "金門縣", "連江縣"];
  const isPureIslandCounty = pureIslands.includes(countyName);
  const allCountyTowns = Array.isArray(townList)
    ? townList
    : _mapActiveItems().filter((t) => t.countyName === countyName);

  const townsWithGeo = allCountyTowns.filter((t) => {
    if (t.mainPoint && Number.isFinite(t.mainPoint.lat) && Number.isFinite(t.mainPoint.lng)) return true;
    const b = (t.mainBounds && typeof t.mainBounds.isValid === "function" && t.mainBounds.isValid())
      ? t.mainBounds
      : t.bounds;
    return Boolean(b && typeof b.isValid === "function" && b.isValid());
  });

  if (townsWithGeo.length === 0) {
    const cObj = _mapActiveGroupByName(countyName);
    if (cObj && Number.isFinite(cObj.lat) && Number.isFinite(cObj.lng)) {
      return { lat: cObj.lat, lng: cObj.lng };
    }
    return null;
  }

  let candidates = townsWithGeo;
  const offshoreSet =
    mv.offshoreExclusionSet !== undefined
      ? mv.offshoreExclusionSet
      : (typeof TAIWAN_MAINLAND_OFFSHORE_SET !== "undefined" ? TAIWAN_MAINLAND_OFFSHORE_SET : null);
  if (!isPureIslandCounty && offshoreSet && typeof offshoreSet.has === "function") {
    const mainlandOnly = townsWithGeo.filter((t) => !offshoreSet.has(t.fullCountyTown));
    if (mainlandOnly.length > 0) {
      candidates = mainlandOnly;
    }
  }

  const cObj = _mapActiveGroupByName(countyName);
  const cBounds = (cObj && cObj.mainBounds && typeof cObj.mainBounds.isValid === "function" && cObj.mainBounds.isValid())
    ? cObj.mainBounds
    : computeCountyMainBounds(countyName, candidates);
  const fallbackCenter = Array.isArray(mv.center) ? { lat: mv.center[0], lng: mv.center[1] } : { lat: 23.75, lng: 120.95 };
  const targetCenter = (cBounds && typeof cBounds.getCenter === "function")
    ? cBounds.getCenter()
    : { lat: cObj?.lat || fallbackCenter.lat, lng: cObj?.lng || fallbackCenter.lng };

  let bestPt = null;
  let bestDist = Infinity;
  candidates.forEach((t) => {
    let pt = null;
    if (t.mainPoint && Number.isFinite(t.mainPoint.lat) && Number.isFinite(t.mainPoint.lng)) {
      pt = t.mainPoint;
    } else if (t.mainBounds && typeof t.mainBounds.isValid === "function" && t.mainBounds.isValid()) {
      pt = t.mainBounds.getCenter();
    } else if (t.bounds && typeof t.bounds.isValid === "function" && t.bounds.isValid()) {
      pt = t.bounds.getCenter();
    } else if (Number.isFinite(t.lat) && Number.isFinite(t.lng)) {
      pt = { lat: t.lat, lng: t.lng };
    }
    if (!pt || !Number.isFinite(pt.lat) || !Number.isFinite(pt.lng)) return;
    const d = Math.hypot(pt.lat - targetCenter.lat, pt.lng - targetCenter.lng);
    if (d < bestDist) {
      bestDist = d;
      bestPt = { lat: pt.lat, lng: pt.lng };
    }
  });

  return bestPt || { lat: targetCenter.lat, lng: targetCenter.lng };
}

let satelliteTargetMarker = null;
let satelliteTargetWrapMarkers = [];

function getSatelliteTargetMarker() {
  return satelliteTargetMarker;
}

function clearSatelliteTargetMarker() {
  if (satelliteTargetMarker) {
    if (typeof satelliteTargetMarker.remove === "function") {
      satelliteTargetMarker.remove();
    } else if (map && typeof map.removeLayer === "function") {
      map.removeLayer(satelliteTargetMarker);
    }
    satelliteTargetMarker = null;
  }
  if (satelliteTargetWrapMarkers.length > 0) {
    satelliteTargetWrapMarkers.forEach((m) => {
      if (m && typeof m.remove === "function") {
        m.remove();
      } else if (m && map && typeof map.removeLayer === "function") {
        map.removeLayer(m);
      }
    });
    satelliteTargetWrapMarkers = [];
  }
  state.satelliteTargetPoint = null;
}

function _buildSatelliteTargetDivIcon() {
  const pinEl = document.createElement("div");
  pinEl.className = "satellite-target-pin";
  const pulseEl = document.createElement("span");
  pulseEl.className = "satellite-target-pin-pulse";
  const coreEl = document.createElement("span");
  coreEl.className = "satellite-target-pin-core";
  coreEl.textContent = "?";
  pinEl.appendChild(pulseEl);
  pinEl.appendChild(coreEl);

  return L.divIcon({
    className: "satellite-target-pin-wrapper",
    html: pinEl,
    iconSize: [36, 36],
    iconAnchor: [18, 18]
  });
}

function updateSatelliteTargetMarker(pickObj) {
  clearSatelliteTargetMarker();
  if (!pickObj || !map || typeof L === "undefined" || typeof L.marker !== "function" || typeof L.divIcon !== "function") {
    return null;
  }

  let pt = null;
  if (pickObj.mainPoint && Number.isFinite(pickObj.mainPoint.lat) && Number.isFinite(pickObj.mainPoint.lng)) {
    pt = { lat: pickObj.mainPoint.lat, lng: pickObj.mainPoint.lng };
  } else if (state.difficulty === "county_only" && pickObj.name) {
    pt = computeCountyMainPoint(pickObj.name);
  }
  if (!pt && pickObj.mainBounds && typeof pickObj.mainBounds.isValid === "function" && pickObj.mainBounds.isValid()) {
    pt = pickObj.mainBounds.getCenter();
  }
  if (!pt && pickObj.bounds && typeof pickObj.bounds.isValid === "function" && pickObj.bounds.isValid()) {
    pt = pickObj.bounds.getCenter();
  }
  if (!pt && Number.isFinite(pickObj.lat) && Number.isFinite(pickObj.lng)) {
    pt = { lat: Number(pickObj.lat), lng: Number(pickObj.lng) };
  }
  if (!pt || !Number.isFinite(pt.lat) || !Number.isFinite(pt.lng)) {
    return null;
  }

  state.satelliteTargetPoint = { lat: pt.lat, lng: pt.lng };

  const mv = _mapActivePackView();
  const baseBand = mv && mv.worldCopyJump ? getActiveWorldWrapBand() : 0;
  satelliteTargetMarker = L.marker([pt.lat, pt.lng + baseBand], {
    icon: _buildSatelliteTargetDivIcon(),
    interactive: false,
    keyboard: false,
    zIndexOffset: 900
  }).addTo(map);
  satelliteTargetMarker._worldWrapOffset = baseBand;

  if (mv && mv.worldCopyJump) {
    WORLD_WRAP_OFFSETS.forEach((offset) => {
      const wrapOff = baseBand + offset;
      const wrapM = L.marker([pt.lat, pt.lng + wrapOff], {
        icon: _buildSatelliteTargetDivIcon(),
        interactive: false,
        keyboard: false,
        zIndexOffset: 900
      }).addTo(map);
      wrapM._worldWrapOffset = wrapOff;
      satelliteTargetWrapMarkers.push(wrapM);
    });
  }

  return satelliteTargetMarker;
}

function lockMapViewportToBounds(bounds, options = {}) {
  if (state.role === "spectator") {
    state.satelliteViewportLocked = false;
    return false;
  }
  if (!state.satelliteLockViewport && !options.force) {
    state.satelliteViewportLocked = false;
    return false;
  }
  if (!map || !bounds || (typeof bounds.isValid === "function" && !bounds.isValid())) {
    return false;
  }

  const padRatio = typeof options.padRatio === "number" ? options.padRatio : 0.22;
  const padded = typeof bounds.pad === "function" ? bounds.pad(padRatio) : bounds;
  if (typeof map.setMaxBounds === "function") {
    map.setMaxBounds(padded);
  }
  if (map.options) {
    // Eliminate mobile pinch-zoom rubber-band peeking below minZoom & elastic drag peeking past maxBounds
    map.options.bounceAtZoomLimits = false;
    map.options.maxBoundsViscosity = 1.0;
  }

  const mv = _mapActivePackView();
  const packMinFloor = Number.isFinite(mv.minZoom) ? Math.max(2, mv.minZoom) : 7;
  const maxFitZoom = typeof options.maxFitZoom === "number"
    ? options.maxFitZoom
    : (state.difficulty === "county_only"
        ? Math.min(10, Number.isFinite(mv.targetMaxZoom) ? mv.targetMaxZoom : 10)
        : (Number.isFinite(mv.targetMaxZoom) ? mv.targetMaxZoom : 12));
  let fittedZoom = typeof map.getZoom === "function" && Number.isFinite(map.getZoom())
    ? Math.floor(map.getZoom())
    : (Number.isFinite(mv.defaultZoom) ? mv.defaultZoom : 10);
  if (typeof options.maxFitZoom !== "number" && typeof map.getBoundsZoom === "function") {
    try {
      const padPt = typeof L !== "undefined" && typeof L.point === "function" ? L.point(32, 32) : [32, 32];
      const bz = map.getBoundsZoom(padded, false, padPt);
      if (Number.isFinite(bz) && bz > 0) {
        fittedZoom = Math.min(maxFitZoom, Math.floor(bz));
      }
    } catch (_) {}
  }
  const minCap = state.difficulty === "county_only" ? 11 : 12;
  const lockMinFloor = packMinFloor >= 7 ? 8 : packMinFloor;
  const computedMinZoom = Math.max(lockMinFloor, Math.min(minCap, fittedZoom));
  const targetMinZoom = typeof options.minZoom === "number" ? options.minZoom : computedMinZoom;
  if (typeof map.setMinZoom === "function") {
    map.setMinZoom(targetMinZoom);
  }

  const maxCap = state.difficulty === "county_only" ? 12 : 13;
  const computedMaxZoom = Math.max(targetMinZoom + 1, Math.min(maxCap, targetMinZoom + 1));
  const targetMaxZoom = typeof options.maxZoom === "number" ? options.maxZoom : computedMaxZoom;
  if (typeof map.setMaxZoom === "function") {
    map.setMaxZoom(targetMaxZoom);
  }

  state.satelliteViewportLocked = true;
  return true;
}

function unlockMapViewportToPack(options = {}) {
  const restoreLayers = options.restoreLayers !== false;
  const mv = _mapActivePackView();
  const maxB = _toLeafletBounds(mv.maxBounds);
  const minZ = Number.isFinite(mv.minZoom) ? mv.minZoom : 7;
  const maxZ = Number.isFinite(mv.maxZoom) ? mv.maxZoom : 18;
  if (map) {
    if (typeof map.setMaxBounds === "function") {
      map.setMaxBounds(maxB || null);
    }
    if (map.options) {
      map.options.bounceAtZoomLimits = true;
      map.options.maxBoundsViscosity = maxB ? 0.9 : 0.0;
    }
    if (typeof map.setMinZoom === "function") {
      map.setMinZoom(minZ);
    }
    if (typeof map.setMaxZoom === "function") {
      map.setMaxZoom(maxZ);
    }
  }
  state.satelliteViewportLocked = false;
  if (restoreLayers || options.clearMarker === true) {
    clearSatelliteTargetMarker();
  }

  if (restoreLayers) {
    if (state.satelliteSavedBaseLayer) {
      const prevLayer = state.satelliteSavedBaseLayer;
      state.satelliteSavedBaseLayer = null;
      setMapBaseLayer(prevLayer, true);
    }
    if (state.satelliteSavedDistrictBorders !== null) {
      const prevBorders = Boolean(state.satelliteSavedDistrictBorders);
      state.satelliteSavedDistrictBorders = null;
      if (typeof window.setDistrictBordersVisible === "function") {
        window.setDistrictBordersVisible(prevBorders, true);
      } else {
        state.showDistrictBorders = prevBorders;
        if (countyBorderLayerGroup && map) {
          if (prevBorders) {
            if (!map.hasLayer(countyBorderLayerGroup)) countyBorderLayerGroup.addTo(map);
          } else if (map.hasLayer(countyBorderLayerGroup)) {
            map.removeLayer(countyBorderLayerGroup);
          }
        }
        refreshAllPolygonStyles();
      }
    }
    if (typeof renderDisputedBordersLayer === "function") {
      renderDisputedBordersLayer();
    }
  }
  return true;
}

function unlockMapViewportToTaiwan(options = {}) {
  return unlockMapViewportToPack(options);
}

// =========================================================================
// 4A-2. BASE LAYERS, TOPOJSON LOADER & POLYGON RENDERING
// =========================================================================
function syncHistoricalBasemapControlUI() {
  const allowed = typeof canUseHistoricalBasemap === "function" ? canUseHistoricalBasemap() : false;
  const histBtn = typeof document !== "undefined" ? document.getElementById("btn-layer-historical") : null;
  if (histBtn) {
    histBtn.classList.toggle("hidden", !allowed);
    if (allowed) {
      const isCurrent = state.mapLayer === "historical";
      histBtn.className = isCurrent
        ? "layer-btn px-2 sm:px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-semibold transition bg-slate-700 text-white border border-slate-500/80 shadow whitespace-nowrap"
        : "layer-btn px-2 sm:px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-semibold transition text-slate-300 hover:text-white whitespace-nowrap";
    }
  }
  if (!allowed && state.mapLayer === "historical" && typeof setMapBaseLayer === "function") {
    setMapBaseLayer("vector", true);
  }
  return allowed;
}

function setMapBaseLayer(layerKey, forceBypassLock = false) {
  if (
    !forceBypassLock &&
    layerKey === "historical" &&
    typeof canUseHistoricalBasemap === "function" &&
    !canUseHistoricalBasemap()
  ) {
    if (typeof setFeedback === "function") {
      setFeedback("📜 中華民國1945歷史掛圖彩蛋需於「結束看答案」或「背題模式」才可查看！", "warn");
    }
    return;
  }
  if (
    !forceBypassLock &&
    state.playMode === "pin_drop" &&
    !["vector", "terrain", "satellite"].includes(layerKey)
  ) {
    if (typeof setFeedback === "function") {
      setFeedback("📍 標座標模式僅支援無字底圖（純淨向量、無字地形或無字衛星）！", "warn");
    }
    return;
  }
  if (
    !forceBypassLock &&
    state.playMode === "pin_drop" &&
    state.pinDropLockBaseLayer &&
    layerKey !== (state.pinDropBaseLayer || "satellite")
  ) {
    if (typeof setFeedback === "function") {
      const layerNames = { satellite: "無字衛星影像", terrain: "無字山地地形", vector: "純淨向量底圖" };
      const lockedName = layerNames[state.pinDropBaseLayer || "satellite"] || state.pinDropBaseLayer;
      setFeedback(`🔒 標座標模式已強制鎖定使用「${lockedName}」，無法自由切換！`, "warn");
    }
    return;
  }
  if (
    !forceBypassLock &&
    state.playMode === "satellite_quiz" &&
    !state.isGameOver &&
    state.role !== "spectator" &&
    !["satellite", "satellite_night", "satellite_hybrid"].includes(layerKey)
  ) {
    if (typeof setFeedback === "function") {
      setFeedback("🛰️ 衛星影像猜題中已鎖定衛星圖層，退出或結束後將自動恢復！", "warn");
    }
    return;
  }
  if (state.p2pLayerRule === "locked" && !forceBypassLock && state.role !== "spectator") {
    setFeedback(`🔒 本場對戰已鎖定使用「${state.p2pForcedLayer}」圖層，無法自由切換！`, "warn");
    return;
  }

  state.mapLayer = layerKey;
  if (
    state.playMode === "pin_drop" &&
    ["vector", "terrain", "satellite"].includes(layerKey) &&
    (!state.pinDropLockBaseLayer || forceBypassLock)
  ) {
    state.pinDropBaseLayer = layerKey;
    if (typeof syncConfigButtonsUI === "function") {
      syncConfigButtonsUI();
    }
  }
  activeTileLayers.forEach((tl) => map.removeLayer(tl));
  activeTileLayers = [];

  const mapEl = document.getElementById("leaflet-map");
  mapEl.classList.remove("basemap-no-spoiler", "basemap-dark-canvas");

  if (layerKey === "terrain") {
    const tBase = L.tileLayer(GIS_TILES.terrain_base, {
      maxZoom: 13,
      opacity: 0.78,
      attribution: "Terrain &copy; Esri (No-Label Base)"
    }).addTo(map);
    const tRelief = L.tileLayer(GIS_TILES.terrain_relief, {
      maxZoom: 13,
      opacity: 0.52,
      attribution: "Shaded Relief &copy; Esri"
    }).addTo(map);
    activeTileLayers.push(tBase, tRelief);
    mapEl.classList.add("basemap-no-spoiler");
  } else if (
    layerKey === "satellite_night" ||
    (layerKey === "satellite_hybrid" && state.satelliteActiveQuestionStyle === "night")
  ) {
    const satDarkBase = L.tileLayer(GIS_TILES.satellite, {
      maxZoom: 18,
      opacity: 1,
      className: "satellite-night-dark-base",
      attribution: "Imagery &copy; Esri"
    }).addTo(map);
    const satNight = L.tileLayer(GIS_TILES.satellite_night, {
      maxNativeZoom: 8,
      maxZoom: 15,
      opacity: 0.95,
      className: "satellite-night-lights-overlay",
      attribution: "Night Lights &copy; NASA GIBS VIIRS Black Marble"
    }).addTo(map);
    activeTileLayers.push(satDarkBase, satNight);
    mapEl.classList.add("basemap-no-spoiler");
  } else if (layerKey === "satellite" || layerKey === "satellite_hybrid") {
    const sat = L.tileLayer(GIS_TILES.satellite, {
      maxZoom: 18,
      opacity: 0.82,
      attribution: "Imagery &copy; Esri"
    }).addTo(map);
    activeTileLayers.push(sat);
    mapEl.classList.add("basemap-no-spoiler");
  } else if (layerKey === "historical") {
    const activePack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
    const rocFallbackPack =
      typeof window !== "undefined" && window.GEOMASTER_PACKS ? window.GEOMASTER_PACKS.roc_1949 : null;
    const histCfg =
      (activePack && activePack.historicalBasemap) ||
      (activePack && activePack.features && activePack.features.supportsHistoricalBasemap && rocFallbackPack && rocFallbackPack.historicalBasemap) ||
      null;
    if (histCfg && histCfg.url) {
      const tileOpts = {
        minZoom: 2,
        maxZoom: 18,
        minNativeZoom: Number.isFinite(histCfg.minNativeZoom) ? histCfg.minNativeZoom : 3,
        maxNativeZoom: Number.isFinite(histCfg.maxNativeZoom) ? histCfg.maxNativeZoom : 10,
        opacity: 0.94,
        crossOrigin: false,
        attribution: histCfg.attribution || "中央研究院人社中心 CCTS WMTS"
      };
      if (Array.isArray(histCfg.bounds)) {
        tileOpts.bounds = histCfg.bounds;
      }
      const histTile = L.tileLayer(histCfg.url, tileOpts);
      if (histCfg.fallbackUrl && typeof histTile.on === "function") {
        histTile.on("tileerror", (ev) => {
          const tileEl = ev && ev.tile;
          const coords = ev && ev.coords;
          if (!tileEl || !coords || tileEl.dataset?.histFallbackTried === "1") return;
          if (tileEl.dataset) tileEl.dataset.histFallbackTried = "1";
          const fbSrc = histCfg.fallbackUrl
            .replace("{z}", String(coords.z))
            .replace("{x}", String(coords.x))
            .replace("{y}", String(coords.y));
          if (fbSrc && tileEl.src !== fbSrc) {
            tileEl.src = fbSrc;
          }
        });
      }
      histTile.addTo(map);
      activeTileLayers.push(histTile);
      mapEl.classList.add("basemap-no-spoiler");
    }
  }

  updateRoadAndRailwayTileOverlays();

  document.querySelectorAll(".layer-btn").forEach((btn) => {
    if (btn.classList.contains("hidden")) return;
    const btnLayer = btn.getAttribute("data-layer");
    const isCurrent =
      btnLayer === layerKey ||
      (btnLayer === "satellite" && (layerKey === "satellite_night" || layerKey === "satellite_hybrid"));
    if (btnLayer === "historical") {
      btn.className = isCurrent
        ? "layer-btn px-2 sm:px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-semibold transition bg-slate-700 text-white border border-slate-500/80 shadow whitespace-nowrap"
        : "layer-btn px-2 sm:px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-semibold transition text-slate-300 hover:text-white whitespace-nowrap";
    } else {
      btn.className = isCurrent
        ? "layer-btn px-2 sm:px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-semibold transition bg-slate-700 text-white border border-slate-500/80 shadow whitespace-nowrap"
        : "layer-btn px-2 sm:px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-semibold transition text-slate-300 hover:text-white whitespace-nowrap";
    }
  });

  refreshAllPolygonStyles();
}

async function loadRealTaiwanTopoJSON(options = {}) {
  const skipRebuild = Boolean(options && options.skipRebuild);
  const cached = getCachedPackTopoData("tw_modern");
  if (cached) {
    if (!skipRebuild && (!state.activeMapPackId || state.activeMapPackId === "tw_modern")) {
      rebuildMapLayers(cached);
    }
    return cached;
  }
  const urls = [
    "https://cdn.jsdelivr.net/npm/taiwan-atlas@2021.9.20/towns-10t.json",
    "https://cdn.jsdelivr.net/npm/taiwan-atlas/towns-10t.json",
    "https://unpkg.com/taiwan-atlas@2021.9.20/towns-10t.json",
    "https://unpkg.com/taiwan-atlas/towns-10t.json"
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const topo = await res.json();
      if (topo && topo.objects && topo.objects.towns) {
        const townsGeo = topojson.feature(topo, topo.objects.towns);
        const countiesGeo = topo.objects.counties
          ? topojson.feature(topo, topo.objects.counties)
          : null;
        const nationGeo = topo.objects.nation
          ? topojson.feature(topo, topo.objects.nation)
          : null;
        const bundle = { townsGeo, countiesGeo, nationGeo, rawTopology: topo };
        setCachedPackTopoData("tw_modern", bundle);
        if (!skipRebuild && (!state.activeMapPackId || state.activeMapPackId === "tw_modern")) {
          rebuildMapLayers(bundle);
        }
        const loader = document.getElementById("map-loading-overlay");
        if (loader) loader.classList.add("hidden");
        return bundle;
      }
    } catch (err) {}
  }

  try {
    const features = [];
    await Promise.all(
      TAIWAN_ADMIN_DATA.map(async (c) => {
        try {
          const r = await fetch(`https://taiwan.md/assets/geo/taiwan-towns-${c.code}.topo.json`);
          if (!r.ok) return;
          const t = await r.json();
          const objKey = Object.keys(t.objects)[0];
          if (objKey) {
            const geo = topojson.feature(t, t.objects[objKey]);
            geo.features.forEach((f) => {
              f.properties = f.properties || {};
              if (!f.properties.COUNTYNAME) f.properties.COUNTYNAME = c.name;
              features.push(f);
            });
          }
        } catch (e) {}
      })
    );
    if (features.length > 0) {
      const bundle = { townsGeo: { type: "FeatureCollection", features }, countiesGeo: null };
      setCachedPackTopoData("tw_modern", bundle);
      if (!skipRebuild && (!state.activeMapPackId || state.activeMapPackId === "tw_modern")) {
        rebuildMapLayers(bundle);
      }
      const loader = document.getElementById("map-loading-overlay");
      if (loader) loader.classList.add("hidden");
      return bundle;
    }
  } catch (e) {}
  const loader = document.getElementById("map-loading-overlay");
  if (loader) loader.classList.add("hidden");
  return null;
}

function matchFeatureToTownObj(props) {
  const rawC = props.COUNTYNAME || props.county || props.COUNTY || "";
  const rawT = props.TOWNNAME || props.name || props.TOWN || "";
  const rawCode = String(props.TOWNCODE || props.COUNTYCODE || "");

  let cName = normTw(rawC);
  let tName = normTw(rawT);

  let found = ALL_TOWNS.find(
    (t) => normTw(t.countyName) === cName && normTw(t.townName) === tName
  );
  if (found) return found;

  if (rawCode.length >= 5) {
    const cCode5 = rawCode.slice(0, 5);
    found = ALL_TOWNS.find(
      (t) => t.countyCode === cCode5 && normTw(t.townName) === tName
    );
    if (found) return found;
  }

  const baseT = tName.length > 1 ? tName.slice(0, -1) : tName;
  found = ALL_TOWNS.find(
    (t) =>
      (normTw(t.countyName) === cName || (rawCode.length >= 5 && t.countyCode === rawCode.slice(0, 5))) &&
      normTw(t.baseName) === baseT
  );
  if (found) return found;

  const byTownOnly = ALL_TOWNS.filter((t) => normTw(t.townName) === tName || normTw(t.baseName) === baseT);
  if (byTownOnly.length === 1) return byTownOnly[0];

  return null;
}

let loadedTopoData = null;

function _decodeTopologyToFeatureCollection(topology, obj) {
  if (!topology || !obj) return null;
  if (typeof topojson !== "undefined" && typeof topojson.feature === "function") {
    return topojson.feature(topology, obj);
  }
  // Lightweight built-in TopoJSON -> GeoJSON decoder for offline file:// / Node VM environments when topojson CDN is absent
  const tf = topology.transform;
  const scale = tf && Array.isArray(tf.scale) ? tf.scale : [1, 1];
  const translate = tf && Array.isArray(tf.translate) ? tf.translate : [0, 0];
  const rawArcs = Array.isArray(topology.arcs) ? topology.arcs : [];
  const decodedArcs = rawArcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map((pt) => {
      x += pt[0];
      y += pt[1];
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
  const stitchRing = (arcIndices) => {
    const coords = [];
    for (let i = 0; i < arcIndices.length; i++) {
      const idx = arcIndices[i];
      const arc = idx >= 0 ? decodedArcs[idx] : (decodedArcs[~idx] ? decodedArcs[~idx].slice().reverse() : []);
      if (!arc || arc.length === 0) continue;
      for (let j = 0; j < arc.length; j++) {
        if (i > 0 && j === 0 && coords.length > 0) continue;
        coords.push([arc[j][0], arc[j][1]]);
      }
    }
    if (coords.length >= 3) {
      const first = coords[0];
      const last = coords[coords.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        coords.push([first[0], first[1]]);
      }
    }
    return coords;
  };
  const geomToFeature = (g) => {
    let geometry = null;
    if (g.type === "Polygon") {
      geometry = { type: "Polygon", coordinates: (g.arcs || []).map(stitchRing) };
    } else if (g.type === "MultiPolygon") {
      geometry = { type: "MultiPolygon", coordinates: (g.arcs || []).map((poly) => poly.map(stitchRing)) };
    }
    const feat = { type: "Feature", properties: g.properties ? { ...g.properties } : {}, geometry };
    if (g.id !== undefined) feat.id = g.id;
    return feat;
  };
  const geoms = obj.type === "GeometryCollection" && Array.isArray(obj.geometries) ? obj.geometries : [obj];
  return { type: "FeatureCollection", features: geoms.map(geomToFeature) };
}

function _normalizePackTopoInput(rawTopoData, pack) {
  if (!rawTopoData) return null;
  if (rawTopoData.townsGeo || rawTopoData.regionsGeo) {
    return {
      townsGeo: rawTopoData.townsGeo || rawTopoData.regionsGeo,
      countiesGeo: rawTopoData.countiesGeo || rawTopoData.groupsGeo || null,
      nationGeo: rawTopoData.nationGeo || null,
      rawTopology: rawTopoData.rawTopology || null
    };
  }
  if (rawTopoData.type === "FeatureCollection") {
    return { townsGeo: rawTopoData, countiesGeo: null, nationGeo: null, rawTopology: null };
  }
  if (rawTopoData.type === "Topology" && rawTopoData.objects) {
    const keys = (pack && pack.topoObjectKeys) || {};
    const itemKey = keys.items || keys.regions || (rawTopoData.objects.towns ? "towns" : Object.keys(rawTopoData.objects)[0]);
    const groupKey = keys.groups || (rawTopoData.objects.counties ? "counties" : null);
    return {
      townsGeo: itemKey && rawTopoData.objects[itemKey] ? _decodeTopologyToFeatureCollection(rawTopoData, rawTopoData.objects[itemKey]) : null,
      countiesGeo: groupKey && rawTopoData.objects[groupKey] ? _decodeTopologyToFeatureCollection(rawTopoData, rawTopoData.objects[groupKey]) : null,
      nationGeo: rawTopoData.objects.nation ? _decodeTopologyToFeatureCollection(rawTopoData, rawTopoData.objects.nation) : null,
      rawTopology: rawTopoData
    };
  }
  return null;
}

function rebuildMapLayers(topoData) {
  const activePack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  const packId = activePack ? activePack.id : "tw_modern";
  const normalizedTopo = topoData ? _normalizePackTopoInput(topoData, activePack) : getCachedPackTopoData(packId);
  if (normalizedTopo) {
    const isDerivedPack = Boolean(activePack && (activePack._isLeveledWrapper || activePack._isCompositePack || activePack.isComposite));
    if (!isDerivedPack) {
      setCachedPackTopoData(packId, normalizedTopo);
    }
    loadedTopoData = normalizedTopo;
  } else {
    loadedTopoData = null;
  }

  if (geoLayerGroup && typeof geoLayerGroup.clearLayers === "function") geoLayerGroup.clearLayers();
  if (countyBorderLayerGroup && typeof countyBorderLayerGroup.clearLayers === "function") countyBorderLayerGroup.clearLayers();
  if (microstateLayerGroup && typeof microstateLayerGroup.clearLayers === "function") microstateLayerGroup.clearLayers();
  if (disputedBorderLayerGroup && typeof disputedBorderLayerGroup.clearLayers === "function") disputedBorderLayerGroup.clearLayers();
  _itemLayersById.clear();

  const activeItems = _mapActiveItems();
  const activeGroups = _mapActiveGroups();
  const packMv = _mapActivePackView();
  _activeWorldWrapBand = 0;
  const wrapOffsets = packMv && packMv.worldCopyJump ? WORLD_WRAP_OFFSETS : [];
  activeItems.forEach((t) => {
    t.layers = [];
    t.bounds = null;
    t.mainBounds = null;
    t.mainPoint = null;
    t.geojsonGeometry = null;
  });
  activeGroups.forEach((c) => {
    c.bounds = null;
    c.mainBounds = null;
    c.mainPoint = null;
    c.geojsonGeometry = null;
  });

  if (loadedTopoData && loadedTopoData.townsGeo && Array.isArray(loadedTopoData.townsGeo.features)) {
    loadedTopoData.townsGeo.features.forEach((feat) => {
      const p = feat.properties || {};
      const townObj =
        activePack && typeof activePack.matchFeatureToItem === "function"
          ? activePack.matchFeatureToItem(p, feat)
          : matchFeatureToTownObj(p);
      if (!townObj) return;
      if (feat.geometry) {
        if (!townObj.geojsonGeometry) {
          townObj.geojsonGeometry = feat.geometry;
        } else {
          const prev = townObj.geojsonGeometry;
          const prevPolys = prev.type === "MultiPolygon" ? prev.coordinates : prev.type === "Polygon" ? [prev.coordinates] : [];
          const nextPolys = feat.geometry.type === "MultiPolygon" ? feat.geometry.coordinates : feat.geometry.type === "Polygon" ? [feat.geometry.coordinates] : [];
          townObj.geojsonGeometry = { type: "MultiPolygon", coordinates: [...prevPolys, ...nextPolys] };
        }
      }

      if (townObj._isCoarserOverlay) {
        try {
          const tmpLayer = L.geoJSON(feat);
          const b = tmpLayer.getBounds();
          const mainB = computeMainPolygonBounds(feat);
          const mainPt = computeMainPolygonPoint(feat);
          if (b && b.isValid()) {
            townObj.bounds = townObj.bounds ? townObj.bounds.extend(b) : b;
            townObj.mainBounds = mainB && mainB.isValid() ? mainB : townObj.bounds;
            const center = mainPt || townObj.mainBounds.getCenter();
            townObj.mainPoint = { lat: center.lat, lng: center.lng };
            townObj.lat = center.lat;
            townObj.lng = center.lng;
          }
        } catch (e) {}
        return;
      }

      const polyLayer = L.geoJSON(feat, {
        renderer: canvasRenderer,
        style: () => computePolygonStyle(townObj)
      });

      polyLayer.eachLayer((subLayer) => {
        bindPolygonEvents(subLayer, townObj);
      });

      if (geoLayerGroup) polyLayer.addTo(geoLayerGroup);
      townObj.layers.push(polyLayer);
      if (!_itemLayersById.has(townObj.id)) _itemLayersById.set(townObj.id, []);
      _itemLayersById.get(townObj.id).push(polyLayer);
      wrapOffsets.forEach((lngOffset) => {
        const wrappedFeat = shiftGeoJsonFeatureLng(feat, lngOffset);
        const wrapLayer = L.geoJSON(wrappedFeat, {
          renderer: canvasRenderer,
          style: () => computePolygonStyle(townObj)
        });
        wrapLayer._worldWrapOffset = lngOffset;
        wrapLayer.eachLayer((subLayer) => {
          bindPolygonEvents(subLayer, townObj);
        });
        if (geoLayerGroup) wrapLayer.addTo(geoLayerGroup);
        townObj.layers.push(wrapLayer);
        _itemLayersById.get(townObj.id).push(wrapLayer);
      });
      try {
        const b = polyLayer.getBounds();
        const mainB = computeMainPolygonBounds(feat);
        const mainPt = computeMainPolygonPoint(feat);
        if (b && b.isValid()) {
          townObj.bounds = b;
          townObj.mainBounds = mainB && mainB.isValid() ? mainB : b;
          const center = mainPt || townObj.mainBounds.getCenter();
          townObj.mainPoint = { lat: center.lat, lng: center.lng };
          townObj.lat = center.lat;
          townObj.lng = center.lng;

          const cObj = _mapActiveGroupByName(townObj.countyName);
          if (cObj) {
            if (!cObj.bounds) {
              cObj.bounds = L.latLngBounds(b.getSouthWest(), b.getNorthEast());
            } else {
              cObj.bounds.extend(b);
            }
          }
        }
      } catch (e) {}
    });

    activeGroups.forEach((cObj) => {
      const cMain = computeCountyMainBounds(cObj.name);
      if (cMain && cMain.isValid()) {
        cObj.mainBounds = cMain;
      } else if (cObj.bounds && cObj.bounds.isValid()) {
        cObj.mainBounds = cObj.bounds;
      }
      const cPt = computeCountyMainPoint(cObj.name);
      if (cPt && Number.isFinite(cPt.lat) && Number.isFinite(cPt.lng)) {
        cObj.mainPoint = cPt;
      }
    });

    // Populate bounds/geometry for coarser tier overlay items (country / modern Taiwan province / 六都 / county / sub1) from child items
    const coarserItems = activeItems.filter((it) => it._isCoarserOverlay);
    if (coarserItems.length > 0) {
      const activeById = new Map(activeItems.map((it) => [it.id, it]));
      const isDescOf = (ch, tierId) => {
        let cur = ch;
        for (let hop = 0; hop < 4 && cur && cur._parentTierId; hop++) {
          if (cur._parentTierId === tierId) return true;
          cur = activeById.get(cur._parentTierId);
        }
        return false;
      };
      coarserItems.forEach((tierItem) => {
        const children = activeItems.filter((ch) => {
          if (ch.id === tierItem.id || ch._isCoarserOverlay) return false;
          if (ch._parentTierId === tierItem.id || isDescOf(ch, tierItem.id)) return true;
          if (Array.isArray(tierItem._memberCounties) && tierItem._memberCounties.includes(ch._sourceCountyName || ch.countyName)) {
            return ch._sourcePackId === tierItem._sourcePackId;
          }
          if (tierItem._coveredByPackId && ch._sourcePackId === tierItem._coveredByPackId) return true;
          if (tierItem._tierKind === "country" && tierItem._sourcePackId && ch._sourcePackId === tierItem._sourcePackId) return true;
          return false;
        });
        if (children.length === 0) return;
        let combinedBounds = tierItem.bounds && tierItem.bounds.isValid() ? tierItem.bounds : null;
        const polyCoords = [];
        children.forEach((ch) => {
          if (ch.bounds && ch.bounds.isValid()) {
            combinedBounds = combinedBounds
              ? combinedBounds.extend(ch.bounds)
              : L.latLngBounds(ch.bounds.getSouthWest(), ch.bounds.getNorthEast());
          }
          if (!tierItem.geojsonGeometry && ch.geojsonGeometry) {
            if (ch.geojsonGeometry.type === "Polygon" && Array.isArray(ch.geojsonGeometry.coordinates)) {
              polyCoords.push(ch.geojsonGeometry.coordinates);
            } else if (ch.geojsonGeometry.type === "MultiPolygon" && Array.isArray(ch.geojsonGeometry.coordinates)) {
              polyCoords.push(...ch.geojsonGeometry.coordinates);
            }
          }
        });
        if (combinedBounds && combinedBounds.isValid()) {
          tierItem.bounds = combinedBounds;
          if (!tierItem.mainBounds || !tierItem.mainBounds.isValid()) {
            tierItem.mainBounds = combinedBounds;
          }
          const c = tierItem.mainBounds.getCenter();
          if (!tierItem.mainPoint) {
            tierItem.mainPoint = { lat: c.lat, lng: c.lng };
            tierItem.lat = c.lat;
            tierItem.lng = c.lng;
          }
        }
        if (!tierItem.geojsonGeometry && polyCoords.length > 0) {
          tierItem.geojsonGeometry = { type: "MultiPolygon", coordinates: polyCoords };
        }
      });
    }

    const normGroup = typeof normalizeActiveInput === "function" ? normalizeActiveInput : normTw;
    if (loadedTopoData.countiesGeo && Array.isArray(loadedTopoData.countiesGeo.features)) {
      loadedTopoData.countiesGeo.features.forEach((cFeat) => {
        const cp = cFeat.properties || {};
        const rawC = cp.COUNTYNAME || cp.county || cp.name || cp.COUNTY || "";
        const cNorm = normGroup(rawC);
        const cObj = activeGroups.find((c) => normGroup(c.name) === cNorm);
        if (cObj && cFeat.geometry) {
          cObj.geojsonGeometry = cFeat.geometry;
        }
      });
    }
    activeGroups.forEach((cObj) => {
      if (cObj.geojsonGeometry) return;
      const polyCoords = [];
      activeItems.forEach((t) => {
        if (t.countyName !== cObj.name || !t.geojsonGeometry) return;
        if (t.geojsonGeometry.type === "Polygon" && Array.isArray(t.geojsonGeometry.coordinates)) {
          polyCoords.push(t.geojsonGeometry.coordinates);
        } else if (t.geojsonGeometry.type === "MultiPolygon" && Array.isArray(t.geojsonGeometry.coordinates)) {
          polyCoords.push(...t.geojsonGeometry.coordinates);
        }
      });
      if (polyCoords.length > 0) {
        cObj.geojsonGeometry = { type: "MultiPolygon", coordinates: polyCoords };
      }
    });

    if (loadedTopoData.countiesGeo && countyBorderLayerGroup) {
      const borderStyle = () => ({
        color: "rgba(226, 232, 240, 0.45)",
        weight: 1.4,
        fill: false,
        opacity: 0.78
      });
      L.geoJSON(loadedTopoData.countiesGeo, {
        renderer: canvasRenderer,
        interactive: false,
        style: borderStyle
      }).addTo(countyBorderLayerGroup);
      wrapOffsets.forEach((lngOffset) => {
        const cWrap = L.geoJSON(shiftGeoJsonFeatureLng(loadedTopoData.countiesGeo, lngOffset), {
          renderer: canvasRenderer,
          interactive: false,
          style: borderStyle
        });
        cWrap._worldWrapOffset = lngOffset;
        cWrap.addTo(countyBorderLayerGroup);
      });
    }
    if (countyBorderLayerGroup && map) {
      if (state.showDistrictBorders && state.playMode !== "satellite_quiz") {
        if (!map.hasLayer(countyBorderLayerGroup)) countyBorderLayerGroup.addTo(map);
      } else if (map.hasLayer(countyBorderLayerGroup)) {
        map.removeLayer(countyBorderLayerGroup);
      }
    }
  }

  // Honor explicit mainland presetMainBounds (e.g. Tokyo excl. Ogasawara, Okinawa, France, USA, Netherlands, Denmark, Russia, Fiji)
  activeItems.forEach((townObj) => {
    if (!townObj || !townObj.presetMainBounds) return;
    const presetB = _toLeafletBounds(townObj.presetMainBounds);
    if (!presetB || !presetB.isValid()) return;
    townObj.mainBounds = presetB;
    if (!townObj.bounds || !townObj.bounds.isValid()) {
      townObj.bounds = presetB;
    }
    const curPt = townObj.mainPoint;
    const ptInside =
      curPt &&
      Number.isFinite(curPt.lat) &&
      Number.isFinite(curPt.lng) &&
      typeof presetB.contains === "function" &&
      presetB.contains([curPt.lat, curPt.lng]);
    if (!ptInside) {
      const c = presetB.getCenter();
      townObj.mainPoint = { lat: c.lat, lng: c.lng };
      townObj.lat = c.lat;
      townObj.lng = c.lng;
    }
  });

  // Render clickable circleMarker hotspots for microstates or small territories (TRACK-C / TRACK-D)
  if (microstateLayerGroup && typeof L !== "undefined" && typeof L.circleMarker === "function") {
    activeItems.forEach((item) => {
      const needsDot = Boolean(item.isMicrostate) || Boolean(item.isMunicipalityHotspot) || (item.layers.length === 0 && Boolean(item.useHotspotDot));
      if (!needsDot || !Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return;
      const hotspotStyle = computeHotspotStyle(item);
      const dot = L.circleMarker([item.lat, item.lng], {
        renderer: canvasRenderer,
        ...hotspotStyle
      });
      dot._isHotspotMarker = true;
      bindPolygonEvents(dot, item);
      dot.addTo(microstateLayerGroup);
      item.layers.push(dot);
      if (!_itemLayersById.has(item.id)) _itemLayersById.set(item.id, []);
      _itemLayersById.get(item.id).push(dot);
      wrapOffsets.forEach((lngOffset) => {
        const wrapDot = L.circleMarker([item.lat, item.lng + lngOffset], {
          renderer: canvasRenderer,
          ...hotspotStyle
        });
        wrapDot._isHotspotMarker = true;
        wrapDot._worldWrapOffset = lngOffset;
        bindPolygonEvents(wrapDot, item);
        wrapDot.addTo(microstateLayerGroup);
        item.layers.push(wrapDot);
        _itemLayersById.get(item.id).push(wrapDot);
      });
      if (!item.mainPoint) {
        item.mainPoint = { lat: item.lat, lng: item.lng };
      }
      if (!item.bounds || (typeof item.bounds.isValid === "function" && !item.bounds.isValid())) {
        item.bounds = L.latLngBounds([item.lat - 0.3, item.lng - 0.3], [item.lat + 0.3, item.lng + 0.3]);
      }
      if (!item.mainBounds || (typeof item.mainBounds.isValid === "function" && !item.mainBounds.isValid())) {
        item.mainBounds = item.presetMainBounds
          ? (_toLeafletBounds(item.presetMainBounds) || item.bounds)
          : item.bounds;
      }
      const cObj = _mapActiveGroupByName(item.countyName);
      if (cObj) {
        if (!cObj.bounds || (typeof cObj.bounds.isValid === "function" && !cObj.bounds.isValid())) {
          cObj.bounds = L.latLngBounds(item.bounds.getSouthWest(), item.bounds.getNorthEast());
        } else {
          cObj.bounds.extend(item.bounds);
        }
      }
    });
  }

  renderDisputedBordersLayer(activePack);
  syncMapPackAttribution(activePack);

  const badge = typeof document !== "undefined" ? document.getElementById("geo-data-badge") : null;
  if (badge) {
    const spans = badge.querySelectorAll("span");
    const uLabels = typeof getActivePackUnitLabels === "function" ? getActivePackUnitLabels() : { item: "鄉鎮" };
    if (loadedTopoData && loadedTopoData.townsGeo) {
      badge.className = "text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1";
      if (spans[0]) spans[0].className = "w-1.5 h-1.5 rounded-full bg-emerald-400";
      if (spans[1]) {
        spans[1].textContent =
          packId === "tw_modern" && (!activePack || !activePack._isLeveledWrapper)
            ? "368 鄉鎮真實邊界就緒"
            : `${activeItems.length} ${uLabels.item}地圖邊界就緒`;
      }
    }
  }

  renderSmartLabelsAndLeaderLines();
  updateScoreAndProgressUI();
}

function bindPolygonEvents(layer, townObj) {
  layer.on("click", (ev) => {
    handlePolygonClick(townObj, ev);
  });
  layer.on("dblclick", (ev) => {
    if (
      state.playMode === "pin_drop" &&
      state.pinDropDoubleClickSubmit === true &&
      typeof handlePinDropMapDoubleClick === "function"
    ) {
      if (ev && ev.originalEvent && typeof ev.originalEvent.preventDefault === "function") {
        ev.originalEvent.preventDefault();
      }
      const ll =
        (ev && ev.latlng) ||
        (townObj && townObj.mainPoint) ||
        (townObj ? { lat: townObj.lat, lng: townObj.lng } : null);
      if (ll) handlePinDropMapDoubleClick(ll);
    }
  });
}

function isTownInScope(townObj) {
  const activePack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  if (
    activePack &&
    typeof activePack.isItemEnabledByOptions === "function" &&
    !activePack.isItemEnabledByOptions(townObj, state)
  ) {
    return false;
  }
  if (state.selectedTownIds instanceof Set) {
    return state.selectedTownIds.has(townObj.id);
  }
  return state.selectedCounties.has(townObj.countyName);
}

function _isItemDescendantOfTierId(item, ancestorId) {
  if (!item || !ancestorId) return false;
  if (item.id === ancestorId) return true;
  if (item._parentTierId === ancestorId) return true;
  const items = _mapActiveItems();
  const byId = new Map(items.map((x) => [x.id, x]));
  const anc = byId.get(ancestorId);
  if (!anc || !anc._isCoarserOverlay) return false;
  let cur = item;
  for (let hop = 0; hop < 4 && cur && cur._parentTierId; hop++) {
    if (cur._parentTierId === ancestorId) return true;
    cur = byId.get(cur._parentTierId);
  }
  if (anc._coveredByPackId && item._sourcePackId === anc._coveredByPackId) return true;
  if (Array.isArray(anc._memberCounties) && item._sourcePackId === anc._sourcePackId) {
    if (anc._memberCounties.includes(item._sourceCountyName || item.countyName)) return true;
  }
  return false;
}

function computePolygonStyle(townObj) {
  if (state.playMode === "pin_drop") {
    if (typeof isPinDropTargetPolygon === "function" && isPinDropTargetPolygon(townObj)) {
      return {
        stroke: true,
        color: "#6ee7b7",
        weight: 2.8,
        fillColor: "#10b981",
        fillOpacity: 0.48
      };
    }
    if (typeof isPinDropGuessedPolygon === "function" && isPinDropGuessedPolygon(townObj)) {
      return {
        stroke: true,
        color: "#7dd3fc",
        weight: 1.5,
        fillColor: "#38bdf8",
        fillOpacity: 0.24
      };
    }
    const isTile = state.mapLayer !== "vector";
    if (!state.showDistrictBorders && !isTile) {
      // Seal sub-pixel HTML5 Canvas seams between adjacent townships with matching stroke+fill so zero district shapes leak at any zoom
      return {
        stroke: true,
        color: "#253e63",
        opacity: 1,
        weight: 1.1,
        fillColor: "#253e63",
        fillOpacity: 1
      };
    }
    return {
      stroke: state.showDistrictBorders,
      color: state.showDistrictBorders
        ? (isTile ? "rgba(255, 255, 255, 0.52)" : "rgba(148, 163, 184, 0.42)")
        : "transparent",
      weight: state.showDistrictBorders ? 0.75 : 0,
      fillColor: isTile ? "#0f172a" : "#253e63",
      fillOpacity: isTile ? 0.08 : 0.96
    };
  }
  const vState = typeof getActiveViewState === "function" ? getActiveViewState() : state;
  const inScope = isTownInScope(townObj);
  if (!inScope) {
    if (state.playMode === "satellite_quiz" && !vState.isGameOver) {
      return {
        stroke: state.showDistrictBorders,
        color: state.showDistrictBorders ? "rgba(148, 163, 184, 0.28)" : "transparent",
        weight: state.showDistrictBorders ? 0.55 : 0,
        fillColor: "#0f172a",
        fillOpacity: 0
      };
    }
    return {
      stroke: state.showDistrictBorders,
      color: state.showDistrictBorders ? "rgba(148, 163, 184, 0.28)" : "transparent",
      weight: state.showDistrictBorders ? 0.55 : 0,
      fillColor: "#0f172a",
      fillOpacity: state.mapLayer === "vector" ? 0.22 : 0.06
    };
  }

  const rawUnlocked =
    state.difficulty === "county_only"
      ? vState.unlockedCounties.has(townObj.countyName)
      : vState.unlockedTowns.has(townObj.id);

  const rawMissed = vState.missedTowns.has(townObj.id);
  const hideGuessed = typeof isHideGuessedOthersActive === "function" && isHideGuessedOthersActive(vState);
  const isTarget =
    (state.playMode === "target_random" || state.playMode === "target_click" || state.playMode === "satellite_quiz") &&
    !rawUnlocked &&
    !rawMissed &&
    (state.difficulty === "county_only"
      ? vState.targetId === townObj.countyName
      : vState.targetId === townObj.id || _isItemDescendantOfTierId(townObj, vState.targetId));
  const isUnlocked = hideGuessed ? false : rawUnlocked;
  const isMissed = hideGuessed ? false : rawMissed;

  const countyUnlockedInMaster =
    state.difficulty === "master_hierarchy" && vState.unlockedCounties.has(townObj.countyName);
  const provinceUnlockedInMaster =
    state.difficulty === "master_hierarchy" &&
    (vState.unlockedProvinces.has(townObj.isSpecial ? townObj.countyName : townObj.province) ||
      (townObj._parentTierId && vState.unlockedTowns.has(townObj._parentTierId)));

  const baseCountyColor = _mapActiveGroupColor(townObj.countyName);

  if (state.playMode === "satellite_quiz" && !isUnlocked && !isMissed && !vState.isGameOver) {
    if (isTarget && state.satelliteOutlineRevealed) {
      return {
        stroke: true,
        color: "#fef08a",
        weight: 2.6,
        fillColor: "#f59e0b",
        fillOpacity: 0
      };
    }
    return {
      stroke: state.showDistrictBorders,
      color: state.showDistrictBorders ? "rgba(255, 255, 255, 0.45)" : "transparent",
      weight: state.showDistrictBorders ? 0.75 : 0,
      fillColor: "#0f172a",
      fillOpacity: 0
    };
  }

  if (isTarget) {
    return {
      stroke: true,
      color: "#fef08a",
      weight: 2.6,
      fillColor: "#f59e0b",
      fillOpacity: 0.85
    };
  }

  const isHistoricalLayer = state.mapLayer === "historical";

  if (isUnlocked) {
    return {
      stroke: true,
      color: "#ffffff",
      weight: 1.15,
      fillColor: baseCountyColor,
      fillOpacity: isHistoricalLayer ? 0.22 : (state.mapLayer === "vector" ? 0.78 : 0.65)
    };
  }

  if (isMissed) {
    return {
      stroke: true,
      color: "#fda4af",
      weight: 1.1,
      fillColor: "#e11d48",
      fillOpacity: isHistoricalLayer ? 0.22 : 0.62
    };
  }

  if (state.difficulty === "master_hierarchy") {
    if (countyUnlockedInMaster) {
      return {
        stroke: true,
        color: baseCountyColor,
        weight: 1.1,
        fillColor: baseCountyColor,
        fillOpacity: 0.22
      };
    }
    if (provinceUnlockedInMaster) {
      return {
        stroke: true,
        color: "rgba(148, 163, 184, 0.55)",
        weight: 0.8,
        fillColor: "#1e293b",
        fillOpacity: 0.38
      };
    }
  }

  const isTileLayer = state.mapLayer !== "vector" || state.showRailOverlay;
  const borderWeight = state.showDistrictBorders ? 0.75 : 0;
  const borderColor = state.showDistrictBorders
    ? (isTileLayer ? "rgba(255, 255, 255, 0.52)" : "rgba(148, 163, 184, 0.42)")
    : "transparent";
  return {
    stroke: state.showDistrictBorders,
    color: borderColor,
    weight: borderWeight,
    fillColor: isTileLayer ? "#0f172a" : "#162238",
    fillOpacity: isTileLayer ? 0.14 : (state.showDistrictBorders ? 0.72 : 0.18)
  };
}

function renderDisputedBordersLayer(pack = null) {
  if (!disputedBorderLayerGroup || typeof disputedBorderLayerGroup.clearLayers !== "function") return;
  disputedBorderLayerGroup.clearLayers();
  const activePack = pack || (typeof getActiveMapPack === "function" ? getActiveMapPack() : null);
  if (!activePack || !activePack.disputedBordersGeo) return;
  const opts = (typeof state !== "undefined" && state && state.packOptions) || {};
  if (opts.showDisputedBorders === false) return;
  const isNoBorderQuizMode =
    typeof state !== "undefined" &&
    state &&
    (state.playMode === "satellite_quiz" || state.playMode === "pin_drop");
  const isFinished = Boolean(
    typeof state !== "undefined" &&
      state &&
      (state.isGameOver || (state.pinDrop && state.pinDrop.phase === "finished"))
  );
  if (
    isNoBorderQuizMode &&
    !isFinished &&
    !state.showDistrictBorders &&
    opts.showDisputedBordersInNoBorderMode !== true
  ) {
    return;
  }
  const excludeMongolia = opts.rocTerritoryVariant === "no_mongolia";
  const features = Array.isArray(activePack.disputedBordersGeo.features)
    ? activePack.disputedBordersGeo.features.filter((f) => !(excludeMongolia && f && f.properties && f.properties.id === "tannu_uriankhai"))
    : [];
  if (features.length === 0 || typeof L === "undefined" || typeof L.geoJSON !== "function") return;
  const layer = L.geoJSON(
    { type: "FeatureCollection", features },
    {
      renderer: canvasRenderer,
      interactive: false,
      style: () => ({
        color: "#f59e0b",
        weight: 1.8,
        opacity: 0.78,
        dashArray: "6 5",
        fill: false
      })
    }
  );
  layer.addTo(disputedBorderLayerGroup);
}

function syncMapPackAttribution(pack = null) {
  if (!map || !map.attributionControl) return;
  const activePack = pack || (typeof getActiveMapPack === "function" ? getActiveMapPack() : null);
  if (_packAttributionText && typeof map.attributionControl.removeAttribution === "function") {
    map.attributionControl.removeAttribution(_packAttributionText);
  }
  _packAttributionText = (activePack && activePack.attribution) || "";
  if (_packAttributionText && typeof map.attributionControl.addAttribution === "function") {
    map.attributionControl.addAttribution(_packAttributionText);
  }
}

function computeHotspotStyle(item) {
  const baseRadius = Number.isFinite(item && item.hotspotRadius) ? item.hotspotRadius : 6;
  const activePack = typeof getActiveMapPack === "function" ? getActiveMapPack() : null;
  const optionDisabled = Boolean(
    activePack &&
      typeof activePack.isItemEnabledByOptions === "function" &&
      !activePack.isItemEnabledByOptions(item, state)
  );
  if (optionDisabled) {
    return {
      stroke: false,
      color: "transparent",
      weight: 0,
      opacity: 0,
      fillColor: "transparent",
      fillOpacity: 0,
      radius: 0
    };
  }

  if (state.playMode === "pin_drop") {
    if (typeof isPinDropTargetPolygon === "function" && isPinDropTargetPolygon(item)) {
      return {
        stroke: true,
        color: "#ecfdf5",
        weight: 2.2,
        opacity: 1,
        fillColor: "#10b981",
        fillOpacity: 0.92,
        radius: baseRadius + 2
      };
    }
    if (typeof isPinDropGuessedPolygon === "function" && isPinDropGuessedPolygon(item)) {
      return {
        stroke: true,
        color: "#bae6fd",
        weight: 1.5,
        opacity: 0.85,
        fillColor: "#38bdf8",
        fillOpacity: 0.55,
        radius: Math.max(4, baseRadius)
      };
    }
    if (!state.showDistrictBorders) {
      return {
        stroke: false,
        color: "transparent",
        weight: 0,
        opacity: 0,
        fillColor: "transparent",
        fillOpacity: 0,
        radius: 0
      };
    }
    return {
      stroke: true,
      color: "rgba(248, 250, 252, 0.45)",
      weight: 1.1,
      opacity: 0.45,
      fillColor: "#334155",
      fillOpacity: 0.35,
      radius: Math.max(4, baseRadius - 1)
    };
  }

  const vState = typeof getActiveViewState === "function" ? getActiveViewState() : state;
  const inScope = isTownInScope(item);
  if (!inScope) {
    if (state.playMode === "satellite_quiz" && !vState.isGameOver) {
      return {
        stroke: false,
        color: "transparent",
        weight: 0,
        opacity: 0,
        fillColor: "transparent",
        fillOpacity: 0,
        radius: 0
      };
    }
    return {
      stroke: true,
      color: "rgba(248, 250, 252, 0.3)",
      weight: 1,
      opacity: 0.2,
      fillColor: "#475569",
      fillOpacity: 0.15,
      radius: 4
    };
  }

  const rawUnlocked =
    state.difficulty === "county_only"
      ? vState.unlockedCounties.has(item.countyName)
      : vState.unlockedTowns.has(item.id);
  const rawMissed = vState.missedTowns.has(item.id);
  const hideGuessed = typeof isHideGuessedOthersActive === "function" && isHideGuessedOthersActive(vState);
  const isTarget =
    (state.playMode === "target_random" || state.playMode === "target_click" || state.playMode === "satellite_quiz") &&
    !rawUnlocked &&
    !rawMissed &&
    (state.difficulty === "county_only"
      ? vState.targetId === item.countyName
      : vState.targetId === item.id);
  const isUnlocked = hideGuessed ? false : rawUnlocked;
  const isMissed = hideGuessed ? false : rawMissed;

  if (state.playMode === "satellite_quiz" && !isUnlocked && !isMissed && !vState.isGameOver) {
    if (isTarget && state.satelliteOutlineRevealed) {
      return {
        stroke: true,
        color: "#fef08a",
        weight: 2.4,
        opacity: 1,
        fillColor: "#f59e0b",
        fillOpacity: 0.28,
        radius: baseRadius + 2
      };
    }
    return {
      stroke: false,
      color: "transparent",
      weight: 0,
      opacity: 0,
      fillColor: "transparent",
      fillOpacity: 0,
      radius: 0
    };
  }

  const baseCountyColor = _mapActiveGroupColor(item.countyName);

  if (isTarget) {
    return {
      stroke: true,
      color: "#fef08a",
      weight: 2.4,
      opacity: 1,
      fillColor: "#f59e0b",
      fillOpacity: 0.94,
      radius: baseRadius + 2
    };
  }

  const isHistoricalLayer = state.mapLayer === "historical";

  if (isUnlocked) {
    return {
      stroke: true,
      color: "#f8fafc",
      weight: 1.8,
      opacity: 1,
      fillColor: baseCountyColor,
      fillOpacity: isHistoricalLayer ? 0.42 : 0.92,
      radius: baseRadius
    };
  }

  if (isMissed) {
    return {
      stroke: true,
      color: "#fecdd3",
      weight: 1.6,
      opacity: 1,
      fillColor: "#e11d48",
      fillOpacity: isHistoricalLayer ? 0.42 : 0.88,
      radius: baseRadius
    };
  }

  return {
    stroke: true,
    color: "#f8fafc",
    weight: 1.6,
    opacity: 0.92,
    fillColor: "#334155",
    fillOpacity: 0.9,
    radius: baseRadius
  };
}

function refreshAllPolygonStyles() {
  _mapActiveItems().forEach((t) => {
    const layers = Array.isArray(t.layers) && t.layers.length > 0 ? t.layers : (_itemLayersById.get(t.id) || []);
    layers.forEach((l) => {
      const styleObj = l && l._isHotspotMarker ? computeHotspotStyle(t) : computePolygonStyle(t);
      l.setStyle(styleObj);
      if (l && l._isHotspotMarker && typeof l.setRadius === "function" && Number.isFinite(styleObj.radius)) {
        l.setRadius(styleObj.radius);
      }
    });
  });
  renderSmartLabelsAndLeaderLines();
}
