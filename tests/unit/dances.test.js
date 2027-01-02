import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DANCES, feetAfter, forRole, scoreTaps, stepNumber, stepsBegun, tappedTempo } from '../../js/dances.js';
import { weeklyIcs } from '../../js/nights.js';

const near = (a, b, message) => a.forEach((value, i) => assert.ok(Math.abs(value - b[i]) < 1e-9, `${message}: ${a} is not ${b}`));

for (const [id, dance] of Object.entries(DANCES)) {
  for (const role of ['lead', 'follow']) {
    test(`${id}, ${role}: each time through picks up where the last one ended`, () => {
      const pattern = forRole(dance, role);
      const n = pattern.steps.length;
      // Walk the pattern once by hand, then compare with where the second time through starts.
      const feet = { ...pattern.start };
      for (const step of pattern.steps) feet[step.foot] = [step.x, step.y];
      const next = feetAfter(pattern, n);
      near(feet.L, next.L, 'left');
      near(feet.R, next.R, 'right');
    });
    test(`${id}, ${role}: weight never lands on the same foot twice running`, () => {
      const { steps } = forRole(dance, role);
      // A touch leaves the weight where it was, so the same foot is free to move again.
      steps.forEach((step, i) => {
        const before = steps[(i + steps.length - 1) % steps.length];
        assert.equal(step.foot === before.foot, before.touch, `step ${i + 1}`);
      });
    });
  }
}

test('counts and tempo add up', () => {
  const beats = (id) => forRole(DANCES[id]).beats;
  assert.deepEqual(['two-step', 'electric-slide', 'waltz', 'swing'].map(beats), [6, 18, 6, 6]);
  const pattern = forRole(DANCES['two-step']);
  assert.deepEqual([-1, 0, 0.9, 1, 2, 3.9, 4, 6].map((beat) => stepsBegun(pattern, beat)), [0, 1, 1, 2, 3, 3, 4, 5]);
  assert.equal(stepNumber(pattern, 6).at, 8);
});

test('the follower mirrors the leader', () => {
  const [first] = forRole(DANCES['two-step'], 'follow').steps;
  assert.equal(first.foot, 'R');
  assert.ok(first.y < 0);
  assert.match(first.how, /back/);
});

test('four times through the Electric Slide faces every wall once', () => {
  const pattern = forRole(DANCES['electric-slide']);
  assert.deepEqual([0, 1, 2, 3, 4].map((round) => feetAfter(pattern, round * 18).facing % 360), [0, 90, 180, 270, 0]);
  near(feetAfter(pattern, 72).L, feetAfter(pattern, 0).L, 'back where it began');
});

test('taps are scored by foot and timing', () => {
  const pattern = forRole(DANCES['two-step']);
  const perfect = [0, 1, 2, 4].map((beat, i) => ({ foot: 'LRLR'[i], beat: beat + 0.1 }));
  const score = scoreTaps(pattern, perfect, 4);
  assert.equal(score.hits, 4);
  assert.ok(Math.abs(score.drift - 0.1) < 1e-9);
  const mixed = scoreTaps(pattern, [{ foot: 'R', beat: 0 }, { foot: 'R', beat: 1.5 }, { foot: 'L', beat: 2 }], 4);
  assert.deepEqual([mixed.hits, mixed.wrongFoot, mixed.missed, mixed.extra], [1, 1, 2, 1]);
});

test('tempo from taps, starting over after a pause', () => {
  assert.equal(tappedTempo([0, 500, 1000]), null);
  assert.equal(tappedTempo([0, 500, 1000, 1500]), 120);
  assert.equal(tappedTempo([0, 300, 600, 900, 9000, 9400, 9800, 10200]), 150);
});

test('weekly.ics is up to date with the schedule (npm run calendar)', () => {
  const file = readFileSync(new URL('../../weekly.ics', import.meta.url), 'utf8');
  assert.equal(file, weeklyIcs());
  assert.equal(file.match(/RRULE:FREQ=WEEKLY/g).length, 7);
  assert.match(file, /UID:every-monday[\s\S]*?DTSTART;TZID=America\/Los_Angeles:20261228T200000/);
  assert.match(file, /UID:every-sunday[\s\S]*?DTSTART;TZID=America\/Los_Angeles:20270103T170000/);
});
