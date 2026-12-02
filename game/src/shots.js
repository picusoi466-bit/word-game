// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (chase the lowest gold letter, or the lowest letter when the rack has
// room; forge whenever the rack holds a word under the chain rule), so the frame is
// what a short game really looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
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
      world.autoForge();
    }
    if (events & EVENT_OVER) return true;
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
    playForward(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  playForward(world, END_SECONDS);
  return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
