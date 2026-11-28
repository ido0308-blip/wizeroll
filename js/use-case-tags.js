// Path A: which product features relate to what the customer described.
// The model only picks tags from this closed list. Matching tags to features happens here, in code
// that can be tested, so the same tags always show the same features.

// Each description tells the model when the customer's text touches the tag.
export const USE_CASE_TAGS = {
  height: 'the height of their desk, counter, treatment chair or work surface, their own height, or changing the seat height',
  floor: 'the floor the stool rolls on',
  user_weight: 'their body weight or build, or how much weight the stool carries',
  stability: 'how steady or stable the stool is',
  mobility: 'moving around the work area, rolling between stations or reaching for things',
  seat: 'the seat itself: its size, cushion, upholstery or cleaning it',
  assembly: 'assembling the stool, its delivery or the box it ships in',
  carrying: 'lifting, carrying or moving the stool between rooms',
};

export const TAG_LABELS = {
  height: 'Height',
  floor: 'Floor',
  user_weight: 'User weight',
  stability: 'Stability',
  mobility: 'Moving around',
  seat: 'Seat',
  assembly: 'Assembly and delivery',
  carrying: 'Carrying',
};

export const FALLBACK_INTRO = 'Here are the stool\'s features that relate to what you described. You can judge from them whether it suits your work.';
export const NO_MATCH_INTRO = 'I don\'t have specific information for what you described, so here are the stool\'s main features. You can judge from them whether it suits your work.';

// The model must not decide for the customer, commit for the business or give medical advice.
// If its text does any of these anyway, the fixed intro is shown instead.
const FORBIDDEN_IN_INTRO = /\b(fits? (?:you|your)|does(?:n't| not) fit|suits? (?:you|your)|suitable|right for you|perfect for|ideal for|recommend|should (?:buy|order|get)|price|discount|replacement|credit|warranty|delivery time|health|pain|posture|ergonomic)\b/i;

export function tagsForModel() {
  return Object.entries(USE_CASE_TAGS).map(([tag, description]) => ({ tag, description }));
}

// Known tags only, without repeats, in the order of the list above.
export function readTags(tags) {
  const given = new Set(Array.isArray(tags) ? tags : []);
  return Object.keys(USE_CASE_TAGS).filter((tag) => given.has(tag));
}

export function orderFeatures(specs) {
  return [...specs].sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
}

function toShown(spec) {
  return { feature_key: spec.feature_key, label: spec.customer_label };
}

// With tags: every feature that has at least one of them. Without a match: all features.
export function featureAnswer(specs, tags) {
  const ordered = orderFeatures(specs);
  const wanted = new Set(readTags(tags));
  const matched = ordered.filter((spec) => (spec.usage_tags ?? []).some((tag) => wanted.has(tag)));
  return matched.length > 0
    ? { matched: true, tags: [...wanted], features: matched.map(toShown) }
    : { matched: false, tags: [...wanted], features: ordered.map(toShown) };
}

export function safeIntro(replyText) {
  const text = typeof replyText === 'string' ? replyText.trim() : '';
  return text && !FORBIDDEN_IN_INTRO.test(text) ? text : FALLBACK_INTRO;
}

// One plain-text block, saved in the conversation and used for the email.
export function featuresAsText(intro, features) {
  return [intro, ...features.map((feature) => `- ${feature.label}`)].join('\n');
}

export function tagLabels(tags) {
  return readTags(tags).map((tag) => TAG_LABELS[tag]);
}
