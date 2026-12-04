// Keyboard and pointer input. Arrow keys steer the tray; the mouse steers it too
// (the pointer's x position is a target the loop steers toward). Letter keys, Enter
// and Backspace are queued as typed events the loop takes once, so a key between two
// frames is never lost and never counted twice. One-shot presses (start, restart,
// pause) are queued as bit flags the same way.
//
// Note the A and D keys do NOT steer here (unlike the usual arcade layout): they
// are letters the player types into words, so steering is arrows and mouse only.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft']);
const RIGHT = new Set(['ArrowRight']);
const CONFIRM = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const LETTERS = new Set([
  'KeyA', 'KeyB', 'KeyC', 'KeyD', 'KeyE', 'KeyF', 'KeyG', 'KeyH', 'KeyI', 'KeyJ',
  'KeyK', 'KeyL', 'KeyM', 'KeyN', 'KeyO', 'KeyP', 'KeyQ', 'KeyR', 'KeyS', 'KeyT',
  'KeyU', 'KeyV', 'KeyW', 'KeyX', 'KeyY', 'KeyZ',
]);

export function createInput(target) {
  let left = false;
  let right = false;
  let actions = 0;
  const typed = [];
  const clicks = [];
  let pointerX = null;
  let pointerSeenAt = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'Enter') {
      if (!event.repeat) typed.push({ type: 'enter' });
    } else if (event.code === 'Backspace') {
      if (!event.repeat) typed.push({ type: 'backspace' });
    } else if (event.code === 'Delete') {
      // Delete dumps the rack (a letter key cannot: every letter types a word).
      if (!event.repeat) typed.push({ type: 'dump' });
    } else if (LETTERS.has(event.code)) {
      if (!event.repeat) typed.push({ type: 'letter', ch: event.code.slice(3) });
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
  });
  window.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
    pointerSeenAt = performance.now();
  });
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    clicks.push({ x: event.clientX, y: event.clientY });
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both (arrow keys only). */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The pointer's last x in window pixels, and when it was seen. */
    pointer() {
      return { x: pointerX, seenAt: pointerSeenAt };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The typed letters and edits since the last call, in order. */
    takeTyped() {
      return typed.splice(0, typed.length);
    },
    /** The pointer clicks since the last call, in window pixels. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    /** Drop any queued typing (used when a new game starts). */
    clearTyped() {
      typed.length = 0;
    },
  };
}
