// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the falling pattern. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, DUMP_BUTTON, RACK, RACK_SIZE, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
/** The mouse steers the tray only while it was moved this recently, in milliseconds. */
const MOUSE_FRESH_MS = 3000;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
// A handle for live playtests (read-only state inspection from the console).
window.__chainfall = world;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    input.clearTyped();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Catch letters, type words, Enter forges. 90 seconds.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Time up. Score ${world.state.score}. Best ${best}.`);
  }

  /** Arrow keys steer; otherwise the mouse target steers while it is fresh. */
  function steerDirection() {
    const keys = input.direction();
    if (keys !== 0) return keys;
    const pointer = input.pointer();
    if (pointer.x === null || performance.now() - pointer.seenAt > MOUSE_FRESH_MS) return 0;
    const field = renderer.toField(pointer.x, 0);
    const centre = world.state.tray.x + world.state.tray.width / 2;
    if (field.x > centre + 10) return 1;
    if (field.x < centre - 10) return -1;
    return 0;
  }

  function handleTyped() {
    for (const event of input.takeTyped()) {
      if (event.type === 'letter') {
        if (!world.buildFromRack(event.ch)) announce(`No ${event.ch} in the rack.`);
      } else if (event.type === 'backspace') {
        world.unbuildLast();
      } else if (event.type === 'dump') {
        world.dumpRack();
      } else if (event.type === 'enter') {
        const before = world.state.score;
        world.forge();
        if (world.state.score > before) announce(`Forged. Score ${world.state.score}.`);
      }
    }
  }

  function handleClicks() {
    for (const click of input.takeClicks()) {
      if (screen !== SCREEN_PLAY) continue;
      const field = renderer.toField(click.x, click.y);
      if (field.x >= DUMP_BUTTON.x && field.x < DUMP_BUTTON.x + DUMP_BUTTON.width
        && field.y >= DUMP_BUTTON.y && field.y < DUMP_BUTTON.y + DUMP_BUTTON.height) {
        world.dumpRack();
        continue;
      }
      for (let slot = 0; slot < RACK_SIZE; slot += 1) {
        const x = RACK.x + slot * (RACK.slot + RACK.gap);
        if (field.x >= x && field.x < x + RACK.slot && field.y >= RACK.y && field.y < RACK.y + RACK.slot) {
          if (slot < world.state.rack.length) world.toggleRack(slot);
          break;
        }
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, 0, true);
      return;
    }
    const events = world.step(STEP, steerDirection(), false);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClicks();
    if (screen === SCREEN_PLAY) handleTyped();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting letters fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Chainfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
