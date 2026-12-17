import type { AppData } from '../types';

const DB_NAME = 'modlab';
const STORE_NAME = 'app';
const KEY = 'state';
const LS_KEY = 'modlab.state.v1';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB is not available'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not open database'));
    });
  }
  return dbPromise;
}

export async function loadAppData(): Promise<AppData | null> {
  try {
    const db = await openDatabase();
    const stored = await new Promise<AppData | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).get(KEY);
      request.onsuccess = () => resolve((request.result as AppData | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
    if (stored) return stored;
  } catch {
    // Fall through to localStorage when IndexedDB is blocked.
  }
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as AppData) : null;
  } catch {
    return null;
  }
}

export async function saveAppData(data: AppData): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return;
  } catch {
    // Fall back to localStorage if IndexedDB is unavailable.
  }
  localStorage.setItem(LS_KEY, JSON.stringify(data));
}
