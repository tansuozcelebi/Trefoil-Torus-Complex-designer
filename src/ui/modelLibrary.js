// "My Models" group of the shape library: import GLB, GLTF, FBX, OBJ, STL and PLY
// files with the file picker or by dropping them anywhere on the page. They are
// stored in this browser; clicking one adds a copy to the scene.
import { MODEL_EXTENSIONS, extensionOf, groupModelFiles, parseModel, registerModel } from '../objects/models.js';
import { listModels, saveModel, deleteModel } from '../core/modelStore.js';
import { createPresetThumbnail } from './scenePanel.js';

const COLOR = '#c792ff';
const formatSize = (b) => b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`;

export function setupModelLibrary({ L, css, el, isOpen, setOpen, rerender, addModel, openPanel }){
  let models = [], status = { text: '', ok: true }, busy = false;
  const setStatus = (text, ok = true) => { status = { text, ok }; rerender(); };

  const picker = document.createElement('input');
  picker.type = 'file';
  picker.multiple = true;
  picker.id = 'tc-model-input';
  picker.style.display = 'none';
  // iOS greys out files whose extension it doesn't know, so it gets no filter.
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios) picker.accept = [...MODEL_EXTENSIONS, 'mtl', 'bin', 'png', 'jpg', 'jpeg', 'webp', 'tga', 'bmp'].map(e => '.' + e).join(',');
  document.body.appendChild(picker);
  picker.addEventListener('change', () => { const files = [...picker.files]; picker.value = ''; importFiles(files); });

  async function importFiles(files){
    if (busy || !files.length) return;
    busy = true;
    setOpen(true);
    const notes = [];
    const { models: groups, unsupported } = groupModelFiles(files);
    unsupported.forEach(f => notes.push(`⚠ ${f.name}: ${L('unsupported')}`));
    let added = 0;
    for (const { main, files: parts } of groups){
      setStatus(`${L('importing')} ${main.name}`);
      await new Promise(r => setTimeout(r, 30)); // let the message appear before the heavy work
      try {
        const stored = parts.map(f => ({ name: f.name, blob: f }));
        const model = await parseModel(stored);
        const size = parts.reduce((n, f) => n + f.size, 0);
        // The same file again replaces the old entry (e.g. now with its textures).
        const old = models.find(m => m.files[0].name === main.name && m.files[0].blob.size === main.size);
        const id = old ? old.id : (crypto.randomUUID ? crypto.randomUUID() : `m${Date.now()}${Math.random().toString(36).slice(2)}`);
        registerModel(id, model);
        const record = {
          id, name: main.name.replace(/\.[^.]+$/, ''), ext: extensionOf(main.name), size, added: old ? old.added : Date.now(),
          files: stored, triangles: model.triangles,
          thumb: await createPresetThumbnail({ type: 'Model', params: { modelId: id, originalMaterial: model.original } })
        };
        if (!await saveModel(record)) notes.push(`⚠ ${main.name}: ${L('notStored')}`);
        if (model.missing.length) notes.push(`⚠ ${main.name}: ${L('missingFiles')} ${model.missing.join(', ')}`);
        added++;
      } catch (e){
        console.warn('Model import failed', main.name, e);
        notes.push(`⚠ ${main.name}: ${L('modelFailed')}${e?.missing ? `. ${L('missingFiles')} ${e.missing.join(', ')}` : ''}`);
      }
    }
    models = await listModels();
    busy = false;
    if (added) notes.unshift(`✓ ${L('added')}: ${added}`);
    setStatus(notes.join('\n'), notes.every(n => n.startsWith('✓')));
  }

  // ---- drop anywhere on the page ------------------------------------------
  const veil = el('div', `position:fixed; inset:12px; z-index:4000; display:none; align-items:center; justify-content:center; pointer-events:none; border:2px dashed ${COLOR}; border-radius:16px; background:rgba(20,14,32,0.72); color:#fff; font-size:18px; font-weight:700; text-align:center;`);
  veil.id = 'tc-drop-veil';
  document.body.appendChild(veil);
  const hasFiles = (e) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
  const veiled = (on) => { if (on) veil.textContent = L('dropNow'); veil.style.display = on ? 'flex' : 'none'; };
  window.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; veiled(true); });
  window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) veiled(false); });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    veiled(false);
    const files = [...e.dataTransfer.files];
    openPanel();
    importFiles(files);
  });

  // ---- the group in the panel ----------------------------------------------
  function card(m){
    const row = el('div', 'display:flex; align-items:center; border-top:1px solid rgba(255,255,255,0.06);');
    const add = el('button', 'flex:1; min-width:0; display:flex; align-items:center; gap:10px; padding:6px 10px; border:none; background:transparent; color:inherit; cursor:pointer; text-align:left;');
    add.dataset.model = m.id;
    if (m.thumb){
      const img = el('img', 'width:56px; height:42px; object-fit:contain; border-radius:6px; background:rgba(255,255,255,0.05); flex:none;');
      img.src = m.thumb; img.alt = '';
      add.appendChild(img);
    }
    const text = el('div', 'min-width:0;');
    text.appendChild(el('div', 'font-weight:600; font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', m.name));
    text.appendChild(el('div', 'font-size:11.5px; opacity:0.6; margin-top:1px;', `${m.ext.toUpperCase()} · ${formatSize(m.size)} · ▲ ${m.triangles.toLocaleString()}`));
    add.appendChild(text);
    add.addEventListener('click', async () => {
      try { await addModel(m); }
      catch (e){ console.warn(e); setStatus(`⚠ ${m.name}: ${L('modelFailed')}`, false); }
    });
    const del = el('button', 'padding:8px 12px; border:none; background:transparent; color:#ff8f8f; cursor:pointer; font-size:14px;', '✕');
    del.title = L('removeModel'); del.setAttribute('aria-label', `${L('removeModel')} ${m.name}`);
    del.addEventListener('click', async () => {
      if (!confirm(`${m.name}\n${L('removeModel')}`)) return;
      await deleteModel(m.id); // copies already in the scene stay
      models = await listModels();
      setStatus('');
    });
    row.append(add, del);
    return row;
  }

  function element(){
    const box = el('div', css.group(COLOR));
    const head = el('button', css.head);
    head.append(el('span', `font-weight:700; color:${COLOR};`, L('myModels')), el('span', css.badge, String(models.length)), el('span', 'opacity:0.6; font-size:10px;', isOpen() ? '▲' : '▼'));
    head.addEventListener('click', () => { setOpen(!isOpen()); rerender(); });
    box.appendChild(head);
    if (!isOpen()) return box;
    const zone = el('div', `margin:0 10px 8px; padding:10px; border:1px dashed ${COLOR}88; border-radius:8px; text-align:center;`);
    const pick = el('button', css.action(true), '+ ' + L('chooseFiles'));
    pick.disabled = busy;
    pick.addEventListener('click', () => picker.click());
    zone.append(pick, el('div', 'margin-top:6px; font-size:11.5px; opacity:0.65;', L('dropHint')));
    box.appendChild(zone);
    if (status.text){
      const s = el('div', `margin:0 10px 8px; font-size:11.5px; white-space:pre-wrap; overflow-wrap:anywhere; color:${status.ok ? '#7fe8cf' : '#ffb27f'};`, status.text);
      s.className = 'tc-models-status';
      s.setAttribute('role', 'status');
      box.appendChild(s);
    }
    models.forEach(m => box.appendChild(card(m)));
    if (models.length) box.appendChild(el('div', 'padding:6px 10px 8px; font-size:11px; opacity:0.5; border-top:1px solid rgba(255,255,255,0.06);', L('storedHere')));
    return box;
  }

  listModels().then(list => { models = list; if (list.length) rerender(); });
  return { element, importFiles };
}
