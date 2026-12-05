// Chainfall's rules and state, with no drawing and no browser in it: the tray, the
// falling letters, the rack, the word chain, the clock and the score. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens. Nothing here allocates after createWorld
// returns, except the short strings a forge writes.

import {
  CHAIN_BONUS, CHAIN_LETTER_CHANCE, FIELD, FRENZY, LETTER, LETTER_WEIGHTS, LEVEL,
  MIN_WORD, POOL_SIZE, POPUP_POOL, POPUP_TTL, RACK, RACK_SIZE, ROUND_SECONDS, RUSH,
  SPARK_POOL, SPARK_TTL, STREAK, TRAY,
} from './config.js';
import { bestWordFrom, isWord, wordPoints } from './words.js';

export const EVENT_FORGE = 1;
export const EVENT_INVALID = 2;
export const EVENT_OVER = 4;
export const EVENT_CATCH = 8;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** One weighted draw from the letter frequencies, or the chain letter (gold) instead. */
function pickLetter(random, chainLetter, goldChance) {
  if (chainLetter && random() < goldChance) return { ch: chainLetter, gold: true };
  const entries = Object.entries(LETTER_WEIGHTS);
  let total = 0;
  for (let index = 0; index < entries.length; index += 1) total += entries[index][1];
  let roll = random() * total;
  for (let index = 0; index < entries.length; index += 1) {
    roll -= entries[index][1];
    if (roll <= 0) return { ch: entries[index][0], gold: false };
  }
  return { ch: 'E', gold: false };
}

export function createWorld(random) {
  const tray = { x: 0, y: FIELD.trayY, width: TRAY.width, height: TRAY.height };
  const letters = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    letters.push({ active: false, ch: 'E', gold: false, x: 0, y: 0, width: 0, height: 0, speed: 0 });
  }
  // Floating score popups: a fixed pool, reused, so a forge allocates nothing.
  const popups = [];
  for (let index = 0; index < POPUP_POOL; index += 1) {
    popups.push({ active: false, x: 0, y: 0, text: '', kind: 'good', t: 0, ttl: POPUP_TTL });
  }
  // Catch sparks: a fixed pool of short-lived flecks that burst when a letter
  // lands in the tray, so every catch reads as a small reward.
  const sparks = [];
  for (let index = 0; index < SPARK_POOL; index += 1) {
    sparks.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, gold: false, t: 0, ttl: SPARK_TTL });
  }
  const state = {
    tray, letters, popups, sparks,
    rack: [], built: [],
    chainLetter: null, trail: [],
    score: 0, words: 0, chain: 0, longestChain: 0,
    streak: 0, multiplier: 1, bestStreak: 0,
    bestWord: '', bestWordScore: 0,
    frenzy: 0, frenzies: 0, rush: false, catchFlash: 0,
    timeLeft: ROUND_SECONDS, elapsed: 0, level: 1,
    message: '', messageKind: 'info', messageT: 0,
    over: false, spawnTimer: 0,
  };

  function reset() {
    tray.x = (FIELD.width - tray.width) / 2;
    for (const letter of letters) letter.active = false;
    for (const popup of popups) popup.active = false;
    for (const spark of sparks) spark.active = false;
    state.rack.length = 0;
    state.built.length = 0;
    state.chainLetter = null;
    state.trail.length = 0;
    state.score = 0;
    state.words = 0;
    state.chain = 0;
    state.longestChain = 0;
    state.streak = 0;
    state.multiplier = 1;
    state.bestStreak = 0;
    state.bestWord = '';
    state.bestWordScore = 0;
    state.frenzy = 0;
    state.frenzies = 0;
    state.rush = false;
    state.catchFlash = 0;
    state.timeLeft = ROUND_SECONDS;
    state.elapsed = 0;
    state.level = 1;
    state.message = '';
    state.messageKind = 'info';
    state.messageT = 0;
    state.over = false;
    state.spawnTimer = LETTER.interval;
  }

  function freeLetter() {
    for (let index = 0; index < letters.length; index += 1) if (!letters[index].active) return letters[index];
    return null;
  }

  function spawnInterval() {
    const base = Math.max(LETTER.minInterval, LETTER.interval * LETTER.intervalScale ** (state.level - 1));
    return state.rush ? base * RUSH.interval : base;
  }

  function spawnLetter() {
    const letter = freeLetter();
    if (letter === null) return;
    const goldChance = state.frenzy > 0 ? FRENZY.goldChance : CHAIN_LETTER_CHANCE;
    const picked = pickLetter(random, state.chainLetter, goldChance);
    letter.active = true;
    letter.ch = picked.ch;
    letter.gold = picked.gold;
    letter.width = LETTER.size;
    letter.height = LETTER.size;
    letter.x = random() * (FIELD.width - letter.width);
    letter.y = -letter.height;
    const speed = LETTER.speed + LETTER.speedPerLevel * (state.level - 1) + random() * LETTER.speedJitter;
    letter.speed = state.rush ? speed * RUSH.speed : speed;
  }

  function say(text, kind) {
    state.message = text;
    state.messageKind = kind;
    state.messageT = 1.8;
  }

  /** Light one popup slot with `text`; a spent slot is reused, oldest first. */
  function showPopup(text, kind, x, y) {
    let slot = null;
    for (let index = 0; index < popups.length; index += 1) {
      if (!popups[index].active) { slot = popups[index]; break; }
    }
    if (slot === null) slot = popups[0];
    slot.active = true;
    slot.text = text;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.t = POPUP_TTL;
    slot.ttl = POPUP_TTL;
  }

  /** Burst up to 5 sparks from (x, y); gold catches burst gold. */
  function burstSparks(x, y, gold) {
    let lit = 0;
    for (let index = 0; index < sparks.length && lit < 5; index += 1) {
      const spark = sparks[index];
      if (spark.active) continue;
      spark.active = true;
      spark.x = x;
      spark.y = y;
      const angle = random() * Math.PI * 2;
      const speed = 90 + random() * 160;
      spark.vx = Math.cos(angle) * speed;
      spark.vy = Math.sin(angle) * speed - 60;
      spark.gold = gold;
      spark.t = SPARK_TTL;
      spark.ttl = SPARK_TTL;
      lit += 1;
    }
  }

  /** The score multiplier for a streak of `streak` clean forges in a row. */
  function multiplierFor(streak) {
    return Math.min(STREAK.max, 1 + Math.floor(streak / STREAK.perTier));
  }

  /**
   * One fixed step. `direction` is -1, 0 or 1 (left, still, right). With `harmless`
   * set (the title screen's backdrop) letters fall but nothing is caught and nothing
   * scores, so the title scene stays calm.
   */
  function step(dt, direction, harmless) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;
    state.timeLeft = Math.max(0, ROUND_SECONDS - state.elapsed);
    state.level = Math.min(LEVEL.max, 1 + Math.floor(state.elapsed / LEVEL.seconds));
    state.rush = state.timeLeft <= RUSH.seconds && state.timeLeft > 0;
    if (state.frenzy > 0) state.frenzy = Math.max(0, state.frenzy - dt);
    if (state.catchFlash > 0) state.catchFlash = Math.max(0, state.catchFlash - dt);

    tray.x = Math.min(FIELD.width - tray.width, Math.max(0, tray.x + direction * TRAY.speed * dt));
    if (state.messageT > 0) {
      state.messageT = Math.max(0, state.messageT - dt);
      if (state.messageT === 0) state.message = '';
    }
    for (let index = 0; index < popups.length; index += 1) {
      const popup = popups[index];
      if (!popup.active) continue;
      popup.t = Math.max(0, popup.t - dt);
      if (popup.t === 0) popup.active = false;
    }
    for (let index = 0; index < sparks.length; index += 1) {
      const spark = sparks[index];
      if (!spark.active) continue;
      spark.t = Math.max(0, spark.t - dt);
      if (spark.t === 0) { spark.active = false; continue; }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += 320 * dt;
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnLetter();
      state.spawnTimer += spawnInterval();
    }

    for (let index = 0; index < letters.length; index += 1) {
      const letter = letters[index];
      if (!letter.active) continue;
      letter.y += letter.speed * dt;
      if (letter.y > FIELD.trayY + tray.height + 8) {
        letter.active = false;
        continue;
      }
      if (harmless || !overlaps(letter, tray)) continue;
      letter.active = false;
      burstSparks(letter.x + letter.width / 2, letter.y + letter.height / 2, letter.gold);
      state.catchFlash = 0.12;
      if (state.rack.length >= RACK_SIZE) {
        say('Rack full — forge a word!', 'bad');
        continue;
      }
      state.rack.push({ ch: letter.ch, gold: letter.gold });
      events |= EVENT_CATCH;
    }

    if (state.timeLeft <= 0) {
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  /** Add the first unused rack tile holding `ch` to the word being built. */
  function buildFromRack(ch) {
    for (let index = 0; index < state.rack.length; index += 1) {
      if (state.rack[index].ch === ch && !state.built.includes(index)) {
        state.built.push(index);
        return true;
      }
    }
    return false;
  }

  /** Toggle a rack tile in or out of the word being built. */
  function toggleRack(index) {
    const at = state.built.indexOf(index);
    if (at === -1) state.built.push(index);
    else state.built.splice(at, 1);
  }

  /**
   * Dump the whole rack: the escape hatch when the rack holds no word under the
   * chain rule. It costs the streak (back to x1) but frees the tray to catch the
   * letters the chain needs, so a full rack can never soft-lock a round.
   */
  function dumpRack() {
    if (state.rack.length === 0) return false;
    state.rack.length = 0;
    state.built.length = 0;
    const lost = breakStreak();
    say(lost ? 'Rack dumped — streak lost' : 'Rack dumped — fresh letters incoming', 'info');
    return true;
  }

  function unbuildLast() {
    state.built.pop();
  }

  function clearBuilt() {
    state.built.length = 0;
  }

  function builtWord() {
    return state.built.map((index) => state.rack[index].ch).join('');
  }

  /**
   * Forge the word being built. It must be 3+ letters, in the dictionary, and start
   * with the chain letter when one is set. A forged word scores its letter values
   * plus a chain bonus, times the streak multiplier (and doubled in a frenzy),
   * sets the next chain letter to its last letter, and spends the rack tiles it
   * used. Every fifth link opens a frenzy. A refused word breaks the streak back
   * to x1: the multiplier is what a careful player protects.
   */
  function forge() {
    if (state.over) return 0;
    const word = builtWord();
    if (word.length < MIN_WORD) {
      const lostStreak = breakStreak();
      say(`Too short — words need 3+ letters${lostStreak ? ' · streak lost' : ''}`, 'bad');
      state.built.length = 0;
      return EVENT_INVALID;
    }
    if (state.chainLetter && word[0] !== state.chainLetter) {
      const lostStreak = breakStreak();
      say(`Chain broken — the word must start with ${state.chainLetter}${lostStreak ? ' · streak lost' : ''}`, 'bad');
      state.built.length = 0;
      return EVENT_INVALID;
    }
    if (!isWord(word)) {
      const lostStreak = breakStreak();
      say(`"${word}" is not in the dictionary${lostStreak ? ' · streak lost' : ''}`, 'bad');
      state.built.length = 0;
      return EVENT_INVALID;
    }
    const before = state.multiplier;
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.multiplier = multiplierFor(state.streak);
    const base = wordPoints(word) + state.chain * CHAIN_BONUS;
    const frenzyPay = state.frenzy > 0 ? FRENZY.multiplier : 1;
    const points = base * state.multiplier * frenzyPay;
    // Forging inside a frenzy stretches it, so a hot chain can ride one window
    // into the next milestone instead of watching it run out.
    if (state.frenzy > 0) state.frenzy = Math.min(FRENZY.seconds, state.frenzy + FRENZY.stretch);
    // The chain bonus rewards keeping the chain alive: the longer the chain going
    // in, the more the next link is worth, so a careful player outscores a lucky one.
    const used = [...state.built].sort((a, b) => b - a);
    for (const index of used) state.rack.splice(index, 1);
    state.built.length = 0;
    state.score += points;
    state.words += 1;
    state.chain += 1;
    state.longestChain = Math.max(state.longestChain, state.chain);
    state.trail.push(word);
    if (state.trail.length > 3) state.trail.shift();
    if (points > state.bestWordScore) {
      state.bestWord = word;
      state.bestWordScore = points;
    }
    state.chainLetter = word[word.length - 1];
    showPopup(`+${points}`, 'good', FIELD.width / 2, RACK.y - 140);
    if (state.multiplier > before) showPopup(`STREAK x${state.multiplier}!`, 'streak', FIELD.width / 2, RACK.y - 184);
    if (state.chain % FRENZY.every === 0) {
      state.frenzy = FRENZY.seconds;
      state.frenzies += 1;
      showPopup('FRENZY x2!', 'frenzy', FIELD.width / 2, RACK.y - 228);
      say(`FRENZY! Every forge pays double for ${FRENZY.seconds} seconds`, 'good');
    } else {
      say(`+${points}  ${word}  — next word starts with ${state.chainLetter}`, 'good');
    }
    return EVENT_FORGE;
  }

  /**
   * A refused word ends the streak; the chain itself survives the miss.
   * Returns true when a streak worth protecting (2+ clean forges) was lost.
   */
  function breakStreak() {
    const lost = state.streak >= 2;
    state.streak = 0;
    state.multiplier = 1;
    return lost;
  }

  /**
   * The autopilot's forge: find the best word the rack can form under the chain rule
   * and forge it. Returns the forged word, or null when the rack holds nothing.
   */
  function autoForge() {
    const letters = state.rack.map((tile) => tile.ch);
    const word = bestWordFrom(letters, state.chainLetter);
    if (word === null) return null;
    const used = new Set();
    for (const ch of word) {
      for (let index = 0; index < state.rack.length; index += 1) {
        if (!used.has(index) && state.rack[index].ch === ch) {
          used.add(index);
          state.built.push(index);
          break;
        }
      }
    }
    if (forge() & EVENT_FORGE) return word;
    return null;
  }

  reset();
  return { state, reset, step, buildFromRack, toggleRack, dumpRack, unbuildLast, clearBuilt, builtWord, forge, autoForge };
}
