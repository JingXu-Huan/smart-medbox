/**
 * Same-origin IndexedDB persistence for the virtual device's 72-hour JWT credential.
 * Keeps device JWT completely out of URLs, BroadcastChannel, localStorage, and logs,
 * and ensures an older renewal response can never overwrite a newer credential in the same epoch.
 */

export interface StoredDeviceCredential {
  deviceId: string;
  bindingEpoch: number;
  accessToken: string;
  expiresAt: string;
  deviceFingerprint: string;
}

const DB_NAME = "smart-medbox-device-auth-v1";
const STORE_NAME = "credentials";
const ACTIVE_KEY = "active";

let fallbackMemory: StoredDeviceCredential | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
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

export function shouldOverwriteCredential(
  existing: StoredDeviceCredential | null,
  incoming: StoredDeviceCredential,
): boolean {
  if (!existing) return true;
  if (existing.deviceId !== incoming.deviceId) return true;
  if (incoming.bindingEpoch > existing.bindingEpoch) return true;
  if (incoming.bindingEpoch < existing.bindingEpoch) return false;
  const existingExp = Date.parse(existing.expiresAt);
  const incomingExp = Date.parse(incoming.expiresAt);
  if (!Number.isFinite(existingExp) || !Number.isFinite(incomingExp)) return true;
  return incomingExp >= existingExp;
}

export async function loadDeviceCredential(): Promise<StoredDeviceCredential | null> {
  const db = await openDb();
  if (!db) return fallbackMemory;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
      req.onsuccess = () => {
        const val = req.result as StoredDeviceCredential | undefined;
        resolve(val ?? null);
      };
      req.onerror = () => resolve(fallbackMemory);
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      db.close();
      resolve(fallbackMemory);
    }
  });
}

export async function saveDeviceCredential(
  credential: StoredDeviceCredential,
): Promise<boolean> {
  if (!shouldOverwriteCredential(fallbackMemory, credential)) {
    return false;
  }
  fallbackMemory = credential;
  const db = await openDb();
  if (!db) return true;

  return new Promise((resolve) => {
    let written = false;
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(ACTIVE_KEY);
      getReq.onsuccess = () => {
        const existing = (getReq.result as StoredDeviceCredential | undefined) ?? null;
        if (shouldOverwriteCredential(existing, credential)) {
          store.put(credential, ACTIVE_KEY);
          written = true;
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(written);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function clearDeviceCredential(): Promise<void> {
  fallbackMemory = null;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(ACTIVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
