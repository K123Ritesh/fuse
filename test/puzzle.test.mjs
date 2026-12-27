import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LAUNCH_DAY,
  NEW_YEAR_DAY,
  NEW_YEAR_TARGET,
  OP,
  ROUNDS,
  buildShareText,
  combine,
  generateDay,
  puzzleNumber,
  shiftDay,
  solve,
  streakEndingAt,
} from '../puzzle.js';

const DAYS_CHECKED = 400;

function replay(tiles, steps) {
  let pool = [...tiles];
  for (const step of steps) {
    const left = pool.indexOf(step.left);
    assert.notEqual(left, -1, `missing ${step.left} in ${pool}`);
    pool.splice(left, 1);
    const right = pool.indexOf(step.right);
    assert.notEqual(right, -1, `missing ${step.right} in ${pool}`);
    pool.splice(right, 1);
    assert.equal(combine(step.left, step.right, step.op), step.result);
    pool.push(step.result);
  }
  return pool;
}

test('every day for a year has three solvable rounds in range', () => {
  for (let offset = 0; offset < DAYS_CHECKED; offset++) {
    const dayKey = shiftDay(LAUNCH_DAY, offset);
    const rounds = generateDay(dayKey);
    rounds.forEach(({ tiles, target }, index) => {
      const round = ROUNDS[index];
      assert.equal(tiles.length, 6);
      assert.ok(tiles.every((value) => Number.isInteger(value) && value > 0));
      assert.ok(!tiles.includes(target), `${dayKey} ${round.key} target is a tile`);
      if (!(dayKey === NEW_YEAR_DAY && index === 2)) {
        assert.ok(target >= round.min && target <= round.max, `${dayKey} ${round.key} target ${target}`);
      }
      const steps = solve(tiles, target);
      assert.ok(steps, `${dayKey} ${round.key} unsolvable`);
      assert.ok(steps.length >= round.minSteps, `${dayKey} ${round.key} solvable in ${steps.length}`);
      assert.ok(replay(tiles, steps).includes(target));
    });
  }
});

test('the New Year finale is 2027 and needs four fuses', () => {
  const finale = generateDay(NEW_YEAR_DAY)[2];
  assert.equal(finale.target, NEW_YEAR_TARGET);
  const steps = solve(finale.tiles, finale.target);
  assert.equal(steps.length, 4);
  assert.ok(replay(finale.tiles, steps).includes(NEW_YEAR_TARGET));
});

test('puzzles are the same for everyone on the same day', () => {
  assert.deepEqual(generateDay('2026-12-31'), generateDay('2026-12-31'));
  assert.notDeepEqual(generateDay('2026-12-31'), generateDay('2026-12-30'));
});

test('combine keeps tiles positive whole numbers', () => {
  assert.equal(combine(3, 8, OP.SUBTRACT), 5);
  assert.equal(combine(7, 7, OP.SUBTRACT), null);
  assert.equal(combine(4, 12, OP.DIVIDE), 3);
  assert.equal(combine(5, 12, OP.DIVIDE), null);
  assert.equal(combine(6, 7, OP.MULTIPLY), 42);
});

test('numbering, streaks and the share card', () => {
  assert.equal(puzzleNumber(LAUNCH_DAY), 1);
  assert.equal(puzzleNumber(NEW_YEAR_DAY), 6);
  const played = new Set(['2026-12-29', '2026-12-30', '2026-12-31']);
  assert.equal(streakEndingAt('2026-12-31', played), 3);
  assert.equal(streakEndingAt('2027-01-01', played), 3);
  assert.equal(streakEndingAt('2027-01-02', played), 0);
  const text = buildShareText(NEW_YEAR_DAY, [{ lit: true, ms: 18_000 }, { lit: true, ms: 62_000 }, { lit: false, ms: null }], 'https://example.com/');
  assert.equal(text, 'First fireworks of 2027! Fuse #6, 1 Jan\n🎇 0:18  🚀 1:02  💨\n2 of 3 lit\nhttps://example.com/');
});
