const DB_NAME = 'LuxuryChristmasCardDB_v1';
const DB_VERSION = 1;

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (!window.indexedDB) {
      resolve(null);
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('photos')) {
        db.createObjectStore('photos', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('music')) {
        db.createObjectStore('music', { keyPath: 'id' });
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = () => resolve(null);
  });
  return dbPromise;
}

export async function savePhoto(dataUrl) {
  const db = await openDB();
  const id = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if (!db) return id;
  return new Promise((resolve) => {
    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').add({ id, data: dataUrl });
    tx.oncomplete = () => resolve(id);
    tx.onerror = () => resolve(id);
  });
}

export async function loadPhotos() {
  const db = await openDB();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction('photos', 'readonly');
    const req = tx.objectStore('photos').getAll();
    req.onsuccess = (e) => resolve(e.target.result || []);
    req.onerror = () => resolve([]);
  });
}

export async function deletePhoto(id) {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function clearAllPhotosFromDB() {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function saveMusicFile(blob) {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction('music', 'readwrite');
    tx.objectStore('music').put({ id: 'bgm', data: blob });
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadMusicFile() {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction('music', 'readonly');
    const req = tx.objectStore('music').get('bgm');
    req.onsuccess = (e) => resolve(e.target.result ? e.target.result.data : null);
    req.onerror = () => resolve(null);
  });
}

export async function clearMusicFile() {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction('music', 'readwrite');
    tx.objectStore('music').delete('bgm');
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
