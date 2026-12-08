// Keyboard and pointer input. Held keys give a steering direction; one-shot presses (start,
// pass, shoot, pause) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice. A mouse click is a pass aimed at the
// clicked point on the pitch.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const PASS = new Set(['Space']);
const SHOOT = new Set(['KeyX', 'KeyK']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target, toPitch) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let sprint = false;
  let actions = 0;
  let clickAim = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SHOOT;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    sprint = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const aim = toPitch(event.clientX, event.clientY);
    if (aim) {
      clickAim = aim;
      actions |= ACTION_PASS;
    } else {
      actions |= ACTION_CONFIRM;
    }
  });

  return {
    /** Steering direction as {x, y}, each -1, 0 or 1. */
    direction() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    sprinting() {
      return sprint;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The pitch point of the last click, consumed once, or null. */
    takeClickAim() {
      const aim = clickAim;
      clickAim = null;
      return aim;
    },
  };
}
