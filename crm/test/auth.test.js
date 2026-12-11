import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyAccessJwt, _clearCertCache } from '../src/auth.js';

const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

async function setup() {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' };
  const sign = async (payload, kid = 'k1') => {
    const head = enc({ alg: 'RS256', kid }) + '.' + enc(payload);
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(head));
    return head + '.' + Buffer.from(sig).toString('base64url');
  };
  const fetchImpl = async () => new Response(JSON.stringify({ keys: [jwk] }));
  return { sign, fetchImpl };
}
const opts = (fetchImpl) => ({ teamDomain: 'team.cloudflareaccess.com', aud: 'AUD1', fetchImpl });
const good = () => ({ email: 'a@b.pl', aud: ['AUD1'], iss: 'https://team.cloudflareaccess.com', exp: Math.floor(Date.now() / 1000) + 600 });

test('accepts a valid Access token', async () => {
  _clearCertCache(); const { sign, fetchImpl } = await setup();
  const p = await verifyAccessJwt(await sign(good()), opts(fetchImpl));
  assert.equal(p.email, 'a@b.pl');
});
test('rejects wrong audience, expired, tampered and unknown key', async () => {
  _clearCertCache(); const { sign, fetchImpl } = await setup();
  await assert.rejects(verifyAccessJwt(await sign({ ...good(), aud: ['OTHER'] }), opts(fetchImpl)), /audience/);
  await assert.rejects(verifyAccessJwt(await sign({ ...good(), exp: 1 }), opts(fetchImpl)), /expired/);
  const t = await sign(good()); const parts = t.split('.');
  parts[1] = enc({ ...good(), email: 'evil@x.com' });
  await assert.rejects(verifyAccessJwt(parts.join('.'), opts(fetchImpl)), /signature/);
  await assert.rejects(verifyAccessJwt(await sign(good(), 'nope'), opts(fetchImpl)), /unknown key/);
  await assert.rejects(verifyAccessJwt('', opts(fetchImpl)), /no token/);
});
test('refuses when Access is not configured', async () => {
  await assert.rejects(verifyAccessJwt('a.b.c', { teamDomain: '', aud: '' }), /not configured/);
});
