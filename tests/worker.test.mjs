import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifyStripeSig, ytTrack } from '../worker.js';

test('stripe webhook signature', async () => {
  const raw = '{"id":"evt_1"}', t = 1700000000, sec = 'whsec_test';
  const v1 = createHmac('sha256', sec).update(`${t}.${raw}`).digest('hex');
  assert.equal(await verifyStripeSig(raw, `t=${t},v1=${v1}`, sec, t * 1000), true);
  assert.equal(await verifyStripeSig(raw + ' ', `t=${t},v1=${v1}`, sec, t * 1000), false);
  assert.equal(await verifyStripeSig(raw, `t=${t},v1=${v1}`, sec, (t + 600) * 1000), false);
  assert.equal(await verifyStripeSig(raw, '', sec), false);
});
test('ytTrack builds a playable YouTube track', () => {
  const t = ytTrack({ vid: 'dQw4w9WgXcQ', t: 'Song', a: '', ch: 'Chan' });
  assert.deepEqual([t.id, t.yt, t.a], ['ytdQw4w9WgXcQ', 'dQw4w9WgXcQ', 'Chan']);
  assert.match(t.art, /^https:\/\/i\.ytimg\.com\/vi\/dQw4w9WgXcQ\//);
});
