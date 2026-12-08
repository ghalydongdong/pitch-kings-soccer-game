// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The pitch
// is striped with marked areas, the stands hold a crowd that jumps when a goal goes in, and the
// scoreboard, clock, stamina bar and panels are canvas text. Text that holds a number is rebuilt
// only when the number changes, so a frame allocates nothing.
import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 72 };
const CROWD_DOTS = 420;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('');
  const clockLabel = cachedLabel('');
  const halfLabel = cachedLabel('');
  const shotsLabel = cachedLabel('Shots ');
  const finalLabel = cachedLabel('');
  const bestLabel = cachedLabel('Best home win ');

  // The crowd, fixed at boot so it never flickers: dots in the stands above and below the pitch.
  const crowd = [];
  let seed = 1234567;
  for (let index = 0; index < CROWD_DOTS; index += 1) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    const top = index % 2 === 0;
    // The top row sits in the strip between the scoreboard bar and the pitch, so the
    // scoreboard never hides it; the bottom row sits below the pitch.
    crowd.push({
      x: 24 + (seed % 1232),
      y: top ? 70 + (seed % 22) : PITCH.y + PITCH.height + 12 + (seed % 40),
      colour: [PALETTE.standDotA, PALETTE.standDotB, PALETTE.standDotC][seed % 3],
      phase: (seed % 628) / 100,
    });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawCrowd(state, time) {
    for (let index = 0; index < crowd.length; index += 1) {
      const dot = crowd[index];
      const jump = state.crowd > 0 ? Math.abs(Math.sin(time * 9 + dot.phase)) * state.crowd * 7 : 0;
      context.fillStyle = dot.colour;
      context.fillRect(dot.x, dot.y - jump, 5, 5);
    }
  }

  function drawPitch() {
    // Grass stripes.
    for (let stripe = 0; stripe < 10; stripe += 1) {
      context.fillStyle = stripe % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (stripe * PITCH.width) / 10, PITCH.y, PITCH.width / 10, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 74, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, six-yard boxes and spots, both ends.
    for (const side of [0, 1]) {
      const left = side === 0;
      const boxW = 150;
      const boxH = 300;
      const sixW = 62;
      const sixH = 180;
      const bx = left ? PITCH.x : PITCH.x + PITCH.width - boxW;
      const sx = left ? PITCH.x : PITCH.x + PITCH.width - sixW;
      context.strokeRect(bx, PITCH.y + (PITCH.height - boxH) / 2, boxW, boxH);
      context.strokeRect(sx, PITCH.y + (PITCH.height - sixH) / 2, sixW, sixH);
      context.beginPath();
      context.arc(left ? PITCH.x + 108 : PITCH.x + PITCH.width - 108, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs.
      const cx = left ? PITCH.x : PITCH.x + PITCH.width;
      const cyTop = PITCH.y;
      const cyBottom = PITCH.y + PITCH.height;
      context.beginPath();
      context.arc(cx, cyTop, 18, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
      context.stroke();
      context.beginPath();
      context.arc(cx, cyBottom, 18, left ? -Math.PI / 2 : Math.PI, left ? 0 : Math.PI * 1.5);
      context.stroke();
    }
    // Goals: net boxes outside the pitch, posts on the line.
    for (const side of [0, 1]) {
      const left = side === 0;
      const gx = left ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      context.fillStyle = PALETTE.goalNet;
      context.globalAlpha = 0.85;
      context.fillRect(gx, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
      context.globalAlpha = 1;
      context.strokeStyle = PALETTE.goalPost;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(left ? PITCH.x : PITCH.x + PITCH.width, GOAL.mouthTop);
      context.lineTo(left ? PITCH.x : PITCH.x + PITCH.width, GOAL.mouthBottom);
      context.stroke();
      context.fillStyle = PALETTE.goalPost;
      context.beginPath();
      context.arc(left ? PITCH.x : PITCH.x + PITCH.width, GOAL.mouthTop, 6, 0, Math.PI * 2);
      context.arc(left ? PITCH.x : PITCH.x + PITCH.width, GOAL.mouthBottom, 6, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = PALETTE.line;
      context.lineWidth = 3;
    }
  }

  function drawPlayer(player, controlled, time) {
    const team = TEAMS[player.team];
    // Soft shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(player.x + 3, player.y + 5, PLAYER.radius, PLAYER.radius * 0.45, 0, 0, Math.PI * 2);
    context.fill();
    // Sprinting players lean: a short motion streak behind them.
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > 300) {
      context.strokeStyle = team.colour;
      context.globalAlpha = 0.5;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(player.x - player.vx * 0.06, player.y - player.vy * 0.06);
      context.lineTo(player.x, player.y);
      context.stroke();
      context.globalAlpha = 1;
    }
    // The controlled player's ring pulses so the eye finds them at once.
    if (controlled) {
      const pulse = 3 + Math.sin(time * 5) * 1.5;
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius + 6 + pulse, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(player.x, player.y - PLAYER.radius - 14);
      context.lineTo(player.x - 7, player.y - PLAYER.radius - 24);
      context.lineTo(player.x + 7, player.y - PLAYER.radius - 24);
      context.closePath();
      context.fill();
    }
    context.fillStyle = team.colour;
    context.beginPath();
    context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = team.dark;
    context.lineWidth = 2.5;
    context.stroke();
    // Facing tick.
    context.strokeStyle = '#ffffff';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(player.x, player.y);
    context.lineTo(player.x + player.fx * (PLAYER.radius + 3), player.y + player.fy * (PLAYER.radius + 3));
    context.stroke();
    // Shirt number.
    text(String(player.number), player.x, player.y + 5, 15, '#ffffff', 'center', 'bold ');
  }

  function drawBall(ball) {
    context.fillStyle = PALETTE.ballShadow;
    context.beginPath();
    context.ellipse(ball.x + 4, ball.y + 6, BALL.radius, BALL.radius * 0.5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#222';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#222';
    context.beginPath();
    context.arc(ball.x, ball.y, 3, 0, Math.PI * 2);
    context.fill();
  }

  function drawHud(state) {
    // Scoreboard bar.
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, 64);
    context.fillStyle = PALETTE.hudEdge;
    context.fillRect(0, 64, FIELD.width, 3);
    context.textBaseline = 'alphabetic';
    text('CRI', 24, 42, 26, TEAMS.home.colour, 'left', 'bold ');
    text(scoreLabel(`${state.scoreHome}  —  ${state.scoreAway}`), FIELD.width / 2 - 130, 44, 30, PALETTE.text, 'center', 'bold ');
    text('AZU', FIELD.width - 24, 42, 26, TEAMS.away.colour, 'right', 'bold ');
    const half = state.clock > 60 ? '1ST HALF' : state.clock > 0 ? '2ND HALF' : 'FULL TIME';
    text(clockLabel(clockText(state.clock)), FIELD.width / 2 + 150, 42, 26, PALETTE.gold, 'center', 'bold ');
    text(halfLabel(half), FIELD.width / 2 + 150, 60, 13, PALETTE.muted, 'center');
    text(shotsLabel(state.shotsHome + state.shotsAway), 24, 60, 13, PALETTE.muted, 'left');
    text('PITCH KINGS', FIELD.width - 24, 60, 13, PALETTE.muted, 'right');

    // Stamina bar, bottom left, and the controls hint, bottom right.
    const controlled = state.players[state.controlled];
    const stamina = controlled ? controlled.stamina : 100;
    context.fillStyle = 'rgba(10,18,12,0.75)';
    context.fillRect(16, FIELD.height - 34, 220, 22);
    context.fillStyle = stamina > 30 ? '#7ed957' : '#e23b3b';
    context.fillRect(20, FIELD.height - 30, 140 * (stamina / 100), 14);
    text('SPRINT', 166, FIELD.height - 16, 13, PALETTE.text, 'left', 'bold ');
    text('WASD move · Shift sprint · Space pass · X shoot · Click pass · P pause', FIELD.width - 16, FIELD.height - 16, 13, PALETTE.muted, 'right');
  }

  function drawGoalBanner(state) {
    if (state.phase !== 'goal' || state.banner <= 0) return;
    const pop = Math.min(1, (2.2 - state.banner) * 5);
    const size = Math.round(64 * (0.7 + 0.3 * pop));
    context.fillStyle = 'rgba(10,18,12,0.72)';
    context.fillRect(0, FIELD.height / 2 - 84, FIELD.width, 130);
    text(state.bannerText, FIELD.width / 2, FIELD.height / 2 - 6, size, PALETTE.banner, 'center', 'bold ');
    text(`${TEAMS.home.short} ${state.scoreHome} — ${state.scoreAway} ${TEAMS.away.short}`, FIELD.width / 2, FIELD.height / 2 + 32, 26, PALETTE.text, 'center', 'bold ');
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(8,14,10,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent ?? PALETTE.gold;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 52, accent ?? PALETTE.gold, 'center', 'bold ');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.text, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Five-a-side football. Two minutes, one winner.',
    'Crimson Strikers (you) vs Azure United.',
    'Move with WASD or arrows. Shift sprints — watch stamina.',
    'Space passes, X shoots, click the pitch to pass there.',
    'First to the final whistle wins. Mind the keeper.',
    '',
  ];
  const PAUSED_LINES = ['The clock is stopped. The crowd waits.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the stands, the pitch, the players and ball, then the HUD or a panel. */
  function draw(state, screen, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawCrowd(state, time);
    drawPitch();
    for (let index = 0; index < state.players.length; index += 1) {
      drawPlayer(state.players[index], screen === SCREEN_PLAY && index === state.controlled, time);
    }
    drawBall(state.ball);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('PITCH KINGS', TITLE_LINES, 'Press Space or click to kick off');
      return;
    }
    drawHud(state);
    drawGoalBanner(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume', PALETTE.text);
    else if (screen === SCREEN_OVER) {
      const homeWon = state.scoreHome > state.scoreAway;
      const drawn = state.scoreHome === state.scoreAway;
      OVER_LINES[0] = finalLabel(`${TEAMS.home.short} ${state.scoreHome} — ${state.scoreAway} ${TEAMS.away.short}`);
      OVER_LINES[1] = drawn ? 'A draw — the crowd wants a rematch.' : homeWon ? 'Crimson Strikers take the crown!' : 'Azure United steal it at the death.';
      OVER_LINES[2] = `Shots ${state.shotsHome} — ${state.shotsAway} · Passes ${state.passes} · ${bestLabel(best)}`;
      drawPanel('FULL TIME', OVER_LINES, 'Press Space or click for a rematch', homeWon ? PALETTE.gold : PALETTE.text);
    }
  }

  /** Convert a window point to a pitch point, or null when it is off the pitch. */
  function toPitch(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * FIELD.width;
    const y = ((clientY - rect.top) / rect.height) * FIELD.height;
    if (x < PITCH.x || x > PITCH.x + PITCH.width || y < PITCH.y || y > PITCH.y + PITCH.height) return null;
    return { x, y };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toPitch };
}
