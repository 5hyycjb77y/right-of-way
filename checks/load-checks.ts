import assert from "node:assert/strict";
import { capacity, assess, RIG } from "../station9/working-site/capacity.js";

const slots = [-2, -1, 0, 1, 2] as const;
const limits = [3466, 4160, 4500, 4160, 3466] as const;
const approx = (actual: number, expected: number, label: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${label}: ${actual} ≠ ${expected}`);

for (const [i, slot] of slots.entries()) {
  const x = slot * 92.5;
  const c = capacity(slot);
  assert.ok(c, `supported slot ${slot}`);
  assert.ok(Object.isFrozen(c), `slot ${slot} result is immutable`);
  assert.equal(c.offsetMm, x);
  assert.equal(c.forceN, 3924);
  assert.equal(c.shoeN, 2600);
  assert.equal(c.allowNm, 900);
  assert.equal(c.limitN, limits[i]);

  const expectedNear = 3924 * (370 - x) / 740;
  const expectedFar = 3924 * (370 + x) / 740;
  const expectedMoment = 3924 * (0.185 - x * x / 740_000);
  approx(c.nearN, expectedNear, `near reaction at ${slot}`);
  approx(c.farN, expectedFar, `far reaction at ${slot}`);
  approx(c.momentNm, expectedMoment, `beam moment at ${slot}`);
  assert.equal(c.near, expectedNear <= 2600 ? "met" : "short");
  assert.equal(c.far, expectedFar <= 2600 ? "met" : "short");
  assert.equal(c.verdict, i === 0 || i === 4 ? "short" : "met");

  const atLimit = assess(slot, c.limitN, RIG);
  const aboveLimit = assess(slot, c.limitN + 1, RIG);
  assert.ok(atLimit, `limit input at ${slot}`);
  assert.ok(aboveLimit, `one N over at ${slot}`);
  assert.equal(atLimit.verdict, "met", `whole-N limit is inclusive at ${slot}`);
  assert.equal(aboveLimit.verdict, "short", `one N over is rejected at ${slot}`);
  assert.equal(Object.hasOwn(atLimit, "limitN"), false, "direct probe omits derived limit");
}

// Reflection swaps the shoe reactions but preserves the envelope, moment and verdict.
for (const slot of [-2, -1, 1, 2] as const) {
  const left = capacity(slot)!, right = capacity(-slot)!;
  approx(left.nearN, right.farN, `reflected near/far ${slot}`);
  approx(left.farN, right.nearN, `reflected far/near ${slot}`);
  approx(left.momentNm, right.momentNm, `reflected moment ${slot}`);
  assert.equal(left.limitN, right.limitN);
  assert.equal(left.verdict, right.verdict);
}

// Independent governing-limit changes: bending, holder rating, and no positive overlap.
const weakBeam = assess(0, 3924, { ...RIG, allowNm: 600 });
assert.ok(weakBeam);
assert.equal(weakBeam.near, "met");
assert.equal(weakBeam.far, "met");
assert.equal(weakBeam.verdict, "short");

const weakCarrier = assess(0, 3924, { ...RIG, carrierN: 3900 });
assert.ok(weakCarrier);
assert.equal(weakCarrier.holder, "short");
assert.equal(weakCarrier.verdict, "short");

const noOverlap = assess(0, 3924, { ...RIG, engage: 5, release: 5 });
assert.ok(noOverlap);
assert.equal(noOverlap.holder, "short");
assert.equal(noOverlap.verdict, "short");

for (const slot of [-3, -2.5, 2.5, 3, NaN, Infinity] as number[]) {
  assert.equal(capacity(slot), null, `invalid capacity slot ${slot}`);
  assert.equal(assess(slot, 3924), null, `invalid assessment slot ${slot}`);
}
for (const force of [-1, 0, NaN, Infinity] as number[]) {
  assert.equal(assess(0, force), null, `invalid force ${force}`);
}
assert.equal(assess(0, 3924, { ...RIG, spanMm: 0 }), null, "zero span is invalid");
assert.equal(assess(0, 3924, { ...RIG, shoeN: -1 }), null, "negative shoe rating is invalid");
