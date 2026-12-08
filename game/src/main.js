// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and full time. A goal is its own whistle:
// a short WebAudio beep, made on the first gesture so browsers allow it.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

let audio = null;
function beep(frequency, seconds) {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + seconds);
  } catch {
    // Audio is decoration: a silent game is still a full game.
  }
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 1.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toPitch);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  // One-shot pass/shoot presses, taken once per frame in handleActions and handed to the
  // next step, so a press is never lost and never counted twice.
  let pendingPass = false;
  let pendingShoot = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick off. Crimson Strikers versus Azure United. Two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = world.state.scoreHome - world.state.scoreAway;
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    beep(392, 0.5);
    announce(`Full time. Crimson Strikers ${world.state.scoreHome}, Azure United ${world.state.scoreAway}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_PASS) pendingPass = true;
    if (actions & ACTION_SHOOT) pendingShoot = true;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passAim: null, shootAim: null }, false);
      return;
    }
    const direction = input.direction();
    const ctrl = {
      mx: direction.x,
      my: direction.y,
      sprint: input.sprinting(),
      pass: pendingPass,
      shoot: pendingShoot,
      passAim: null,
      shootAim: null,
    };
    pendingPass = false;
    pendingShoot = false;
    if (ctrl.pass) ctrl.passAim = input.takeClickAim();
    const events = world.step(STEP, ctrl, true);
    if (events & EVENT_OVER) endGame();
    else if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      beep(523, 0.35);
      setTimeout(() => beep(659, 0.4), 140);
      announce(`${world.state.bannerText} ${world.state.scoreHome} — ${world.state.scoreAway}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    time += Math.min((now - last) / 1000, MAX_FRAME);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, time);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pitch Kings. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
