/**
 * IndexedDB offline storage helper for mountain herbs and mushrooms queue
 */

export interface OfflineQueueItem {
  id: string;
  timestamp: number;
  memo: string;
  images: Array<{
    slotId: number;
    label: string;
    data: string;
    mimeType: string;
  }>;
  habitatTags?: string[];
  sizeScale?: string;
  growthStage?: string;
  sensoryNotes?: {
    scent?: string;
    sap?: string;
    texture?: string;
  };
  analyzed?: boolean;
  result?: any;
}

const DB_NAME = 'MountainHerbsAI_DB';
const DB_VERSION = 1;
const STORE_NAME = 'offline_queue';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      return reject(new Error('IndexedDB not supported in this environment'));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: any) => {
      const db = event.target.result as IDBDatabase;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = (event: any) => {
      resolve(event.target.result);
    };

    request.onerror = (event: any) => {
      reject(event.target.error || new Error('Failed to open IndexedDB'));
    };
  });
}

// Fallback using localStorage if IndexedDB has issues
const LOCAL_STORAGE_KEY = 'mountain_herbs_offline_queue_fallback';

function getLocalStorageQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

function saveLocalStorageQueue(items: OfflineQueueItem[]): { saved: boolean; prunedCount: number } {
  const working = [...items];
  let prunedCount = 0;

  while (working.length >= 0) {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(working));
      if (prunedCount > 0) {
        console.warn(
          `[오프라인 저장 최적화] localStorage 용량 초과(QuotaExceededError)로 오래된 임시 보관 항목 ${prunedCount}건을 안전하게 정리했습니다.`
        );
      }
      return { saved: true, prunedCount };
    } catch (e) {
      if (isQuotaExceededError(e) && working.length > 1) {
        working.pop(); // Drop oldest item (array is sorted newest first)
        prunedCount += 1;
        continue;
      }
      console.warn('localStorage quota exceeded for fallback', e);
      return { saved: false, prunedCount };
    }
  }

  return { saved: false, prunedCount };
}

export async function addToOfflineQueue(item: OfflineQueueItem): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB put failed, falling back to localStorage', err);
    const list = getLocalStorageQueue().filter(i => i.id !== item.id);
    list.unshift(item);
    saveLocalStorageQueue(list);
  }
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  try {
    const db = await openDatabase();
    return await new Promise<OfflineQueueItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const results = (req.result || []) as OfflineQueueItem[];
        // Sort newest first
        results.sort((a, b) => b.timestamp - a.timestamp);
        resolve(results);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB getAll failed, falling back to localStorage', err);
    return getLocalStorageQueue();
  }
}

export async function deleteFromOfflineQueue(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB delete failed, falling back to localStorage', err);
    const list = getLocalStorageQueue().filter(i => i.id !== id);
    saveLocalStorageQueue(list);
  }
}

export async function clearOfflineQueue(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB clear failed, falling back to localStorage', err);
    saveLocalStorageQueue([]);
  }
}

export async function updateQueueItem(item: OfflineQueueItem): Promise<void> {
  await addToOfflineQueue(item);
}
