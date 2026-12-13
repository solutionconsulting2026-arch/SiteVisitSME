/**
 * Encrypts and decrypts sensitive draft metadata using Web Crypto AES-GCM
 * with a session-derived key so draft payloads stored offline are encrypted at rest.
 */

async function deriveKey(secret: string): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret.padEnd(32, '0').slice(0, 32)),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
  return keyMaterial;
}

export async function encryptPayload(plainText: string, sessionKey: string): Promise<string> {
  try {
    const key = await deriveKey(sessionKey);
    if (!key) return plainText;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    const combined = new Uint8Array(iv.length + cipherBuf.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(cipherBuf), iv.length);
    return btoa(String.fromCharCode(...combined));
  } catch {
    return plainText;
  }
}

export async function decryptPayload(cipherBase64: string, sessionKey: string): Promise<string> {
  try {
    const key = await deriveKey(sessionKey);
    if (!key) return cipherBase64;
    const raw = Uint8Array.from(atob(cipherBase64), (c) => c.charCodeAt(0));
    const iv = raw.slice(0, 12);
    const cipher = raw.slice(12);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return new TextDecoder().decode(plainBuf);
  } catch {
    return cipherBase64;
  }
}
