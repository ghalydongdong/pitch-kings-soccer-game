// The game's rules and state, with no drawing and no browser in it: two five-a-side teams,
// the ball's physics, passing, shooting, tackling, keepers, the match clock and the goals.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react without the world knowing about screens or sound. Nothing here allocates after
// createWorld returns.
import { BALL, GOAL, MATCH_SECONDS, PASS, PITCH, PLAYER, SHOOT, STAMINA, TACKLE, TEAMS } from './config.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_OVER = 4;

const GOAL_BANNER_SECONDS = 2.2;
const KICKOFF_FREEZE = 0.4;

/** Formation spots as fractions of the pitch, for a team attacking to the right. */
const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.28 },
  { role: 'DF', x: 0.24, y: 0.72 },
  { role: 'MF', x: 0.46, y: 0.5 },
  { role: 'FW', x: 0.66, y: 0.5 },
];

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makeTeam(team, random) {
  const players = [];
  for (let index = 0; index < FORMATION.length; index += 1) {
    const spot = FORMATION[index];
    const fx = team.attack === 1 ? spot.x : 1 - spot.x;
    players.push({
      team: team.key,
      role: spot.role,
      number: index + 1,
      x: PITCH.x + fx * PITCH.width,
      y: PITCH.y + spot.y * PITCH.height,
      homeX: PITCH.x + fx * PITCH.width,
      homeY: PITCH.y + spot.y * PITCH.height,
      vx: 0,
      vy: 0,
      fx: team.attack,
      fy: 0,
      stamina: STAMINA.max,
      kickCooldown: 0,
      tackleCooldown: 0,
      dive: 0,
    });
  }
  return players;
}

export function createWorld(random) {
  const players = [...makeTeam(TEAMS.home, random), ...makeTeam(TEAMS.away, random)];
  const ball = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2, vx: 0, vy: 0, owner: null, freeTimer: 0 };
  const state = {
    players,
    ball,
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS,
    phase: 'play',
    banner: 0,
    bannerText: '',
    lastScorer: 'home',
    lastKick: null,
    crowd: 0,
    shotsHome: 0,
    shotsAway: 0,
    saves: 0,
    passes: 0,
    controlled: 4,
    elapsed: 0,
    kickoffFreeze: 0,
  };

  function goalX(teamKey) {
    return teamKey === 'home' ? PITCH.x + PITCH.width : PITCH.x;
  }

  function ownGoalX(teamKey) {
    return teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.width;
  }

  function resetPositions(kickoffTeam) {
    for (const player of players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.fx = player.team === 'home' ? 1 : -1;
      player.fy = 0;
      player.kickCooldown = 0;
      player.tackleCooldown = 0;
      player.dive = 0;
    }
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = PITCH.y + PITCH.height / 2;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = null;
    ball.freeTimer = 0;
    if (kickoffTeam) {
      const kicker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
      if (kicker) {
        ball.owner = kicker;
        ball.x = kicker.x + kicker.fx * 20;
        ball.y = kicker.y;
      }
    }
    state.controlled = 4;
    state.kickoffFreeze = KICKOFF_FREEZE;
  }

  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.clock = MATCH_SECONDS;
    state.phase = 'play';
    state.banner = 0;
    state.bannerText = '';
    state.lastScorer = 'home';
    state.lastKick = null;
    state.crowd = 0;
    state.shotsHome = 0;
    state.shotsAway = 0;
    state.saves = 0;
    state.passes = 0;
    state.elapsed = 0;
    resetPositions('home');
  }

  function nearestHomeOutfielder() {
    let best = null;
    let bestDist = Infinity;
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (player.team !== 'home' || player.role === 'GK') continue;
      const d = dist(player.x, player.y, ball.x, ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = index;
      }
    }
    return best ?? 4;
  }

  function movePlayer(player, tx, ty, dt, speedScale) {
    // Velocity steering with arrival braking: the wanted speed shrinks as the target
    // nears, so a keeper stops on the ball's line instead of sliding past it.
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    const speed = PLAYER.speed * speedScale;
    let wantX = 0;
    let wantY = 0;
    if (d > 2) {
      const want = Math.min(speed, d * 7);
      wantX = (dx / d) * want;
      wantY = (dy / d) * want;
      player.fx = dx / d;
      player.fy = dy / d;
    }
    const ax = wantX - player.vx;
    const ay = wantY - player.vy;
    const aLen = Math.hypot(ax, ay);
    const maxA = PLAYER.accel * dt;
    if (aLen > maxA) {
      player.vx += (ax / aLen) * maxA;
      player.vy += (ay / aLen) * maxA;
    } else {
      player.vx = wantX;
      player.vy = wantY;
    }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = Math.min(PITCH.x + PITCH.width - PLAYER.radius, Math.max(PITCH.x + PLAYER.radius, player.x));
    player.y = Math.min(PITCH.y + PITCH.height - PLAYER.radius, Math.max(PITCH.y + PLAYER.radius, player.y));
  }

  function bestPassTarget(passer) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== passer.team || mate === passer) continue;
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const d = Math.hypot(dx, dy);
      if (d < 30) continue;
      // Prefer mates ahead, in space, and not crowded by opponents.
      let crowded = 0;
      for (const foe of players) {
        if (foe.team !== passer.team && dist(foe.x, foe.y, mate.x, mate.y) < 70) crowded += 1;
      }
      const ahead = passer.team === 'home' ? dx : -dx;
      const score = ahead * 0.6 + d * 0.25 - crowded * 90 + random() * 20;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function kickBall(player, tx, ty, speed, kind) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.owner = null;
    ball.freeTimer = 0.35;
    state.lastKick = kind;
    player.kickCooldown = player === players[state.controlled] ? PASS.cooldown : SHOOT.cooldown;
  }

  function passBall(player, aim) {
    let target = null;
    if (aim) {
      // The teammate nearest the clicked point.
      let bestDist = Infinity;
      for (const mate of players) {
        if (mate.team !== player.team || mate === player) continue;
        const d = dist(mate.x, mate.y, aim.x, aim.y);
        if (d < bestDist) {
          bestDist = d;
          target = mate;
        }
      }
    } else {
      target = bestPassTarget(player);
    }
    if (target === null) return;
    state.passes += 1;
    // Lead the receiver slightly.
    kickBall(player, target.x + target.vx * 0.25, target.y + target.vy * 0.25, PASS.speed, 'pass');
  }

  function shootBall(player, aim) {
    const gx = goalX(player.team);
    const mouthY = aim
      ? Math.min(GOAL.mouthBottom - 12, Math.max(GOAL.mouthTop + 12, aim.y))
      : GOAL.mouthTop + 14 + random() * (GOAL.mouthBottom - GOAL.mouthTop - 28);
    if (player.team === 'home') state.shotsHome += 1;
    else state.shotsAway += 1;
    kickBall(player, gx, mouthY, SHOOT.speed, 'shoot');
  }

  function doGoal(scoringTeam) {
    if (scoringTeam === 'home') state.scoreHome += 1;
    else state.scoreAway += 1;
    state.phase = 'goal';
    state.banner = GOAL_BANNER_SECONDS;
    state.bannerText = scoringTeam === 'home' ? 'GOAL! Crimson Strikers!' : 'GOAL! Azure United!';
    state.lastScorer = scoringTeam;
    state.crowd = 1;
    ball.vx = 0;
    ball.vy = 0;
  }

  function stepBall(dt) {
    if (ball.owner) {
      const owner = ball.owner;
      ball.x = owner.x + owner.fx * 20;
      ball.y = owner.y + owner.fy * 20;
      ball.vx = 0;
      ball.vy = 0;
      return 0;
    }
    if (ball.freeTimer > 0) ball.freeTimer -= dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) > BALL.maxSpeed) {
      const v = Math.hypot(ball.vx, ball.vy);
      ball.vx = (ball.vx / v) * BALL.maxSpeed;
      ball.vy = (ball.vy / v) * BALL.maxSpeed;
    }
    const inMouth = ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom;
    // Only a shot, or a very hard deflection, counts: a pass drifting over the line does not.
    const scoring = state.lastKick === 'shoot' || Math.hypot(ball.vx, ball.vy) > 650;
    if (ball.x - BALL.radius < PITCH.x) {
      if (inMouth && ball.vx < 0 && scoring) {
        doGoal('away');
        return EVENT_GOAL_AWAY;
      }
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x + BALL.radius > PITCH.x + PITCH.width) {
      if (inMouth && ball.vx > 0 && scoring) {
        doGoal('home');
        return EVENT_GOAL_HOME;
      }
      ball.x = PITCH.x + PITCH.width - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    if (ball.y - BALL.radius < PITCH.y) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
    }
    if (ball.y + BALL.radius > PITCH.y + PITCH.height) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    return 0;
  }

  function tryCatch() {
    if (ball.owner) return;
    // A keeper parries any ball that reaches them, however hard it comes in, even just
    // after the kick — a shot from close in arrives before the ball can be caught.
    for (const player of players) {
      if (player.role !== 'GK') continue;
      if (dist(player.x, player.y, ball.x, ball.y) < 24) {
        ball.vx = (player.team === 'home' ? 1 : -1) * 480;
        ball.vy = (random() - 0.5) * 520;
        ball.freeTimer = 0.3;
        state.lastKick = 'save';
        state.saves += 1;
        player.dive = 0.3;
        return;
      }
    }
    if (ball.freeTimer > 0) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 430) return;
    let best = null;
    let bestDist = Infinity;
    for (const player of players) {
      const reach = player.role === 'GK' ? 30 : 22;
      const d = dist(player.x, player.y, ball.x, ball.y);
      if (d < reach && d < bestDist) {
        bestDist = d;
        best = player;
      }
    }
    if (best) {
      ball.owner = best;
      state.lastKick = null;
      if (best.team === 'home' && best.role !== 'GK') {
        state.controlled = players.indexOf(best);
      }
    }
  }

  function tryTackles(dt) {
    if (!ball.owner) return;
    const owner = ball.owner;
    for (const foe of players) {
      if (foe.team === owner.team || foe.tackleCooldown > 0) continue;
      if (dist(foe.x, foe.y, ball.x, ball.y) < TACKLE.range) {
        foe.tackleCooldown = TACKLE.cooldown;
        ball.owner = null;
        ball.freeTimer = 0.2;
        state.lastKick = 'tackle';
        const angle = Math.atan2(ball.y - foe.y, ball.x - foe.x) + (random() - 0.5) * 0.9;
        ball.vx = Math.cos(angle) * 300;
        ball.vy = Math.sin(angle) * 300;
        if (owner.team === 'home') state.controlled = nearestHomeOutfielder();
        return;
      }
    }
  }

  function aiMove(player, dt) {
    const team = TEAMS[player.team];
    const gx = goalX(player.team);
    const ogx = ownGoalX(player.team);
    const ballOwner = ball.owner;
    const myTeamHasBall = ballOwner !== null && ballOwner.team === player.team;

    if (player.role === 'GK') {
      // Read a free ball coming at the goal: meet it where it will cross the line.
      const towardGoal = player.team === 'home' ? ball.vx < -60 : ball.vx > 60;
      if (ball.owner === null && towardGoal) {
        const t = (ogx - ball.x) / (ball.vx || 1);
        if (t > 0 && t < 0.9) {
          // The keeper reads the shot, but not perfectly: a well-placed ball beats them.
          const yAt = ball.y + ball.vy * t + (random() - 0.5) * 120;
          if (yAt > GOAL.mouthTop - 40 && yAt < GOAL.mouthBottom + 40) {
            player.dive = 0.3;
            movePlayer(player, ogx + (player.team === 'home' ? 22 : -22), yAt, dt, 1.4);
            return;
          }
        }
      }
      const guardX = ogx + (player.team === 'home' ? 26 : -26);
      const guardY = Math.min(GOAL.mouthBottom + 46, Math.max(GOAL.mouthTop - 46, ball.y));
      movePlayer(player, guardX, guardY, dt, 0.9);
      return;
    }

    if (ballOwner === player) {
      // Dribble at the goal; shoot close in, pass when pressed.
      const dGoal = dist(player.x, player.y, gx, (GOAL.mouthTop + GOAL.mouthBottom) / 2);
      let pressed = false;
      for (const foe of players) {
        if (foe.team !== player.team && dist(foe.x, foe.y, player.x, player.y) < 46) pressed = true;
      }
      if (dGoal < 290 && player.kickCooldown <= 0) {
        shootBall(player, null);
        return;
      }
      if (pressed && player.kickCooldown <= 0 && random() < 0.6) {
        passBall(player, null);
        return;
      }
      const push = team.attack;
      movePlayer(player, player.x + push * 160, (GOAL.mouthTop + GOAL.mouthBottom) / 2 + (player.y - (GOAL.mouthTop + GOAL.mouthBottom) / 2) * 0.4, dt, 0.85);
      return;
    }

    if (ballOwner === null) {
      // Chase the loose ball if closest on the team, else hold shape.
      let closest = true;
      for (const mate of players) {
        if (mate.team === player.team && mate.role !== 'GK' && mate !== player && dist(mate.x, mate.y, ball.x, ball.y) < dist(player.x, player.y, ball.x, ball.y) - 8) closest = false;
      }
      if (closest) {
        movePlayer(player, ball.x, ball.y, dt, 1.0);
        return;
      }
    } else if (!myTeamHasBall) {
      // Press the carrier if closest, else mark space.
      let closest = true;
      for (const mate of players) {
        if (mate.team === player.team && mate.role !== 'GK' && mate !== player && dist(mate.x, mate.y, ballOwner.x, ballOwner.y) < dist(player.x, player.y, ballOwner.x, ballOwner.y) - 8) closest = false;
      }
      if (closest) {
        movePlayer(player, ballOwner.x, ballOwner.y, dt, 1.02);
        return;
      }
    }

    // Hold formation, shifted toward the ball.
    const shiftX = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.22;
    const shiftY = (ball.y - (PITCH.y + PITCH.height / 2)) * 0.18;
    movePlayer(player, player.homeX + shiftX, player.homeY + shiftY, dt, 0.8);
  }

  /**
   * One fixed step. `ctrl` is the human input for the controlled home outfielder:
   * {mx, my, sprint, pass, shoot, passAim, shootAim}. With `active` false (title screen)
   * the players idle in formation and the clock does not run.
   */
  function step(dt, ctrl, active) {
    let events = 0;
    if (state.phase === 'goal') {
      state.banner -= dt;
      state.crowd = Math.max(0, state.crowd - dt * 0.25);
      // The clock runs through the celebration, as in a real match.
      state.clock -= dt;
      if (state.clock <= 0) {
        state.clock = 0;
        state.phase = 'over';
        return EVENT_OVER;
      }
      if (state.banner <= 0) {
        state.phase = 'play';
        state.banner = 0;
        resetPositions(state.lastScorer === 'home' ? 'away' : 'home');
      }
      return events;
    }
    if (!active) return events;
    if (state.phase !== 'play') return events;

    state.elapsed += dt;
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return EVENT_OVER;
    }
    if (state.crowd > 0) state.crowd = Math.max(0, state.crowd - dt * 0.12);
    if (state.kickoffFreeze > 0) state.kickoffFreeze -= dt;

    for (const player of players) {
      if (player.kickCooldown > 0) player.kickCooldown -= dt;
      if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
      if (player.dive > 0) player.dive -= dt;
    }

    // The human's player.
    const controlled = players[state.controlled];
    if (controlled) {
      const wantSprint = ctrl.sprint && controlled.stamina > STAMINA.minToSprint && (ctrl.mx !== 0 || ctrl.my !== 0);
      if (wantSprint) controlled.stamina = Math.max(0, controlled.stamina - STAMINA.sprintDrain * dt);
      else controlled.stamina = Math.min(STAMINA.max, controlled.stamina + STAMINA.regen * dt);
      const speed = wantSprint ? PLAYER.sprintMultiplier : 1;
      const tx = controlled.x + ctrl.mx * 100;
      const ty = controlled.y + ctrl.my * 100;
      if (ctrl.mx !== 0 || ctrl.my !== 0) {
        const len = Math.hypot(ctrl.mx, ctrl.my) || 1;
        controlled.fx = ctrl.mx / len;
        controlled.fy = ctrl.my / len;
      }
      movePlayer(controlled, tx, ty, dt, speed);
      if (ball.owner === controlled && controlled.kickCooldown <= 0 && state.kickoffFreeze <= 0) {
        if (ctrl.shoot) shootBall(controlled, ctrl.shootAim ?? null);
        else if (ctrl.pass) passBall(controlled, ctrl.passAim ?? null);
      }
    }

    for (let index = 0; index < players.length; index += 1) {
      if (index === state.controlled) continue;
      aiMove(players[index], dt);
    }

    events |= stepBall(dt);
    tryCatch();
    tryTackles(dt);

    // The ball changed hands: keep the human on the nearest home outfielder.
    if (ball.owner === null || ball.owner.team === 'away') {
      const next = nearestHomeOutfielder();
      if (next !== state.controlled) state.controlled = next;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
