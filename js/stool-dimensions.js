// The stool's real dimensions in centimeters, from spec/product-spec-source.md.
// Pure values and helpers, so the tests can import them without loading Three.js.

export const SEAT_HEIGHT = { min: 50, max: 66, start: 58 };
export const SEAT_DIAMETER = 35.5;
export const SEAT_THICKNESS = 8;
export const BASE_DIAMETER = 59;

// A seat height the model can show: a whole number of centimeters inside the real range.
export function clampSeatHeight(value) {
  const height = Number(value);
  if (value === '' || value === null || !Number.isFinite(height)) return SEAT_HEIGHT.start;
  return Math.min(SEAT_HEIGHT.max, Math.max(SEAT_HEIGHT.min, Math.round(height)));
}
