// guiMenu.js
// Contains the GUI menu setup for the app
import { GUI } from 'dat.gui';
import { OBJECT_TYPES, SHAPE_ROWS, getShapeParams, getShapeLabels, getShapeKind } from '../objects/shapes.js';
import { getGuiLabel, getCurrentLanguage } from './help.js';
import { UV_MODES } from '../objects/surfaceTexture.js';
import { getLoadedModel } from '../objects/models.js';

export function setupGUI(params, rebuild, updateMaterial, toggleReflection, toggleWireframe, applyTransform, knotMaterial, wireframeMesh, spot, ambient, reflector, saveParams, toggleUCSGizmo, texture = {}) {
  // autoPlace:false: don't let dat.GUI mount itself at the top-right of the page.
  // The app appends gui.domElement into the Object panel (see showControlsGUI).
  const gui = new GUI({ width: 320, autoPlace: false });

  // Controllers whose visibility depends on the selected shape (see refreshForShape).
  const shapeCtl = {};

  // Geometry folder
  const geomFolder = gui.addFolder('Geometry');
  const onGeom = () => { saveParams && saveParams(); rebuild(); };
  // Row text = translated label + a fixed suffix such as "(a)" or "X".
  const setRowLabel = (ctl, label, suffix = '') => {
    const el = ctl.__li.querySelector('.property-name');
    el.dataset.enLabel = label; el.dataset.suffix = suffix;
    el.textContent = getGuiLabel(label, getCurrentLanguage()) + suffix;
    el.title = el.textContent;
  };
  const typeCtl = geomFolder.add(params, 'objectType', OBJECT_TYPES).name('Object Type').onChange(onGeom);
  shapeCtl.a = geomFolder.add(params, 'a', 0.1, 5.0, 0.01).onChange(onGeom);
  shapeCtl.b = geomFolder.add(params, 'b', 0.0, 2.0, 0.01).onChange(onGeom);
  shapeCtl.p = geomFolder.add(params, 'p', 1, 15, 1).onChange(onGeom);
  shapeCtl.q = geomFolder.add(params, 'q', 1, 15, 1).onChange(onGeom);
  shapeCtl.tubeRadius = geomFolder.add(params, 'tubeRadius', 0.01, 1.0, 0.01).onChange(onGeom);
  shapeCtl.uSegments = geomFolder.add(params, 'uSegments', 16, 2000, 1).onChange(onGeom);
  shapeCtl.vSegments = geomFolder.add(params, 'vSegments', 3, 128, 1).onChange(onGeom);
  // New magnitude for BaskınFoil / variable width ribbon amplitude
  if (params.magnitude === undefined) params.magnitude = 1.0;
  shapeCtl.magnitude = geomFolder.add(params, 'magnitude', 0.0, 5.0, 0.01).name('Magnitude').onChange(onGeom);
  setRowLabel(shapeCtl.tubeRadius, 'Tube Radius');
  setRowLabel(shapeCtl.uSegments, 'Length Segments');
  setRowLabel(shapeCtl.vSegments, 'Radial Segments');

  // Formulas of the custom shapes; applied with Enter or when leaving the field.
  const formulaCtls = [];
  [['customX', 'x(u, v)'], ['customY', 'y(u, v)'], ['customZ', 'z(u, v)'], ['customF', 'F(x, y, z)'], ['customExplicit', 'z(x, y)']].forEach(([key, label]) => {
    shapeCtl[key] = geomFolder.add(params, key).onFinishChange(onGeom);
    setRowLabel(shapeCtl[key], label);
    formulaCtls.push(shapeCtl[key]);
  });
  [['uMin', 'u min'], ['uMax', 'u max'], ['vMin', 'v min'], ['vMax', 'v max']].forEach(([key, label]) => {
    shapeCtl[key] = geomFolder.add(params, key, -12.5664, 12.5664, 0.0001).onChange(onGeom);
    setRowLabel(shapeCtl[key], label);
  });
  window.addEventListener('tc-shape-built', (e) => formulaCtls.forEach(c => {
    const input = c.__li.querySelector('input'), error = (e.detail && e.detail.error) || '';
    input.style.color = error ? '#ff8f8f' : '';
    input.title = error;
  }));

  // The shape's own values (heights, turns, frequencies, …), its range and scale.
  // Implicit surfaces are slow to rebuild: apply those when the slider is released.
  const isImplicit = () => getShapeKind(params.objectType).endsWith('implicit');
  SHAPE_ROWS.forEach(({ key, label, suffix, min, max, step }) => {
    shapeCtl[key] = geomFolder.add(params, key, min, max, step)
      .onChange(() => { if (!isImplicit()) onGeom(); })
      .onFinishChange(() => { if (isImplicit()) onGeom(); });
    setRowLabel(shapeCtl[key], label, suffix);
  });
  geomFolder.open();

  // Joint weighting (knots/curves): bulges (+) or pinches (−) the tube at evenly
  // spaced joints along the curve — e.g. 3 joints on a trefoil sit on its lobes.
  const jointFolder = gui.addFolder('Joint Weighting');
  const onShape = () => { saveParams && saveParams(); rebuild(); };
  jointFolder.add(params, 'jointWeight', -0.85, 2.0, 0.01).name('Joint Weight').onChange(onShape);
  jointFolder.add(params, 'jointCount', 1, 24, 1).name('Joint Count').onChange(onShape);
  jointFolder.add(params, 'jointSharpness', 0.5, 12, 0.1).name('Joint Sharpness').onChange(onShape);
  jointFolder.add(params, 'jointOffset', 0, 1, 0.01).name('Joint Offset').onChange(onShape);
  jointFolder.open();

  // Surfaces (parametric / explicit / implicit / custom): mesh quality. These
  // rebuilds are heavier, so they apply when the slider is released.
  const surfFolder = gui.addFolder('Surface');
  shapeCtl.surfSegments = surfFolder.add(params, 'surfSegments', 16, 220, 1).name('Surface Detail').onFinishChange(onShape);
  shapeCtl.resolution = surfFolder.add(params, 'resolution', 16, 120, 1).name('Implicit Resolution').onFinishChange(onShape);
  shapeCtl.bound = surfFolder.add(params, 'bound', 0.5, 8, 0.1).name('Domain Size').onFinishChange(onShape);
  surfFolder.open();

  // Material folder
  const matFolder = gui.addFolder('Material');
  // Imported models can keep the materials of their file.
  const originalCtl = matFolder.add(params, 'originalMaterial').name('Original Materials').onChange(() => { saveParams && saveParams(); updateMaterial(); refreshForShape(); });
  matFolder.add(params, 'materialType', ['Metallic', 'Opaque', 'Transparent']).onChange(() => { saveParams && saveParams(); updateMaterial(); refreshMaterialRows(); });
  matFolder.add(params, 'metalness', 0, 1, 0.01).onChange(() => { saveParams && saveParams(); updateMaterial(); });
  matFolder.add(params, 'roughness', 0, 1, 0.01).onChange(() => { saveParams && saveParams(); updateMaterial(); });
  matFolder.add(params, 'opacity', 0.01, 1, 0.01).onChange(() => { saveParams && saveParams(); updateMaterial(); });
  matFolder.add(params, 'fresnel').name('Fresnel Highlight').onChange(() => { saveParams && saveParams(); updateMaterial(); });
  matFolder.addColor(params, 'materialColor').name('Material Color').onChange(() => { saveParams && saveParams(); updateMaterial(); });
  shapeCtl.wireframeColor = matFolder.addColor(params, 'wireframeColor').name('Wireframe Color').onChange(() => { saveParams && saveParams(); updateMaterial(); });
  matFolder.open();

  // Reflection and refraction of the selected object
  const opticsFolder = gui.addFolder('Reflection & Refraction');
  let lastTransmission = params.transmission;
  const onOptics = () => { saveParams && saveParams(); updateMaterial(); };
  opticsFolder.add(params, 'reflection', 0, 3, 0.01).name('Reflection').onChange(onOptics);
  opticsFolder.add(params, 'transmission', 0, 1, 0.01).name('Refraction').onChange((v) => {
    // Wireframe lines would hide what is seen through the glass.
    if (v > 0 && !(lastTransmission > 0) && params.useWireframe){ params.useWireframe = false; toggleWireframe(false); }
    lastTransmission = v;
    onOptics(); refreshMaterialRows();
  });
  const iorCtl = opticsFolder.add(params, 'ior', 1.0, 2.33, 0.01).name('Refractive Index').onChange(onOptics);
  const thickCtl = opticsFolder.add(params, 'thickness', 0, 5, 0.01).name('Thickness').onChange(onOptics);
  opticsFolder.open();

  // Image texture (JPG/PNG) and its UV mapping
  const texFolder = gui.addFolder('Texture (UV Mapping)');
  const onMapping = () => { saveParams && saveParams(); if (texture.onMapping) texture.onMapping(); };
  texFolder.add({ pick: () => texture.pick && texture.pick() }, 'pick').name('Choose Image (JPG/PNG)');
  const mapCtls = [
    texFolder.add({ remove: () => texture.remove && texture.remove() }, 'remove').name('Remove Image'),
    texFolder.add(params, 'uvMode', UV_MODES).name('UV Mapping').onChange(onMapping),
    texFolder.add(params, 'uvRepeatU', 0.1, 20, 0.1).name('Repeat U').onChange(onMapping),
    texFolder.add(params, 'uvRepeatV', 0.1, 20, 0.1).name('Repeat V').onChange(onMapping),
    texFolder.add(params, 'uvOffsetU', -1, 1, 0.01).name('Offset U').onChange(onMapping),
    texFolder.add(params, 'uvOffsetV', -1, 1, 0.01).name('Offset V').onChange(onMapping),
    texFolder.add(params, 'uvRotation', -180, 180, 1).name('Image Rotation').onChange(onMapping),
    texFolder.add(params, 'mapTint').name('Tint with Color').onChange(onOptics)
  ];
  texFolder.open();
  // The mapping rows only matter once the object has an image.
  function refreshTextureRows(hasImage){ mapCtls.forEach(c => show(c, hasImage)); }

  // Lighting folder
  const lightsFolder = gui.addFolder('Lighting');
  lightsFolder.add(params, 'spotIntensity', 0, 5, 0.01).onChange((v) => { spot.intensity = v; saveParams && saveParams(); });
  lightsFolder.add(params, 'ambientIntensity', 0, 2, 0.01).onChange((v) => { ambient.intensity = v; saveParams && saveParams(); });
  // Reflection controls live in the Scene panel (they belong to the scene, not
  // the object); see setupScenePanel.
  lightsFolder.open();

  // View folder
  const viewFolder = gui.addFolder('View');
  shapeCtl.useWireframe = viewFolder.add(params, 'useWireframe').onChange((v) => { saveParams && saveParams(); toggleWireframe(v); });
  // autoRotate / rotationSpeed rows are added by mainapp (they drive OrbitControls).
  viewFolder.open();

  // Mathematical Surface folder
  const mathFolder = gui.addFolder('Math Surface');
  mathFolder.addColor(params, 'mathWireframeColor').name('Wireframe Color').onChange((v) => {
    if (window.setMathWireframeColor) window.setMathWireframeColor(v);
    saveParams && saveParams();
  });
  mathFolder.open();

  // 6-axis control folder
  const sixFolder = gui.addFolder('6-Axis Controls XYZABC');
  sixFolder.add(params, 'posX', -10, 10, 0.01).name('posX').onChange(() => { saveParams && saveParams(); applyTransform(); });
  sixFolder.add(params, 'posY', -10, 10, 0.01).name('posY').onChange(() => { saveParams && saveParams(); applyTransform(); });
  sixFolder.add(params, 'posZ', -10, 10, 0.01).name('posZ').onChange(() => { saveParams && saveParams(); applyTransform(); });
  sixFolder.add(params, 'rotX', -180, 180, 0.1).name('rotX').onChange(() => { saveParams && saveParams(); applyTransform(); });
  sixFolder.add(params, 'rotY', -180, 180, 0.1).name('rotY').onChange(() => { saveParams && saveParams(); applyTransform(); });
  sixFolder.add(params, 'rotZ', -180, 180, 0.1).name('rotZ').onChange(() => { saveParams && saveParams(); applyTransform(); });
  // UCS Gizmo toggle
  if (params.showUCSGizmo === undefined) params.showUCSGizmo = true;
  sixFolder.add(params, 'showUCSGizmo').name('UCS Gizmo').onChange((v) => { saveParams && saveParams(); if (toggleUCSGizmo) toggleUCSGizmo(v); });
  sixFolder.open();

  const show = (ctl, on) => { if (ctl && ctl.__li) ctl.__li.style.display = on ? '' : 'none'; };
  const showFolder = (f, on) => { const li = f && f.domElement && f.domElement.parentElement; if (li) li.style.display = on ? '' : 'none'; };

  // Glass settings only matter once the object refracts.
  function refreshMaterialRows(){
    lastTransmission = params.transmission;
    show(iorCtl, params.transmission > 0);
    show(thickCtl, params.transmission > 0);
  }

  // Show only the rows the selected shape uses (e.g. a sphere has no p/q, a
  // knot has no surface detail, the KREATV only has its size).
  function refreshForShape(type){
    const isModel = getShapeKind(type || params.objectType) === 'model';
    const hasOriginal = isModel && !!getLoadedModel(params.modelId)?.original;
    const keepsOriginal = hasOriginal && params.originalMaterial;
    show(typeCtl, !isModel);
    show(originalCtl, hasOriginal);
    matFolder.__controllers.forEach(c => { if (c !== originalCtl) show(c, !keepsOriginal); });
    showFolder(opticsFolder, !keepsOriginal);
    const used = getShapeParams(type || params.objectType);
    Object.keys(shapeCtl).forEach(k => {
      const key = (k === 'wireframeColor' || k === 'useWireframe') ? 'wireframe' : k;
      show(shapeCtl[k], used.has(key));
    });
    const labels = getShapeLabels(type || params.objectType);
    ['a', 'b', 'p', 'q'].forEach(k => labels[k] ? setRowLabel(shapeCtl[k], labels[k], ` (${k})`) : setRowLabel(shapeCtl[k], k));
    showFolder(jointFolder, used.has('joints'));
    showFolder(surfFolder, ['surfSegments', 'resolution', 'bound'].some(k => used.has(k)));
    refreshMaterialRows();
  }

  // The Math Surface folder belongs to the mathematical-surface ground only.
  function setMathFolderVisible(on){ showFolder(mathFolder, on); }

  refreshForShape(params.objectType);
  setMathFolderVisible(false);
  refreshTextureRows(false);

  return { gui, geomFolder, matFolder, lightsFolder, viewFolder, sixFolder, refreshForShape, setMathFolderVisible, refreshTextureRows };
}
