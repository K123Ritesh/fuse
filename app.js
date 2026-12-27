import {
  NEW_YEAR_DAY,
  NEW_YEAR_TARGET,
  OP,
  OPS,
  ROUNDS,
  buildShareText,
  combine,
  dayKeyOf,
  daysBetween,
  describeStep,
  formatDuration,
  generateDay,
  litCount,
  puzzleNumber,
  solve,
  stepText,
  streakEndingAt,
} from './puzzle.js';
import { createSky } from './fireworks.js';

const STORAGE_KEY = 'fuse:v1';
const SITE_URL = 'https://k123ritesh.github.io/fuse/';
const PALETTE = Object.freeze({
  sparkler: ['#FFB627', '#FFF4DC', '#FFD27A'],
  rocket: ['#3DDBD9', '#F3EEFF', '#9AF2EE'],
  finale: ['#FF4F8B', '#FFB627', '#FFC2D6'],
});
const KEY_TO_OP = Object.freeze({ '+': OP.ADD, '-': OP.SUBTRACT, '*': OP.MULTIPLY, x: OP.MULTIPLY, '/': OP.DIVIDE });
const ROUND_STATE = Object.freeze({ LIT: 'lit', MISSED: 'missed', CURRENT: 'current', UPCOMING: 'upcoming' });
const TOAST_MS = 2600;
const SHAKE_MS = 340;
const TICK_MS = 1000;

const $ = (id) => document.getElementById(id);
const sky = createSky($('sky'));
const today = dayKeyOf(new Date());
const puzzle = generateDay(today);
const store = loadStore();
const dayRecord = store.days[today] || (store.days[today] = { results: [] });

let roundIndex = 0;
let board = [];
let selectedId = null;
let pendingOp = null;
let undoStack = [];
let log = [];
let startedAt = 0;
let nextTileId = 1;
let roundOver = false;
let toastTimer = 0;
let tickTimer = 0;

function loadStore() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    if (saved && saved.days) return saved;
  } catch {
    return { days: {}, howtoSeen: false };
  }
  return { days: {}, howtoSeen: false };
}

function saveStore() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    toast('Progress could not be saved in this browser.');
  }
}

function toast(message) {
  const element = $('toast');
  element.textContent = message;
  element.classList.add('is-on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => element.classList.remove('is-on'), TOAST_MS);
}

function currentRound() {
  return ROUNDS[roundIndex];
}

function currentTarget() {
  return puzzle[roundIndex].target;
}

function renderHeader() {
  $('puzzle-no').textContent = `#${puzzleNumber(today)}`;
  const daysLeft = daysBetween(today, NEW_YEAR_DAY);
  const countdown = $('countdown');
  countdown.hidden = daysLeft < 0;
  if (daysLeft > 1) countdown.textContent = `${daysLeft} days to 2027`;
  if (daysLeft === 1) countdown.textContent = '2027 starts tomorrow';
  if (daysLeft === 0) {
    countdown.textContent = 'Happy 2027';
    countdown.classList.add('is-new-year');
  }
}

function roundState(index, onSummary) {
  const result = dayRecord.results[index];
  if (result) return result.lit ? ROUND_STATE.LIT : ROUND_STATE.MISSED;
  if (!onSummary && index === roundIndex) return ROUND_STATE.CURRENT;
  return ROUND_STATE.UPCOMING;
}

function renderRounds(onSummary = false) {
  $('rounds').replaceChildren(
    ...ROUNDS.map((round, index) => {
      const item = document.createElement('li');
      item.textContent = round.name;
      item.dataset.key = round.key;
      item.dataset.state = roundState(index, onSummary);
      if (item.dataset.state === ROUND_STATE.CURRENT) item.setAttribute('aria-current', 'step');
      return item;
    }),
  );
}

function renderBoard() {
  const tilesElement = $('tiles');
  const hadFocus = tilesElement.contains(document.activeElement);
  const target = currentTarget();
  tilesElement.replaceChildren(
    ...board.map((tile) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tile';
      button.textContent = tile.value;
      button.dataset.id = String(tile.id);
      button.setAttribute('aria-pressed', String(tile.id === selectedId));
      button.classList.toggle('is-selected', tile.id === selectedId && !roundOver);
      button.classList.toggle('is-hit', roundOver && tile.value === target);
      if (tile.fresh) {
        button.classList.add('is-fresh');
        tile.fresh = false;
      }
      button.disabled = roundOver;
      button.addEventListener('click', () => onTile(tile.id));
      return button;
    }),
  );
  if (hadFocus && selectedId !== null) {
    const selected = tilesElement.querySelector(`[data-id="${selectedId}"]`);
    if (selected) selected.focus();
  }
}

function renderOps() {
  for (const button of $('ops').children) {
    button.setAttribute('aria-pressed', String(button.dataset.op === pendingOp));
    button.disabled = roundOver;
  }
}

function renderLog() {
  $('log').textContent = log.join('   ');
}

function render() {
  renderBoard();
  renderOps();
  renderLog();
}

function startRound(index) {
  roundIndex = index;
  roundOver = false;
  const round = currentRound();
  document.body.dataset.round = round.key;
  board = puzzle[index].tiles.map((value) => ({ id: nextTileId++, value }));
  selectedId = null;
  pendingOp = null;
  undoStack = [];
  log = [];
  startedAt = performance.now();
  $('play').hidden = false;
  $('summary').hidden = true;
  $('round-done').hidden = true;
  $('controls').hidden = false;
  $('target').classList.remove('is-lit');
  $('round-name').textContent = `Round ${index + 1} of ${ROUNDS.length}: ${round.name}`;
  $('target').textContent = currentTarget();
  renderRounds();
  render();
}

function explainInvalid(a, b, op) {
  if (op === OP.SUBTRACT) return `${a} − ${b} would be 0. Numbers stay above zero.`;
  return `${Math.max(a, b)} ÷ ${Math.min(a, b)} isn't a whole number.`;
}

function shake(id) {
  const element = $('tiles').querySelector(`[data-id="${id}"]`);
  if (!element) return;
  element.classList.add('is-shake');
  window.setTimeout(() => element.classList.remove('is-shake'), SHAKE_MS);
}

function hideHowto() {
  if (store.howtoSeen) return;
  store.howtoSeen = true;
  saveStore();
  $('howto').hidden = true;
}

function fuse(firstId, secondId, op) {
  const first = board.find((tile) => tile.id === firstId);
  const second = board.find((tile) => tile.id === secondId);
  const result = combine(first.value, second.value, op);
  if (result === null) {
    pendingOp = null;
    render();
    shake(secondId);
    toast(explainInvalid(first.value, second.value, op));
    return;
  }
  undoStack.push({ board: board.map((tile) => ({ ...tile, fresh: false })), log: [...log] });
  const fused = { id: nextTileId++, value: result, fresh: true };
  board = board.flatMap((tile) => {
    if (tile.id === firstId) return [];
    if (tile.id === secondId) return [fused];
    return [tile];
  });
  log.push(stepText(describeStep(first.value, second.value, op, result)));
  selectedId = fused.id;
  pendingOp = null;
  hideHowto();
  if (result === currentTarget()) {
    finishRound(true);
    return;
  }
  render();
  if (board.length === 1) toast('One number left and no hit. Undo or start over.');
}

function onTile(id) {
  if (roundOver) return;
  if (selectedId === id) {
    selectedId = null;
    pendingOp = null;
  } else if (selectedId !== null && pendingOp !== null) {
    fuse(selectedId, id, pendingOp);
    return;
  } else {
    selectedId = id;
  }
  render();
}

function onOp(op) {
  if (roundOver) return;
  if (selectedId === null) {
    toast('Pick a number first.');
    return;
  }
  pendingOp = pendingOp === op ? null : op;
  renderOps();
}

function undo() {
  if (roundOver) return;
  const previous = undoStack.pop();
  if (!previous) {
    toast('Nothing to undo.');
    return;
  }
  board = previous.board;
  log = previous.log;
  selectedId = null;
  pendingOp = null;
  render();
}

function startOver() {
  if (roundOver) return;
  board = puzzle[roundIndex].tiles.map((value) => ({ id: nextTileId++, value }));
  selectedId = null;
  pendingOp = null;
  undoStack = [];
  log = [];
  render();
}

function launchFromTarget() {
  const rect = $('target').getBoundingClientRect();
  sky.launch(rect.left + rect.width / 2, rect.top + rect.height / 2, PALETTE[currentRound().key]);
}

function finishRound(lit) {
  roundOver = true;
  const elapsed = Math.round(performance.now() - startedAt);
  dayRecord.results[roundIndex] = lit ? { lit: true, ms: elapsed } : { lit: false, ms: null };
  saveStore();
  const round = currentRound();
  const isLast = roundIndex === ROUNDS.length - 1;
  const solution = lit ? [] : solve(puzzle[roundIndex].tiles, currentTarget()) || [];
  $('round-msg').textContent = lit
    ? `${round.name} lit in ${formatDuration(elapsed)}.`
    : `Here's one way to make ${currentTarget()}:`;
  $('solution').replaceChildren(
    ...solution.map((step) => {
      const item = document.createElement('li');
      item.textContent = stepText(step);
      return item;
    }),
  );
  $('next').textContent = isLast ? "See today's results" : `Play the ${ROUNDS[roundIndex + 1].name.toLowerCase()}`;
  $('controls').hidden = true;
  $('round-done').hidden = false;
  renderRounds();
  render();
  if (lit) {
    $('target').classList.add('is-lit');
    launchFromTarget();
  }
  $('next').focus({ preventScroll: true });
}

function playedDays() {
  return new Set(Object.keys(store.days).filter((key) => litCount(store.days[key].results || []) > 0));
}

function summaryTitle(lit) {
  if (today === NEW_YEAR_DAY && lit === ROUNDS.length) return 'Happy 2027. All three lit.';
  if (lit === ROUNDS.length) return 'All three lit.';
  if (lit === 0) return 'No fireworks today.';
  return `${lit} of ${ROUNDS.length} lit.`;
}

function msToMidnight() {
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  return midnight.getTime() - Date.now();
}

function renderNextPuzzle() {
  const left = msToMidnight();
  if (left <= 0) {
    $('next-puzzle').textContent = 'A new puzzle is ready. Reload to play.';
    window.clearInterval(tickTimer);
    return;
  }
  const hours = Math.floor(left / 3_600_000);
  const minutes = String(Math.floor((left % 3_600_000) / 60_000)).padStart(2, '0');
  const seconds = String(Math.floor((left % 60_000) / 1000)).padStart(2, '0');
  $('next-puzzle').textContent = `Next puzzle in ${hours}:${minutes}:${seconds}`;
}

function showSummary(celebrate) {
  const results = dayRecord.results;
  const lit = litCount(results);
  document.body.dataset.round = lit === ROUNDS.length ? 'finale' : 'sparkler';
  $('play').hidden = true;
  $('summary').hidden = false;
  $('summary-title').textContent = summaryTitle(lit);
  $('summary-rows').replaceChildren(
    ...ROUNDS.map((round, index) => {
      const result = results[index];
      const item = document.createElement('li');
      item.dataset.key = round.key;
      item.dataset.state = result && result.lit ? ROUND_STATE.LIT : ROUND_STATE.MISSED;
      const name = document.createElement('span');
      name.textContent = `${round.name}: ${puzzle[index].target}`;
      const time = document.createElement('span');
      time.textContent = result && result.lit ? formatDuration(result.ms) : 'Not lit';
      item.append(name, time);
      return item;
    }),
  );
  const streak = streakEndingAt(today, playedDays());
  $('streak').textContent = streak > 1 ? `${streak} days in a row` : '';
  const text = buildShareText(today, results, SITE_URL);
  $('share-wa').href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  $('share-x').href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
  $('share').onclick = () => shareResult(text);
  renderRounds(true);
  renderNextPuzzle();
  window.clearInterval(tickTimer);
  tickTimer = window.setInterval(renderNextPuzzle, TICK_MS);
  if (celebrate && lit > 0) {
    sky.show(ROUNDS.filter((_, index) => results[index] && results[index].lit).map((round) => PALETTE[round.key]));
  }
}

async function shareResult(text) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error && error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied. Paste it in any chat.');
  } catch {
    toast('Copy failed. Use the WhatsApp or X button.');
  }
}

function buildOps() {
  $('ops').replaceChildren(
    ...OPS.map((op) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'op';
      button.textContent = op;
      button.dataset.op = op;
      button.setAttribute('aria-label', { [OP.ADD]: 'Add', [OP.SUBTRACT]: 'Subtract', [OP.MULTIPLY]: 'Multiply', [OP.DIVIDE]: 'Divide' }[op]);
      button.addEventListener('click', () => onOp(op));
      return button;
    }),
  );
}

function onKey(event) {
  if (event.metaKey || event.ctrlKey || event.altKey || $('play').hidden) return;
  const op = KEY_TO_OP[event.key];
  if (op) {
    event.preventDefault();
    onOp(op);
  } else if (event.key === 'Backspace') {
    event.preventDefault();
    undo();
  }
}

function boot() {
  buildOps();
  renderHeader();
  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', startOver);
  $('reveal').addEventListener('click', () => finishRound(false));
  $('howto-ok').addEventListener('click', hideHowto);
  $('next').addEventListener('click', () => {
    if (roundIndex === ROUNDS.length - 1) showSummary(true);
    else startRound(roundIndex + 1);
  });
  document.addEventListener('keydown', onKey);
  $('howto').hidden = Boolean(store.howtoSeen);
  if (today === NEW_YEAR_DAY) {
    $('finale-hint').textContent = `Today's finale target is ${NEW_YEAR_TARGET}.`;
    $('finale-hint').hidden = false;
  }
  const played = dayRecord.results.filter(Boolean).length;
  if (played >= ROUNDS.length) showSummary(false);
  else startRound(played);
}

boot();
