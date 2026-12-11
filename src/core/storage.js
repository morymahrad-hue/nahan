/* ============================================================================
 * Encrypted backups + quota-aware persistence helpers
 * ========================================================================== */

import { APP } from '../config.js';
import { exportData, applyBackup, getState, replaceState } from './store.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

async function deriveKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function b64(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))); }
function unb64(s) { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }

export async function encryptBackup(passphrase, { includeSecrets = true } = {}) {
  const data = exportData({ includeSecrets });
  const plaintext = enc.encode(JSON.stringify({ app: 'moradpour', version: APP.version, data }));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return JSON.stringify({
    format: 'moradpour-encrypted-v1',
    kdf: 'PBKDF2-SHA256-120000',
    cipher: 'AES-GCM-256',
    salt: b64(salt),
    iv: b64(iv),
    payload: b64(cipher),
    createdAt: Date.now(),
  }, null, 2);
}

export async function decryptBackup(passphrase, text) {
  const obj = typeof text === 'string' ? JSON.parse(text) : text;
  if (obj.format !== 'moradpour-encrypted-v1') throw new Error('قالب فایل رمزنگاری‌شده معتبر نیست.');
  const key = await deriveKey(passphrase, unb64(obj.salt));
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(obj.iv) }, key, unb64(obj.payload));
  const parsed = JSON.parse(dec.decode(plain));
  return parsed.data;
}

export function exportPlain({ includeSecrets = false } = {}) {
  const data = exportData({ includeSecrets });
  data.meta.lastBackup = Date.now();
  return JSON.stringify(data, null, 2);
}

export function restoreFromObject(obj) {
  return applyBackup(obj);
}

/** Estimate localStorage usage for our key. */
export function storageUsage() {
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k) || '';
      bytes += (k.length + v.length) * 2;
    }
  } catch { /* noop */ }
  const ourRaw = localStorage.getItem(APP.storageKey) || '';
  return { totalBytes: bytes, ourBytes: ourRaw.length * 2, quotaEstimate: 5 * 1024 * 1024 };
}
