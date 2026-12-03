// Ember Circuit — bootstrap. Live play runs a fixed-step loop on
// requestAnimationFrame; `?shot=<scene>&seed=<n>` stages one deterministic
// frame for screenshots and raises window.__shotReady when it is painted.
import { SEED_DEFAULT, STEP, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { makeInput } from './input.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';
import {
  SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE,
  makeWorld, resetRace, stepWorld,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || SEED_DEFAULT) || SEED_DEFAULT;
const shotName = params.get('shot');

const world = makeWorld(seed);
world.paused = false;

function startFromTitle() {
  if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FINISH) resetRace(world);
}

function togglePause() {
  if (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN) {
    world.paused = !world.paused;
  }
}

const input = makeInput(canvas, {
  onConfirm: startFromTitle,
  onReset: () => { if (world.screen !== SCREEN_TITLE) resetRace(world); },
  onPause: togglePause,
});

function frameSize() {
  const scale = Math.min(window.innerWidth / VIEW_WIDTH, window.innerHeight / VIEW_HEIGHT);
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  canvas.style.width = `${Math.floor(VIEW_WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_HEIGHT * scale)}px`;
}

if (shotName !== null) {
  frameSize();
  stageShot(shotName, world);
  drawWorld(ctx, world);
  window.__shotReady = true;
} else {
  frameSize();
  window.addEventListener('resize', frameSize);
  let last = performance.now();
  let debt = 0;
  const status = document.getElementById('status');
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!world.paused) {
      debt += dt;
      let guard = 0;
      while (debt >= STEP && guard < 12) {
        if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FINISH) break;
        stepWorld(world, STEP, input);
        debt -= STEP;
        guard += 1;
      }
      if (guard >= 12) debt = 0;
      if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FINISH) debt = 0;
    }
    drawWorld(ctx, world);
    if (status) {
      const lap = Math.min(world.lap, 3);
      status.textContent = world.screen === SCREEN_RACE
        ? `Lap ${lap} of 3, race time ${world.raceTime.toFixed(1)} seconds`
        : world.screen;
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
