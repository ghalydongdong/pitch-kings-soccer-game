// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot:
// the controlled red player chases the ball, passes when pressed and shoots when close,
// so the frame is what a short game really looks like and the same seed always gives the
// same frame. The goal scene plays until a goal goes in; the end scene plays a whole match.
import { GOAL, MATCH_SECONDS, PITCH, STEP } from './config.js';
import { EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 55;
const GOAL_LIMIT_SECONDS = 119;
const END_SECONDS = MATCH_SECONDS + 1;

/** Steer the controlled player: chase the ball, pass when pressed, shoot when close. */
function autopilot(state) {
  const controlled = state.players[state.controlled];
  const ball = state.ball;
  const ctrl = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passAim: null, shootAim: null };
  if (!controlled) return ctrl;
  const goalX = PITCH.x + PITCH.width;
  const goalY = (GOAL.mouthTop + GOAL.mouthBottom) / 2;
  if (ball.owner === controlled) {
    const dGoal = Math.hypot(goalX - controlled.x, goalY - controlled.y);
    let pressed = false;
    for (const foe of state.players) {
      if (foe.team !== 'home' && Math.hypot(foe.x - controlled.x, foe.y - controlled.y) < 48) pressed = true;
    }
    if (dGoal < 300 && controlled.kickCooldown <= 0) {
      ctrl.shoot = true;
      // Aim for a corner: a central shot is a keeper's ball.
      ctrl.shootAim = { x: goalX, y: goalY + (controlled.y > goalY ? -58 : 58) };
      return ctrl;
    }
    if (pressed && controlled.kickCooldown <= 0) {
      ctrl.pass = true;
      return ctrl;
    }
    const dx = goalX - controlled.x;
    const dy = goalY * 0.6 + controlled.y * 0.4 - controlled.y;
    const len = Math.hypot(dx, dy) || 1;
    ctrl.mx = dx / len;
    ctrl.my = dy / len;
    ctrl.sprint = dGoal > 420;
    return ctrl;
  }
  const target = ball.owner ?? ball;
  const dx = target.x - controlled.x;
  const dy = target.y - controlled.y;
  const len = Math.hypot(dx, dy) || 1;
  ctrl.mx = dx / len;
  ctrl.my = dy / len;
  ctrl.sprint = len > 160;
  return ctrl;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, autopilot(world.state), false);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_SECONDS : name === 'goal' ? GOAL_LIMIT_SECONDS : PLAY_SECONDS;
  let goalAt = -1;
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = world.step(STEP, autopilot(world.state), true);
    if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      goalAt = index;
      if (name === 'goal') break;
    }
    if (events & EVENT_OVER) break;
  }
  if (name === 'goal' && goalAt < 0) {
    // No goal fell in the window: force the banner on the state as it stands, so the
    // frame still shows a goal celebration.
    world.state.phase = 'goal';
    world.state.banner = 2.0;
    world.state.scoreHome += 1;
    world.state.bannerText = 'GOAL! Crimson Strikers!';
    world.state.crowd = 1;
  }
  const over = world.state.phase === 'over';
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: over && world.state.scoreHome > world.state.scoreAway ? world.state.scoreHome : 0 };
}
