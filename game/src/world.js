// Chainfall's rules and state, with no drawing and no browser in it: the tray, the
// falling letters, the rack, the word chain, the clock and the score. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens. Nothing here allocates after createWorld
// returns, except the short strings a forge writes.

import {
  CHAIN_BONUS, CHAIN_LETTER_CHANCE, FIELD, LETTER, LETTER_WEIGHTS, LEVEL,
  MIN_WORD, POOL_SIZE, RACK_SIZE, ROUND_SECONDS, TRAY,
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
function pickLetter(random, chainLetter) {
  if (chainLetter && random() < CHAIN_LETTER_CHANCE) return { ch: chainLetter, gold: true };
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
  const state = {
    tray, letters,
    rack: [], built: [],
    chainLetter: null,
    score: 0, words: 0, chain: 0, longestChain: 0,
    bestWord: '', bestWordScore: 0,
    timeLeft: ROUND_SECONDS, elapsed: 0, level: 1,
    message: '', messageKind: 'info', messageT: 0,
    over: false, spawnTimer: 0,
  };

  function reset() {
    tray.x = (FIELD.width - tray.width) / 2;
    for (const letter of letters) letter.active = false;
    state.rack.length = 0;
    state.built.length = 0;
    state.chainLetter = null;
    state.score = 0;
    state.words = 0;
    state.chain = 0;
    state.longestChain = 0;
    state.bestWord = '';
    state.bestWordScore = 0;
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
    return Math.max(LETTER.minInterval, LETTER.interval * LETTER.intervalScale ** (state.level - 1));
  }

  function spawnLetter() {
    const letter = freeLetter();
    if (letter === null) return;
    const picked = pickLetter(random, state.chainLetter);
    letter.active = true;
    letter.ch = picked.ch;
    letter.gold = picked.gold;
    letter.width = LETTER.size;
    letter.height = LETTER.size;
    letter.x = random() * (FIELD.width - letter.width);
    letter.y = -letter.height;
    letter.speed = LETTER.speed + LETTER.speedPerLevel * (state.level - 1) + random() * LETTER.speedJitter;
  }

  function say(text, kind) {
    state.message = text;
    state.messageKind = kind;
    state.messageT = 1.8;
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

    tray.x = Math.min(FIELD.width - tray.width, Math.max(0, tray.x + direction * TRAY.speed * dt));
    if (state.messageT > 0) {
      state.messageT = Math.max(0, state.messageT - dt);
      if (state.messageT === 0) state.message = '';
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
   * plus a chain bonus, sets the next chain letter to its last letter, and spends
   * the rack tiles it used.
   */
  function forge() {
    if (state.over) return 0;
    const word = builtWord();
    if (word.length < MIN_WORD) {
      say('Too short — words need 3+ letters', 'bad');
      state.built.length = 0;
      return EVENT_INVALID;
    }
    if (state.chainLetter && word[0] !== state.chainLetter) {
      say(`Chain broken — the word must start with ${state.chainLetter}`, 'bad');
      state.built.length = 0;
      return EVENT_INVALID;
    }
    if (!isWord(word)) {
      say(`"${word}" is not in the dictionary`, 'bad');
      state.built.length = 0;
      return EVENT_INVALID;
    }
    const points = wordPoints(word) + state.chain * CHAIN_BONUS;
    // The chain bonus rewards keeping the chain alive: the longer the chain going
    // in, the more the next link is worth, so a careful player outscores a lucky one.
    const used = [...state.built].sort((a, b) => b - a);
    for (const index of used) state.rack.splice(index, 1);
    state.built.length = 0;
    state.score += points;
    state.words += 1;
    state.chain += 1;
    state.longestChain = Math.max(state.longestChain, state.chain);
    if (points > state.bestWordScore) {
      state.bestWord = word;
      state.bestWordScore = points;
    }
    state.chainLetter = word[word.length - 1];
    say(`+${points}  ${word}  — next word starts with ${state.chainLetter}`, 'good');
    return EVENT_FORGE;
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
  return { state, reset, step, buildFromRack, toggleRack, unbuildLast, clearBuilt, builtWord, forge, autoForge };
}
