/**
 * NawaHub — Zero-dependency, Shadow DOM cross-site studio hub widget
 * Canonical source: https://nawanae.github.io/shared/nawa-hub.js
 *
 * Usage via <script> attributes:
 *   <!-- Floating mode (default) -->
 *   <script defer src="https://nawanae.github.io/shared/nawa-hub.js"
 *     data-repo="NawaNae.github.io"
 *     data-app-name="NawaNae"
 *     data-position="bottom-right"
 *     data-theme="auto"
 *     data-mode="floating"></script>
 *
 *   <!-- Inline header mode (recommended for full-viewport canvas/map/board apps) -->
 *   <script defer src="nawa-hub.js"
 *     data-repo="trace-ink"
 *     data-app-name="Trace Ink"
 *     data-theme="auto"
 *     data-mode="inline"
 *     data-mount="#nawa-hub-slot"
 *     data-compact="true"></script>
 *
 * Attributes:
 *   data-repo        Repo slug (e.g. "trace-ink", "geoMaster", "OnlineGames", "widgets") or full GitHub URL
 *   data-app-name    Current app display title
 *   data-position    "bottom-right" | "bottom-left" | "top-right" | "top-left" (floating fallback; default: "bottom-right")
 *   data-theme       "auto" | "light" | "dark" (default: "auto")
 *   data-mode        "floating" | "compact" | "inline" | "headless" (default: "floating")
 *   data-mount       CSS selector for inline trigger mount container (used when data-mode="inline")
 *   data-compact     "true" | "false" — compact icon-focused trigger for dense headers
 *   data-label       Optional custom text label for non-compact trigger (default: "咖啡與回饋")
 *   data-offset-x    CSS length offset from horizontal edge in floating mode (default: "16px")
 *   data-offset-y    CSS length offset from vertical edge in floating mode (default: "16px")
 *   data-z-index     Integer z-index (default: "9800", above Leaflet/modals)
 *   data-home-url    Optional homepage URL override (default: "https://nawanae.github.io/")
 *   data-coffee-url  Optional coffee page URL override (default: "https://nawanae.github.io/coffee.html")
 *
 * Programmatic API (window.NawaHub):
 *   NawaHub.open(anchorEl?)
 *   NawaHub.close()
 *   NawaHub.toggle(anchorEl?)
 *   NawaHub.mountTrigger(containerOrSelector, options?)
 *     options: { compact?: boolean, label?: string, ariaLabel?: string, variant?: "pill"|"ghost", unstyled?: boolean, className?: string }
 *   NawaHub.setTheme("auto" | "light" | "dark")
 *   NawaHub.init(config)
 *   NawaHub.getLinks() -> { home, coffee, repo, issues, discord, license }
 */
(function (global) {
  'use strict';

  if (global.NawaHub && global.NawaHub.__loaded) {
    return;
  }

  var DEFAULTS = {
    repo: 'NawaNae.github.io',
    appName: 'Nawa 工作室',
    position: 'bottom-right',
    theme: 'auto',
    mode: 'floating',
    mount: '',
    compact: false,
    label: '咖啡與回饋',
    offsetX: '16px',
    offsetY: '16px',
    zIndex: 9800,
    homeUrl: 'https://nawanae.github.io/',
    coffeeUrl: 'https://nawanae.github.io/coffee.html',
    discordUrl: 'https://discord.gg/jpDpu6gUme',
    licenseUrl: 'https://nawanae.github.io/LICENSE'
  };

  var ICONS = {
    coffee:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M17 8h1.5a3.5 3.5 0 0 1 0 7H17"/>' +
      '<path d="M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Z"/>' +
      '<path d="M7.5 4.2c0 1 .9 1.3.9 2.1M11.5 3.5c0 1 .9 1.3.9 2.1"/>' +
      '</svg>',
    help:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M9.6 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.6 2-2.6 3.5"/>' +
      '<circle cx="12" cy="16.8" r="0.6" fill="currentColor" stroke="none"/>' +
      '</svg>',
    home:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3.5 10.8 12 4l8.5 6.8"/>' +
      '<path d="M6 9.5V19a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5"/>' +
      '<path d="M10 20v-5.5h4V20"/>' +
      '</svg>',
    issue:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M12 8v4.5"/>' +
      '<circle cx="12" cy="15.8" r="0.7" fill="currentColor" stroke="none"/>' +
      '</svg>',
    star:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="m12 3.8 2.55 5.17 5.7.83-4.12 4.02.97 5.68L12 16.82 6.9 19.5l.97-5.68-4.12-4.02 5.7-.83L12 3.8Z"/>' +
      '</svg>',
    chat:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5c-1.2 0-2.34-.28-3.36-.78L4.5 19.5l1.35-4.12A7.46 7.46 0 0 1 5 11.5a7.5 7.5 0 1 1 15 0Z"/>' +
      '<path d="M9.5 11.5h.01M12.5 11.5h.01M15.5 11.5h.01"/>' +
      '</svg>',
    close:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M6 6 18 18M18 6 6 18"/>' +
      '</svg>',
    arrow:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M7 17 17 7M9 7h8v8"/>' +
      '</svg>'
  };

  var state = {
    config: cloneObj(DEFAULTS),
    isOpen: false,
    hostEl: null,
    shadow: null,
    anchorEl: null,
    panelEl: null,
    floatingBtn: null,
    mountedTriggers: [],
    activeAnchor: null,
    lastFocused: null,
    mediaQuery: null,
    docObserver: null,
    autoMountedSelector: ''
  };

  function cloneObj(obj) {
    var out = {};
    for (var k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) {
        out[k] = obj[k];
      }
    }
    return out;
  }

  function parseBool(val) {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      var v = val.trim().toLowerCase();
      return v === 'true' || v === '1' || v === 'yes' || v === '';
    }
    return false;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeCssLength(val, fallback) {
    if (!val || typeof val !== 'string') return fallback;
    var trimmed = val.trim();
    if (/^\d+(\.\d+)?(px|rem|em|vw|vh|%)$/.test(trimmed)) return trimmed;
    if (/^calc\([0-9a-zA-Z.+\-*/%\s()]+\)$/.test(trimmed)) return trimmed;
    return fallback;
  }

  function resolveRepoUrls(repoValue) {
    var raw = (repoValue || DEFAULTS.repo).trim();
    var repoUrl;
    var repoSlug;
    if (/^https?:\/\//i.test(raw)) {
      repoUrl = raw.replace(/\/+$/, '');
      var parts = repoUrl.split('/');
      repoSlug = parts[parts.length - 1] || DEFAULTS.repo;
    } else {
      repoSlug = raw.replace(/^\/+|\/+$/g, '');
      if (repoSlug.indexOf('/') === -1) {
        repoUrl = 'https://github.com/NawaNae/' + repoSlug;
      } else {
        repoUrl = 'https://github.com/' + repoSlug;
      }
    }
    return {
      slug: repoSlug,
      repo: repoUrl,
      issues: repoUrl + '/issues'
    };
  }

  function getLinks() {
    var repoInfo = resolveRepoUrls(state.config.repo);
    return {
      home: state.config.homeUrl,
      coffee: state.config.coffeeUrl,
      repo: repoInfo.repo,
      issues: repoInfo.issues,
      discord: state.config.discordUrl,
      license: state.config.licenseUrl
    };
  }

  function detectTheme() {
    var pref = state.config.theme;
    if (pref === 'light' || pref === 'dark') {
      return pref;
    }
    var docEl = document.documentElement;
    var body = document.body;
    var explicit =
      (docEl && docEl.getAttribute('data-theme')) ||
      (body && body.getAttribute('data-theme'));
    if (explicit === 'dark' || explicit === 'light') {
      return explicit;
    }
    if (
      (docEl && docEl.classList.contains('dark')) ||
      (body && (body.classList.contains('dark') || body.classList.contains('dark-mode')))
    ) {
      return 'dark';
    }
    if (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  function buildStyles() {
    return (
      ':host {' +
      '  all: initial;' +
      '  font-family: "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, -apple-system, sans-serif;' +
      '  -webkit-font-smoothing: antialiased;' +
      '  --nh-bg: #fffdf9;' +
      '  --nh-surface: #f5efe6;' +
      '  --nh-surface-hover: #ede4d7;' +
      '  --nh-ink: #1e1b18;' +
      '  --nh-muted: #5e554c;' +
      '  --nh-border: rgba(30, 27, 24, 0.14);' +
      '  --nh-accent: #a84b28;' +
      '  --nh-accent-soft: rgba(168, 75, 40, 0.11);' +
      '  --nh-accent-hover: rgba(168, 75, 40, 0.18);' +
      '  --nh-teal: #1f5e5b;' +
      '  --nh-shadow: 0 14px 36px rgba(24, 19, 14, 0.16), 0 2px 8px rgba(24, 19, 14, 0.08);' +
      '  --nh-pill-shadow: 0 4px 16px rgba(24, 19, 14, 0.12), 0 1px 3px rgba(24, 19, 14, 0.08);' +
      '}' +
      ':host([data-resolved-theme="dark"]) {' +
      '  --nh-bg: #1e1b18;' +
      '  --nh-surface: #27231f;' +
      '  --nh-surface-hover: #322c27;' +
      '  --nh-ink: #f3ede4;' +
      '  --nh-muted: #b6aba0;' +
      '  --nh-border: rgba(243, 237, 228, 0.15);' +
      '  --nh-accent: #e0865e;' +
      '  --nh-accent-soft: rgba(224, 134, 94, 0.14);' +
      '  --nh-accent-hover: rgba(224, 134, 94, 0.22);' +
      '  --nh-teal: #73bfb8;' +
      '  --nh-shadow: 0 18px 44px rgba(0, 0, 0, 0.52), 0 2px 10px rgba(0, 0, 0, 0.34);' +
      '  --nh-pill-shadow: 0 6px 18px rgba(0, 0, 0, 0.36), 0 1px 3px rgba(0, 0, 0, 0.24);' +
      '}' +
      '*, *::before, *::after { box-sizing: border-box; }' +
      '.nh-anchor {' +
      '  position: fixed;' +
      '  z-index: var(--nh-z, 9800);' +
      '  display: flex;' +
      '  flex-direction: column;' +
      '  align-items: flex-end;' +
      '  gap: 10px;' +
      '  pointer-events: none;' +
      '}' +
      '.nh-anchor[data-pos="bottom-right"] { right: var(--nh-ox, 16px); bottom: var(--nh-oy, 16px); align-items: flex-end; }' +
      '.nh-anchor[data-pos="bottom-left"] { left: var(--nh-ox, 16px); bottom: var(--nh-oy, 16px); align-items: flex-start; }' +
      '.nh-anchor[data-pos="top-right"] { right: var(--nh-ox, 16px); top: var(--nh-oy, 16px); align-items: flex-end; flex-direction: column-reverse; }' +
      '.nh-anchor[data-pos="top-left"] { left: var(--nh-ox, 16px); top: var(--nh-oy, 16px); align-items: flex-start; flex-direction: column-reverse; }' +
      '.nh-pill {' +
      '  pointer-events: auto;' +
      '  display: inline-flex;' +
      '  align-items: center;' +
      '  gap: 7px;' +
      '  height: 38px;' +
      '  padding: 0 13px 0 11px;' +
      '  border-radius: 999px;' +
      '  border: 1px solid var(--nh-border);' +
      '  background: var(--nh-bg);' +
      '  color: var(--nh-ink);' +
      '  font: 500 13px/1 "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;' +
      '  letter-spacing: 0.01em;' +
      '  cursor: pointer;' +
      '  box-shadow: var(--nh-pill-shadow);' +
      '  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.18s ease, border-color 0.18s ease;' +
      '  user-select: none;' +
      '}' +
      '.nh-pill:hover { background: var(--nh-surface); transform: translateY(-1px); }' +
      '.nh-pill:active { transform: translateY(0); }' +
      '.nh-pill:focus-visible, .nh-item:focus-visible, .nh-close:focus-visible, .nh-foot a:focus-visible {' +
      '  outline: 2px solid var(--nh-accent);' +
      '  outline-offset: 2px;' +
      '}' +
      '.nh-pill-ico { display: inline-flex; align-items: center; color: var(--nh-accent); }' +
      '.nh-pill-ico svg { width: 16px; height: 16px; display: block; }' +
      '.nh-pill-sep { width: 1px; height: 13px; background: var(--nh-border); }' +
      '.nh-pill-help { display: inline-flex; align-items: center; color: var(--nh-muted); }' +
      '.nh-pill-help svg { width: 15px; height: 15px; display: block; }' +
      '.nh-pill-text { white-space: nowrap; }' +
      '.nh-pill[data-compact="true"] { padding: 0 10px; height: 34px; gap: 6px; }' +
      '.nh-pill[data-compact="true"] .nh-pill-text { display: none; }' +
      '.nh-panel {' +
      '  pointer-events: none;' +
      '  width: min(320px, calc(100vw - 24px));' +
      '  background: var(--nh-bg);' +
      '  color: var(--nh-ink);' +
      '  border: 1px solid var(--nh-border);' +
      '  border-radius: 16px;' +
      '  box-shadow: var(--nh-shadow);' +
      '  overflow: hidden;' +
      '  opacity: 0;' +
      '  transform: translateY(8px) scale(0.97);' +
      '  transform-origin: bottom right;' +
      '  visibility: hidden;' +
      '  transition: opacity 0.2s cubic-bezier(0.22, 1, 0.36, 1), transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.2s;' +
      '}' +
      '.nh-panel[data-pinned="true"] {' +
      '  position: fixed;' +
      '  z-index: var(--nh-z, 9800);' +
      '  transform: translateY(-6px) scale(0.97);' +
      '  transform-origin: top right;' +
      '}' +
      '.nh-anchor[data-pos="bottom-left"] .nh-panel:not([data-pinned="true"]) { transform-origin: bottom left; }' +
      '.nh-anchor[data-pos="top-right"] .nh-panel:not([data-pinned="true"]) { transform-origin: top right; transform: translateY(-8px) scale(0.97); }' +
      '.nh-anchor[data-pos="top-left"] .nh-panel:not([data-pinned="true"]) { transform-origin: top left; transform: translateY(-8px) scale(0.97); }' +
      '.nh-panel[data-open="true"] {' +
      '  pointer-events: auto;' +
      '  opacity: 1;' +
      '  transform: translateY(0) scale(1);' +
      '  visibility: visible;' +
      '}' +
      '.nh-head {' +
      '  display: flex;' +
      '  align-items: center;' +
      '  justify-content: space-between;' +
      '  gap: 8px;' +
      '  padding: 13px 14px 11px;' +
      '  border-bottom: 1px solid var(--nh-border);' +
      '  background: var(--nh-surface);' +
      '}' +
      '.nh-title-group { min-width: 0; }' +
      '.nh-title {' +
      '  margin: 0;' +
      '  font-size: 14px;' +
      '  font-weight: 600;' +
      '  line-height: 1.3;' +
      '  color: var(--nh-ink);' +
      '  overflow: hidden;' +
      '  text-overflow: ellipsis;' +
      '  white-space: nowrap;' +
      '}' +
      '.nh-sub {' +
      '  margin: 2px 0 0;' +
      '  font-size: 11.5px;' +
      '  color: var(--nh-muted);' +
      '  line-height: 1.35;' +
      '}' +
      '.nh-close {' +
      '  flex-shrink: 0;' +
      '  display: inline-flex;' +
      '  align-items: center;' +
      '  justify-content: center;' +
      '  width: 28px;' +
      '  height: 28px;' +
      '  border-radius: 8px;' +
      '  border: 1px solid transparent;' +
      '  background: transparent;' +
      '  color: var(--nh-muted);' +
      '  cursor: pointer;' +
      '  transition: background-color 0.15s ease, color 0.15s ease;' +
      '}' +
      '.nh-close:hover { background: var(--nh-surface-hover); color: var(--nh-ink); }' +
      '.nh-close svg { width: 15px; height: 15px; }' +
      '.nh-list {' +
      '  display: flex;' +
      '  flex-direction: column;' +
      '  gap: 4px;' +
      '  padding: 10px;' +
      '}' +
      '.nh-item {' +
      '  display: flex;' +
      '  align-items: center;' +
      '  gap: 10px;' +
      '  padding: 9px 10px;' +
      '  border-radius: 10px;' +
      '  text-decoration: none;' +
      '  color: var(--nh-ink);' +
      '  transition: background-color 0.15s ease;' +
      '}' +
      '.nh-item:hover { background: var(--nh-surface); }' +
      '.nh-item--coffee {' +
      '  background: var(--nh-accent-soft);' +
      '  border: 1px solid rgba(168, 75, 40, 0.22);' +
      '}' +
      ':host([data-resolved-theme="dark"]) .nh-item--coffee {' +
      '  border-color: rgba(224, 134, 94, 0.28);' +
      '}' +
      '.nh-item--coffee:hover { background: var(--nh-accent-hover); }' +
      '.nh-ico {' +
      '  flex-shrink: 0;' +
      '  width: 30px;' +
      '  height: 30px;' +
      '  border-radius: 8px;' +
      '  display: inline-flex;' +
      '  align-items: center;' +
      '  justify-content: center;' +
      '  background: var(--nh-surface);' +
      '  color: var(--nh-teal);' +
      '}' +
      '.nh-item--coffee .nh-ico { background: var(--nh-bg); color: var(--nh-accent); }' +
      '.nh-ico svg { width: 16px; height: 16px; }' +
      '.nh-body { flex: 1; min-width: 0; }' +
      '.nh-label {' +
      '  display: block;' +
      '  font-size: 13px;' +
      '  font-weight: 600;' +
      '  line-height: 1.3;' +
      '  color: var(--nh-ink);' +
      '}' +
      '.nh-desc {' +
      '  display: block;' +
      '  margin-top: 2px;' +
      '  font-size: 11.5px;' +
      '  line-height: 1.35;' +
      '  color: var(--nh-muted);' +
      '}' +
      '.nh-ext {' +
      '  flex-shrink: 0;' +
      '  color: var(--nh-muted);' +
      '  opacity: 0.7;' +
      '}' +
      '.nh-ext svg { width: 13px; height: 13px; display: block; }' +
      '.nh-foot {' +
      '  padding: 9px 14px 11px;' +
      '  border-top: 1px solid var(--nh-border);' +
      '  font-size: 11px;' +
      '  line-height: 1.5;' +
      '  color: var(--nh-muted);' +
      '  display: flex;' +
      '  align-items: center;' +
      '  justify-content: space-between;' +
      '  gap: 8px;' +
      '}' +
      '.nh-foot a {' +
      '  color: var(--nh-teal);' +
      '  text-decoration: underline;' +
      '  text-underline-offset: 2px;' +
      '  white-space: nowrap;' +
      '}' +
      '@media (max-width: 540px) {' +
      '  .nh-pill-text { display: none; }' +
      '  .nh-pill { padding: 0 10px; height: 34px; gap: 6px; }' +
      '}' +
      '@media (prefers-reduced-motion: reduce) {' +
      '  .nh-pill, .nh-panel, .nh-item, .nh-close { transition: none !important; }' +
      '}'
    );
  }

  function buildInlineTriggerStyles() {
    return (
      ':host {' +
      '  all: initial;' +
      '  display: inline-flex;' +
      '  vertical-align: middle;' +
      '  font-family: "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, -apple-system, sans-serif;' +
      '  --nt-bg: rgba(255, 253, 249, 0.92);' +
      '  --nt-bg-hover: #f5efe6;' +
      '  --nt-ink: #1e1b18;' +
      '  --nt-muted: #5e554c;' +
      '  --nt-accent: #a84b28;' +
      '  --nt-border: rgba(30, 27, 24, 0.16);' +
      '}' +
      ':host([data-resolved-theme="dark"]) {' +
      '  --nt-bg: rgba(38, 34, 30, 0.9);' +
      '  --nt-bg-hover: rgba(54, 48, 42, 0.96);' +
      '  --nt-ink: #f3ede4;' +
      '  --nt-muted: #b6aba0;' +
      '  --nt-accent: #e0865e;' +
      '  --nt-border: rgba(243, 237, 228, 0.18);' +
      '}' +
      '*, *::before, *::after { box-sizing: border-box; }' +
      '.nt-btn {' +
      '  display: inline-flex;' +
      '  align-items: center;' +
      '  justify-content: center;' +
      '  gap: 6px;' +
      '  height: 32px;' +
      '  padding: 0 11px;' +
      '  border-radius: 999px;' +
      '  border: 1px solid var(--nt-border);' +
      '  background: var(--nt-bg);' +
      '  color: var(--nt-ink);' +
      '  font: 500 12.5px/1 "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;' +
      '  letter-spacing: 0.01em;' +
      '  cursor: pointer;' +
      '  white-space: nowrap;' +
      '  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;' +
      '}' +
      '.nt-btn[data-variant="ghost"] { background: transparent; }' +
      '.nt-btn:hover { background: var(--nt-bg-hover); }' +
      '.nt-btn:focus-visible { outline: 2px solid var(--nt-accent); outline-offset: 2px; }' +
      '.nt-ico { display: inline-flex; color: var(--nt-accent); }' +
      '.nt-ico svg { width: 15px; height: 15px; display: block; }' +
      '.nt-sep { width: 1px; height: 11px; background: var(--nt-border); }' +
      '.nt-help { display: inline-flex; color: var(--nt-muted); }' +
      '.nt-help svg { width: 14px; height: 14px; display: block; }' +
      '.nt-btn[data-compact="true"] { padding: 0 9px; gap: 5px; }' +
      '.nt-btn[data-compact="true"] .nt-label { display: none; }' +
      '@media (max-width: 540px) {' +
      '  .nt-label { display: none; }' +
      '  .nt-btn { padding: 0 9px; gap: 5px; }' +
      '}' +
      '@media (prefers-reduced-motion: reduce) { .nt-btn { transition: none !important; } }'
    );
  }

  function renderPanelMarkup() {
    var links = getLinks();
    var appName = escapeHtml(state.config.appName || DEFAULTS.appName);

    return (
      '<div class="nh-head">' +
      '  <div class="nh-title-group">' +
      '    <p class="nh-title">' + appName + '</p>' +
      '    <p class="nh-sub">Nawa 免費小作品 · 回饋與支持</p>' +
      '  </div>' +
      '  <button type="button" class="nh-close" aria-label="關閉選單">' + ICONS.close + '</button>' +
      '</div>' +
      '<div class="nh-list" role="menu">' +
      '  <a class="nh-item nh-item--coffee" role="menuitem" href="' + escapeHtml(links.coffee) + '" target="_blank" rel="noopener noreferrer">' +
      '    <span class="nh-ico">' + ICONS.coffee + '</span>' +
      '    <span class="nh-body">' +
      '      <span class="nh-label">Buy Me a Coffee</span>' +
      '      <span class="nh-desc">請作者喝杯咖啡／補貼 AI Token 費用（含手續費說明）</span>' +
      '    </span>' +
      '    <span class="nh-ext">' + ICONS.arrow + '</span>' +
      '  </a>' +
      '  <a class="nh-item" role="menuitem" href="' + escapeHtml(links.home) + '" target="_blank" rel="noopener noreferrer">' +
      '    <span class="nh-ico">' + ICONS.home + '</span>' +
      '    <span class="nh-body">' +
      '      <span class="nh-label">Nawa 主頁</span>' +
      '      <span class="nh-desc">瀏覽其他免費網頁工具與桌面小軟體</span>' +
      '    </span>' +
      '    <span class="nh-ext">' + ICONS.arrow + '</span>' +
      '  </a>' +
      '  <a class="nh-item" role="menuitem" href="' + escapeHtml(links.issues) + '" target="_blank" rel="noopener noreferrer">' +
      '    <span class="nh-ico">' + ICONS.issue + '</span>' +
      '    <span class="nh-body">' +
      '      <span class="nh-label">本專案回報 Issue</span>' +
      '      <span class="nh-desc">回報 Bug、建議或許願新功能</span>' +
      '    </span>' +
      '    <span class="nh-ext">' + ICONS.arrow + '</span>' +
      '  </a>' +
      '  <a class="nh-item" role="menuitem" href="' + escapeHtml(links.repo) + '" target="_blank" rel="noopener noreferrer">' +
      '    <span class="nh-ico">' + ICONS.star + '</span>' +
      '    <span class="nh-body">' +
      '      <span class="nh-label">GitHub 按星支持</span>' +
      '      <span class="nh-desc">有帳號即可免費按 Star 給作者鼓勵</span>' +
      '    </span>' +
      '    <span class="nh-ext">' + ICONS.arrow + '</span>' +
      '  </a>' +
      '  <a class="nh-item" role="menuitem" href="' + escapeHtml(links.discord) + '" target="_blank" rel="noopener noreferrer">' +
      '    <span class="nh-ico">' + ICONS.chat + '</span>' +
      '    <span class="nh-body">' +
      '      <span class="nh-label">Discord 群組</span>' +
      '      <span class="nh-desc">遇到問題找我協助、交流心得、揪團對戰或許願</span>' +
      '    </span>' +
      '    <span class="nh-ext">' + ICONS.arrow + '</span>' +
      '  </a>' +
      '</div>' +
      '<div class="nh-foot">' +
      '  <span>個人非商業免費使用 · 禁止改作競爭</span>' +
      '  <a href="' + escapeHtml(links.license) + '" target="_blank" rel="noopener noreferrer">授權條款</a>' +
      '</div>'
    );
  }

  function applyTheme() {
    var resolved = detectTheme();
    if (state.hostEl) {
      state.hostEl.setAttribute('data-resolved-theme', resolved);
    }
    for (var i = 0; i < state.mountedTriggers.length; i++) {
      var rec = state.mountedTriggers[i];
      if (rec.host) {
        rec.host.setAttribute('data-resolved-theme', resolved);
      }
    }
  }

  function updateAnchorVars() {
    if (!state.anchorEl) return;
    var validPositions = ['bottom-right', 'bottom-left', 'top-right', 'top-left'];
    var pos = validPositions.indexOf(state.config.position) !== -1 ? state.config.position : 'bottom-right';
    state.anchorEl.setAttribute('data-pos', pos);
    state.anchorEl.style.setProperty('--nh-ox', sanitizeCssLength(state.config.offsetX, '16px'));
    state.anchorEl.style.setProperty('--nh-oy', sanitizeCssLength(state.config.offsetY, '16px'));
    var z = parseInt(state.config.zIndex, 10);
    var zVal = isNaN(z) ? '9800' : String(z);
    state.anchorEl.style.setProperty('--nh-z', zVal);
    if (state.panelEl) {
      state.panelEl.style.setProperty('--nh-z', zVal);
    }
  }

  function positionPanelForAnchor(anchorEl) {
    if (!state.panelEl) return;
    if (!anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') {
      state.panelEl.removeAttribute('data-pinned');
      state.panelEl.style.top = '';
      state.panelEl.style.left = '';
      state.panelEl.style.right = '';
      state.panelEl.style.bottom = '';
      return;
    }

    var rect = anchorEl.getBoundingClientRect();
    var vw = global.innerWidth || document.documentElement.clientWidth || 1024;
    var vh = global.innerHeight || document.documentElement.clientHeight || 768;
    var panelW = Math.min(320, vw - 24);
    var panelH = state.panelEl.offsetHeight || 390;
    var margin = 12;
    var gap = 8;

    var left = rect.right - panelW;
    if (left < margin) {
      left = Math.min(rect.left, vw - panelW - margin);
    }
    left = Math.max(margin, Math.min(left, vw - panelW - margin));

    var placeBelow = rect.bottom + gap + panelH <= vh - margin || rect.top < vh / 2;
    var top;
    if (placeBelow) {
      top = Math.min(rect.bottom + gap, vh - panelH - margin);
      top = Math.max(margin, top);
    } else {
      top = Math.max(margin, rect.top - gap - panelH);
    }

    state.panelEl.setAttribute('data-pinned', 'true');
    state.panelEl.style.left = Math.round(left) + 'px';
    state.panelEl.style.top = Math.round(top) + 'px';
    state.panelEl.style.right = 'auto';
    state.panelEl.style.bottom = 'auto';
  }

  function syncTriggerAria() {
    var expanded = state.isOpen ? 'true' : 'false';
    if (state.floatingBtn) {
      state.floatingBtn.setAttribute('aria-expanded', expanded);
    }
    for (var i = 0; i < state.mountedTriggers.length; i++) {
      state.mountedTriggers[i].button.setAttribute('aria-expanded', expanded);
    }
  }

  function createFloatingButton() {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nh-pill';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', state.isOpen ? 'true' : 'false');
    btn.setAttribute('aria-label', '開啟 Nawa 工作室與咖啡支持選單');
    if (state.config.mode === 'compact' || parseBool(state.config.compact)) {
      btn.setAttribute('data-compact', 'true');
    }
    btn.innerHTML =
      '<span class="nh-pill-ico">' + ICONS.coffee + '</span>' +
      '<span class="nh-pill-text">' + escapeHtml(state.config.label || DEFAULTS.label) + '</span>' +
      '<span class="nh-pill-sep" aria-hidden="true"></span>' +
      '<span class="nh-pill-help">' + ICONS.help + '</span>';

    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      toggle();
    });
    return btn;
  }

  function shouldShowFloatingPill() {
    return state.config.mode === 'floating' || state.config.mode === 'compact';
  }

  function ensureMounted() {
    if (state.hostEl && document.body && document.body.contains(state.hostEl)) {
      return;
    }
    if (!document.body) {
      return;
    }

    var host = document.createElement('nawa-hub-root');
    host.setAttribute('data-nawa-hub-root', 'true');
    var shadow = host.attachShadow({ mode: 'open' });

    var styleEl = document.createElement('style');
    styleEl.textContent = buildStyles();
    shadow.appendChild(styleEl);

    var anchor = document.createElement('div');
    anchor.className = 'nh-anchor';

    var panel = document.createElement('div');
    panel.className = 'nh-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-label', 'Nawa 工作室選單與回饋');
    panel.setAttribute('data-open', 'false');
    panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML = renderPanelMarkup();

    anchor.appendChild(panel);

    if (shouldShowFloatingPill()) {
      var btn = createFloatingButton();
      anchor.appendChild(btn);
      state.floatingBtn = btn;
    } else {
      state.floatingBtn = null;
    }

    shadow.appendChild(anchor);
    document.body.appendChild(host);

    state.hostEl = host;
    state.shadow = shadow;
    state.anchorEl = anchor;
    state.panelEl = panel;

    var closeBtn = panel.querySelector('.nh-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        close();
      });
    }

    updateAnchorVars();
    applyTheme();
    bindGlobalEvents();
  }

  var globalEventsBound = false;
  function bindGlobalEvents() {
    if (globalEventsBound) return;
    globalEventsBound = true;

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && state.isOpen) {
        close();
      }
    });

    document.addEventListener('click', function (ev) {
      if (!state.isOpen) return;
      var path = ev.composedPath ? ev.composedPath() : [];
      if (state.hostEl && path.indexOf(state.hostEl) !== -1) {
        return;
      }
      for (var i = 0; i < state.mountedTriggers.length; i++) {
        var rec = state.mountedTriggers[i];
        if (path.indexOf(rec.host || rec.button) !== -1 || path.indexOf(rec.button) !== -1) {
          return;
        }
      }
      close();
    });

    global.addEventListener('resize', function () {
      if (state.isOpen && state.activeAnchor) {
        positionPanelForAnchor(state.activeAnchor);
      }
    });

    if (global.matchMedia) {
      state.mediaQuery = global.matchMedia('(prefers-color-scheme: dark)');
      var onMediaChange = function () {
        if (state.config.theme === 'auto') applyTheme();
      };
      if (state.mediaQuery.addEventListener) {
        state.mediaQuery.addEventListener('change', onMediaChange);
      } else if (state.mediaQuery.addListener) {
        state.mediaQuery.addListener(onMediaChange);
      }
    }

    if (typeof MutationObserver !== 'undefined' && document.documentElement) {
      state.docObserver = new MutationObserver(function () {
        if (state.config.theme === 'auto') applyTheme();
      });
      state.docObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'class']
      });
    }
  }

  function tryAutoInlineMount() {
    if (state.config.mode !== 'inline' || !state.config.mount) return;
    if (state.autoMountedSelector === state.config.mount) return;
    var container = document.querySelector(state.config.mount);
    if (!container) return;
    state.autoMountedSelector = state.config.mount;
    mountTrigger(container, {
      compact: parseBool(state.config.compact),
      label: state.config.label
    });
  }

  function refreshView() {
    ensureMounted();
    if (!state.hostEl) return;

    if (state.panelEl) {
      state.panelEl.innerHTML = renderPanelMarkup();
      var closeBtn = state.panelEl.querySelector('.nh-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () {
          close();
        });
      }
    }
    if (state.anchorEl) {
      if (!shouldShowFloatingPill() && state.floatingBtn) {
        state.floatingBtn.remove();
        state.floatingBtn = null;
      } else if (shouldShowFloatingPill() && !state.floatingBtn) {
        var btn = createFloatingButton();
        state.anchorEl.appendChild(btn);
        state.floatingBtn = btn;
      }
      if (state.floatingBtn) {
        var isCompact = state.config.mode === 'compact' || parseBool(state.config.compact);
        state.floatingBtn.setAttribute('data-compact', isCompact ? 'true' : 'false');
      }
    }
    updateAnchorVars();
    applyTheme();
    tryAutoInlineMount();
  }

  function open(anchorEl) {
    ensureMounted();
    if (!state.panelEl) return;
    state.activeAnchor = anchorEl && typeof anchorEl.getBoundingClientRect === 'function' ? anchorEl : null;
    positionPanelForAnchor(state.activeAnchor);
    if (state.isOpen) return;
    state.lastFocused = anchorEl || document.activeElement;
    state.isOpen = true;
    state.panelEl.setAttribute('data-open', 'true');
    state.panelEl.setAttribute('aria-hidden', 'false');
    syncTriggerAria();
    var firstItem = state.panelEl.querySelector('.nh-item');
    if (firstItem) {
      try {
        firstItem.focus({ preventScroll: true });
      } catch (e) {
        firstItem.focus();
      }
    }
  }

  function close() {
    if (!state.panelEl || !state.isOpen) return;
    state.isOpen = false;
    state.panelEl.setAttribute('data-open', 'false');
    state.panelEl.setAttribute('aria-hidden', 'true');
    syncTriggerAria();
    if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
      try {
        state.lastFocused.focus({ preventScroll: true });
      } catch (e) {
        // Ignore if element detached
      }
    }
  }

  function toggle(anchorEl) {
    if (state.isOpen) {
      close();
    } else {
      open(anchorEl);
    }
  }

  function setTheme(theme) {
    if (theme === 'auto' || theme === 'light' || theme === 'dark') {
      state.config.theme = theme;
      applyTheme();
    }
  }

  function mountTrigger(target, options) {
    ensureMounted();
    var container = typeof target === 'string' ? document.querySelector(target) : target;
    if (!container) return null;

    var opts = options || {};
    var label = typeof opts.label === 'string' ? opts.label : state.config.label || DEFAULTS.label;
    var compact = opts.compact !== undefined ? parseBool(opts.compact) : parseBool(state.config.compact);
    var ariaLabel = opts.ariaLabel || '開啟 Nawa 工作室與咖啡支持選單';

    if (opts.unstyled) {
      var rawBtn = document.createElement('button');
      rawBtn.type = 'button';
      rawBtn.className = opts.className || 'nawa-hub-inline-trigger';
      rawBtn.setAttribute('aria-haspopup', 'dialog');
      rawBtn.setAttribute('aria-expanded', state.isOpen ? 'true' : 'false');
      rawBtn.setAttribute('aria-label', ariaLabel);
      rawBtn.innerHTML =
        '<span style="display:inline-flex;width:15px;height:15px;align-items:center">' + ICONS.coffee + '</span>' +
        (compact ? '' : '<span>' + escapeHtml(label) + '</span>');
      rawBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        toggle(rawBtn);
      });
      container.appendChild(rawBtn);
      state.mountedTriggers.push({ host: null, button: rawBtn });
      return rawBtn;
    }

    var triggerHost = document.createElement('nawa-hub-trigger');
    triggerHost.setAttribute('data-resolved-theme', detectTheme());
    if (opts.className) {
      triggerHost.className = opts.className;
    }
    var triggerShadow = triggerHost.attachShadow({ mode: 'open' });
    var styleEl = document.createElement('style');
    styleEl.textContent = buildInlineTriggerStyles();
    triggerShadow.appendChild(styleEl);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nt-btn';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', state.isOpen ? 'true' : 'false');
    btn.setAttribute('aria-label', ariaLabel);
    btn.setAttribute('data-compact', compact ? 'true' : 'false');
    if (opts.variant === 'ghost') {
      btn.setAttribute('data-variant', 'ghost');
    }
    btn.innerHTML =
      '<span class="nt-ico">' + ICONS.coffee + '</span>' +
      '<span class="nt-label">' + escapeHtml(label) + '</span>' +
      '<span class="nt-sep" aria-hidden="true"></span>' +
      '<span class="nt-help">' + ICONS.help + '</span>';

    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      toggle(triggerHost);
    });

    triggerShadow.appendChild(btn);
    container.appendChild(triggerHost);
    state.mountedTriggers.push({ host: triggerHost, button: btn });
    return triggerHost;
  }

  function init(overrides) {
    if (overrides && typeof overrides === 'object') {
      for (var k in overrides) {
        if (Object.prototype.hasOwnProperty.call(overrides, k) && overrides[k] !== undefined && overrides[k] !== null) {
          state.config[k] = k === 'compact' ? parseBool(overrides[k]) : overrides[k];
        }
      }
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', refreshView, { once: true });
    } else {
      refreshView();
    }
    return api;
  }

  function readScriptConfig() {
    var scriptEl = document.currentScript;
    if (!scriptEl) {
      var scripts = document.querySelectorAll('script[data-nawa-hub], script[src*="nawa-hub.js"]');
      if (scripts.length) {
        scriptEl = scripts[scripts.length - 1];
      }
    }
    if (!scriptEl) return {};
    var cfg = {};
    var attrMap = {
      'data-repo': 'repo',
      'data-app-name': 'appName',
      'data-position': 'position',
      'data-theme': 'theme',
      'data-mode': 'mode',
      'data-mount': 'mount',
      'data-compact': 'compact',
      'data-label': 'label',
      'data-offset-x': 'offsetX',
      'data-offset-y': 'offsetY',
      'data-z-index': 'zIndex',
      'data-home-url': 'homeUrl',
      'data-coffee-url': 'coffeeUrl',
      'data-discord-url': 'discordUrl',
      'data-license-url': 'licenseUrl'
    };
    for (var attr in attrMap) {
      if (Object.prototype.hasOwnProperty.call(attrMap, attr)) {
        var val = scriptEl.getAttribute(attr);
        if (val !== null) {
          if (attr === 'data-compact') {
            cfg.compact = parseBool(val);
          } else if (val !== '') {
            cfg[attrMap[attr]] = val;
          }
        }
      }
    }
    return cfg;
  }

  var api = {
    __loaded: true,
    version: '1.0.0',
    init: init,
    open: open,
    close: close,
    toggle: toggle,
    setTheme: setTheme,
    mountTrigger: mountTrigger,
    getLinks: getLinks
  };

  global.NawaHub = api;

  var scriptCfg = readScriptConfig();
  init(scriptCfg);
})(typeof window !== 'undefined' ? window : this);
