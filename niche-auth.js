// Password + email helpers. Works in Workers and Node (WebCrypto only).
const enc = new TextEncoder();
export const ITER = 100000; // Workers caps PBKDF2 at 100k
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const normEmail = e => String(e || '').trim().toLowerCase();
export const validEmail = e => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
export function passwordProblem(p) {
  if (typeof p !== 'string' || p.length < 8) return 'Use at least 8 characters.';
  if (p.length > 200) return 'Password is too long.';
  if (!/[a-zA-Z]/.test(p) || !/[0-9]/.test(p)) return 'Use letters and numbers.';
  return '';
}

async function derive(pw, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}
export async function hashPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await derive(pw, salt, ITER))}`;
}
export function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
// stored may be null (Google-only or missing account): still burn the same time
export async function verifyPassword(pw, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') { await derive(String(pw || ''), new Uint8Array(16), ITER); return false; }
  const iter = Number(parts[1]); if (!(iter > 0 && iter <= ITER)) return false;
  return sameBytes(await derive(String(pw || ''), unb64(parts[2]), iter), unb64(parts[3]));
}
