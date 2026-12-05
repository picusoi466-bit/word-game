// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (chase the lowest gold letter, or the lowest letter when the rack has
// room; forge whenever the rack holds a word under the chain rule), so the frame is
// what a short game really looks like and the same seed always gives the same frame.
import { FIELD, FRENZY, RACK_SIZE, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
/** The end scene plays a whole round, so the frame shows the time-up panel. */
const END_SECONDS = 90;
const SAMPLE = 1 / 30;
/** How often the autopilot checks whether the rack holds a forgeable word. */
const FORGE_EVERY = 0.25;

/** The x-centre of the lowest falling letter the autopilot wants, or the field centre. */
function targetX(state) {
  let best = null;
  for (let index = 0; index < state.letters.length; index += 1) {
    const letter = state.letters[index];
    if (!letter.active) continue;
    if (letter.gold) {
      if (best === null || letter.y > best.y) best = letter;
    }
  }
  if (best === null && state.rack.length < 7) {
    for (let index = 0; index < state.letters.length; index += 1) {
      const letter = state.letters[index];
      if (!letter.active) continue;
      if (best === null || letter.y > best.y) best = letter;
    }
  }
  return best === null ? FIELD.width / 2 : best.x + best.width / 2;
}

function autopilot(state) {
  const centre = state.tray.x + state.tray.width / 2;
  const wanted = targetX(state);
  if (wanted > centre + 8) return 1;
  if (wanted < centre - 8) return -1;
  return 0;
}

/**
 * Play the world forward for `seconds` of game time with the autopilot, forging
 * whenever the rack allows it. Returns true when the round ended (time up).
 */
function playForward(world, seconds) {
  let forgeTimer = 0;
  for (let t = 0; t < seconds; t += STEP) {
    const events = world.step(STEP, autopilot(world.state), false);
    forgeTimer += STEP;
    if (forgeTimer >= FORGE_EVERY) {
      forgeTimer = 0;
      tryForgeOrDump(world);
    }
    if (events & EVENT_OVER) return true;
  }
  return world.state.over;
}

/**
 * Forge when the rack holds a word; when a full rack holds none, dump it — a
 * full rack with no word under the chain rule would otherwise never change.
 */
function tryForgeOrDump(world) {
  if (world.autoForge() === null && world.state.rack.length >= RACK_SIZE) world.dumpRack();
}

/**
 * Play at least PLAY_SECONDS with the autopilot, then keep playing until a forge
 * has just happened — a popup is alive or the forge message is fresh — so the
 * frame shows the game's feedback at its best. When the chain is one link from
 * a frenzy, keep playing toward it instead (up to 40 s more): a frenzy frame,
 * with its banner and doubled points, is the best one the game can show.
 * Falls back to whatever the game looks like when the extra time runs out.
 */
function playForShot(world) {
  let forgeTimer = 0;
  for (let t = 0; t < PLAY_SECONDS + 52; t += STEP) {
    const events = world.step(STEP, autopilot(world.state), false);
    forgeTimer += STEP;
    if (forgeTimer >= FORGE_EVERY) {
      forgeTimer = 0;
      tryForgeOrDump(world);
    }
    if (events & EVENT_OVER) return true;
    if (world.state.elapsed >= PLAY_SECONDS) {
      if (world.state.frenzy > 0) return false;
      const chasing = world.state.chain >= FRENZY.every - 1 && world.state.frenzies === 0;
      if (!chasing || world.state.elapsed >= PLAY_SECONDS + 40) {
        // Fresh means a forge just happened: a points popup, or the forge message
        // (it starts with '+'); any other message does not count.
        const fresh = world.state.popups.some((popup) => popup.active) || world.state.message.startsWith('+');
        if (fresh) return false;
      }
    }
  }
  return world.state.over;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, 0, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    playForShot(world);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  playForward(world, END_SECONDS);
  return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
