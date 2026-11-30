import { StoredImageRecord } from '../types/workspace';

const DB_NAME = 'vellum_media_v1';
const DB_VERSION = 1;
const STORE_NAME = 'images';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB

const memoryCache = new Map<string, StoredImageRecord>();

function openImageDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open image store.'));
  });
}

function generateImageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `img-${crypto.randomUUID().slice(0, 10)}`;
  }
  return `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function isSupportedImageFile(file: File): boolean {
  if (file.type && ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  return /\.(png|jpe?g|webp|gif|avif)$/i.test(file.name);
}

function inferMimeType(file: File): string {
  if (file.type && ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    return file.type.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.type.toLowerCase();
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/png';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read image data.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });
}

async function maybeOptimizeImageDataUrl(file: File, rawDataUrl: string, mimeType: string): Promise<string> {
  // Preserve animated GIFs and modest-sized images untouched
  if (mimeType === 'image/gif' || file.size <= 1.2 * 1024 * 1024) {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 2048;
      if (img.width <= maxDim && img.height <= maxDim && file.size <= 2.5 * 1024 * 1024) {
        resolve(rawDataUrl);
        return;
      }

      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const targetType = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      const compressed = canvas.toDataURL(targetType, 0.88);
      resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function saveImageFile(file: File): Promise<StoredImageRecord> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Unsupported image format. Use PNG, JPEG, WebP, GIF, or AVIF.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Image exceeds the 15 MB size limit.');
  }

  const mimeType = inferMimeType(file);
  const rawDataUrl = await readFileAsDataUrl(file);
  const dataUrl = await maybeOptimizeImageDataUrl(file, rawDataUrl, mimeType);

  const cleanName = (file.name || 'pasted-image.png')
    .replace(/\.[^.]+$/, '')
    .replace(/[\[\]()]/g, '')
    .trim() || 'image';

  const record: StoredImageRecord = {
    id: generateImageId(),
    name: cleanName,
    mimeType,
    dataUrl,
    createdAt: Date.now(),
  };

  memoryCache.set(record.id, record);

  const db = await openImageDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to store image locally.'));
  });

  return record;
}

export function getCachedImageRecord(id: string): StoredImageRecord | null {
  return memoryCache.get(id) ?? null;
}

export async function getImageRecord(id: string): Promise<StoredImageRecord | null> {
  const cached = memoryCache.get(id);
  if (cached) return cached;

  try {
    const db = await openImageDatabase();
    const record = await new Promise<StoredImageRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredImageRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read image.'));
    });
    if (record) {
      memoryCache.set(record.id, record);
    }
    return record;
  } catch {
    return null;
  }
}

export async function getImageMap(ids: string[]): Promise<Record<string, StoredImageRecord>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  const result: Record<string, StoredImageRecord> = {};
  if (uniqueIds.length === 0) return result;

  const missingIds: string[] = [];
  for (const id of uniqueIds) {
    const cached = memoryCache.get(id);
    if (cached) {
      result[id] = cached;
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length === 0) return result;

  try {
    const db = await openImageDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      for (const id of missingIds) {
        const req = store.get(id);
        req.onsuccess = () => {
          const rec = req.result as StoredImageRecord | undefined;
          if (rec) {
            memoryCache.set(rec.id, rec);
            result[rec.id] = rec;
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IndexedDB lookup failure gracefully
  }

  return result;
}

export async function getAllImageRecords(): Promise<StoredImageRecord[]> {
  try {
    const db = await openImageDatabase();
    const records = await new Promise<StoredImageRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredImageRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to list stored images.'));
    });
    for (const rec of records) {
      memoryCache.set(rec.id, rec);
    }
    return records;
  } catch {
    return Array.from(memoryCache.values());
  }
}

export async function restoreImageRecords(records: StoredImageRecord[]): Promise<void> {
  if (records.length === 0) return;

  for (const rec of records) {
    memoryCache.set(rec.id, rec);
  }

  try {
    const db = await openImageDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const rec of records) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to restore images.'));
    });
  } catch {
    // Ignore IndexedDB write error gracefully
  }
}

export async function deleteImageRecords(ids: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  for (const id of uniqueIds) {
    memoryCache.delete(id);
  }

  try {
    const db = await openImageDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of uniqueIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete images.'));
    });
  } catch {
    // Ignore IndexedDB delete failure gracefully
  }
}

/**
 * Deletes stored images that are no longer referenced by any note or template.
 * Only images older than the grace period are removed so that recent edits and
 * undo history are never invalidated.
 */
export async function pruneOrphanedImageRecords(
  referencedIds: Set<string>,
  gracePeriodMs = 24 * 60 * 60 * 1000
): Promise<number> {
  const records = await getAllImageRecords();
  const cutoff = Date.now() - gracePeriodMs;
  const orphanIds = records
    .filter((record) => !referencedIds.has(record.id) && record.createdAt <= cutoff)
    .map((record) => record.id);

  if (orphanIds.length === 0) return 0;
  await deleteImageRecords(orphanIds);
  return orphanIds.length;
}

export function extractVellumImageIds(markdown: string): string[] {
  const ids = new Set<string>();
  const regex = /vellum-img:\/\/([a-zA-Z0-9_-]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown || '')) !== null) {
    if (match[1]) ids.add(match[1]);
  }
  return Array.from(ids);
}
