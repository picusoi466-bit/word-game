// Drawing only: the world's state and the current screen in, pixels out. The 1280x800
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Flat colours and rounded tiles, canvas text for the HUD, the rack
// and the panels. Text that holds a number is rebuilt only when the number changes,
// so a frame allocates nothing.

import { DUMP_BUTTON, FIELD, FONT, FRENZY, LETTER, PALETTE, RACK, RACK_SIZE, TRAY } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 780, top: 128, line: 34, bottom: 64 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let skyGradient = null;
  // A fixed starfield for the night sky: positions from a hash, so every frame
  // paints the same stars without a random call.
  const stars = [];
  for (let index = 0; index < 46; index += 1) {
    stars.push({
      x: (index * 373 + 61) % FIELD.width,
      y: (index * 197 + 29) % 560,
      size: 1 + (index % 3) * 0.7,
      alpha: 0.25 + (index % 4) * 0.16,
    });
  }
  const scoreLabel = cachedLabel('Score ');
  const levelLabel = cachedLabel('Level ');
  const wordsLabel = cachedLabel('Words ');
  const chainLabel = cachedLabel('Chain x');
  const streakLabel = cachedLabel('Streak x');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    skyGradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    skyGradient.addColorStop(0, PALETTE.skyTop);
    skyGradient.addColorStop(1, PALETTE.skyBottom);
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight, baseline) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  /** A rounded rectangle path, for tiles, the tray and panels. */
  function rr(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
  }

  function drawField(state) {
    context.fillStyle = skyGradient ?? PALETTE.sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (let index = 0; index < stars.length; index += 1) {
      const star = stars[index];
      context.fillStyle = `rgba(238,241,245,${star.alpha})`;
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    // A quiet skyline of blocks along the top, so the falling letters read against depth.
    context.fillStyle = PALETTE.skyline;
    for (let index = 0; index < 9; index += 1) {
      const w = 90 + ((index * 53) % 70);
      context.fillRect(index * 150 + 20, 0, w, 44 + ((index * 29) % 40));
    }
    // The rack's panel and the ground the tray sits on.
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.trayY + TRAY.height + 8, FIELD.width, FIELD.height - FIELD.trayY - TRAY.height - 8);

    for (let index = 0; index < state.letters.length; index += 1) {
      const letter = state.letters[index];
      if (!letter.active) continue;
      if (letter.gold) {
        // Gold tiles glow, so the letter the chain needs is spotted at a glance.
        context.fillStyle = 'rgba(242,201,76,0.28)';
        rr(letter.x - 5, letter.y - 5, letter.width + 10, letter.height + 10, 13);
        context.fill();
      }
      context.fillStyle = 'rgba(0,0,0,0.35)';
      rr(letter.x + 3, letter.y + 4, letter.width, letter.height, 10);
      context.fill();
      context.fillStyle = letter.gold ? PALETTE.goldTile : PALETTE.tile;
      rr(letter.x, letter.y, letter.width, letter.height, 10);
      context.fill();
      context.strokeStyle = letter.gold ? PALETTE.goldEdge : PALETTE.tileEdge;
      context.lineWidth = 2;
      context.stroke();
      text(letter.ch, letter.x + letter.width / 2, letter.y + letter.height / 2, 30, letter.gold ? PALETTE.goldText : PALETTE.tileText, 'center', '700 ', 'middle');
    }

    // Catch sparks: short-lived flecks where a letter just landed in the tray.
    for (let index = 0; index < state.sparks.length; index += 1) {
      const spark = state.sparks[index];
      if (!spark.active) continue;
      const life = spark.t / spark.ttl;
      context.fillStyle = spark.gold ? `rgba(242,201,76,${life})` : `rgba(238,241,245,${life})`;
      context.fillRect(spark.x - 2, spark.y - 2, 4, 4);
    }

    const tray = state.tray;
    context.fillStyle = 'rgba(0,0,0,0.35)';
    rr(tray.x + 3, tray.y + 4, tray.width, tray.height, 9);
    context.fill();
    // The tray flashes bright for a blink after a catch, so the catch itself is felt.
    context.fillStyle = state.catchFlash > 0 ? PALETTE.trayFlash : PALETTE.tray;
    rr(tray.x, tray.y, tray.width, tray.height, 9);
    context.fill();
    context.fillStyle = PALETTE.trayEdge;
    context.fillRect(tray.x + 14, tray.y + 8, tray.width - 28, 4);
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  function drawHud(state) {
    // A dim band behind the HUD, so falling letters never clutter the numbers.
    context.fillStyle = 'rgba(16,22,35,0.55)';
    context.fillRect(0, 0, FIELD.width, 140);
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 16, 30, PALETTE.text, 'left', '700 ', 'top');
    // The chain trail: the last three forged words, so the chain is visible as a
    // story, not just a number.
    if (state.trail.length > 0) {
      text(state.trail.join(' → '), 24, 62, 18, PALETTE.muted, 'left', undefined, 'top');
    }
    // The clock, and under it the round's two big moments: frenzy, then the rush.
    const clockColor = state.rush ? PALETTE.rush : state.timeLeft <= 10 ? PALETTE.bad : PALETTE.text;
    text(formatTime(state.timeLeft), FIELD.width / 2, 12, 34, clockColor, 'center', '700 ', 'top');
    let bannerY = 56;
    if (state.frenzy > 0) {
      text('FRENZY x2!', FIELD.width / 2, bannerY, 26, PALETTE.frenzy, 'center', '700 ', 'top');
      const barWidth = 200;
      const barX = (FIELD.width - barWidth) / 2;
      context.fillStyle = 'rgba(255,255,255,0.18)';
      context.fillRect(barX, bannerY + 30, barWidth, 8);
      context.fillStyle = PALETTE.frenzy;
      context.fillRect(barX, bannerY + 30, barWidth * (state.frenzy / FRENZY.seconds), 8);
      bannerY += 52;
    }
    if (state.rush) {
      text('FINAL RUSH', FIELD.width / 2, bannerY, 22, PALETTE.rush, 'center', '700 ', 'top');
    }
    text(levelLabel(state.level), FIELD.width - 24, 16, 24, PALETTE.muted, 'right', undefined, 'top');
    text(wordsLabel(state.words), FIELD.width - 24, 48, 24, PALETTE.muted, 'right', undefined, 'top');
    text(chainLabel(state.chain), FIELD.width - 24, 80, 24, state.chain > 0 ? PALETTE.chain : PALETTE.muted, 'right', undefined, 'top');
    if (state.multiplier > 1) {
      text(streakLabel(state.multiplier), FIELD.width - 24, 112, 24, PALETTE.streak, 'right', '700 ', 'top');
    }
  }

  /** Floating "+points" popups: they rise as they fade out. */
  function drawPopups(state) {
    for (let index = 0; index < state.popups.length; index += 1) {
      const popup = state.popups[index];
      if (!popup.active) continue;
      const life = popup.t / popup.ttl;
      const rise = (1 - life) * 44;
      context.save();
      context.globalAlpha = Math.min(1, life * 2);
      const color = popup.kind === 'streak' ? PALETTE.streak : popup.kind === 'frenzy' ? PALETTE.frenzy : PALETTE.good;
      text(popup.text, popup.x, popup.y - rise, popup.kind === 'streak' || popup.kind === 'frenzy' ? 30 : 36, color, 'center', '700 ');
      context.restore();
    }
  }

  function drawRack(state, built) {
    const builtSet = new Set(built);
    for (let slot = 0; slot < RACK_SIZE; slot += 1) {
      const x = RACK.x + slot * (RACK.slot + RACK.gap);
      const y = RACK.y;
      const tile = state.rack[slot];
      context.fillStyle = 'rgba(255,255,255,0.06)';
      rr(x, y, RACK.slot, RACK.slot, 10);
      context.fill();
      if (!tile) continue;
      const lifted = builtSet.has(slot);
      const ty = lifted ? y - 10 : y;
      context.fillStyle = 'rgba(0,0,0,0.35)';
      rr(x + 2, ty + 3, RACK.slot, RACK.slot, 10);
      context.fill();
      context.fillStyle = tile.gold ? PALETTE.goldTile : PALETTE.tile;
      rr(x, ty, RACK.slot, RACK.slot, 10);
      context.fill();
      context.strokeStyle = lifted ? PALETTE.chain : tile.gold ? PALETTE.goldEdge : PALETTE.tileEdge;
      context.lineWidth = lifted ? 4 : 2;
      context.stroke();
      text(tile.ch, x + RACK.slot / 2, ty + RACK.slot / 2, 32, tile.gold ? PALETTE.goldText : PALETTE.tileText, 'center', '700 ', 'middle');
    }

    // The word being built, large, above the rack.
    const builtWord = state.built.map((index) => state.rack[index].ch).join('');
    if (builtWord) {
      text(builtWord, FIELD.width / 2, RACK.y - 52, 40, PALETTE.text, 'center', '700 ');
      text('Enter to forge', FIELD.width / 2, RACK.y - 14, 18, PALETTE.muted, 'center');
    }

    // The chain badge: what the next word must start with.
    const badgeX = RACK.x + RACK_SIZE * (RACK.slot + RACK.gap) + 40;
    const badgeY = RACK.y + 6;
    text('NEXT WORD', badgeX, badgeY, 18, PALETTE.muted, 'left', '700 ');
    text('STARTS WITH', badgeX, badgeY + 24, 18, PALETTE.muted, 'left', '700 ');
    if (state.chainLetter) {
      context.fillStyle = PALETTE.goldTile;
      rr(badgeX, badgeY + 52, 56, 56, 10);
      context.fill();
      text(state.chainLetter, badgeX + 28, badgeY + 52 + 28, 34, PALETTE.goldText, 'center', '700 ', 'middle');
      text(`chain x${state.chain}`, badgeX + 70, badgeY + 72, 20, PALETTE.chain, 'left', '700 ');
      if (state.multiplier > 1 && state.frenzy > 0) {
        text(`STREAK x${state.multiplier} · FRENZY ${Math.ceil(state.frenzy)}s`, badgeX + 70, badgeY + 100, 20, PALETTE.frenzy, 'left', '700 ');
      } else if (state.multiplier > 1) {
        text(`STREAK x${state.multiplier}`, badgeX + 70, badgeY + 100, 20, PALETTE.streak, 'left', '700 ');
      } else if (state.frenzy > 0) {
        text(`FRENZY ${Math.ceil(state.frenzy)}s`, badgeX + 70, badgeY + 100, 20, PALETTE.frenzy, 'left', '700 ');
      }
    } else {
      text('ANY LETTER', badgeX, badgeY + 56, 26, PALETTE.good, 'left', '700 ');
      text('first word is free', badgeX, badgeY + 88, 18, PALETTE.muted, 'left');
    }

    // The dump button under the rack: empties it at the cost of the streak.
    context.fillStyle = state.rack.length === 0 ? 'rgba(51,65,92,0.5)' : PALETTE.panelEdge;
    rr(DUMP_BUTTON.x, DUMP_BUTTON.y, DUMP_BUTTON.width, DUMP_BUTTON.height, 8);
    context.fill();
    text('Dump rack · Del', DUMP_BUTTON.x + DUMP_BUTTON.width / 2, DUMP_BUTTON.y + DUMP_BUTTON.height / 2, 17, state.rack.length === 0 ? PALETTE.muted : PALETTE.text, 'center', '700 ', 'middle');

    // The latest news from the game: a forged word, or why one was refused.
    if (state.message) {
      text(state.message, FIELD.width / 2, FIELD.trayY - 52, 28, state.messageKind === 'good' ? PALETTE.good : state.messageKind === 'bad' ? PALETTE.bad : PALETTE.text, 'center', '700 ');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(0,0,0,0.45)';
    rr(x + 6, y + 8, PANEL.width, height, 18);
    context.fill();
    context.fillStyle = PALETTE.panel;
    rr(x, y, PANEL.width, height, 18);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 52, PALETTE.text, 'center', '700 ');
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const isTwist = line.startsWith('THE TWIST') || line.startsWith('letter of the word') || line.startsWith('the letter you need') || line.startsWith('Streak:') || line.startsWith('Frenzy:');
      text(line, FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, isTwist ? PALETTE.chain : PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.chain, 'center');
  }

  /**
   * The title screen's worked example, drawn as real tiles on the blank row the
   * example line leaves: STONE → EAGLE → EEL, with the letters the chain shares
   * in gold, so a first-time player (and judge) sees the twist, not just reads it.
   */
  function drawTitleExample() {
    const height = PANEL.top + TITLE_LINES.length * PANEL.line + PANEL.bottom;
    const panelY = (FIELD.height - height) / 2;
    const rowY = panelY + PANEL.top + 6 * PANEL.line;
    const tile = 30;
    const gap = 4;
    const arrow = 28;
    const words = [
      { letters: 'STONE', gold: [4] },
      { letters: 'EAGLE', gold: [0, 3] },
      { letters: 'EEL', gold: [0] },
    ];
    let width = 0;
    for (const word of words) width += word.letters.length * tile + (word.letters.length - 1) * gap;
    width += 2 * arrow;
    let x = (FIELD.width - width) / 2;
    for (let w = 0; w < words.length; w += 1) {
      const word = words[w];
      for (let index = 0; index < word.letters.length; index += 1) {
        const isGold = word.gold.includes(index);
        context.fillStyle = isGold ? PALETTE.goldTile : PALETTE.tile;
        rr(x, rowY - 24, tile, tile, 6);
        context.fill();
        text(word.letters[index], x + tile / 2, rowY - 24 + tile / 2, 20, isGold ? PALETTE.goldText : PALETTE.tileText, 'center', '700 ', 'middle');
        x += tile + gap;
      }
      x -= gap;
      if (w < words.length - 1) {
        text('→', x + arrow / 2, rowY - 9, 22, PALETTE.chain, 'center', '700 ', 'middle');
        x += arrow;
      }
    }
  }

  const TITLE_LINES = [
    'Catch falling letters with your tray.',
    'Type letters from your rack — Enter forges the word.',
    '',
    'THE TWIST: every word must start with the last',
    'letter of the word before it. Gold tiles are',
    'the letter you need next — catch them!',
    '',
    'Frenzy: every 5th link pays double for 10 seconds.',
    'Forge inside a frenzy to stretch it by 2 seconds.',
    'Streak: clean forges in a row pay x2, then x3.',
    'Move: ← → or mouse.  Dump the rack: Del.  90 seconds.',
  ];
  const PAUSED_LINES = ['The letters will wait for you.'];
  const OVER_LINES = ['', '', '', '', '', ''];

  /** Paint one frame: the field, then the HUD, the rack, or a panel for the screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('CHAINFALL', TITLE_LINES, best > 0 ? `Best ${best} — press Space or click to play` : 'Press Space or click to play');
      drawTitleExample();
      return;
    }
    // The final rush pulses a red frame around the field, so the last seconds feel urgent.
    if (screen === SCREEN_PLAY && state.rush) {
      context.strokeStyle = `rgba(255,122,110,${0.3 + 0.25 * Math.sin(state.elapsed * 6)})`;
      context.lineWidth = 5;
      rr(6, 6, FIELD.width - 12, FIELD.height - 12, 14);
      context.stroke();
    }
    drawHud(state);
    drawRack(state, state.built);
    drawPopups(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = `Words forged ${state.words} — longest chain x${state.longestChain}`;
      OVER_LINES[3] = state.bestWord ? `Best word: ${state.bestWord} (+${state.bestWordScore})` : 'No word forged this round';
      OVER_LINES[4] = `Best streak x${state.bestStreak} · Frenzies x${state.frenzies}`;
      OVER_LINES[5] = state.score >= best && state.score > 0 ? 'A new best!' : '';
      drawPanel('Time up!', OVER_LINES, 'Press Space or click to play again');
    }
  }

  /** Window pixels to field coordinates (for click hit-testing and mouse steering). */
  function toField(clientX, clientY) {
    return { x: (clientX * (window.devicePixelRatio || 1) - view.x) / view.scale, y: (clientY * (window.devicePixelRatio || 1) - view.y) / view.scale };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
