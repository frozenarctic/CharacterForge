(function () {
  'use strict';
  const DB_NAME = 'human-id-atlas-assets';
  const STORE_NAME = 'backgrounds';
  const memory = new Map();

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const request = window.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Cannot open asset database'));
    });
  }

  async function put(id, dataUrl) {
    memory.set(id, dataUrl);
    try {
      const db = await openDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(dataUrl, id);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      db.close();
    } catch (_) {}
  }

  async function get(id) {
    if (memory.has(id)) return memory.get(id);
    try {
      const db = await openDatabase();
      const value = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).get(id);
        request.onsuccess = () => resolve(request.result || '');
        request.onerror = () => reject(request.error);
      });
      db.close();
      if (value) memory.set(id, value);
      return value || '';
    } catch (_) {
      return '';
    }
  }

  async function remove(id) {
    memory.delete(id);
    try {
      const db = await openDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (_) {}
  }

  window.CharacterBackgroundStore = {put, get, remove};
})();
