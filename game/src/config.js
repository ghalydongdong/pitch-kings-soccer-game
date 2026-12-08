// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

// The pitch rectangle, inside the stands. Goals sit on its left and right edges.
export const PITCH = { x: 70, y: 96, width: 1140, height: 528 };
export const GOAL = { mouthTop: 288, mouthBottom: 432, depth: 30 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two real minutes; the clock counts down from here. */
export const MATCH_SECONDS = 120;

export const BALL = { radius: 9, friction: 0.55, maxSpeed: 980 };
export const PLAYER = { radius: 14, speed: 250, sprintMultiplier: 1.55, accel: 2100 };
export const STAMINA = { max: 100, sprintDrain: 32, regen: 16, minToSprint: 12 };
export const PASS = { speed: 560, cooldown: 0.45 };
export const SHOOT = { speed: 950, cooldown: 0.7 };
export const TACKLE = { range: 24, cooldown: 0.9 };

/** Five-a-side: one keeper and four outfielders per team. */
export const TEAM_SIZE = 5;

export const TEAMS = {
  home: { key: 'home', name: 'Crimson Strikers', short: 'CRI', colour: '#e23b3b', dark: '#8f1d1d', attack: 1 },
  away: { key: 'away', name: 'Azure United', short: 'AZU', colour: '#2f7fe0', dark: '#17457f', attack: -1 },
};

export const PALETTE = {
  backdrop: '#0d1a12',
  stand: '#12291b',
  standDotA: '#e8b64c',
  standDotB: '#7fb2e5',
  standDotC: '#e58a7f',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: '#eef7ee',
  goalNet: '#f4f6f4',
  goalPost: '#ffffff',
  ball: '#ffffff',
  ballShadow: 'rgba(0,0,0,0.35)',
  hud: '#101820',
  hudEdge: '#2a3a2e',
  text: '#f2f5f0',
  muted: '#9fb3a4',
  gold: '#f2c94c',
  panel: '#16241b',
  banner: '#f2c94c',
};

/** System font stack only: no webfont, so the game loads nothing over the network. */
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest home win) is kept between visits (this browser only). */
export const BEST_KEY = 'pitch-kings.best';
