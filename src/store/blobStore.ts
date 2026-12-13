import { del, get, keys, set } from 'idb-keyval';

const BLOB_PREFIX = 'sv-blob:';

export async function savePhotoBlob(key: string, blob: Blob): Promise<void> {
  await set(`${BLOB_PREFIX}${key}`, blob);
}

export async function loadPhotoBlob(key: string): Promise<Blob | undefined> {
  return get<Blob>(`${BLOB_PREFIX}${key}`);
}

export async function deletePhotoBlob(key: string): Promise<void> {
  await del(`${BLOB_PREFIX}${key}`);
}

export async function clearAllPhotoBlobs(): Promise<void> {
  const allKeys = await keys();
  await Promise.all(
    allKeys
      .filter((k) => typeof k === 'string' && k.startsWith(BLOB_PREFIX))
      .map((k) => del(k))
  );
}
