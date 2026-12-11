// Verifies the Cloudflare Access token (Cf-Access-Jwt-Assertion header).
// Cloudflare Access already blocks strangers (email code login); this check makes sure
// nobody can reach the Worker directly by going around Access.

const certCache = new Map(); // teamDomain -> { keys, fetchedAt }
const CERT_TTL_MS = 60 * 60 * 1000;

function b64urlToBytes(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodePart(part) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));
}

async function getKeys(teamDomain, fetchImpl, force = false) {
  const cached = certCache.get(teamDomain);
  if (!force && cached && Date.now() - cached.fetchedAt < CERT_TTL_MS) return cached.keys;
  const res = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error('certs fetch failed: ' + res.status);
  const { keys } = await res.json();
  certCache.set(teamDomain, { keys, fetchedAt: Date.now() });
  return keys;
}

/**
 * Returns the verified token payload or throws.
 * @param {string} token
 * @param {{teamDomain:string, aud:string, fetchImpl?:typeof fetch, now?:number}} opts
 */
export async function verifyAccessJwt(token, { teamDomain, aud, fetchImpl = fetch, now = Date.now() }) {
  if (!token) throw new Error('no token');
  if (!teamDomain || !aud) throw new Error('Access is not configured');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('bad token');
  const header = decodePart(parts[0]);
  const payload = decodePart(parts[1]);
  if (header.alg !== 'RS256') throw new Error('bad alg');

  let keys = await getKeys(teamDomain, fetchImpl);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getKeys(teamDomain, fetchImpl, true); // keys rotated
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new Error('unknown key');

  const key = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]),
    new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('bad signature');

  const sec = Math.floor(now / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < sec) throw new Error('expired');
  if (typeof payload.nbf === 'number' && payload.nbf > sec + 60) throw new Error('not yet valid');
  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.includes(aud)) throw new Error('wrong audience');
  if (payload.iss && payload.iss !== `https://${teamDomain}`) throw new Error('wrong issuer');
  if (!payload.email) throw new Error('no email');
  return payload;
}

export function _clearCertCache() { certCache.clear(); }
