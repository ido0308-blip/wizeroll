// Run from the project root: node --test tests/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { videoEmbedUrl, youTubeId } from '../js/media.js';
import { SEAT_HEIGHT, clampSeatHeight } from '../js/stool-dimensions.js';

const ID = 'dQw4w9WgXcQ';

test('reads the video id from the common YouTube link forms', () => {
  assert.equal(youTubeId(`https://www.youtube.com/watch?v=${ID}`), ID);
  assert.equal(youTubeId(`https://www.youtube.com/watch?v=${ID}&t=10s`), ID);
  assert.equal(youTubeId(`https://youtu.be/${ID}?si=abc`), ID);
  assert.equal(youTubeId(`https://www.youtube.com/embed/${ID}`), ID);
  assert.equal(youTubeId(`https://youtube.com/shorts/${ID}`), ID);
  assert.equal(youTubeId(`  https://m.youtube.com/watch?v=${ID}  `), ID);
});

test('rejects empty, foreign and malformed links', () => {
  assert.equal(youTubeId(''), null);
  assert.equal(youTubeId(undefined), null);
  assert.equal(youTubeId(ID), null);
  assert.equal(youTubeId(`https://vimeo.com/watch?v=${ID}`), null);
  assert.equal(youTubeId(`https://evil.example/youtube.com/watch?v=${ID}`), null);
  assert.equal(youTubeId('https://www.youtube.com/watch?v=short'), null);
  assert.equal(youTubeId('https://www.youtube.com/watch?v="><script>x'), null);
  assert.equal(youTubeId(`javascript:alert(1)//youtu.be/${ID}`), null);
});

test('builds the privacy-enhanced embed address', () => {
  assert.equal(
    videoEmbedUrl(`https://youtu.be/${ID}`),
    `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&playsinline=1`,
  );
  assert.equal(videoEmbedUrl(''), null);
});

test('keeps the 3D seat height inside the real range', () => {
  assert.equal(clampSeatHeight(58), 58);
  assert.equal(clampSeatHeight('61.6'), 62);
  assert.equal(clampSeatHeight(40), SEAT_HEIGHT.min);
  assert.equal(clampSeatHeight(90), SEAT_HEIGHT.max);
  assert.equal(clampSeatHeight(''), SEAT_HEIGHT.start);
  assert.equal(clampSeatHeight('high'), SEAT_HEIGHT.start);
});
