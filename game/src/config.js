// Chainfall tuning: every number and colour in one place. The playfield is a fixed
// 1280x800 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size.

export const FIELD = { width: 1280, height: 800, trayY: 616 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A round lasts this long; when the clock hits zero the game is over. */
export const ROUND_SECONDS = 90;

/** The tray that catches falling letters. */
export const TRAY = { width: 168, height: 26, speed: 720 };

/** Falling letters: size, speeds, spawn pacing per level. */
export const LETTER = {
  size: 50,
  speed: 150,
  speedPerLevel: 34,
  speedJitter: 70,
  interval: 0.72,
  intervalScale: 0.86,
  minInterval: 0.30,
};

/** Seconds of play per level; speeds and spawn rates stop growing at the last level. */
export const LEVEL = { seconds: 25, max: 4 };

/** How many letters a rack holds, and the shortest word that can be forged. */
export const RACK_SIZE = 7;
export const MIN_WORD = 3;

/** Chance a spawn is the chain letter (gold); the rest follow letter frequency. */
export const CHAIN_LETTER_CHANCE = 0.28;

/** Points per letter, by rarity (Scrabble-like values). */
export const LETTER_POINTS = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1,
  M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8,
  Y: 4, Z: 10,
};

/** How often each letter rains down, in relative weights (ETAOIN-style frequency). */
export const LETTER_WEIGHTS = {
  A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1, K: 1, L: 4,
  M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6, U: 4, V: 2, W: 2, X: 1,
  Y: 2, Z: 1,
};

/** Bonus points per letter past the third in a forged word, and per link in the chain. */
export const LENGTH_BONUS = 6;
export const CHAIN_BONUS = 5;

/**
 * The streak: forging words one after another with no miss in between builds a
 * score multiplier. Two clean forges in a row reach x2, four reach x3 (the cap);
 * one refused word resets the streak to x1. The multiplier is the depth hook that
 * rewards careful play over lucky catches.
 */
export const STREAK = { perTier: 2, max: 3 };

/**
 * FRENZY: every 5 links of the chain open a 10-second window in which every
 * forge pays double and the chain letter rains down gold far more often. Forging
 * inside a frenzy stretches it by 2 seconds (up to the 10-second cap), so a
 * player who keeps the chain alive can ride one frenzy into the next milestone.
 * It is the round's big moment — a long chain is worth protecting because the
 * fifth link pays for the next ten seconds.
 */
export const FRENZY = { every: 5, seconds: 10, goldChance: 0.55, multiplier: 2, stretch: 2 };

/**
 * FINAL RUSH: the last 15 seconds of the round. Letters spawn faster and fall
 * quicker, so a round ends on a scramble instead of a fizzle — and a player
 * behind can still catch up.
 */
export const RUSH = { seconds: 15, speed: 1.25, interval: 0.6 };

/** Floating "+points" popups on a forge: how long one lives, in seconds. */
export const POPUP_TTL = 1.4;
/** How many popups can be alive at once; the pool is allocated once, at boot. */
export const POPUP_POOL = 6;

/** How many falling letters can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 40;

/** Catch sparks: how many can fly at once, and how long one lives, in seconds. */
export const SPARK_POOL = 24;
export const SPARK_TTL = 0.45;

/** The rack strip at the bottom of the field, in field coordinates. */
export const RACK = { x: 90, y: 668, slot: 62, gap: 10 };

/** The dump button under the rack: empties it at the cost of the streak. */
export const DUMP_BUTTON = { x: 90, y: 742, width: 150, height: 34 };

export const PALETTE = {
  backdrop: '#101623',
  sky: '#182233',
  skyTop: '#1b2942',
  skyBottom: '#121a2b',
  skyline: '#1e2a3f',
  ground: '#232f45',
  tray: '#f2c94c',
  trayEdge: '#c9a227',
  trayFlash: '#ffe27a',
  tile: '#f4efe4',
  tileEdge: '#c9bfa5',
  tileText: '#232a38',
  goldTile: '#f2c94c',
  goldEdge: '#c9a227',
  goldText: '#4a3400',
  chain: '#f2c94c',
  streak: '#6ec6ff',
  frenzy: '#ff9d5c',
  rush: '#ff7a6e',
  panel: '#1d2637',
  panelEdge: '#33415c',
  text: '#eef1f5',
  muted: '#93a0b5',
  good: '#7ddc8a',
  bad: '#ff7a6e',
  accent: '#6ec6ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'chainfall.best';
