// Run from the project root: node --test tests/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FALLBACK_INTRO,
  USE_CASE_TAGS,
  featureAnswer,
  featuresAsText,
  orderFeatures,
  readTags,
  safeIntro,
  tagLabels,
  tagsForModel,
} from '../js/use-case-tags.js';
import { shownFeatureLabels, topicsLabel } from '../js/dashboard-view.js';

// Same shape as product_specs in supabase/milestone-6.sql, out of order on purpose.
const SPECS = [
  { feature_key: 'pu_wheels', customer_label: 'PU wheels for hard floors.', usage_tags: ['floor', 'mobility'], position: 4 },
  { feature_key: 'seat_height', customer_label: 'Seat height 50 to 66 cm.', usage_tags: ['height'], position: 1 },
  { feature_key: 'metal_base', customer_label: 'Five-leg metal base.', usage_tags: ['stability', 'user_weight', 'mobility'], position: 3 },
  { feature_key: 'max_user_weight', customer_label: 'Up to 400 lb.', usage_tags: ['user_weight'], position: 2 },
  { feature_key: 'package', customer_label: 'Ships in a box.', usage_tags: ['assembly'], position: 9 },
];

const keys = (answer) => answer.features.map((feature) => feature.feature_key);

test('features are ordered by position', () => {
  assert.deepEqual(orderFeatures(SPECS).map((spec) => spec.feature_key),
    ['seat_height', 'max_user_weight', 'metal_base', 'pu_wheels', 'package']);
});

test('one tag shows only the features that carry it', () => {
  const answer = featureAnswer(SPECS, ['height']);
  assert.equal(answer.matched, true);
  assert.deepEqual(keys(answer), ['seat_height']);
});

test('several tags show each matching feature once, in table order', () => {
  const answer = featureAnswer(SPECS, ['mobility', 'floor', 'user_weight']);
  assert.deepEqual(keys(answer), ['max_user_weight', 'metal_base', 'pu_wheels']);
});

test('the same tags always give the same features, whatever their order', () => {
  assert.deepEqual(featureAnswer(SPECS, ['floor', 'height']), featureAnswer(SPECS, ['height', 'floor']));
});

test('no tag shows every feature and says there was no match', () => {
  const answer = featureAnswer(SPECS, []);
  assert.equal(answer.matched, false);
  assert.equal(answer.features.length, SPECS.length);
});

test('a tag no feature carries counts as no match', () => {
  const answer = featureAnswer(SPECS, ['carrying']);
  assert.equal(answer.matched, false);
  assert.deepEqual(answer.tags, ['carrying']);
});

test('unknown and repeated tags are dropped', () => {
  assert.deepEqual(readTags(['floor', 'price', 'floor', 'height']), ['height', 'floor']);
  assert.deepEqual(readTags(null), []);
  assert.deepEqual(featureAnswer(SPECS, ['made_up']).tags, []);
});

test('the shown features keep the label the customer saw', () => {
  assert.deepEqual(featureAnswer(SPECS, ['height']).features,
    [{ feature_key: 'seat_height', label: 'Seat height 50 to 66 cm.' }]);
});

test('the model gets every tag with a description', () => {
  const sent = tagsForModel();
  assert.deepEqual(sent.map((item) => item.tag), Object.keys(USE_CASE_TAGS));
  assert.ok(sent.every((item) => item.description.length > 10));
});

test('an intro that decides for the customer is replaced', () => {
  for (const text of [
    'The stool fits your setup.',
    'It does not fit a desk that high.',
    'This stool suits you well.',
    'It is perfect for barbers.',
    'I recommend ordering it.',
    'It will help with your back pain.',
    'Good posture all day.',
    'We can offer a replacement.',
  ]) {
    assert.equal(safeIntro(text), FALLBACK_INTRO, text);
  }
});

test('a factual intro is kept, and an empty one is replaced', () => {
  const text = 'You mentioned a tiled floor, so the wheels are worth a look. Look at the details below and decide for yourself.';
  assert.equal(safeIntro(text), text);
  assert.equal(safeIntro(''), FALLBACK_INTRO);
  assert.equal(safeIntro(undefined), FALLBACK_INTRO);
});

test('the saved text has the intro and one line per feature', () => {
  const text = featuresAsText('Intro.', [{ feature_key: 'a', label: 'One.' }, { feature_key: 'b', label: 'Two.' }]);
  assert.equal(text, 'Intro.\n- One.\n- Two.');
});

test('the dashboard names the topics and the features shown', () => {
  assert.deepEqual(tagLabels(['floor', 'height']), ['Height', 'Floor']);
  assert.equal(topicsLabel(['floor', 'mobility']), 'Floor, Moving around');
  assert.equal(topicsLabel([]), 'None found');
  assert.equal(topicsLabel(null), 'None found');
  assert.deepEqual(shownFeatureLabels([{ label: 'One.' }, { label: '' }, null]), ['One.']);
  assert.deepEqual(shownFeatureLabels(null), []);
});
