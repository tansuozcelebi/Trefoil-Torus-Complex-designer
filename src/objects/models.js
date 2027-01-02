import * as THREE from 'three';
import { getStoredModel } from '../core/modelStore.js';

// Imported models: reads GLB, GLTF, FBX, OBJ, STL and PLY files into one mesh
// (one geometry with a group per material) so they behave like any other object.
export const MODEL_EXTENSIONS = ['glb', 'gltf', 'fbx', 'obj', 'stl', 'ply'];
// Files that belong to a model: materials, buffers and textures.
const COMPANIONS = ['mtl', 'bin', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tga'];
const MODEL_SIZE = 4; // longest side after import, at the default size

export const extensionOf = (name) => (/\.([a-z0-9]+)$/i.exec(name || '') || ['', ''])[1].toLowerCase();
const baseName = (path) => {
  const last = String(path).split(/[?#]/)[0].split(/[\\/]/).pop();
  try { return decodeURIComponent(last).toLowerCase(); } catch(e) { return last.toLowerCase(); }
};

// Groups dropped files: each model with the material/texture files next to it.
export function groupModelFiles(files){
  const list = Array.from(files);
  const companions = list.filter(f => COMPANIONS.includes(extensionOf(f.name)));
  const mains = list.filter(f => MODEL_EXTENSIONS.includes(extensionOf(f.name)));
  return {
    models: mains.map(main => ({ main, files: [main, ...(['gltf', 'fbx', 'obj'].includes(extensionOf(main.name)) ? companions : [])] })),
    unsupported: list.filter(f => !mains.includes(f) && !(mains.length && companions.includes(f)))
  };
}

const WHITE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

// Parse the files of one model; the first one is the model itself.
export async function parseModel(files){
  const [main, ...rest] = files; // [{ name, blob }]
  const ext = extensionOf(main.name);
  const urls = new Map();
  const missing = new Set();
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (/^(blob|data):/.test(url) || /draco_/.test(url)) return url;
    const name = baseName(url), file = rest.find(f => baseName(f.name) === name);
    if (!file){ missing.add(name); return /\.bin$/.test(name) ? 'data:application/octet-stream,' : WHITE; }
    if (!urls.has(name)) urls.set(name, URL.createObjectURL(file.blob));
    return urls.get(name);
  });
  // FBX and OBJ return before their textures have loaded.
  let pending = 0;
  const { itemStart, itemEnd } = manager;
  manager.itemStart = (u) => { pending++; itemStart(u); };
  manager.itemEnd = (u) => { pending--; itemEnd(u); };
  const settled = async () => { for (let i = 0; pending > 0 && i < 300; i++) await new Promise(r => setTimeout(r, 50)); };

  let root, original = true, draco = null;
  try {
    if (ext === 'glb' || ext === 'gltf'){
      const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/loaders/DRACOLoader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js')
      ]);
      draco = new DRACOLoader(manager).setDecoderPath(new URL('draco/', document.baseURI).href);
      const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
      root = (await loader.parseAsync(await main.blob.arrayBuffer(), '')).scene;
    } else if (ext === 'fbx'){
      const [{ FBXLoader }, { TGALoader }] = await Promise.all([
        import('three/examples/jsm/loaders/FBXLoader.js'), import('three/examples/jsm/loaders/TGALoader.js')]);
      manager.addHandler(/\.tga$/i, new TGALoader(manager));
      root = new FBXLoader(manager).parse(await main.blob.arrayBuffer(), '');
    } else if (ext === 'obj'){
      const [{ OBJLoader }, { MTLLoader }, { TGALoader }] = await Promise.all([
        import('three/examples/jsm/loaders/OBJLoader.js'), import('three/examples/jsm/loaders/MTLLoader.js'), import('three/examples/jsm/loaders/TGALoader.js')]);
      manager.addHandler(/\.tga$/i, new TGALoader(manager));
      const text = await main.blob.text();
      const loader = new OBJLoader(manager);
      const wanted = (/^\s*mtllib\s+(.+?)\s*$/m.exec(text) || [])[1];
      const mtls = rest.filter(f => extensionOf(f.name) === 'mtl');
      const mtl = mtls.find(f => wanted && baseName(f.name) === baseName(wanted)) || (mtls.length === 1 ? mtls[0] : null);
      if (mtl){
        const materials = new MTLLoader(manager).parse(await mtl.blob.text(), '');
        materials.preload();
        loader.setMaterials(materials);
      } else {
        if (wanted) missing.add(baseName(wanted));
        original = false;
      }
      root = loader.parse(text);
    } else if (ext === 'stl' || ext === 'ply'){
      const geometry = ext === 'stl'
        ? new (await import('three/examples/jsm/loaders/STLLoader.js')).STLLoader(manager).parse(await main.blob.arrayBuffer())
        : new (await import('three/examples/jsm/loaders/PLYLoader.js')).PLYLoader(manager).parse(await main.blob.arrayBuffer());
      if (ext === 'ply' && !geometry.index) throw new Error('no surface'); // point cloud
      if (ext === 'stl') geometry.computeVertexNormals(); // many STL files have empty normals
      original = !!geometry.attributes.color;
      root = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: original, roughness: 0.6, side: THREE.DoubleSide }));
      if (ext === 'stl') root.rotation.x = -Math.PI / 2; // STL files are z-up
    } else throw new Error('unsupported');
    await settled();
    const model = flattenModel(root);
    return { ...model, original, missing: [...missing] };
  } catch (e){
    const bin = [...missing].find(n => n.endsWith('.bin'));
    if (bin) e.missing = [...missing];
    throw e;
  } finally {
    urls.forEach(u => URL.revokeObjectURL(u));
    if (draco) draco.dispose();
  }
}

// Phong/Lambert materials (FBX, OBJ) become physically based like the rest.
function toStandard(m){
  if (m.isMeshStandardMaterial || m.isMeshBasicMaterial) return m;
  return new THREE.MeshStandardMaterial({
    name: m.name, color: m.color || new THREE.Color(0xffffff), map: m.map || null,
    normalMap: m.normalMap || null, bumpMap: m.bumpMap || null, bumpScale: m.bumpScale ?? 1,
    alphaMap: m.alphaMap || null, aoMap: m.aoMap || null,
    emissive: m.emissive || new THREE.Color(0), emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity ?? 1,
    roughness: m.shininess !== undefined ? Math.sqrt(2 / (m.shininess + 2)) : 0.8, metalness: 0,
    opacity: m.opacity, transparent: m.transparent, alphaTest: m.alphaTest,
    vertexColors: m.vertexColors, flatShading: !!m.flatShading, side: THREE.DoubleSide
  });
}

// Bakes every visible mesh below `root` into one centred geometry.
export function flattenModel(root){
  root.updateMatrixWorld(true);
  const parts = []; // { mesh, matrix }
  (function walk(o){
    if (!o.visible) return;
    if (o.isMesh && o.geometry?.attributes.position){
      if (o.isInstancedMesh){
        for (let i = 0; i < o.count; i++){ const m = new THREE.Matrix4(); o.getMatrixAt(i, m); parts.push({ mesh: o, matrix: m.premultiply(o.matrixWorld) }); }
      } else parts.push({ mesh: o, matrix: o.matrixWorld });
    }
    o.children.forEach(walk);
  })(root);

  const total = parts.reduce((n, { mesh }) => n + mesh.geometry.attributes.position.count, 0);
  const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  const hasColor = parts.some(({ mesh }) => mesh.geometry.attributes.color);
  const color = hasColor ? new Float32Array(total * 4).fill(1) : null;
  const buckets = new Map(); // source material → { material, chunks }
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let base = 0;
  for (const { mesh, matrix } of parts){
    let g = mesh.geometry;
    if (!g.attributes.normal){ g = g.clone(); g.computeVertexNormals(); }
    const { position: P, normal: N, uv: U, color: C } = g.attributes;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < P.count; i++){
      v.fromBufferAttribute(P, i);
      if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i, v);
      v.applyMatrix4(matrix).toArray(position, (base + i) * 3);
      v.fromBufferAttribute(N, i).applyNormalMatrix(nm).toArray(normal, (base + i) * 3);
      if (U){ uv[(base + i) * 2] = U.getX(i); uv[(base + i) * 2 + 1] = U.getY(i); }
      if (C){ const k = (base + i) * 4; color[k] = C.getX(i); color[k + 1] = C.getY(i); color[k + 2] = C.getZ(i); if (C.itemSize > 3) color[k + 3] = C.getW(i); }
    }
    const mats = [].concat(mesh.material), index = g.index;
    const count = index ? index.count : P.count;
    const flip = matrix.determinant() < 0; // mirrored parts would be inside out
    const groups = Array.isArray(mesh.material) && g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }];
    for (const { start, count: n, materialIndex } of groups){
      const material = mats[materialIndex] || mats[0];
      const end = Math.min(count, start + n), size = Math.max(0, Math.floor((end - start) / 3) * 3);
      const out = new Uint32Array(size);
      for (let i = 0; i < size; i++){
        const k = flip && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i;
        out[i] = base + (index ? index.getX(start + k) : start + k);
      }
      if (!size) continue;
      if (!buckets.has(material)) buckets.set(material, []);
      buckets.get(material).push(out);
    }
    base += P.count;
  }

  const geometry = new THREE.BufferGeometry(), materials = [];
  let length = 0;
  buckets.forEach(chunks => chunks.forEach(c => { length += c.length; }));
  if (!length) throw new Error('no surface');
  const indices = new Uint32Array(length);
  let at = 0;
  buckets.forEach((chunks, material) => {
    const start = at;
    chunks.forEach(c => { indices.set(c, at); at += c.length; });
    geometry.addGroup(start, at - start, materials.length);
    materials.push(toStandard(material));
  });
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (color) geometry.setAttribute('color', new THREE.BufferAttribute(color, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  // Files use any unit (mm, inch, m): bring them to a common size.
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(longest) || longest <= 0) throw new Error('no surface');
  geometry.center();
  geometry.scale(MODEL_SIZE / longest, MODEL_SIZE / longest, MODEL_SIZE / longest);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return { geometry, materials, triangles: length / 3 };
}

// Parsed models by id. All copies in the scene share the geometry and textures.
const loaded = new Map(), loading = new Map();
export const getLoadedModel = (id) => loaded.get(id);
export function registerModel(id, model){ loaded.set(id, model); return model; }
export function ensureModel(id){
  if (loaded.has(id)) return Promise.resolve(loaded.get(id));
  if (!loading.has(id)){
    loading.set(id, getStoredModel(id)
      .then(rec => { if (!rec) throw new Error('model not found'); return parseModel(rec.files); })
      .then(model => registerModel(id, model))
      .finally(() => loading.delete(id)));
  }
  return loading.get(id);
}
