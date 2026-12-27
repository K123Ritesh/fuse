export const LAUNCH_DAY = '2026-12-27';
export const NEW_YEAR_DAY = '2027-01-01';
export const NEW_YEAR_TARGET = 2027;
export const NEW_YEAR_FINALE_TILES = Object.freeze([9, 100, 2, 25, 8, 3]);

export const OP = Object.freeze({ ADD: '+', SUBTRACT: '−', MULTIPLY: '×', DIVIDE: '÷' });
export const OPS = Object.freeze([OP.ADD, OP.SUBTRACT, OP.MULTIPLY, OP.DIVIDE]);

export const ROUND = Object.freeze({ SPARKLER: 'sparkler', ROCKET: 'rocket', FINALE: 'finale' });

export const ROUNDS = Object.freeze([
  Object.freeze({ key: ROUND.SPARKLER, name: 'Sparkler', emoji: '🎇', tilesUsed: 3, minSteps: 2, min: 12, max: 99, opWeights: [3, 2, 2, 1] }),
  Object.freeze({ key: ROUND.ROCKET, name: 'Rocket', emoji: '🚀', tilesUsed: 4, minSteps: 2, min: 100, max: 499, opWeights: [3, 2, 3, 1] }),
  Object.freeze({ key: ROUND.FINALE, name: 'Finale', emoji: '🎆', tilesUsed: 5, minSteps: 3, min: 500, max: 999, opWeights: [2, 2, 4, 1] }),
]);

const UNLIT_EMOJI = '💨';
const SMALL_TILES = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
const MEDIUM_TILES = Object.freeze([11, 12, 13, 15, 16, 18, 20, 24, 25]);
const BIG_TILES = Object.freeze([25, 50, 75, 100]);
const SMALL_TILE_COUNT = 4;
const MAX_ATTEMPTS = 2000;
const INTERMEDIATE_CAP_FACTOR = 4;
const DAY_MS = 86_400_000;
const MONTHS = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

export function combine(a, b, op) {
  const high = Math.max(a, b);
  const low = Math.min(a, b);
  switch (op) {
    case OP.ADD:
      return a + b;
    case OP.SUBTRACT:
      return high > low ? high - low : null;
    case OP.MULTIPLY:
      return a * b;
    case OP.DIVIDE:
      return high % low === 0 ? high / low : null;
    default:
      return null;
  }
}

export function describeStep(a, b, op, result) {
  return { left: Math.max(a, b), right: Math.min(a, b), op, result };
}

export function stepText(step) {
  return `${step.left} ${step.op} ${step.right} = ${step.result}`;
}

function isUselessStep(a, b, op, result) {
  return result === null || ((op === OP.MULTIPLY || op === OP.DIVIDE) && Math.min(a, b) === 1);
}

function searchDepth(values, target, depthLeft) {
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      const rest = values.filter((_, k) => k !== i && k !== j);
      for (const op of OPS) {
        const result = combine(values[i], values[j], op);
        if (isUselessStep(values[i], values[j], op, result)) continue;
        const step = describeStep(values[i], values[j], op, result);
        if (result === target) return [step];
        if (depthLeft > 1) {
          const tail = searchDepth([...rest, result], target, depthLeft - 1);
          if (tail) return [step, ...tail];
        }
      }
    }
  }
  return null;
}

export function solve(tiles, target, maxSteps = tiles.length - 1) {
  if (tiles.includes(target)) return [];
  for (let depth = 1; depth <= maxSteps; depth++) {
    const found = searchDepth(tiles, target, depth);
    if (found) return found;
  }
  return null;
}

function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function weightedPick(list, weights, rng) {
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = rng() * total;
  for (let i = 0; i < list.length; i++) {
    roll -= weights[i];
    if (roll < 0) return list[i];
  }
  return list[list.length - 1];
}

function shuffle(list, rng) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function drawTiles(rng) {
  const small = [];
  while (small.length < SMALL_TILE_COUNT) {
    const value = pick(SMALL_TILES, rng);
    if (small.filter((v) => v === value).length < 2) small.push(value);
  }
  return shuffle([...small, pick(MEDIUM_TILES, rng), pick(BIG_TILES, rng)], rng);
}

function buildTarget(tiles, round, rng) {
  let pool = shuffle(tiles, rng).slice(0, round.tilesUsed);
  while (pool.length > 1) {
    const i = Math.floor(rng() * pool.length);
    let j = Math.floor(rng() * (pool.length - 1));
    if (j >= i) j++;
    const op = weightedPick(OPS, round.opWeights, rng);
    const result = combine(pool[i], pool[j], op);
    if (isUselessStep(pool[i], pool[j], op, result) || result > round.max * INTERMEDIATE_CAP_FACTOR) return null;
    pool = [...pool.filter((_, k) => k !== i && k !== j), result];
  }
  return pool[0];
}

export function generateRound(dayKey, roundIndex) {
  const round = ROUNDS[roundIndex];
  if (dayKey === NEW_YEAR_DAY && round.key === ROUND.FINALE) {
    return { tiles: [...NEW_YEAR_FINALE_TILES], target: NEW_YEAR_TARGET };
  }
  const rng = mulberry32(hashString(`fuse:${dayKey}:${round.key}`));
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const tiles = drawTiles(rng);
    const target = buildTarget(tiles, round, rng);
    if (target === null || target < round.min || target > round.max || tiles.includes(target)) continue;
    if (solve(tiles, target, round.minSteps - 1)) continue;
    return { tiles, target };
  }
  throw new Error(`No puzzle found for ${dayKey} ${round.key}`);
}

export function generateDay(dayKey) {
  return ROUNDS.map((_, index) => generateRound(dayKey, index));
}

export function dayKeyOf(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function utcOf(dayKey) {
  const [year, month, day] = dayKey.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function daysBetween(fromKey, toKey) {
  return Math.round((utcOf(toKey) - utcOf(fromKey)) / DAY_MS);
}

export function shiftDay(dayKey, days) {
  const date = new Date(utcOf(dayKey) + days * DAY_MS);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function puzzleNumber(dayKey) {
  return daysBetween(LAUNCH_DAY, dayKey) + 1;
}

export function formatDayLabel(dayKey) {
  const [, month, day] = dayKey.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

export function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function litCount(results) {
  return results.filter((result) => result && result.lit).length;
}

export function buildShareText(dayKey, results, url) {
  const line = ROUNDS.map((round, index) => {
    const result = results[index];
    return result && result.lit ? `${round.emoji} ${formatDuration(result.ms)}` : UNLIT_EMOJI;
  }).join('  ');
  const lit = litCount(results);
  const opener = dayKey === NEW_YEAR_DAY ? 'First fireworks of 2027! ' : '';
  return `${opener}Fuse #${puzzleNumber(dayKey)}, ${formatDayLabel(dayKey)}\n${line}\n${lit} of ${ROUNDS.length} lit\n${url}`;
}

export function streakEndingAt(dayKey, playedDays) {
  let streak = 0;
  let cursor = playedDays.has(dayKey) ? dayKey : shiftDay(dayKey, -1);
  while (playedDays.has(cursor)) {
    streak++;
    cursor = shiftDay(cursor, -1);
  }
  return streak;
}
