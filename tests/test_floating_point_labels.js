#!/usr/bin/env node
/**
 * Unit tests for unified smart floating point-label engine (Stations & POIs):
 * 1. Zoom-adaptive gap shrinks when zoomed out & respects user-adjustable floatingLabelGapScale
 * 2. Collision avoidance with other dots & labels via 8-direction offset
 * 3. Auto-shrink and clean hide when zoomed out / crowded (留點就好)
 * 4. Overlap mode behaviors (auto, offset_hide, shrink_only, show_all)
 * 5. Device display prefs persistence & UI integration hooks
 */
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");

const labelJs = read("js/label-engine.js");
const stateJs = read("js/state.js");
const transportJs = read("js/transport-engine.js");
const poiJs = read("js/poi-engine.js");
const indexHtml = read("index.html");
const uiJs = read("js/ui-controls.js");

const sandbox = { Math, Number, String, Array, Map, Set };
vm.createContext(sandbox);
vm.runInContext(labelJs, sandbox, { filename: "js/label-engine.js" });

// 1. Zoom-adaptive gap shrinks when zoomed out & respects gapScale setting
const g7 = sandbox.computeFloatingLabelGapPx(7, 8, 1.0);
const g8 = sandbox.computeFloatingLabelGapPx(8, 8, 1.0);
const g10 = sandbox.computeFloatingLabelGapPx(10, 8, 1.0);
const g12 = sandbox.computeFloatingLabelGapPx(12, 8, 1.0);
assert(g7 < g8 && g8 < g10 && g10 < g12, `Expected monotonic zoom gap: ${g7} < ${g8} < ${g10} < ${g12}`);
assert(g8 <= 2.0, `At default zoom (z=8), gap should stay tight (<=2px), got ${g8}`);
assert.strictEqual(sandbox.computeFloatingLabelGapPx(10, 8, 0), 0, "gapScale=0 should hug the dot tightly (0px)");
assert(sandbox.computeFloatingLabelGapPx(10, 8, 2.0) > g10, "gapScale=2.0 should widen gap");

// 2. Offset avoids colliding with a neighbor dot sitting right to the east
const vp = { left: 6, top: 40, right: 800, bottom: 560 };
const itemA = { id: "st:A", obstacleId: "st:A", kind: "station", label: "臺北車站", pt: { x: 200, y: 200 }, anchorR: 4.5, padX: 4, padY: 1, priority: 80 };
const blockerDotEast = { id: "st:B", x: 222, y: 200, r: 4.5 };
const placedOffset = sandbox.layoutFloatingPointLabels(
  [itemA],
  [{ id: "st:A", x: 200, y: 200, r: 4.5 }, blockerDotEast],
  [],
  vp,
  { overlapMode: "auto", fontSizePx: 9, gapPx: 1.5 }
);
assert.strictEqual(placedOffset.length, 1, "Single station should still be placed by offsetting away from east dot");
assert.notStrictEqual(placedOffset[0].dir, "e", "Label must offset away from east dot obstacle");

// 3. Crowded zoomed-out cluster: hides labels that cannot fit without overlapping (留點就好)
const clusterItems = [];
const clusterObstacles = [];
for (let i = 0; i < 12; i++) {
  const x = 300 + (i % 4) * 10;
  const y = 300 + Math.floor(i / 4) * 10;
  const id = `st:c${i}`;
  clusterObstacles.push({ id, x, y, r: 4.5 });
  clusterItems.push({
    id,
    obstacleId: id,
    kind: "station",
    label: `車站${i + 1}`,
    pt: { x, y },
    anchorR: 4.5,
    padX: 4,
    padY: 1,
    priority: i === 0 ? 100 : 50
  });
}
const placedAuto = sandbox.layoutFloatingPointLabels(clusterItems, clusterObstacles, [], vp, {
  overlapMode: "auto",
  fontSizePx: 9,
  gapPx: 1.2
});
assert(placedAuto.length > 0 && placedAuto.length < clusterItems.length, `Dense cluster should show subset & hide crowded labels, got ${placedAuto.length}/${clusterItems.length}`);
assert.strictEqual(placedAuto[0].item.id, "st:c0", "Highest priority station must be kept");

// Verify zero overlaps among all placed labels in auto mode
const estBoxes = placedAuto.map((p) => {
  const d = sandbox.estimateFloatingLabelBox(p.item.label, p.fontSizePx, p.padXPx, p.padYPx);
  return { left: p.left, top: p.top, right: p.left + d.w, bottom: p.top + d.h };
});
for (let i = 0; i < estBoxes.length; i++) {
  for (let j = i + 1; j < estBoxes.length; j++) {
    assert(!sandbox.boxesOverlap(estBoxes[i], estBoxes[j], 0.5), `Placed labels ${i} and ${j} must not overlap`);
  }
}

// 4. Overlap modes: show_all shows every label; offset_hide never shrinks font
const placedAll = sandbox.layoutFloatingPointLabels(clusterItems, clusterObstacles, [], vp, {
  overlapMode: "show_all",
  fontSizePx: 9,
  gapPx: 1.2
});
assert.strictEqual(placedAll.length, clusterItems.length, "show_all must render all labels");

const placedOffsetHide = sandbox.layoutFloatingPointLabels(clusterItems, clusterObstacles, [], vp, {
  overlapMode: "offset_hide",
  fontSizePx: 9,
  gapPx: 1.2
});
assert(placedOffsetHide.every((p) => p.scale === 1.0), "offset_hide must not shrink font size");

// 5. Integration checks across files
assert(stateJs.includes("floatingLabelGapScale"), "state.js must define floatingLabelGapScale");
assert(stateJs.includes("floatingLabelOverlapMode"), "state.js must define floatingLabelOverlapMode");
assert(indexHtml.includes("perf-floating-gap-range"), "index.html must expose gap slider");
assert(indexHtml.includes("perf-floating-overlap-select"), "index.html must expose overlap strategy select");
assert(uiJs.includes("perf-floating-gap-range"), "ui-controls.js must bind gap slider");
assert(uiJs.includes("perf-floating-overlap-select"), "ui-controls.js must bind overlap strategy select");
assert(!transportJs.includes("permanent: true"), "transport-engine.js must not bind permanent overlapping station tooltips");
assert(!poiJs.includes('className = "tw-poi-tag"'), "poi-engine.js must delegate floating POI tags to label-engine.js");
assert(!poiJs.includes(".innerHTML"), "poi-engine.js must remain strictly zero-innerHTML");

console.log("PASS: All floating point-label zoom-gap, offset, shrink & hide tests passed!");
