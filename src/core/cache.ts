import type { Profile } from './people';

const DB = 'starstruck';
const STORE = 'profiles';
const TTL = 7 * 86_400_000;

type Entry = { at: number; profile: Profile };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Remembers looked-up profiles for a week, so an interrupted run picks up where it
 * stopped. Everything here is best effort: private windows may refuse storage.
 */
export const profileCache = {
  async read(ids: string[]): Promise<Map<string, Profile>> {
    const out = new Map<string, Profile>();
    try {
      const db = await open();
      const store = db.transaction(STORE).objectStore(STORE);
      await Promise.all(
        ids.map(
          (id) =>
            new Promise<void>((resolve) => {
              const req = store.get(id);
              req.onsuccess = () => {
                const e = req.result as Entry | undefined;
                if (e && Date.now() - e.at < TTL) out.set(id, e.profile);
                resolve();
              };
              req.onerror = () => resolve();
            }),
        ),
      );
      db.close();
    } catch {
      /* no storage, no cache */
    }
    return out;
  },

  async write(profiles: Map<string, Profile>): Promise<void> {
    try {
      const db = await open();
      const tx = db.transaction(STORE, 'readwrite');
      for (const [id, profile] of profiles) tx.objectStore(STORE).put({ at: Date.now(), profile }, id);
      await new Promise<void>((resolve) => {
        tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
      });
      db.close();
    } catch {
      /* no storage, no cache */
    }
  },

  async clear(): Promise<void> {
    try {
      const db = await open();
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      await new Promise<void>((resolve) => {
        tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
      });
      db.close();
    } catch {
      /* nothing stored */
    }
  },
};
