import * as THREE from 'three';
import { createRendererAndScene } from './core/scene.js';
import { createBaseGround } from './core/ground.js';
import { createLights } from './core/lights.js';
import { createPhysics } from './core/physics.js';
import { setupKeyboardControls } from './controls/keyboard.js';
import { tabs as TabsConfig } from './ui/tabs.ts';
import { setupGUI } from './ui/guiMenu.js';
import { setupScenePanel } from './ui/scenePanel.js';
import { setupTouchGizmo } from './ui/touchGizmo.js';
import { getHelpHtml, getCurrentLanguage, setLanguage, languages, getTabLabel, getUILabel, getGuiLabel, getStatsLabel, getShapeUILabel } from './ui/help.js';
import { getAboutHtml, setAboutStats } from './ui/about.js';
import { setupExportPanel, EXPORT_FORMATS } from './ui/exportMenu.js';
import { setupNavbar } from './ui/navbar.js';
import { buildShapeGeometry, isSurfaceKind, getShapeKind, SHAPE_PARAM_DEFAULTS, SHAPE_PARAM_KEYS } from './objects/shapes.js';
import { setupShapeLibrary } from './ui/shapeLibrary.js';
import { createKreaTvLayer } from './ui/kreatvScreen.js';
import { makeFloating, makeCloseButton } from './ui/floatingPanels.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { saveAs } from 'file-saver';
import { createSea as makeSea } from './grounds/sea.js';
import { createMathSurface as makeMath } from './grounds/math.js';
import { createRoom as makeRoom } from './grounds/room.js';
import { createFunnel as makeFunnel } from './grounds/funnel.js';
import { createGranite as makeGranite } from './grounds/granite.js';
import { createClearwater as makeClearwater } from './grounds/clearwater.js';
import { createSurfaceReflection } from './grounds/surfaceReflection.js';
import { getGroundStats } from './grounds/groundStats.js';
import { createMarble as makeMarble } from './grounds/marble.js';
import { createStudioEnvironment } from './core/studioEnvironment.js';
import { createCinematic } from './core/cinematic.js';
import { SURFACE_DEFAULTS, surfaceParamsFrom, loadImageTexture, mappingUniforms, updateMapping, applyMapping } from './objects/surfaceTexture.js';
import { ensureModel, getLoadedModel } from './objects/models.js';
import { injectSeoContent } from './languages-seo.js';

// Raycaster ve pointer tanımı sadece renderer'dan sonra olacak



// App container
const container = document.createElement('div');
document.body.appendChild(container);

// inject minimal global styles for consistent UI typography and colors
const style = document.createElement('style');
style.textContent = `
  :root { --tc-font: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial; }
  body { font-family: var(--tc-font); margin: 0; }
  button { font-family: var(--tc-font); }

  /* Unified typography for all pop-out panels (fixes font type/size drift) */
  .tc-panel { font-family: var(--tc-font); font-size: 13px; line-height: 1.45; }
  .tc-panel * { font-family: var(--tc-font) !important; }
  .tc-panel h1 { font-size: 17px; font-weight: 600; margin: 0 0 8px; line-height: 1.3; }
  .tc-panel h2 { font-size: 16px; font-weight: 600; margin: 0 0 8px; line-height: 1.3; }
  .tc-panel h3 { font-size: 14px; font-weight: 600; margin: 12px 0 6px; line-height: 1.3; }
  .tc-panel h4 { font-size: 13px; font-weight: 600; margin: 10px 0 4px; line-height: 1.3; }
  .tc-panel p { font-size: 13px; margin: 6px 0; line-height: 1.5; }
  .tc-panel label,
  .tc-panel select,
  .tc-panel option,
  .tc-panel input,
  .tc-panel textarea,
  .tc-panel button { font-size: 13px; line-height: 1.4; }
  .tc-panel small { font-size: 11px; }
  .tc-panel strong { font-weight: 600; }
  /* dat.GUI (Object panel controls): match the app font AND size so menu text is
     uniform across all panels. Targeted globally because dat.GUI mounts its own
     root element (there is only one in the app). */
  .dg, .dg * { font-family: var(--tc-font) !important; }
  .dg .cr,
  .dg .property-name,
  .dg .c input[type="text"],
  .dg .c select,
  .dg li:not(.folder):not(.title) { font-size: 12px !important; }
  .dg li.title { font-size: 12px !important; font-weight: 600; }
  .dg .c input[type="text"] { line-height: 1.2; }
  /* panels and nav
     ensure high-contrast text and friendlier link color in About */
  div[style] a { color: #7fbfff; text-decoration: underline; }
  #tc-modal-root div a { color: #9fc8ff; }

  /* Pop-out panels: slim scrollbar, consistent form controls, keyboard focus */
  .tc-panel { scrollbar-width: thin; scrollbar-color: rgba(120,140,170,0.5) transparent; overscroll-behavior: contain; }
  .tc-panel::-webkit-scrollbar { width: 6px; height: 6px; }
  .tc-panel::-webkit-scrollbar-thumb { background: rgba(120,140,170,0.5); border-radius: 3px; }
  .tc-panel::-webkit-scrollbar-track { background: transparent; }
  .tc-panel select { padding: 5px 8px; border-radius: 6px; background: rgba(40,40,50,0.85); color: #fff; border: 1px solid rgba(100,100,120,0.5); }
  .tc-panel button:focus-visible, .tc-panel select:focus-visible, .tc-panel input:focus-visible,
  .tc-panel summary:focus-visible, button[data-tab]:focus-visible { outline: 2px solid #4db8ff; outline-offset: 1px; }

  /* Reading pages (Help, About) */
  .tc-doc { max-width: 440px; }
  .tc-doc ul { margin: 4px 0 8px; padding-left: 18px; }
  .tc-doc li { margin: 3px 0; line-height: 1.5; }
  .tc-doc kbd { display: inline-block; min-width: 18px; padding: 1px 5px; text-align: center; font-size: 11px; font-weight: 600;
    background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.22); border-bottom-width: 2px; border-radius: 4px; }
  .tc-doc details { border-top: 1px solid rgba(255,255,255,0.08); }
  .tc-doc summary { cursor: pointer; padding: 8px 2px; font-weight: 600; color: #9fc8ff; user-select: none; border-radius: 4px; }
  .tc-doc summary:hover { color: #cfe4ff; }
  .tc-doc details[open] > summary { color: #fff; }
  .tc-doc .tc-keys { display: grid; grid-template-columns: max-content 1fr; gap: 5px 12px; margin: 4px 0 10px; align-items: center; }
  .tc-doc .tc-keys dt { white-space: nowrap; }
  .tc-doc .tc-keys dd { margin: 0; }

  /* About: highlight cards + author row */
  .tc-about-locale { text-align: right; margin-bottom: 4px; }
  .tc-about-tagline { color: #9db7d3; }
  .tc-brag { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 6px 0 12px; }
  @media (max-width: 480px) { .tc-brag { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .tc-brag-card { padding: 10px 8px; text-align: center; border-radius: 10px;
    background: linear-gradient(160deg, rgba(0,170,255,0.16), rgba(0,85,255,0.07)); border: 1px solid rgba(0,170,255,0.25); }
  .tc-brag-value { font-size: 26px; font-weight: 700; line-height: 1.1; color: #6fd0ff; font-variant-numeric: tabular-nums; }
  .tc-brag-label { margin-top: 3px; font-size: 11px; color: #c4d6ea; line-height: 1.25; }
  .tc-about-author { display: flex; align-items: center; gap: 12px; margin: 12px 0; }
  .tc-about-author img { border-radius: 50%; object-fit: cover; box-shadow: 0 0 12px rgba(0,170,255,0.35); flex: 0 0 auto; }
  .tc-about-author h3 { margin: 0 0 4px; }
  
  /* Custom scrollbar for horizontal navbar scroll */
  .tc-navbar-tabs::-webkit-scrollbar {
    height: 4px;
  }
  .tc-navbar-tabs::-webkit-scrollbar-track {
    background: transparent;
  }
  .tc-navbar-tabs::-webkit-scrollbar-thumb {
    background: rgba(100,100,120,0.5);
    border-radius: 2px;
  }
  .tc-navbar-tabs::-webkit-scrollbar-thumb:hover {
    background: rgba(120,120,140,0.7);
  }
  .tc-navbar-tabs {
    scrollbar-width: thin;
    scrollbar-color: rgba(100,100,120,0.5) transparent;
  }
  
  /* Mobile navbar optimizations */
  @media (max-width: 768px) {
    .tc-navbar-tabs {
      /* Add subtle fade effect on scroll edges */
      -webkit-mask-image: linear-gradient(to right, transparent, black 20px, black calc(100% - 20px), transparent);
      mask-image: linear-gradient(to right, transparent, black 20px, black calc(100% - 20px), transparent);
    }
    /* Keep pop-out panels within the viewport and scrollable on phones. */
    .tc-panel {
      max-width: calc(100vw - 24px) !important;
      max-height: 72vh !important;
      overflow-y: auto !important;
      -webkit-overflow-scrolling: touch;
    }
    /* dat.GUI is fixed at 320px; let it shrink to the panel width on mobile. */
    .tc-panel .dg.main, .tc-panel .dg { width: 100% !important; max-width: 100% !important; }
    .tc-panel .dg .c { width: 55% !important; }
    .tc-panel .dg .property-name { width: 45% !important; }
    /* When dat.GUI mounts at its own root (not inside a panel), still keep it in view. */
    .dg.ac { max-width: calc(100vw - 24px); }
  }
`;
document.head.appendChild(style);

// Initialize navbar module - replaces ~560 lines of inline navbar setup code
const { navBar, panels, showTab, hidePanel, activeInfo, updateLanguage, onLanguageChange } = setupNavbar();

// Environment panel will receive the toolbar
const envPanel = panels['Environment'];
const objectPanel = panels['Object'];
// Make the Object (Nesne) panel draggable via a small handle at the top.
if (objectPanel){
  const objHandle = document.createElement('div');
  objHandle.className = 'tc-obj-handle';
  const objTitle = document.createElement('span');
  objTitle.className = 'tc-obj-title';
  objTitle.textContent = '⇕ ' + getUILabel('objectDrag', getCurrentLanguage());
  const objClose = makeCloseButton(getUILabel('close', getCurrentLanguage()));
  objClose.classList.add('tc-obj-close');
  objClose.style.fontSize = '14px';
  objClose.style.padding = '5px 8px';
  objClose.addEventListener('pointerdown', (e) => e.stopPropagation()); // not a drag
  objClose.addEventListener('click', () => hidePanel('Object'));
  objHandle.append(objTitle, objClose);
  // touch-action:none lets the header be dragged on touch devices (otherwise the
  // browser treats the touch as a scroll and pointermove never fires).
  // Sticky, so the title and ✕ stay reachable while a long panel is scrolled.
  objHandle.style.cssText = 'position:sticky; top:-12px; z-index:2; display:flex; align-items:center; justify-content:space-between; cursor:move; user-select:none; touch-action:none; font-size:12px; color:rgba(255,255,255,0.85); background:#16161c; padding:8px 8px 8px 14px; margin:-12px -12px 8px; border-bottom:1px solid rgba(255,255,255,0.1);';
  objectPanel.insertBefore(objHandle, objectPanel.firstChild);
  let od=false, odx=0, ody=0;
  objHandle.addEventListener('pointerdown',(e)=>{
    const r=objectPanel.getBoundingClientRect();
    objectPanel.style.left=r.left+'px'; objectPanel.style.top=r.top+'px';
    objectPanel.style.right='auto'; objectPanel.style.bottom='auto';
    odx=e.clientX-r.left; ody=e.clientY-r.top; od=true; objectPanel.dataset.userMoved='1';
    try{objHandle.setPointerCapture(e.pointerId);}catch(_){}
    e.preventDefault();
  });
  objHandle.addEventListener('pointermove',(e)=>{
    if(!od) return;
    let nl=e.clientX-odx, nt=e.clientY-ody;
    nl=Math.max(0,Math.min(window.innerWidth-objectPanel.offsetWidth, nl));
    nt=Math.max(0,Math.min(window.innerHeight-objectPanel.offsetHeight, nt));
    objectPanel.style.left=nl+'px'; objectPanel.style.top=nt+'px';
  });
  objHandle.addEventListener('pointerup',(e)=>{ if(od){od=false; try{objHandle.releasePointerCapture(e.pointerId);}catch(_){} } });
}
// Scene panel for selecting scenes/presets
const scenePanel = panels['Scene'];
// Export panel for exporting 3D models
const exportPanel = panels['Export'];

// Setup Scene panel using external module (forward-declare rebuild, toggleReflection, grid, shadowReceiver)
let scenePanelAPI;
// We'll initialize this after rebuild, toggleReflection etc. are defined
const initScenePanel = () => {
  scenePanelAPI = setupScenePanel(
    scenePanel,
    params,
    gui,
    () => rebuild(),
    toggleReflection,
    grid,
    shadowReceiver,
    getActiveRecord,
    addObjectFromPreset,
    (v) => {
      params.reflectorOpacity = v;
      applyReflection();
      try { saveParamsToActive(); } catch(e) {}
    }
  );
};

// Setup Export panel
let exportPanelAPI;
const initExportPanel = () => {
  exportPanelAPI = setupExportPanel(
    exportPanel,
    getActiveRecord,
    getCurrentLanguage
  );
};

// Stats overlay (bottom-left): active object info + vertex & face counts + version
// Version is injected by Vite (define) from package.json and bumped on each build.
const APP_VERSION = 'v' + (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0');
const statsOverlay = document.createElement('div');
statsOverlay.style.cssText = `
  position: fixed; left: 12px; bottom: 12px; z-index: 1000;
  background: rgba(0,0,0,0.6); color: #fff; font-family: monospace; font-size: 13px;
  border-radius: 6px; min-width: 150px; max-width: 300px; overflow: hidden;
`;

// Header doubles as the drag handle and carries the close button.
const statsHeader = document.createElement('div');
statsHeader.style.cssText = `
  display:flex; align-items:center; justify-content:space-between; gap:8px;
  padding: 5px 8px; background: rgba(255,255,255,0.06);
`;
const statsTitle = document.createElement('span');
statsTitle.textContent = getUILabel('stats', getCurrentLanguage());
statsTitle.style.cssText = 'font-size:11px; letter-spacing:0.4px; opacity:0.85;';
const statsClose = makeCloseButton(getUILabel('close', getCurrentLanguage()));
statsClose.style.color = '#fff';
statsHeader.appendChild(statsTitle);
statsHeader.appendChild(statsClose);

const statsBody = document.createElement('div');
statsBody.style.cssText = 'padding: 8px 10px;';
// Active object info (comes from setupNavbar). Restyled for the panel.
activeInfo.style.cssText = `color:#3fa7ff; font-size:12px; margin-bottom:6px; min-height:14px; word-break:break-word; line-height:1.3;`;
const statsMetrics = document.createElement('div');
// FPS readout + live sparkline graph.
const fpsRow = document.createElement('div');
fpsRow.style.cssText = 'display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin-top:7px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.12);';
const fpsLabel = document.createElement('span');
fpsLabel.style.cssText = 'font-size:11px; letter-spacing:0.4px; opacity:0.8;';
const fpsValue = document.createElement('span');
fpsValue.style.cssText = 'font-size:14px; font-weight:700; color:#7fe0a0;';
fpsValue.textContent = '–';
fpsRow.appendChild(fpsLabel);
fpsRow.appendChild(fpsValue);
const fpsCanvas = document.createElement('canvas');
fpsCanvas.width = 220; fpsCanvas.height = 40;
fpsCanvas.style.cssText = 'width:100%; height:36px; margin-top:4px; display:block; border-radius:4px; background:rgba(255,255,255,0.05);';
const statsVersion = document.createElement('div');
statsVersion.style.cssText = 'margin-top:6px; font-size:11px; color:#7da6cc; opacity:0.9;';
statsBody.appendChild(activeInfo);
statsBody.appendChild(statsMetrics);
statsBody.appendChild(fpsRow);
statsBody.appendChild(fpsCanvas);
statsBody.appendChild(statsVersion);

statsOverlay.appendChild(statsHeader);
statsOverlay.appendChild(statsBody);
document.body.appendChild(statsOverlay);

// Draggable (magnetic to the screen edges and the other floating panels) and
// closable: a closed panel shrinks into a chip in the bottom dock.
const statsFloat = makeFloating(statsOverlay, {
  key: 'stats', handle: statsHeader, closeButton: statsClose,
  label: getUILabel('stats', getCurrentLanguage()),
  icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" style="flex:0 0 auto"><path d="M4 20V10M10 20V4M16 20v-6M22 20H2"/></svg>',
  legacy: () => JSON.parse(localStorage.getItem('tc_stats_ui') || 'null')
});

function updateStats(){
  const fmt = (n) => (n || 0).toLocaleString();
  const lang = getCurrentLanguage();
  // Active object counts
  let av = 0, af = 0;
  if (knotGeometry && knotGeometry.attributes && knotGeometry.attributes.position){
    av = knotGeometry.attributes.position.count;
    af = knotGeometry.index ? Math.floor(knotGeometry.index.count / 3) : Math.floor(av / 3);
  }
  // Scene totals across all objects
  let tv = 0, tf = 0, count = 0;
  try {
    (objects || []).forEach(o => {
      const g = (o.mesh && o.mesh.geometry) || o.geometry;
      if (!g || !g.attributes || !g.attributes.position) return;
      const v = g.attributes.position.count;
      tv += v;
      tf += g.index ? Math.floor(g.index.count / 3) : Math.floor(v / 3);
      count++;
    });
  } catch(e) {}
  const L = (k) => getStatsLabel(k, lang);
  // Environment: the ground currently shown (updateStats also runs before it exists)
  let env = null, envNotes = '';
  try {
    const groundMesh = { Flat: ground, Sea: seaObj?.mesh, Granite: graniteObj?.mesh, Math: mathObj?.mesh, Room: roomObj?.mesh, Funnel: funnelObj?.mesh, Mermer: marbleObj?.mesh }[currentGroundStyle];
    const water = currentGroundStyle === 'Clearwater' && clearwater ? clearwater.stats() : null;
    env = water || getGroundStats(groundMesh);
    const reflects = currentGroundStyle === 'Sea' || currentGroundStyle === 'Granite' || currentGroundStyle === 'Mermer' || !!params.showReflection;
    envNotes = `${L('reflection')}: ${reflects ? '✓' : '–'}`
      + (water ? ` · ×${CLEARWATER_SCALE} · ${water.width}×${water.height} px` : '');
  } catch(e) {}
  const th = 'text-align:right; padding:3px 6px; font-weight:600; opacity:0.75; font-size:11px;';
  const td = 'text-align:right; padding:3px 6px; font-variant-numeric:tabular-nums;';
  const rowh = 'text-align:left; padding:3px 6px; opacity:0.85;';
  statsMetrics.innerHTML =
    `<table style="width:100%; border-collapse:collapse; font-size:12px;">`
    + `<thead><tr>`
    + `<th style="${th} text-align:left;"></th>`
    + `<th style="${th}">${L('vertices')}</th>`
    + `<th style="${th}">${L('faces')}</th>`
    + `</tr></thead><tbody>`
    + `<tr><td style="${rowh} color:#9fd0ff;">${L('active')}</td><td style="${td}">${fmt(av)}</td><td style="${td}">${fmt(af)}</td></tr>`
    + `<tr style="border-top:1px solid rgba(255,255,255,0.10);"><td style="${rowh} color:#9fd0a0;">${L('scene')} <span style="opacity:0.6">(${count} ${L('objects')})</span></td><td style="${td} color:#9fd0a0;">${fmt(tv)}</td><td style="${td} color:#9fd0a0;">${fmt(tf)}</td></tr>`
    + (env
      ? `<tr style="border-top:1px solid rgba(255,255,255,0.10);"><td style="${rowh} color:#ffd39f;">${getTabLabel('Environment', lang)} <span style="opacity:0.6">(${currentGroundStyle})</span></td><td style="${td} color:#ffd39f;">${fmt(env.vertices)}</td><td style="${td} color:#ffd39f;">${fmt(env.faces)}</td></tr>`
        + `<tr><td colspan="3" style="padding:0 6px 3px; font-size:11px; color:#ffd39f; opacity:0.75;">${envNotes}</td></tr>`
      : '')
    + `</tbody></table>`;
  fpsLabel.textContent = L('fps');
  statsVersion.textContent = APP_VERSION;
}

// --- Live FPS meter + sparkline (drawn into the stats panel) ---
const _fpsHistory = [];
let _fpsFrames = 0, _fpsLast = performance.now(), _fps = 0;
function drawFpsGraph(){
  const ctx = fpsCanvas.getContext('2d');
  const w = fpsCanvas.width, h = fpsCanvas.height;
  ctx.clearRect(0, 0, w, h);
  if (_fpsHistory.length < 2) return;
  const maxFps = 60;
  const n = _fpsHistory.length;
  const step = w / Math.max(1, (n - 1));
  // filled area
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let i = 0; i < n; i++){
    const y = h - Math.min(1, _fpsHistory[i] / maxFps) * (h - 2) - 1;
    ctx.lineTo(i * step, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = 'rgba(127,224,160,0.18)';
  ctx.fill();
  // line
  ctx.beginPath();
  for (let i = 0; i < n; i++){
    const y = h - Math.min(1, _fpsHistory[i] / maxFps) * (h - 2) - 1;
    if (i === 0) ctx.moveTo(0, y); else ctx.lineTo(i * step, y);
  }
  ctx.strokeStyle = '#7fe0a0';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function updateFpsMeter(){
  _fpsFrames++;
  const now = performance.now();
  const dt = now - _fpsLast;
  if (dt >= 500){
    _fps = Math.round(_fpsFrames * 1000 / dt);
    _fpsFrames = 0; _fpsLast = now;
    _fpsHistory.push(_fps);
    if (_fpsHistory.length > 80) _fpsHistory.shift();
    fpsValue.textContent = _fps;
    if (statsOverlay.style.display !== 'none') drawFpsGraph();
  }
}

// top toolbar for ground style (moved into Environment panel)
const toolbar = document.createElement('div');
toolbar.style.display = 'flex';
toolbar.style.flexDirection = 'column';
toolbar.style.alignItems = 'stretch';
toolbar.style.gap = '8px';
envPanel.appendChild(toolbar);

function makeBtn(label, onClick){
  const b = document.createElement('button');
  b.textContent = label;
  b.style.padding = '8px 12px';
  b.style.borderRadius = '6px';
  b.style.border = 'none';
  b.style.cursor = 'pointer';
  b.style.background = '#222';
  b.style.color = '#fff';
  b.style.width = '100%';
  b.addEventListener('click', onClick);
  return b;
}

const flatBtn = makeBtn('Flat', () => setGroundStyle('Flat'));
const graniteBtn = makeBtn('Granite (reflective)', () => setGroundStyle('Granite'));
const seaBtn = makeBtn('Sea Wave', () => setGroundStyle('Sea'));
const mathBtn = makeBtn('Mathematical surface', () => setGroundStyle('Math'));
const roomBtn = makeBtn('Room', () => setGroundStyle('Room'));
const funnelBtn = makeBtn('Funnel', () => setGroundStyle('Funnel'));
const marbleBtn = makeBtn('Mermer', () => setGroundStyle('Mermer'));
const clearwaterBtn = makeBtn('Clearwater', () => setGroundStyle('Clearwater'));
toolbar.appendChild(flatBtn);
toolbar.appendChild(graniteBtn);
toolbar.appendChild(seaBtn);
toolbar.appendChild(mathBtn);
toolbar.appendChild(roomBtn);
toolbar.appendChild(funnelBtn);
toolbar.appendChild(clearwaterBtn);
toolbar.appendChild(marbleBtn);

// Look switches: usable in every environment, turned on together by Mermer.
const look = { hdr: false, fill: false, motionBlur: false };
let lookBeforeMarble = null;
const lookBox = document.createElement('div');
lookBox.style.cssText = 'display:flex; flex-direction:column; gap:8px; margin-top:12px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.12);';
const lookInputs = {};
const LOOK_LABELS = { hdr: 'HDR (Realistic)', fill: 'Fill Light', motionBlur: 'Motion Blur' };
Object.keys(LOOK_LABELS).forEach(key => {
  const row = document.createElement('label');
  row.style.cssText = 'display:flex; align-items:center; gap:8px; cursor:pointer;';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.dataset.look = key;
  const text = document.createElement('span');
  text.textContent = getGuiLabel(LOOK_LABELS[key], getCurrentLanguage());
  box.addEventListener('change', () => { look[key] = box.checked; applyLook(); });
  row.append(box, text);
  lookBox.appendChild(row);
  lookInputs[key] = { box, text };
});
envPanel.appendChild(lookBox);

const { renderer, scene, camera } = createRendererAndScene(container);
const SCENE_BG = new THREE.Color(0x0b0f14);
scene.background = SCENE_BG;
// Initial framing: camera pulled 20% further back from the scene origin.
camera.position.set(6, 3.6, 9.6);

// The 3D canvas sits above the (optional) Clearwater water background canvas.
renderer.domElement.style.position = 'fixed';
renderer.domElement.style.inset = '0';
renderer.domElement.style.zIndex = '1';

// KREATV video layer (CSS3D iframes behind the canvas, shown through the TV screen).
const kreaTv = createKreaTvLayer({ scene, camera, before: container });

// --- Clearwater: a full-screen real-time water environment rendered by its own
// WebGL2 pipeline on a background canvas, behind the transparent 3D canvas. ---
let clearwater = null;         // Clearwater instance {start,stop,resize,dispose}
let clearwaterCanvas = null;   // its dedicated background canvas
let _cwSavedMaxPolar = null;   // OrbitControls.maxPolarAngle before Clearwater
const CLEARWATER_SCALE = 3;    // world units per water metre: larger waves and stones, less detail to draw
function enterClearwater(){
  if (!clearwaterCanvas){
    clearwaterCanvas = document.createElement('canvas');
    clearwaterCanvas.id = 'clearwater-bg';
    clearwaterCanvas.setAttribute('aria-hidden', 'true');
    clearwaterCanvas.style.cssText = 'position:fixed; inset:0; width:100%; height:100%; display:block; z-index:0; pointer-events:none;';
    document.body.insertBefore(clearwaterCanvas, document.body.firstChild);
  }
  clearwaterCanvas.style.display = 'block';
  if (!clearwater){
    try {
      clearwater = makeClearwater(clearwaterCanvas);
      // Ripple the water where a physics object strikes its surface.
      physics.onGroundContact((mesh, speed, x, z) => {
        if (!clearwater || currentGroundStyle !== 'Clearwater') return;
        const strength = Math.min(0.22, 0.05 + speed * 0.03);
        const size = Math.min(0.05, 0.02 + speed * 0.004);
        clearwater.dropAt(x / CLEARWATER_SCALE, z / CLEARWATER_SCALE, size, strength);
      });
    }
    catch(e){ console.error('Clearwater init failed', e); clearwater = null; }
  }
  if (clearwater) { clearwater.start(); clearwater.setExternalDrive(true); }
  // Make the 3D canvas transparent so the water shows behind the object.
  scene.background = null;
  renderer.setClearColor(0x000000, 0);
  // Keep the camera above the water plane so it reads as the ground.
  if (controls){
    if (_cwSavedMaxPolar === null) _cwSavedMaxPolar = controls.maxPolarAngle;
    controls.maxPolarAngle = 1.50; // ~86°, just above the horizon
  }
}
function exitClearwater(){
  if (clearwater) clearwater.stop();
  if (clearwaterCanvas) clearwaterCanvas.style.display = 'none';
  scene.background = SCENE_BG;
  renderer.setClearColor(0x000000, 1);
  if (controls && _cwSavedMaxPolar !== null){
    controls.maxPolarAngle = _cwSavedMaxPolar;
    _cwSavedMaxPolar = null;
  }
}

const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();

// Lights
const { ambient, spot, fillLights } = createLights(scene);

// Studio reflections, baked on first use.
let studioMap = null;
function getStudioMap(){ return studioMap || (studioMap = createStudioEnvironment(renderer)); }

let cinematic = null; // HDR buffer + motion blur, created when first needed
function applyLook(){
  Object.keys(lookInputs).forEach(k => { lookInputs[k].box.checked = look[k]; });
  renderer.toneMapping = look.hdr ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.15;
  fillLights.forEach(l => { l.visible = look.fill; });
  const buffered = look.hdr || look.motionBlur;
  if (buffered && !cinematic) cinematic = createCinematic(renderer, scene);
  fresnelGain.value = buffered ? 0.25 : 1;
}

// Ground + shadow receiver
const { ground, shadowReceiver, shadowCatcher, groundSize } = createBaseGround(scene, renderer);

// Rigid-body physics (objects fall, rest on the ground and collide). Off by
// default; toggled from the navbar. See setPhysicsEnabled below.
const physics = createPhysics(ground.position.y);

let reflector = null;
let seaObj = null; // {mesh, setTime, resize}
let mathObj = null;
let currentGroundStyle = 'Flat';
let roomObj = null; // {mesh, dispose}
let funnelObj = null; // {mesh, dispose}
let graniteObj = null; // {mesh, dispose}
let marbleObj = null; // {mesh, background, setReflection, dispose}
// Saved states for reflection toggling
let _savedMaxDistance = null;
let _savedCameraFar = null;

// Controls and GUI state
const params = {
  a: 2.0,
  b: 1.0,
  objectType: 'Trefoil',
  p: 2,
  q: 3,
  tubeRadius: 0.25,
  uSegments: 400,
  vSegments: 32,
  magnitude: 1.0, // BaskınFoil genislik/genlik parametresi
  materialType: 'Metallic',
  metalness: 0.8,
  roughness: 0.25,
  opacity: 1.0,
  ior: 1.45,
  ...SURFACE_DEFAULTS,
  useWireframe: true,
  showReflection: false,
  reflectorOpacity: 0.6,
  fresnel: true,
  materialColor: '#9fbfff',
  wireframeColor: '#000000',
  spotIntensity: 1.5,
  spotPosition: { x: 5, y: 10, z: 5 },
  ambientIntensity: 1.0,
  autoRotate: false,
  rotationSpeed: 0.12,
  texture: 'none',
  mathWireframeColor: '#000000',
  showUCSGizmo: true,
  // shape library: joint weighting, surface quality, custom formulas
  ...SHAPE_PARAM_DEFAULTS
};

// Copies the shape-library keys from `src` (falling back to the defaults) so
// every object record carries its own joints / formulas / quality settings.
function shapeParamsFrom(src){
  const out = {};
  SHAPE_PARAM_KEYS.forEach(k => { out[k] = (src && src[k] !== undefined) ? src[k] : SHAPE_PARAM_DEFAULTS[k]; });
  return out;
}

// Presets saved before the superellipsoid had its own exponents used q / 3.
function withLegacyShapeParams({ type, params: P }){
  if (type !== 'Superellipsoid' || !P || P.superE1 !== undefined || !P.q) return P;
  const e = Math.max(0.1, P.q / 3);
  return { ...P, superE1: e, superE2: e };
}

// Multi-object: in-memory list and helpers
let objects = []; // { id, name, desc, type, params, mesh, wireframe, geometry, material }
let activeId = null;
let nextId = 1;

function updateActiveHeader(rec){
  const r = rec || objects.find(o => o.id === activeId);
  if (!r){ activeInfo.textContent = ''; return; }
  activeInfo.textContent = `${getStatsLabel('active', getCurrentLanguage())} [#${r.id}] ${r.name}${r.desc ? ' — ' + r.desc : ''}`;
}

function getActiveRecord(){ return objects.find(o => o.id === activeId) || null; }

function setActive(id){
  const rec = objects.find(o => o.id === id);
  if (!rec) return;
  activeId = id;
  // sync GUI params from record
  Object.assign(params, rec.params);
  try { if (typeof gui !== 'undefined') gui.updateDisplay(); } catch(e) {}
  try { if (typeof refreshForShape === 'function') refreshForShape(params.objectType); refreshTextureRows(!!rec.texture); } catch(e) {}
  updateActiveHeader(rec);
  // mirror globals for compatibility
  knotMesh = rec.mesh || null;
  wireframeMesh = rec.wireframe || null;
  knotGeometry = rec.geometry || null;
  knotMaterial = rec.material || null;
  updateStats();
  try { if (typeof attachGizmo === 'function') attachGizmo(); } catch(e) {}
  // ensure Controls show
  try { if (window.showControlsGUI) window.showControlsGUI(); } catch(e) {}
}

function addObjectFromPreset(preset){
  const isModel = preset.type === 'Model';
  if (isModel && !getLoadedModel(preset.params?.modelId)){
    // Read the file from the library first, then add it.
    return ensureModel(preset.params?.modelId).then(() => addObjectFromPreset(preset)).catch(e => {
      console.warn('Model could not be opened', e);
      alert(getShapeUILabel('modelGone', getCurrentLanguage()));
    });
  }
  const id = nextId++;
  // curated pleasant palette (materialColor, wireframeColor)
  const palette = [
    ['#5fb3ff', '#0a2233'], // bright cyan blue
    ['#ffa646', '#331a00'], // warm orange
    ['#9d7bff', '#1c1433'], // soft violet
    ['#6cf2b7', '#062d20'], // mint green
    ['#ff5f87', '#33000f'], // pinkish red
    ['#ffd76a', '#332600'], // golden yellow
    ['#5ee3ff', '#012b33'], // aqua
    ['#b8ff72', '#1e3300'], // lime soft
    ['#ff9de3', '#330024'], // pastel magenta
    ['#9fffcf', '#003328']  // seafoam
  ];
  const pick = palette[Math.floor(Math.random()*palette.length)];
  const matColor = pick[0];
  const wireColor = pick[1];
  const rec = {
    id,
    name: preset.name || `Object ${id}`,
    desc: preset.desc || '',
    type: preset.type || 'Trefoil',
    params: {
      objectType: preset.type || 'Trefoil',
      a: preset.params?.a ?? params.a,
      b: preset.params?.b ?? params.b,
      p: preset.params?.p ?? params.p,
      q: preset.params?.q ?? params.q,
      tubeRadius: preset.params?.tubeRadius ?? params.tubeRadius,
      uSegments: preset.params?.uSegments ?? params.uSegments,
      vSegments: preset.params?.vSegments ?? params.vSegments,
      magnitude: preset.params?.magnitude ?? params.magnitude,
      ...shapeParamsFrom(withLegacyShapeParams(preset)),
      // randomized metallic material defaults
      materialType: 'Metallic',
      metalness: 0.9,
      roughness: 0.22,
      opacity: 1.0,
      ior: params.ior,
      ...surfaceParamsFrom(preset.params),
      fresnel: params.fresnel,
      materialColor: preset.params?.materialColor ?? matColor,
      wireframeColor: preset.params?.wireframeColor ?? wireColor,
      // view (imported models start without lines and don't pass that on)
      useWireframe: isModel ? false : (getShapeKind(params.objectType) === 'model' || params.useWireframe),
      posX: preset.params?.posX ?? 0, 
      posY: preset.params?.posY ?? 0, 
      posZ: preset.params?.posZ ?? 0, 
      rotX: preset.params?.rotX ?? 0, 
      rotY: preset.params?.rotY ?? 0, 
      rotZ: preset.params?.rotZ ?? 0
    }
  };
  objects.push(rec);
  setActive(id);
  rebuild();
  refreshObjectsList();
  try { if (params.physics && typeof syncPhysicsBodies === 'function') syncPhysicsBodies(); } catch(e) {}
}

function ensureInitialObject(){
  if (objects.length === 0){
    addObjectFromPreset({ name: 'Object 1', desc: 'Initial', type: params.objectType, params: { a: params.a, b: params.b, p: params.p, q: params.q, tubeRadius: params.tubeRadius, uSegments: params.uSegments, vSegments: params.vSegments } });
  }
}

// saveParamsToActive - save current GUI params to the active object record
function saveParamsToActive(){
  const rec = getActiveRecord();
  if (!rec) return;
  rec.params = {
    objectType: params.objectType,
    a: params.a, b: params.b, p: params.p, q: params.q,
    tubeRadius: params.tubeRadius, uSegments: params.uSegments, vSegments: params.vSegments,
  magnitude: params.magnitude,
    ...shapeParamsFrom(params),
    materialType: params.materialType, metalness: params.metalness, roughness: params.roughness,
    opacity: params.opacity, ior: params.ior, ...surfaceParamsFrom(params),
    fresnel: params.fresnel, materialColor: params.materialColor, wireframeColor: params.wireframeColor,
    useWireframe: params.useWireframe,
    posX: params.posX, posY: params.posY, posZ: params.posZ,
    rotX: params.rotX, rotY: params.rotY, rotZ: params.rotZ
  };
}

// Home panel - Objects list
function buildHomeUI(){
  const home = panels['Home'];
  if (!home) return;
  home.innerHTML = `
    <div style="margin-top:4px;"><strong>Objects</strong></div>
    <div id="objectsList" style="margin-top:6px; display:flex; flex-direction:column; gap:6px;"></div>
    <div style="margin-top:10px; font-size:12px; opacity:0.85;">Presets taşındı: Scene menüsü altından erişebilirsiniz.</div>
  `;
  refreshObjectsList();
}

function refreshObjectsList(){
  const el = panels['Home']?.querySelector('#objectsList');
  if (!el) return;
  el.innerHTML = '';
  objects.forEach((o) => {
    const row = document.createElement('div');
    row.style.display = 'flex'; row.style.alignItems = 'center'; row.style.gap = '8px';
    const btn = document.createElement('button'); btn.textContent = `#${o.id} ${o.name}`; btn.style.flex = '1'; btn.style.padding = '6px 8px'; btn.style.border = 'none'; btn.style.borderRadius = '6px'; btn.style.background = (o.id===activeId?'#3a3a3f':'#2a2a2e'); btn.style.color='#fff';
    btn.onclick = () => { setActive(o.id); };
    const del = document.createElement('button'); del.textContent = '✕'; del.style.padding='6px 8px'; del.style.border='none'; del.style.borderRadius='6px'; del.style.background='#512'; del.style.color='#fff';
    del.onclick = () => {
      // remove meshes from scene
      if (o.wireframe){ try { o.wireframe.geometry.dispose(); o.wireframe.material.dispose(); } catch(e){} if (o.wireframe.parent) o.wireframe.parent.remove(o.wireframe); }
      if (o.mesh){ try { o.mesh.geometry.dispose(); disposeMaterial(o.mesh.material); } catch(e){} if (o.mesh.parent) o.mesh.parent.remove(o.mesh); }
      if (o.texture) o.texture.dispose();
      objects = objects.filter(x => x.id !== o.id);
      if (activeId === o.id){ activeId = objects[0]?.id ?? null; setActive(activeId); }
      refreshObjectsList(); updateStats();
      try { if (params.physics && typeof syncPhysicsBodies === 'function') syncPhysicsBodies(); } catch(e) {}
    };
    row.appendChild(btn); row.appendChild(del);
    el.appendChild(row);
  });
}

// 6-axis transform controls (position in world units, rotation in degrees)
params.posX = 0.0;
params.posY = 0.0;
params.posZ = 0.0;
params.rotX = 0.0;
params.rotY = 0.0;
params.rotZ = 0.0;


let knotMesh = null;
// Message from the last failed custom-formula build (shown in the Shapes panel).
let lastShapeError = null;
// One-time initial-framing lift: raise the first-loaded object ~15% of its own
// height so it sits a bit higher on the opening screen. Applied once and only
// when the object has no saved (non-zero) vertical offset.
let initialLiftApplied = false;
let wireframeMesh = null;
let knotGeometry = null;
let knotMaterial = null;

// UCS Gizmo (corner axes) overlay
let ucsScene = null;
let ucsCamera = null;
let ucsAxes = null;
let ucsGroup = null;
let ucsPickables = [];
let ucsHover = null;
let ucsRaycaster = null;
let ucsTween = null; // {start,duration,fromPos,fromQuat,toPos,toQuat}
const UCS_SIZE = 96; // pixels
const UCS_RECT = { x: 10, y: 10, size: UCS_SIZE }; // from the bottom-left of the canvas
const ucsMarks = []; // disc, ring and letter of each axis

// Top right corner, or right below the menu bar when that reaches into it.
function placeUCS(){
  const gap = 12, left = window.innerWidth - UCS_SIZE - gap;
  const bar = navBar.getBoundingClientRect();
  const blocked = bar.width > 0 && bar.right > left - 8 && bar.left < left + UCS_SIZE && bar.top < gap + UCS_SIZE && bar.bottom > gap;
  UCS_RECT.x = left;
  UCS_RECT.y = window.innerHeight - (blocked ? bar.bottom + 8 : gap) - UCS_SIZE;

  // See the axes as the camera does, with the labels facing the viewer and the
  // nearest one on top.
  ucsCamera.quaternion.copy(camera.quaternion);
  ucsCamera.position.set(0, 0, 4).applyQuaternion(camera.quaternion);
  ucsCamera.updateMatrixWorld();
  ucsMarks.sort((a, b) => a.pos.dot(ucsCamera.position) - b.pos.dot(ucsCamera.position))
    .forEach(({ parts }, i) => parts.forEach((o, k) => { o.renderOrder = 1000 + i * 3 + k; if (!o.isSprite) o.quaternion.copy(camera.quaternion); }));
}

function initUCS(){
  if (ucsScene) return;
  ucsScene = new THREE.Scene();
  ucsCamera = new THREE.OrthographicCamera(-1.55, 1.55, 1.55, -1.55, 0.1, 10);
  ucsRaycaster = new THREE.Raycaster();

  // Root group that holds axes lines and click discs
  ucsGroup = new THREE.Group();
  ucsScene.add(ucsGroup);

  // Axes lines (helper)
  ucsAxes = new THREE.AxesHelper(1.2);
  const axesMat = ucsAxes.material; // LineBasicMaterial
  axesMat.depthTest = false;
  ucsAxes.renderOrder = 999;
  ucsGroup.add(ucsAxes);

  // Utility to create a text sprite (letter)
  function makeLetterSprite(letter, color){
    const size = 64;
    const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0,0,size,size);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = color; ctx.shadowBlur = 8;
    ctx.fillText(letter, size/2, size/2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.45, 0.45, 1);
    sp.renderOrder = 1000;
    return sp;
  }

  // Create clickable discs at axis ends
  function addAxisDisc(axis, color, pos){
    const discG = new THREE.CircleGeometry(0.22, 40);
    const discM = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    const disc = new THREE.Mesh(discG, discM);
    disc.position.copy(pos);
    disc.renderOrder = 1000;
    disc.userData.axis = axis;
    // subtle outline ring
    const ringG = new THREE.RingGeometry(0.24, 0.26, 40);
    const ringM = new THREE.MeshBasicMaterial({ color: 0x111111, depthTest: false, transparent: true });
    const ring = new THREE.Mesh(ringG, ringM);
    ring.position.copy(pos);
    ring.renderOrder = 999;
    // label sprite
    const letter = axis;
    const letterSprite = makeLetterSprite(letter, color);
    letterSprite.position.copy(pos);
    ucsMarks.push({ pos, parts: [ring, disc, letterSprite] });
    ucsGroup.add(ring);
    ucsGroup.add(disc);
    ucsGroup.add(letterSprite);
    ucsPickables.push(disc);
    return disc;
  }

  addAxisDisc('X', 0xff4444, new THREE.Vector3(1.2, 0, 0));
  addAxisDisc('Y', 0x66cc44, new THREE.Vector3(0, 1.2, 0));
  addAxisDisc('Z', 0x2a7fff, new THREE.Vector3(0, 0, 1.2));
}

function toggleUCSGizmo(v){
  params.showUCSGizmo = v;
  if (v && !ucsScene) initUCS();
}

// Snap camera to axis (Blender-like); hold Shift for negative direction
function snapViewToAxis(axis, negative){
  const dir = new THREE.Vector3(
    axis === 'X' ? 1 : 0,
    axis === 'Y' ? 1 : 0,
    axis === 'Z' ? 1 : 0
  );
  if (negative) dir.multiplyScalar(-1);
  const target = controls ? controls.target.clone() : new THREE.Vector3(0,0,0);
  const dist = camera.position.distanceTo(target) || 5;
  const toPos = target.clone().add(dir.multiplyScalar(dist));
  // choose up vector: prefer Z-up except when looking along Z
  const up = (axis === 'Z') ? new THREE.Vector3(0,1,0) : new THREE.Vector3(0,0,1);

  // compute target quaternion from lookAt
  const m = new THREE.Matrix4();
  m.lookAt(toPos, target, up);
  const toQuat = new THREE.Quaternion().setFromRotationMatrix(m).invert();

  // tween setup
  ucsTween = {
    start: performance.now(),
    duration: 350,
    fromPos: camera.position.clone(),
    fromQuat: camera.quaternion.clone(),
    toPos,
    toQuat
  };
}

// Pointer helpers for UCS area
function getPointerInUCS(event){
  const rect = renderer.domElement.getBoundingClientRect();
  const px = event.clientX - rect.left;
  const pyFromBottom = rect.bottom - event.clientY; // bottom-origin
  const { x, y, size } = UCS_RECT;
  const inside = (px >= x && px <= x + size && pyFromBottom >= y && pyFromBottom <= y + size);
  if (!inside) return null;
  const nx = ((px - x) / size) * 2 - 1;
  const ny = ((pyFromBottom - y) / size) * 2 - 1;
  return { ndc: new THREE.Vector2(nx, ny) };
}

function handleUCSPointerMove(event){
  if (!params.showUCSGizmo || !ucsScene) return;
  const hit = getPointerInUCS(event);
  if (!hit){
    if (ucsHover){ ucsHover.scale.set(1,1,1); ucsHover = null; renderer.domElement.style.cursor = 'default'; }
    return;
  }
  ucsRaycaster.setFromCamera(hit.ndc, ucsCamera);
  const isects = ucsRaycaster.intersectObjects(ucsPickables, false);
  if (isects.length){
    const obj = isects[0].object;
    if (ucsHover && ucsHover !== obj) ucsHover.scale.set(1,1,1);
    ucsHover = obj;
    ucsHover.scale.set(1.2,1.2,1.2);
    renderer.domElement.style.cursor = 'pointer';
  } else {
    if (ucsHover){ ucsHover.scale.set(1,1,1); ucsHover = null; }
    renderer.domElement.style.cursor = 'default';
  }
}

function handleUCSPointerDown(event){
  if (!params.showUCSGizmo || !ucsScene) return;
  const hit = getPointerInUCS(event);
  if (!hit) return;
  ucsRaycaster.setFromCamera(hit.ndc, ucsCamera);
  const isects = ucsRaycaster.intersectObjects(ucsPickables, false);
  if (isects.length){
    event.preventDefault();
    const axis = isects[0].object.userData.axis;
    const negative = !!event.shiftKey;
    snapViewToAxis(axis, negative);
  }
}

renderer.domElement.addEventListener('pointermove', handleUCSPointerMove);
renderer.domElement.addEventListener('pointerdown', handleUCSPointerDown);

// Setup GUI menu (objectType at the top)
const { gui, viewFolder, sixFolder, refreshForShape, setMathFolderVisible, refreshTextureRows } = setupGUI(
  params,
  rebuild,
  updateMaterial,
  toggleReflection,
  toggleWireframe,
  applyTransform,
  knotMaterial,
  wireframeMesh,
  spot,
  ambient,
  reflector,
  saveParamsToActive,
  toggleUCSGizmo,
  {
    pick: () => imageInput.click(),
    remove: () => { const rec = getActiveRecord(); if (rec) setObjectTexture(rec, null); },
    onMapping: () => updateTextureMapping()
  }
);

// Do not show GUI on first launch; persist user's last choice
let guiVisible = true;
const guiPref = localStorage.getItem('tc_gui_open');
if (guiPref === null || guiPref === '0') {
  gui.domElement.style.display = 'none';
  guiVisible = false;
}
function setGUIVisible(v){
  guiVisible = !!v;
  gui.domElement.style.display = guiVisible ? '' : 'none';
  localStorage.setItem('tc_gui_open', guiVisible ? '1' : '0');
}

// Environment panel: add a simple toggle to open/close Advanced Controls (GUI)
if (envPanel) {
  const row = document.createElement('div');
  row.style.display = 'flex';
  row.style.alignItems = 'center';
  row.style.gap = '8px';
  row.style.marginBottom = '8px';
  const label = document.createElement('label');
  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.checked = guiVisible;
  chk.addEventListener('change', () => setGUIVisible(chk.checked));
  label.appendChild(chk);
  label.append(' Advanced Controls (GUI)');
  row.appendChild(label);
  // insert at top of the Environment panel
  envPanel.insertBefore(row, envPanel.firstChild);
}

// Initialize keyboard controls after GUI and helpers are available
const disposeKeyboard = setupKeyboardControls({ params, getActiveRecord, applyTransform, rebuild, saveParamsToActive, gui });

// Orbit controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = true;
controls.enableZoom = true;
controls.autoRotate = params.autoRotate;
controls.autoRotateSpeed = params.rotationSpeed * 10;

// bind GUI auto-rotate and rotation speed
viewFolder.__controllers.forEach(c => { /* keep existing references */ });
viewFolder.__controllers = viewFolder.__controllers || [];
viewFolder.add(params, 'autoRotate').onChange((v) => { controls.autoRotate = v; saveParamsToActive(); });
viewFolder.add(params, 'rotationSpeed', 0, 2, 0.01).onChange((v) => { controls.autoRotateSpeed = v * 10; saveParamsToActive(); });

// --- Transform gizmo: translate / rotate the selected object directly ---
if (params.showGizmo === undefined) params.showGizmo = true;
if (!params.gizmoMode) params.gizmoMode = 'translate';
const transformControls = new TransformControls(camera, renderer.domElement);
transformControls.setSize(0.85);
transformControls.setMode(params.gizmoMode);
// While physics runs and the user grabs the gizmo, the held mesh's body is
// pinned to the gizmo so it can be moved/rotated (see physics.step).
let physicsHeldMesh = null;
// Don't orbit the camera while dragging a gizmo handle.
transformControls.addEventListener('dragging-changed', (e) => {
  controls.enabled = !e.value;
  physicsHeldMesh = (e.value && params.physics) ? knotMesh : null;
});
// Mirror gizmo edits back into params (world units / degrees) so the GUI,
// the object record and later rebuilds stay in sync. The wireframe is a child
// of the mesh, so it follows automatically.
transformControls.addEventListener('objectChange', () => {
  if (!knotMesh) return;
  params.posX = +knotMesh.position.x.toFixed(3);
  params.posY = +knotMesh.position.y.toFixed(3);
  params.posZ = +knotMesh.position.z.toFixed(3);
  params.rotX = +THREE.MathUtils.radToDeg(knotMesh.rotation.x).toFixed(2);
  params.rotY = +THREE.MathUtils.radToDeg(knotMesh.rotation.y).toFixed(2);
  params.rotZ = +THREE.MathUtils.radToDeg(knotMesh.rotation.z).toFixed(2);
  try { gui.updateDisplay(); } catch(e) {}
  saveParamsToActive();
});
scene.add(transformControls);

function attachGizmo(){
  if (!transformControls) return;
  if (params.showGizmo && knotMesh){
    transformControls.attach(knotMesh);
    transformControls.visible = true;
    transformControls.enabled = true;
  } else {
    transformControls.detach();
    transformControls.visible = false;
    transformControls.enabled = false;
  }
}
function setGizmoMode(mode){
  params.gizmoMode = mode;
  transformControls.setMode(mode);
  saveParamsToActive();
}

// Keyboard: G = move (translate), R = rotate (free keys, no conflict)
window.addEventListener('keydown', (e) => {
  const tag = ((e.target && e.target.tagName) || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  const k = e.key.toLowerCase();
  if (k === 'g') setGizmoMode('translate');
  else if (k === 'r') setGizmoMode('rotate');
});

// GUI toggles for the gizmo (in the 6-axis folder)
try {
  sixFolder.add(params, 'showGizmo').name('Transform Gizmo').onChange(() => { attachGizmo(); refreshGizmoNav(); saveParamsToActive(); });
  sixFolder.add(params, 'gizmoMode', ['translate', 'rotate']).name('Gizmo Mode').onChange((v) => { setGizmoMode(v); refreshGizmoNav(); });
} catch(e) {}

// --- Gizmo control in the navbar (mode + on/off) ---
const GZ_ICON = {
  move: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M2 12h20M12 2 9 5M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3"/></svg>',
  rotate: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v4h-4"/></svg>',
  toggle: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="2.5"/></svg>'
};
// Gizmo controls live in the Object (Nesne) panel, next to the object's
// transform controls, rather than on the navbar.
const gizmoNav = document.createElement('div');
gizmoNav.style.cssText = 'display:flex; flex-direction:column; gap:6px; margin-bottom:10px;';
const gizmoLabel = document.createElement('div');
gizmoLabel.textContent = getUILabel('gizmo', getCurrentLanguage());
gizmoLabel.style.cssText = 'font-size:11px; text-transform:uppercase; letter-spacing:0.5px; opacity:0.7;';
const gizmoRow = document.createElement('div');
gizmoRow.style.cssText = 'display:flex; gap:6px; flex-wrap:wrap;';
function gzBtn(icon, label, title){
  const b = document.createElement('button');
  b.innerHTML = `${icon}<span>${label}</span>`;
  b.title = title;
  b.style.cssText = 'flex:1 1 auto; display:inline-flex; align-items:center; justify-content:center; gap:5px; padding:6px 10px; border:none; border-radius:6px; background:rgba(60,60,70,0.9); color:#fff; font:600 11px var(--tc-font, system-ui); cursor:pointer;';
  return b;
}
const _lang0 = getCurrentLanguage();
const gzToggle = gzBtn(GZ_ICON.toggle, getUILabel('gizmo', _lang0), 'Gizmo aç/kapa');
const gzMove = gzBtn(GZ_ICON.move, getUILabel('move', _lang0), 'Öteleme modu (G)');
const gzRot  = gzBtn(GZ_ICON.rotate, getUILabel('rotate', _lang0), 'Rotasyon modu (R)');
function refreshGizmoNav(){
  const on = !!params.showGizmo;
  gzToggle.style.background = on ? 'rgba(35,120,200,0.9)' : 'rgba(60,60,70,0.9)';
  gzMove.style.background = (on && params.gizmoMode === 'translate') ? 'rgba(35,120,200,0.9)' : 'rgba(60,60,70,0.9)';
  gzRot.style.background  = (on && params.gizmoMode === 'rotate') ? 'rgba(35,120,200,0.9)' : 'rgba(60,60,70,0.9)';
  gzMove.style.opacity = on ? '1' : '0.5';
  gzRot.style.opacity  = on ? '1' : '0.5';
}
gzToggle.onclick = () => { params.showGizmo = !params.showGizmo; attachGizmo(); refreshGizmoNav(); saveParamsToActive(); };
gzMove.onclick = () => { params.showGizmo = true; setGizmoMode('translate'); attachGizmo(); refreshGizmoNav(); };
gzRot.onclick  = () => { params.showGizmo = true; setGizmoMode('rotate'); attachGizmo(); refreshGizmoNav(); };
gizmoRow.appendChild(gzToggle);
gizmoRow.appendChild(gzMove);
gizmoRow.appendChild(gzRot);
gizmoNav.appendChild(gizmoLabel);
gizmoNav.appendChild(gizmoRow);
// gizmoNav is embedded into the on-screen touch-gizmo panel (see setupTouchGizmo).
refreshGizmoNav();

// --- Physics: rigid bodies fall, rest on the ground and collide ---
params.physics = false;

// Build a compound collider that hugs the tube: average each cross-section
// ring of the (centered) geometry to get the centerline, then place a small
// sphere (tube radius) at each. Objects then collide tube-to-tube instead of
// via one big enclosing sphere, so parts actually touch with no gap.
function colliderSpecFor(o){
  const geo = (o.mesh && o.mesh.geometry) || o.geometry;
  const fallback = { radius: (geo && geo.boundingSphere && geo.boundingSphere.radius) || 1 };
  if (!geo || !geo.attributes || !geo.attributes.position) return fallback;
  // Models (KREATV) carry their own box + sphere compound collider.
  if (geo.userData && geo.userData.collider) return geo.userData.collider;
  const pos = geo.attributes.position;
  const kind = getShapeKind(o.params && o.params.objectType);
  if (isSurfaceKind(kind)){
    // Surfaces have no tube rings: cover the mesh with ~64 spheres sampled
    // evenly from its vertices so it rests and collides on its actual shape.
    const R = (geo.boundingSphere && geo.boundingSphere.radius) || 1;
    const sr = Math.max(0.15, R * 0.11);
    const stride = Math.max(1, Math.floor(pos.count / 64));
    const spheres = [];
    for (let i = 0; i < pos.count; i += stride){
      spheres.push({ x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i), r: sr });
    }
    return spheres.length ? { spheres } : fallback;
  }
  const isFoil = o.params && o.params.objectType === 'BaskınFoil';
  const ringSize = isFoil ? 2 : (((o.params && o.params.vSegments) || 32) + 1);
  const rings = Math.floor(pos.count / ringSize);
  if (rings < 3) return fallback;
  const r = Math.max(0.12, (o.params && o.params.tubeRadius) || 0.2);
  const maxRings = 48;
  const step = Math.max(1, Math.floor(rings / maxRings));
  const spheres = [];
  for (let ri = 0; ri < rings; ri += step){
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < ringSize; j++){
      const idx = ri * ringSize + j;
      cx += pos.getX(idx); cy += pos.getY(idx); cz += pos.getZ(idx);
    }
    cx /= ringSize; cy /= ringSize; cz /= ringSize;
    // joint-weighted or stretched tubes vary in thickness: use this ring's measured radius
    let rr = r;
    if (!isFoil && o.params && (o.params.jointWeight || [o.params.scaleX, o.params.scaleY, o.params.scaleZ].some(k => k !== 1))){
      const i0 = ri * ringSize;
      rr = Math.max(0.12, Math.hypot(pos.getX(i0) - cx, pos.getY(i0) - cy, pos.getZ(i0) - cz));
    }
    spheres.push({ x: cx, y: cy, z: cz, r: rr });
  }
  return spheres.length ? { spheres } : fallback;
}

function syncPhysicsBodies(){
  physics.clear();
  objects.forEach(o => {
    if (!o.mesh) return;
    physics.addBody(o.mesh, colliderSpecFor(o));
  });
}

// When physics is on and a non-flat surface with a collider is active (the
// mathematical surface or the funnel), install its triangle-mesh terrain so
// objects fall onto and rest on the real surface. Otherwise use the flat plane.
function updateTerrainCollider(){
  if (!physics.setTerrain) return;
  const surf = currentGroundStyle === 'Math' ? mathObj : currentGroundStyle === 'Funnel' ? funnelObj : null;
  if (params.physics && surf && surf.collider){
    physics.setTerrain(surf.collider.vertices, surf.collider.indices);
  } else {
    physics.clearTerrain();
  }
}

// Clearwater has a shallow water column: objects sink through the surface a
// little and collide with the seabed a few units below, so they enter the water
// without dropping out of view.
const CLEARWATER_DEPTH = 6;
function updatePhysicsGroundY(){
  const surfaceY = ground.position.y;
  const floorY = (currentGroundStyle === 'Clearwater') ? surfaceY - CLEARWATER_DEPTH : surfaceY;
  physics.setGroundY(floorY);
  physics.setWater(currentGroundStyle === 'Clearwater' ? surfaceY : null);
}

function setPhysicsEnabled(on){
  params.physics = !!on;
  if (params.physics){
    updatePhysicsGroundY();
    syncPhysicsBodies();
    updateTerrainCollider();
    // A gentle nudge so bodies clearly come alive and interact.
    physics.links.forEach(l => {
      l.body.velocity.set((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6);
      l.body.wakeUp();
    });
    // Keep the gizmo available so the selected object can be grabbed and
    // moved/rotated while physics is running (its body is pinned during drag).
    try { attachGizmo(); } catch(e) {}
  } else {
    physicsHeldMesh = null;
    physics.clear();
    physics.clearTerrain();
    // Write where things landed back into the object records / params.
    objects.forEach(o => {
      const m = o.mesh; if (!m) return;
      o.params = o.params || {};
      o.params.posX = +m.position.x.toFixed(3);
      o.params.posY = +m.position.y.toFixed(3);
      o.params.posZ = +m.position.z.toFixed(3);
      o.params.rotX = +THREE.MathUtils.radToDeg(m.rotation.x).toFixed(2);
      o.params.rotY = +THREE.MathUtils.radToDeg(m.rotation.y).toFixed(2);
      o.params.rotZ = +THREE.MathUtils.radToDeg(m.rotation.z).toFixed(2);
    });
    const rec = getActiveRecord && getActiveRecord();
    if (rec && rec.params){
      params.posX = rec.params.posX; params.posY = rec.params.posY; params.posZ = rec.params.posZ;
      params.rotX = rec.params.rotX; params.rotY = rec.params.rotY; params.rotZ = rec.params.rotZ;
      try { gui.updateDisplay(); } catch(e) {}
    }
    if (params.showGizmo) { try { attachGizmo(); } catch(e) {} }
  }
  refreshPhysicsNav();
}

// Navbar "Fizik" toggle
const PHYS_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="10" ry="4.5"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(120 12 12)"/></svg>';
const physNav = document.createElement('div');
physNav.style.cssText = 'display:flex; align-items:center; gap:3px; margin-left:6px; flex-shrink:0;';
const physBtn = document.createElement('button');
physBtn.innerHTML = `${PHYS_ICON}<span>${getUILabel('physics', getCurrentLanguage())}</span>`;
physBtn.title = 'Fizik motoru: nesneler düşer ve çarpışır (aç/kapa)';
physBtn.style.cssText = 'display:inline-flex; align-items:center; gap:5px; padding:5px 9px; border:none; border-radius:6px; background:rgba(60,60,70,0.9); color:#fff; font:600 11px var(--tc-font, system-ui); cursor:pointer;';
function refreshPhysicsNav(){
  physBtn.style.background = params.physics ? 'rgba(35,120,200,0.9)' : 'rgba(60,60,70,0.9)';
}
physBtn.onclick = () => setPhysicsEnabled(!params.physics);
physNav.appendChild(physBtn);
navBar.appendChild(physNav);
refreshPhysicsNav();

// Re-label every mainapp-owned button/label when the UI language changes, so
// all on-screen controls follow the selected language (not just the navbar tabs).
function relabelUI(lang){
  const setSpan = (btn, txt) => { if (!btn) return; const s = btn.querySelector('span'); if (s) s.textContent = txt; else btn.textContent = txt; };
  setSpan(gzToggle, getUILabel('gizmo', lang));
  setSpan(gzMove, getUILabel('move', lang));
  setSpan(gzRot, getUILabel('rotate', lang));
  setSpan(physBtn, getUILabel('physics', lang));
  if (gizmoLabel) gizmoLabel.textContent = getUILabel('gizmo', lang);
  if (statsTitle) statsTitle.textContent = getUILabel('stats', lang);
  // Refresh the stats panel (table headers, active line, restore chip) for the language.
  try {
    updateStats();
    const rec = getActiveRecord && getActiveRecord();
    if (rec) updateActiveHeader(rec);
    statsFloat.setLabel(getUILabel('stats', lang));
    statsClose.title = getUILabel('close', lang);
    touchGizmoAPI.relabel(lang);
  } catch(e) {}
  const objTitleEl = document.querySelector('.tc-obj-title');
  if (objTitleEl) objTitleEl.textContent = '⇕ ' + getUILabel('objectDrag', lang);
  const objCloseEl = document.querySelector('.tc-obj-close');
  if (objCloseEl) objCloseEl.title = getUILabel('close', lang);
  Object.keys(lookInputs).forEach(k => { lookInputs[k].text.textContent = getGuiLabel(LOOK_LABELS[k], lang); });
  translateGuiRows(lang);
}
// Translate the Object panel's dat.GUI folder titles and descriptive controller
// labels. The original English text is cached on the element so re-translation
// from any language stays correct.
function translateGuiRows(lang){
  try {
    const root = gui && gui.domElement;
    if (!root) return;
    root.querySelectorAll('li.title').forEach(el => {
      if (el.dataset.enLabel === undefined) el.dataset.enLabel = el.textContent.trim();
      el.textContent = getGuiLabel(el.dataset.enLabel, lang);
    });
    root.querySelectorAll('.property-name').forEach(el => {
      if (el.dataset.enLabel === undefined) el.dataset.enLabel = el.textContent.trim();
      el.textContent = getGuiLabel(el.dataset.enLabel, lang) + (el.dataset.suffix || '');
    });
  } catch(e) {}
}
if (onLanguageChange) onLanguageChange(relabelUI);

// The fresnel edge is added to the encoded colour on screen but to linear light
// in the HDR buffer, where the same amount would glow far too much.
const fresnelGain = { value: 1 };

// Imported models can have one material per part.
function disposeMaterial(m){ [].concat(m).forEach(x => x.dispose()); }

function createMaterial(){
  const rec = getActiveRecord();
  const model = params.objectType === 'Model' && params.originalMaterial ? getLoadedModel(params.modelId) : null;
  if (model && model.original) return model.materials.map(m => {
    const own = m.clone();
    if (own.isMeshStandardMaterial) own.envMap = getStudioMap();
    return own;
  });
  const map = rec?.texture || null;
  const glass = params.transmission || 0;
  const mat = new THREE.MeshPhysicalMaterial({
    // An image shows its own colours unless tinting is asked for.
    color: new THREE.Color(map && !params.mapTint ? '#ffffff' : params.materialColor),
    map,
    metalness: params.metalness * (1 - glass), // metal doesn't let light through
    roughness: params.roughness,
    opacity: params.opacity,
    transparent: params.materialType === 'Transparent' || params.opacity < 1.0,
    envMapIntensity: params.reflection,
    ior: params.ior,
    transmission: glass,
    thickness: params.thickness,
    side: THREE.DoubleSide
  });
  mat.envMap = getStudioMap();

  if (map){
    if (!rec.mapping) rec.mapping = mappingUniforms();
    updateMapping(rec.mapping, params, knotGeometry);
  }
  const fresnel = !!params.fresnel;
  mat.onBeforeCompile = (shader) => {
    if (map) applyMapping(shader, rec.mapping);
    if (fresnel){
      shader.uniforms.fresnelGain = fresnelGain;
      shader.fragmentShader = 'uniform float fresnelGain;\n' + shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\n\n// Fresnel edge highlight\nfloat fresnel = pow(1.0 - max(dot(normalize(vViewPosition), normalize(vNormal)), 0.0), 2.5);\ngl_FragColor.rgb += vec3(0.2, 0.35, 0.6) * fresnel * 0.6 * fresnelGain;'
      );
    }
  };
  mat.customProgramCacheKey = () => `object-${fresnel}-${!!map}`;
  return mat;
}

// Object textures: a local JPG/PNG, kept on the object's record.
const imageInput = document.createElement('input');
imageInput.type = 'file';
imageInput.accept = 'image/jpeg,image/png';
imageInput.id = 'tc-image-input';
imageInput.style.display = 'none';
document.body.appendChild(imageInput);
imageInput.addEventListener('change', async () => {
  const file = imageInput.files[0], rec = getActiveRecord();
  imageInput.value = ''; // the same file can be chosen again
  if (!file || !rec) return;
  try {
    const tex = await loadImageTexture(file, renderer.capabilities.getMaxAnisotropy());
    if (!objects.includes(rec)){ tex.dispose(); return; }
    setObjectTexture(rec, tex);
  } catch(e){
    console.warn('Image could not be loaded', e);
    alert(getUILabel('imageError', getCurrentLanguage()));
  }
});
function setObjectTexture(rec, tex){
  if (rec.texture) rec.texture.dispose();
  rec.texture = tex;
  if (tex && params.objectType === 'Model'){ params.originalMaterial = false; refreshForShape(); }
  if (rec.id !== activeId) setActive(rec.id);
  if (tex){ params.useWireframe = false; toggleWireframe(false); } // the lines would cover the image
  saveParamsToActive();
  updateMaterial();
  refreshTextureRows(!!tex);
  try { gui.updateDisplay(); } catch(e) {}
}
function updateTextureMapping(){
  const rec = getActiveRecord();
  if (rec?.texture && rec.mapping) updateMapping(rec.mapping, params, knotGeometry);
}

function rebuild(){
  // Sadece aktif objenin mesh/wireframe'ini güncelle
  // LOD: reduce uSegments on small screens
  const isMobile = window.innerWidth < 800 || window.devicePixelRatio > 2.5;
  const uSeg = isMobile ? Math.max(64, Math.round(params.uSegments * 0.25)) : params.uSegments;

  if (knotMesh){
    // dispose previous mesh geometry/material safely
    try { if (knotMesh.geometry) knotMesh.geometry.dispose(); } catch(e) {}
    try { if (knotMesh.material) disposeMaterial(knotMesh.material); } catch(e) {}
    // removing knotMesh also removes child wireframeMesh if attached
    if (knotMesh.parent) knotMesh.parent.remove(knotMesh);
    else scene.remove(knotMesh);
    knotMesh = null;
  }
  if (wireframeMesh){
    try { if (wireframeMesh.geometry) wireframeMesh.geometry.dispose(); } catch(e) {}
    try { if (wireframeMesh.material) wireframeMesh.material.dispose(); } catch(e) {}
    if (wireframeMesh.parent) wireframeMesh.parent.remove(wireframeMesh);
    else scene.remove(wireframeMesh);
    wireframeMesh = null;
  }

  // choose geometry implementation based on user selection
  // Knots/curves (tube with optional joint weighting), the ribbon and all surfaces
  // (parametric / explicit / implicit / custom formulas) come from the shape
  // library. Lower quality on mobile, like the tube LOD above.
  const built = buildShapeGeometry(params, {
    uSegments: uSeg,
    surfSegments: isMobile ? Math.min(params.surfSegments, 64) : params.surfSegments,
    resolution: isMobile ? Math.min(params.resolution, 40) : params.resolution
  });
  knotGeometry = built.geometry;
  const shapeKind = built.kind;
  lastShapeError = built.error || null;
  if (lastShapeError) console.warn('[shape]', lastShapeError);
  try { window.dispatchEvent(new CustomEvent('tc-shape-built', { detail: { type: params.objectType, error: lastShapeError } })); } catch(e) {}
  // center geometry so the object is centered at origin
  if (knotGeometry && shapeKind !== 'model'){ // models are centred on import
    knotGeometry.center();
    knotGeometry.computeBoundingSphere();
  }
  knotMaterial = createMaterial();

  knotMesh = new THREE.Mesh(knotGeometry, knotMaterial);
  knotMesh.castShadow = true;
  knotMesh.receiveShadow = true;

  // --- Apply 6-axis transform from active object's params (not just zero) ---
  // If available, use the active object's params for transform
  let rec = getActiveRecord && getActiveRecord();
  let px = params.posX, py = params.posY, pz = params.posZ, rx = params.rotX, ry = params.rotY, rz = params.rotZ;
  if (rec && rec.params) {
    px = rec.params.posX ?? px;
    py = rec.params.posY ?? py;
    pz = rec.params.posZ ?? pz;
    rx = rec.params.rotX ?? rx;
    ry = rec.params.rotY ?? ry;
    rz = rec.params.rotZ ?? rz;
  }
  knotMesh.position.set(px, py, pz);
  knotMesh.rotation.set(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), THREE.MathUtils.degToRad(rz));

  scene.add(knotMesh);

  // Keep camera fixed across rebuilds; just aim light
  if (knotGeometry && knotGeometry.boundingSphere){
    const radius = knotGeometry.boundingSphere.radius;
    // On first load, lift the object 15% of its own height so it sits a little
    // higher in frame. One-time only, and skipped if the object already carries
    // a saved vertical offset (respects the user's own transform).
    const savedPosY = rec && rec.params ? rec.params.posY : undefined;
    if (!initialLiftApplied && (savedPosY === undefined || savedPosY === 0)){
      const lift = radius * 2.0 * 0.15;
      knotMesh.position.y += lift;
      params.posY = +knotMesh.position.y.toFixed(3);
      if (rec && rec.params) rec.params.posY = params.posY;
      initialLiftApplied = true;
    }
    spot.target.position.copy(knotMesh.position);
  }

  // wireframe overlay as child of knotMesh so centers/d transforms match exactly
  if (shapeKind !== 'model') createWireframe();
  toggleWireframe(params.useWireframe);
  // Object panel shows only the rows this shape uses.
  try { refreshForShape(params.objectType); } catch(e) {}
  // KREATV: add the video screen + logo to the cabinet.
  if (shapeKind === 'tv') kreaTv.attach(knotMesh, knotGeometry.userData.kreatv);
  // update vertex/face stats
  updateStats();

  // Aktif objenin kaydına mesh, geometry, material referanslarını güncelle
  const rec2 = getActiveRecord && getActiveRecord();
  if (rec2) {
    rec2.mesh = knotMesh;
    rec2.geometry = knotGeometry;
    rec2.material = knotMaterial;
    rec2.wireframe = wireframeMesh;
  }
  // rebuild replaced knotMesh — re-point the transform gizmo at it.
  try { if (typeof attachGizmo === 'function') attachGizmo(); } catch(e) {}
  // rebuild replaced the mesh — rebuild its physics body too if physics is on.
  try { if (params.physics && typeof syncPhysicsBodies === 'function') syncPhysicsBodies(); } catch(e) {}
}

function applyTransform(){
  if (!knotMesh) return;
  knotMesh.position.set(params.posX, params.posY, params.posZ);
  knotMesh.rotation.set(THREE.MathUtils.degToRad(params.rotX), THREE.MathUtils.degToRad(params.rotY), THREE.MathUtils.degToRad(params.rotZ));
  if (wireframeMesh){
    // wireframe is a child of knotMesh; it inherits transforms so avoid manual offsets
    wireframeMesh.position.set(0,0,0);
    wireframeMesh.rotation.set(0,0,0);
  }
  saveParamsToActive();
}

function updateMaterial(){
  if (!knotMaterial) return;
  disposeMaterial(knotMaterial);
  knotMaterial = createMaterial();
  if (knotMesh) knotMesh.material = knotMaterial;
  const rec = getActiveRecord();
  if (rec) rec.material = knotMaterial;
  if (wireframeMesh && wireframeMesh.material) {
    wireframeMesh.material.color.set(params.wireframeColor);
    wireframeMesh.material.needsUpdate = true;
  }
}

function createWireframe(){
  const kind = getShapeKind(params.objectType);
  let geo;
  if (kind === 'model'){
    // Imported models can be huge: list every triangle's edges without merging.
    const src = knotGeometry.index.array, lines = new Uint32Array(src.length * 2);
    for (let i = 0, k = 0; i < src.length; i += 3){
      lines[k++] = src[i]; lines[k++] = src[i + 1]; lines[k++] = src[i + 1]; lines[k++] = src[i + 2]; lines[k++] = src[i + 2]; lines[k++] = src[i];
    }
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', knotGeometry.attributes.position.clone());
    geo.setIndex(new THREE.BufferAttribute(lines, 1));
  } else {
    // Box models (KREATV) read better with just their outline edges.
    geo = kind === 'tv' ? new THREE.EdgesGeometry(knotGeometry, 20) : new THREE.WireframeGeometry(knotGeometry);
  }
  const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(params.wireframeColor), transparent: true, opacity: 0.6 });
  wireframeMesh = new THREE.LineSegments(geo, mat);
  wireframeMesh.renderOrder = 1;
  knotMesh.add(wireframeMesh);
  const rec = getActiveRecord();
  if (rec) rec.wireframe = wireframeMesh;
}

function toggleWireframe(v){
  // Models get their wireframe the first time it is shown.
  if (v && !wireframeMesh && knotMesh) createWireframe();
  if (!wireframeMesh) return;
  wireframeMesh.visible = v;
}

const grid = new THREE.GridHelper(20, 40, 0x222222, 0x0a0a0a);
grid.position.y = -2.499;
scene.add(grid);
// initialize grid visibility (helpers off by default)
grid.visible = false;


// Reflections always come from the current environment's own surface:
//  - flat floors (Flat, Granite, Room, Clearwater): a planar mirror blended over the floor
//  - curved floors (Funnel, Math): the ground material traces them itself
//  - Sea: its water already reflects the scene, so nothing is added
const PLANAR_GROUNDS = ['Flat', 'Granite', 'Room', 'Clearwater'];
const GRANITE_POLISH = 0.22; // granite is always a little reflective
const MARBLE_POLISH = 0.45;  // marble has its own, slightly blurred mirror
let surfaceReflection = null;
function getSurfaceReflection(){
  return surfaceReflection || (surfaceReflection = createSurfaceReflection(renderer, scene));
}

function toggleReflection(v){
  params.showReflection = !!v;
  applyReflection();
}

// The stock Reflector shader is always opaque and would hide the floor; this
// one honours the opacity and stays clear where nothing is reflected over water.
function makeReflector(){
  const base = Reflector.ReflectorShader;
  const r = new Reflector(new THREE.PlaneGeometry(groundSize, groundSize), {
    // smaller clip bias reduces self-reflection artifacts
    clipBias: 0.001,
    // clamp render target sizes
    textureWidth: Math.min(1024, Math.max(512, Math.floor(window.innerWidth * window.devicePixelRatio))),
    textureHeight: Math.min(1024, Math.max(512, Math.floor(window.innerHeight * window.devicePixelRatio))),
    color: 0x777777,
    shader: {
      ...base,
      uniforms: { ...base.uniforms, opacity: { value: 1 } },
      fragmentShader: base.fragmentShader
        .replace('uniform vec3 color;', 'uniform vec3 color;\nuniform float opacity;')
        .replace('blendOverlay( base.rgb, color ), 1.0 )', 'blendOverlay( base.rgb, color ), base.a * opacity )')
    }
  });
  r.rotation.x = -Math.PI / 2;
  r.material.transparent = true;
  r.material.depthWrite = false;
  scene.add(r);
  return r;
}

function applyReflection(){
  const style = currentGroundStyle;
  const on = !!params.showReflection;
  const planar = PLANAR_GROUNDS.includes(style) && (on || style === 'Granite');
  const curved = on && (style === 'Funnel' || style === 'Math');
  const opacity = params.reflectorOpacity ?? 0.6;

  if (planar){
    if (!reflector) reflector = makeReflector();
    reflector.material.uniforms.opacity.value = on ? opacity : GRANITE_POLISH;
    reflector.position.y = ground.position.y + 0.02; // clear of the floor: no z-fighting
    reflector.scale.setScalar(style === 'Room' ? 50 / groundSize : 1); // stay inside the walls
  }
  if (reflector) reflector.visible = planar;
  if (marbleObj) marbleObj.setReflection(on ? opacity : MARBLE_POLISH);
  if (curved || surfaceReflection) getSurfaceReflection().setOpacity(curved ? opacity : 0);

  // while reflection is active, limit far distance and orbit range to avoid far-haze in the reflection
  if (planar || curved || marbleObj){
    if (_savedCameraFar === null) _savedCameraFar = camera.far;
    camera.far = Math.min(camera.far, 300);
    camera.updateProjectionMatrix();
    if (controls){
      if (_savedMaxDistance === null) _savedMaxDistance = controls.maxDistance ?? null;
      controls.maxDistance = Math.min(50, _savedMaxDistance || 50);
    }
  } else {
    if (_savedCameraFar !== null){ camera.far = _savedCameraFar; camera.updateProjectionMatrix(); _savedCameraFar = null; }
    if (controls && _savedMaxDistance !== null){ controls.maxDistance = _savedMaxDistance; _savedMaxDistance = null; }
  }
}

// apply initial reflection state
toggleReflection(params.showReflection);

function takeScreenshot(){
  renderer.domElement.toBlob((blob) => {
    if (blob) saveAs(blob, 'trefoil.png');
  });
}

// Ground style helpers
function setGroundStyle(style){
  currentGroundStyle = style;
  // remove additional ground types
  if (seaObj){ scene.remove(seaObj.mesh); seaObj.dispose(); seaObj = null; }
  if (mathObj){
    if (mathObj.wireframe) scene.remove(mathObj.wireframe);
    scene.remove(mathObj.mesh); mathObj.dispose(); mathObj = null;
  }
  if (roomObj){ scene.remove(roomObj.mesh); roomObj.dispose?.(); roomObj = null; }
  if (funnelObj){ scene.remove(funnelObj.mesh); funnelObj.dispose?.(); funnelObj = null; }
  if (graniteObj){ scene.remove(graniteObj.mesh); graniteObj.dispose?.(); graniteObj = null; }
  if (marbleObj){ scene.remove(marbleObj.mesh); marbleObj.dispose(); marbleObj = null; }
  if (style !== 'Clearwater') exitClearwater();
  // Mermer turns the realistic look on; leaving it brings the previous one back.
  if (style === 'Mermer' && !lookBeforeMarble){
    lookBeforeMarble = { ...look };
    Object.assign(look, { hdr: true, fill: true, motionBlur: true });
  } else if (style !== 'Mermer' && lookBeforeMarble){
    Object.assign(look, lookBeforeMarble);
    lookBeforeMarble = null;
  }
  applyLook();
  ground.visible = false;
  // Shadow-catcher off by default; enabled only for surfaces that can't
  // receive shadows on their own material (the sea shader).
  if (shadowCatcher) shadowCatcher.visible = false;

  if (style === 'Flat'){
    ground.visible = true;
    ground.receiveShadow = true;
    // Shadows fall directly on the checkerboard ground (the main plane)
    if (shadowReceiver) {
      shadowReceiver.visible = true;
      if (!scene.children.includes(shadowReceiver)) scene.add(shadowReceiver);
    }
  } else if (style === 'Sea'){
    seaObj = makeSea(ground.position.y);
    scene.add(seaObj.mesh);
    // THREE.Water is reflective and doesn't receive standard shadows, so catch
    // the object's shadow on a coplanar invisible plane at sea level.
    if (shadowCatcher) {
      shadowCatcher.position.y = seaObj.mesh.position.y + 0.02;
      shadowCatcher.visible = true;
    }
    ground.visible = false;
  } else if (style === 'Granite'){
    graniteObj = makeGranite(ground.position.y, renderer);
    scene.add(graniteObj.mesh);
    graniteObj.mesh.receiveShadow = true;
  } else if (style === 'Math'){
    mathObj = makeMath(ground.position.y);
    getSurfaceReflection().attach(mathObj.mesh.material);
    scene.add(mathObj.mesh);
    if (mathObj.wireframe) scene.add(mathObj.wireframe);
    // Sadece matematiksel yüzey gölge alacak, planar shadowReceiver gizlenir
    if (shadowReceiver) shadowReceiver.visible = false;
    ground.visible = false;
    if (mathObj.mesh) mathObj.mesh.receiveShadow = true;
  } else if (style === 'Room'){
    roomObj = makeRoom(ground.position.y);
    scene.add(roomObj.mesh);
    // Hide the checkerboard: the room provides its own floor (avoids z-fighting
    // and the 60-unit checker poking out past the 50-unit room walls). The
    // room's floor receives the shadow.
    ground.visible = false;
  } else if (style === 'Funnel'){
    funnelObj = makeFunnel(ground.position.y);
    getSurfaceReflection().attach(funnelObj.mesh.material);
    scene.add(funnelObj.mesh);
    // Shadow should fall onto the funnel surface, not the flat plane
    ground.visible = false;
    if (shadowReceiver) shadowReceiver.visible = false;
  } else if (style === 'Mermer'){
    marbleObj = makeMarble(ground.position.y);
    scene.add(marbleObj.mesh);
    scene.background = marbleObj.background;
    // The floor is a mirror with its own shader; shadows land on the catcher.
    if (shadowCatcher){
      shadowCatcher.position.y = ground.position.y + 0.02;
      shadowCatcher.visible = true;
    }
  } else if (style === 'Clearwater'){
    // Full-screen real-time water rendered behind the transparent 3D canvas.
    ground.visible = false;
    if (shadowReceiver) shadowReceiver.visible = false;
    enterClearwater();
  }

  applyReflection();

  // If physics is running, refresh the terrain collider for the new surface so
  // objects collide with the mathematical surface (and revert to flat otherwise),
  // and update the collision floor depth (Clearwater sinks 50 units).
  try { setMathFolderVisible(style === 'Math'); } catch(e) {}
  if (typeof updateTerrainCollider === 'function') updateTerrainCollider();
  if (params.physics && typeof updatePhysicsGroundY === 'function') updatePhysicsGroundY();
}


window.setMathWireframeColor = function(color) {
  if (mathObj && mathObj.setWireframeColor) {
    mathObj.setWireframeColor(color);
  }
};

function createMathSurface(){
  if (mathObj) {
    scene.remove(mathObj.mesh);
    scene.remove(mathObj.wireframe);
    mathObj.dispose();
  }
  mathObj = makeMath(ground.position.y);
  getSurfaceReflection().attach(mathObj.mesh.material);
  scene.add(mathObj.mesh);
  scene.add(mathObj.wireframe);
}

// Resize handler
window.addEventListener('resize', onWindowResize, false);
function onWindowResize(){
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (cinematic) cinematic.resize();
  kreaTv.resize(window.innerWidth, window.innerHeight);
  if (seaObj && seaObj.resize){
    seaObj.resize(window.innerWidth, window.innerHeight);
  }
  if (reflector){
    // update reflector render target size
    const w = Math.min(1024, Math.max(512, Math.floor(window.innerWidth * window.devicePixelRatio)));
    const h = Math.min(1024, Math.max(512, Math.floor(window.innerHeight * window.devicePixelRatio)));
    const rt = typeof reflector.getRenderTarget === 'function' ? reflector.getRenderTarget() : reflector.renderTarget;
    if (rt && typeof rt.setSize === 'function') rt.setSize(w, h);
  }
}

// --- Selection feedback: short bounce + color flash ("clicked" feel) ---
// A single active bounce at a time. Stores the mesh's base Y so we can add a
// temporary hop offset on top of the object's real transform and restore it.
let selectBounce = null; // { mesh, start, duration, baseY, amp, baseColor, flashColor }

function playSelectFeedback(mesh){
  if (!mesh) return;
  const restartingSame = selectBounce && selectBounce.mesh === mesh;
  // Preserve the true resting state when re-triggering mid-animation so we
  // don't bake an offset position or a flashed color into the new baseline.
  let baseY, baseColor;
  if (restartingSame){
    baseY = selectBounce.baseY;
    baseColor = selectBounce.baseColor;
  } else {
    // If another mesh was mid-bounce, restore it cleanly first.
    if (selectBounce && selectBounce.mesh){
      selectBounce.mesh.position.y = selectBounce.baseY;
      selectBounce.mesh.scale.setScalar(1);
      if (selectBounce.baseColor !== null && selectBounce.mesh.material && selectBounce.mesh.material.color){
        selectBounce.mesh.material.color.setHex(selectBounce.baseColor);
      }
    }
    baseY = mesh.position.y;
    baseColor = (mesh.material && mesh.material.color) ? mesh.material.color.getHex() : null;
  }
  const r = (mesh.geometry && mesh.geometry.boundingSphere && mesh.geometry.boundingSphere.radius) || 1;
  selectBounce = {
    mesh,
    start: performance.now(),
    duration: 480,
    baseY,
    amp: Math.min(Math.max(r * 0.45, 0.25), 1.5), // hop height, clamped
    baseColor,
    flashColor: 0xffe066
  };
}

function updateSelectBounce(){
  if (!selectBounce) return;
  const b = selectBounce;
  // If the mesh was removed (deleted), drop the bounce.
  if (!objects.find(o => o.mesh === b.mesh)){ selectBounce = null; return; }
  const t = Math.min(1, (performance.now() - b.start) / b.duration);
  // Single arch hop with a slight secondary bounce, decaying to rest.
  const hop = Math.sin(t * Math.PI) * (1 - t * 0.35) + Math.max(0, Math.sin(t * Math.PI * 2)) * 0.15 * (1 - t);
  b.mesh.position.y = b.baseY + hop * b.amp;
  // Quick scale "pop" that settles back to 1.
  const pop = 1 + 0.14 * Math.sin(t * Math.PI);
  b.mesh.scale.setScalar(pop);
  // Color flash that eases back to the original color.
  if (b.baseColor !== null && b.mesh.material && b.mesh.material.color){
    const k = Math.sin(t * Math.PI); // 0 -> 1 -> 0
    const from = new THREE.Color(b.baseColor);
    const to = new THREE.Color(b.flashColor);
    b.mesh.material.color.copy(from).lerp(to, k);
  }
  if (t >= 1){
    b.mesh.position.y = b.baseY;
    b.mesh.scale.setScalar(1);
    if (b.baseColor !== null && b.mesh.material && b.mesh.material.color){
      b.mesh.material.color.setHex(b.baseColor);
    }
    selectBounce = null;
  }
}

let _lastFrameMs = performance.now();
function animate(){
  requestAnimationFrame(animate);
  updateFpsMeter();
  const now = performance.now() * 0.001;
  const _elapsed = (performance.now() - _lastFrameMs) / 1000;
  _lastFrameMs = performance.now();

  // Physics drives object transforms while enabled (skip manual anim then).
  if (params.physics){
    physics.step(_elapsed, physicsHeldMesh); // real time, also at low frame rates
  } else {
    // optional auto-rotate the knot object (local rotation)
    if (params.autoRotate && knotMesh){
      knotMesh.rotation.y += params.rotationSpeed * 0.01;
    }
    // selection bounce / click feedback
    updateSelectBounce();
  }

  controls.update();

  // Lock the Clearwater water camera to the 3D camera so the water reads as one
  // continuous ground plane at water level (ground.position.y) while orbiting.
  if (clearwater && currentGroundStyle === 'Clearwater' && clearwater.running){
    const P = camera.position, T = controls.target;
    let dx = T.x - P.x, dy = T.y - P.y, dz = T.z - P.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len; dy /= len; dz /= len;
    clearwater.setCamera({
      px: P.x / CLEARWATER_SCALE, pz: P.z / CLEARWATER_SCALE,
      h: (P.y - ground.position.y) / CLEARWATER_SCALE,
      yaw: Math.atan2(dx, -dz),
      pitch: Math.asin(Math.max(-1, Math.min(1, dy))),
      vfov: THREE.MathUtils.degToRad(camera.fov)
    });
    // Splash ripple when a physics object sinks through the water surface.
    if (params.physics){
      const surfaceY = ground.position.y;
      for (const l of physics.links){
        const m = l.mesh; if (!m) continue;
        const prevY = m.userData.__cwPrevY;
        if (prevY !== undefined && prevY > surfaceY && m.position.y <= surfaceY){
          clearwater.dropAt(m.position.x / CLEARWATER_SCALE, m.position.z / CLEARWATER_SCALE, 0.04, 0.18);
        }
        m.userData.__cwPrevY = m.position.y;
      }
    }
    // Render the water from the exact same camera state as the object this frame.
    try { clearwater.tick(performance.now()); } catch(e){}
  }

  // animate sea wave
  if (seaObj){
    seaObj.setTime(now);
  }

  // capture the objects for the curved grounds' reflections (no-op when off)
  if (surfaceReflection) surfaceReflection.update(objects.map(o => o.mesh).filter(Boolean));

  if (look.hdr || look.motionBlur) cinematic.render(camera, objects.map(o => o.mesh).filter(Boolean), look.motionBlur);
  else renderer.render(scene, camera);
  kreaTv.render();

  // Render UCS corner gizmo
  if (params.showUCSGizmo){
    if (!ucsScene) initUCS();
    // run tween if active
    if (ucsTween){
      const nowMs = performance.now();
      const t = Math.min(1, (nowMs - ucsTween.start) / ucsTween.duration);
      camera.position.lerpVectors(ucsTween.fromPos, ucsTween.toPos, t);
      THREE.Quaternion.slerp(ucsTween.fromQuat, ucsTween.toQuat, camera.quaternion, t);
      if (t >= 1) ucsTween = null;
      if (controls) controls.update();
    }
    placeUCS();
    const { x: px, y: py, size } = UCS_RECT;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.setScissorTest(true);
    renderer.setScissor(px, py, size, size);
    renderer.setViewport(px, py, size, size);
    renderer.render(ucsScene, ucsCamera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    renderer.autoClear = true;
  }
  // update stats per-frame to reflect any realtime changes
  updateStats();
}

// İlk obje kaydı oluşturulmadan rebuild yapılıyordu; bu da 'kontrol edilemeyen gizli obje' hissi veriyordu.
// Önce ensureInitialObject() ile Object 1'i yaratıyoruz; addObjectFromPreset zaten rebuild çağırıyor.
ensureInitialObject();

// Initialize Scene panel now that all dependencies are available
initScenePanel();

// --- Shape library (Shapes tab): add knots/surfaces/custom formulas ---------
// New parts are placed on free spots around the origin and dropped so they
// rest on the floor instead of sinking half-way into it.
const SHAPE_SLOTS = [[0, 0], [6, 0], [-6, 0], [0, -6], [6, -6], [-6, -6], [3, 5], [-3, 5]];
function restActiveOnGround(){
  if (!knotMesh || !knotGeometry) return;
  knotGeometry.computeBoundingBox();
  const minY = knotGeometry.boundingBox.min.y;
  params.posY = +(ground.position.y - minY + 0.05).toFixed(3);
  applyTransform();
  try { gui.updateDisplay(); } catch(e) {}
}
function addShapeFromLibrary(type, name, desc, defaults){
  const n = objects.length, [sx, z0] = SHAPE_SLOTS[n % SHAPE_SLOTS.length];
  const sz = z0 - Math.floor(n / SHAPE_SLOTS.length) * 14; // further rows behind the first
  addObjectFromPreset({ name, desc, type, params: { ...defaults, posX: sx, posY: 0, posZ: sz, rotX: 0, rotY: 0, rotZ: 0 } });
  restActiveOnGround();
  updateStats();
}
// Imported models: any number of copies, all sharing one geometry.
async function addModelFromLibrary({ id, name }){
  const { original } = await ensureModel(id);
  addShapeFromLibrary('Model', name, '', { modelId: id, originalMaterial: original, a: 2 });
}
setupShapeLibrary(panels['Shapes'], {
  addModel: addModelFromLibrary,
  open: () => showTab('Shapes'),
  getLang: getCurrentLanguage,
  getParams: () => params,
  onLanguageChange,
  addShape: addShapeFromLibrary,
  applyToActive: (patch) => {
    Object.assign(params, patch);
    saveParamsToActive();
    const rec = getActiveRecord();
    if (rec) rec.type = params.objectType;
    rebuild();
    try { gui.updateDisplay(); } catch(e) {}
    updateStats();
  }
});

// Initialize Export panel
initExportPanel();

// Inject multilingual SEO content for search engines
injectSeoContent();

animate();

// --- Raycaster-based object selection and highlight ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (event) => {
  // Only left click
  if (event.button !== 0) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  // Collect all meshes for objects
  const meshes = objects.map(o => o.mesh).filter(Boolean);
  const intersects = raycaster.intersectObjects(meshes, false);
  if (intersects.length > 0) {
    const mesh = intersects[0].object;
    const rec = objects.find(o => o.mesh === mesh);
    if (rec) {
      // Only bounce when a *different* object becomes selected — clicking the
      // already-active object again should not replay the effect.
      const isNewSelection = rec.id !== activeId;
      setActive(rec.id);
      // Short bounce + color flash so the click is clearly felt.
      // Skip while physics runs — it would fight the simulated position.
      if (isNewSelection && !params.physics) playSelectFeedback(mesh);
    }
  }
});

// Double-click:
//  - on the corner axis gizmo (UCS): switch the transform gizmo to rotate mode
//  - on a KREATV screen: turn its sound on/off
//  - on any other part of an object: select it and open the Object panel
renderer.domElement.addEventListener('dblclick', (event) => {
  if (params.showUCSGizmo && getPointerInUCS(event)){
    params.showGizmo = true;
    setGizmoMode('rotate');
    attachGizmo();
    refreshGizmoNav();
    return;
  }
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const meshes = objects.map(o => o.mesh).filter(Boolean);
  const hit = raycaster.intersectObjects(meshes, true)[0];
  if (!hit) return;
  if (hit.object.name === 'kreatv-screen'){
    let m = hit.object;
    while (m && !(m.userData && m.userData.kreatv)) m = m.parent;
    if (m) kreaTv.toggleSound(m);
    return;
  }
  let root = hit.object;
  while (root && !objects.some(o => o.mesh === root)) root = root.parent;
  const rec = root && objects.find(o => o.mesh === root);
  if (!rec) return;
  if (rec.id !== activeId) setActive(rec.id);
  showTab('Object');
});

// expose rebuild for GUI callbacks
window.rebuildKnot = rebuild;


// move dat.GUI into the Object panel so the panel contains the controls
// dat.GUI creates a domElement we can relocate
window.showControlsGUI = function() {
  if (!objectPanel.contains(gui.domElement)) {
    gui.domElement.style.position = 'static';
    objectPanel.appendChild(gui.domElement);
  }
  gui.domElement.style.display = 'block';
};
// Move the dat.GUI into the Object panel on first load. ensureInitialObject()
// ran before window.showControlsGUI was defined, so the initial move never
// happened and the panel appeared empty until an object was re-selected — do it
// now. The panel's own visibility governs whether it shows.
window.showControlsGUI();
// Apply the current language to the freshly-built dat.GUI rows.
try { translateGuiRows(getCurrentLanguage()); } catch(e) {}

// populate Home/About/Help panels with content (About/Help loaded from modules)
// Home UI'yi kur (obje zaten oluşturuldu)
buildHomeUI();
// allow language selection and modal viewing
const languageOptions = languages.map(l => 
  `<option value="${l.code}">${l.flag} ${l.name}</option>`
).join('');

// Highlight counts the About page can't derive on its own.
setAboutStats({ environments: toolbar.children.length, formats: EXPORT_FORMATS.length });
panels['About'].innerHTML = `
  <div id="aboutLocale" class="tc-about-locale">
    <select id="aboutLang" aria-label="Language">
      ${languageOptions}
    </select>
  </div>
  <div id="aboutContent" class="tc-doc">${getAboutHtml(getCurrentLanguage())}</div>
`;
// Set the select to match current language
panels['About'].querySelector('#aboutLang').value = getCurrentLanguage();
panels['About'].querySelector('#aboutLang').addEventListener('change', (e) => {
  updateLanguage(e.target.value);
});
panels['Help'].classList.add('tc-doc');
panels['Help'].innerHTML = getHelpHtml(getCurrentLanguage());

// allow mounting the React-based nav optionally
window.mountReactNav = async function(){
  try{
    const mod = await import('./ui/index.tsx');
    const unmount = mod.mountNav((tab) => showTab(tab));
    return unmount;
  } catch(e){
    console.warn('React nav mount failed', e);
    return () => {};
  }
}

// --- Touch 6-axis Transform Gizmo (Mobile/Tablet) ---
// Initialized from external module
const touchGizmoAPI = setupTouchGizmo(params, saveParamsToActive, applyTransform, gui, {
  modeButtons: gizmoNav,
  // While the on-screen gizmo moves the active object, grab it in the physics
  // sim so it collides with the others (and doesn't fall) until released.
  onTransformStart: () => {
    if (params.physics && knotMesh){
      // Continue from where the object physically is (params may be stale).
      params.posX = knotMesh.position.x; params.posY = knotMesh.position.y; params.posZ = knotMesh.position.z;
      params.rotX = THREE.MathUtils.radToDeg(knotMesh.rotation.x);
      params.rotY = THREE.MathUtils.radToDeg(knotMesh.rotation.y);
      params.rotZ = THREE.MathUtils.radToDeg(knotMesh.rotation.z);
      physicsHeldMesh = knotMesh;
    }
  },
  onTransformEnd: () => { physicsHeldMesh = null; }
});

// The app is up: fade out the boot screen from index.html.
{
  const boot = document.getElementById('tc-boot');
  if (boot){ boot.style.opacity = '0'; setTimeout(() => boot.remove(), 400); }
}
