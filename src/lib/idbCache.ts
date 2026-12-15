import { Category, Transaction } from "@/types/ledger";

const DB_NAME = "jr_ledger_idb_v1";
const DB_VERSION = 1;
const STORE_NAME = "kv";

export interface CachedUserSnapshot {
  userId: string;
  categories: Category[];
  transactions: Transaction[];
  lastSyncAt: string;
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export const idbCache = {
  async loadSnapshot(userId: string): Promise<CachedUserSnapshot | null> {
    const db = await openDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(`snapshot:${userId}`);
        req.onsuccess = () => {
          const val = req.result as CachedUserSnapshot | undefined;
          resolve(val && Array.isArray(val.transactions) ? val : null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  },

  async saveSnapshot(snapshot: CachedUserSnapshot): Promise<void> {
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.put(snapshot, `snapshot:${snapshot.userId}`);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async clearSnapshot(userId: string): Promise<void> {
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(`snapshot:${userId}`);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },
};
