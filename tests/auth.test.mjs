import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../niche-auth.js';

test('normEmail + validEmail', () => {
  assert.equal(A.normEmail('  Me@Ex.COM '), 'me@ex.com');
  assert.ok(A.validEmail('a@b.co'));
  for (const bad of ['', 'a@b', 'no at.com', 'a b@c.com', 'x'.repeat(250) + '@b.com']) assert.ok(!A.validEmail(bad), bad);
});
test('passwordProblem', () => {
  assert.match(A.passwordProblem('short1'), /8 characters/);
  assert.match(A.passwordProblem('allletters'), /letters and numbers/);
  assert.match(A.passwordProblem('x1'.repeat(101)), /too long/);
  assert.equal(A.passwordProblem('goodpass1'), '');
});
test('hashPassword: salted PBKDF2, verify ok/bad', async () => {
  const h1 = await A.hashPassword('goodpass1'), h2 = await A.hashPassword('goodpass1');
  assert.match(h1, /^pbkdf2\$100000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.notEqual(h1, h2, 'salt differs');
  assert.ok(!h1.includes('goodpass1'));
  assert.equal(await A.verifyPassword('goodpass1', h1), true);
  assert.equal(await A.verifyPassword('goodpass2', h1), false);
  assert.equal(await A.verifyPassword('goodpass1', null), false);
  assert.equal(await A.verifyPassword('goodpass1', 'pbkdf2$999999999$AA==$AA=='), false);
});
test('sameBytes', () => {
  assert.ok(A.sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2])));
  assert.ok(!A.sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 3])));
  assert.ok(!A.sameBytes(new Uint8Array([1]), new Uint8Array([1, 2])));
});
