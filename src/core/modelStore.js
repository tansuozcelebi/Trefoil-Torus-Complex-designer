// Imported 3D models, kept in this browser (IndexedDB) with their original files:
//   { id, name, ext, size, added, files: [{ name, blob }], thumb, triangles, original }
// Nothing is uploaded. If the browser offers no storage (some private windows)
// the models last until the page is closed.
const memory = new Map();
let dbPromise = null;

function open(){
  return dbPromise || (dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open('tc-models', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('models', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function run(mode, fn){
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('models', mode);
    const req = fn(tx.objectStore('models'));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error || req.error);
  });
}

export async function listModels(){
  let saved = [];
  try { saved = await run('readonly', s => s.getAll()); } catch(e) {}
  return [...saved, ...memory.values()].sort((a, b) => a.added - b.added);
}
export async function getStoredModel(id){
  if (memory.has(id)) return memory.get(id);
  try { return await run('readonly', s => s.get(id)); } catch(e) { return undefined; }
}
// Resolves to false when the model could only be kept for this visit.
export async function saveModel(record){
  try {
    await run('readwrite', s => s.put(record));
    // Ask the browser not to clear the library when disk space runs low.
    try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch(e) {}
    return true;
  } catch(e) {
    console.warn('Model could not be stored', e);
    memory.set(record.id, record);
    return false;
  }
}
export async function deleteModel(id){
  if (memory.delete(id)) return;
  await run('readwrite', s => s.delete(id));
}
