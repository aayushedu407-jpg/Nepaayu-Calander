import assert from 'node:assert/strict';
import test from 'node:test';
import { computeCardScrollBlur } from './scrollBlur';

test('normal cards stay sharp in the center reading zone', () => {
  const res = computeCardScrollBlur({
    cardTop: 260,
    cardBottom: 380,
    viewportHeight: 873,
    isPast: false,
  });
  assert.equal(res.blurPx, 0);
  assert.equal(res.opacity, 1);
  assert.equal(res.scale, 1);
});

test('normal cards blur softly when exiting above header or entering below bottom fold', () => {
  const above = computeCardScrollBlur({
    cardTop: -60,
    cardBottom: 20,
    viewportHeight: 873,
    isPast: false,
  });
  assert.ok(above.blurPx > 2);
  assert.ok(above.opacity < 0.85);
  assert.ok(above.scale < 0.99);

  const below = computeCardScrollBlur({
    cardTop: 860,
    cardBottom: 980,
    viewportHeight: 873,
    isPast: false,
  });
  assert.ok(below.blurPx > 0.5);
  assert.ok(below.opacity < 0.95);
});

test('past holiday cards start blurred near the upper edge and clarify slowly when scrolled into view', () => {
  const peekingAbove = computeCardScrollBlur({
    cardTop: 64,
    cardBottom: 180,
    viewportHeight: 873,
    isPast: true,
  });
  const midReveal = computeCardScrollBlur({
    cardTop: 190,
    cardBottom: 310,
    viewportHeight: 873,
    isPast: true,
  });
  const fullyInView = computeCardScrollBlur({
    cardTop: 380,
    cardBottom: 500,
    viewportHeight: 873,
    isPast: true,
  });

  assert.ok(peekingAbove.blurPx >= 2.5);
  assert.ok(peekingAbove.opacity < 0.65);
  assert.ok(midReveal.blurPx < peekingAbove.blurPx);
  assert.ok(midReveal.opacity > peekingAbove.opacity);
  assert.equal(fullyInView.blurPx, 0);
  assert.equal(fullyInView.opacity, 1);
  assert.equal(fullyInView.scale, 1);
});
