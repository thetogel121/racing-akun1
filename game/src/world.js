// Ember Circuit — race state. The world owns the car, the lap and gate
// bookkeeping, the countdown and the clock; the renderer only draws what the
// world says. Gates must be passed in order before the finish line counts,
// so cutting the course can never steal a lap.
import { LAPS_TO_WIN, STEP } from './config.js';
import { makeCar, stepCar } from './car.js';
import { buildTrack, nearestSample } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISH = 'finish';

export function makeWorld(seed) {
  const track = buildTrack(seed);
  const world = {
    track,
    car: makeCar(track),
    screen: SCREEN_TITLE,
    countdown: 0,
    raceTime: 0,
    lapStart: 0,
    lap: 1,
    lapTimes: [],
    bestLap: 0,
    gatesHit: [false, false, false],
    lastIndex: 0,
    progress: 0,
    wrongWay: 0,
    wrongWayShown: false,
    message: '',
    messageTime: 0,
  };
  world.lastIndex = nearestSample(track, world.car.x, world.car.y).index;
  return world;
}

export function resetRace(world) {
  world.car = makeCar(world.track);
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = 3.999;
  world.raceTime = 0;
  world.lapStart = 0;
  world.lap = 1;
  world.lapTimes = [];
  world.gatesHit = [false, false, false];
  world.lastIndex = nearestSample(world.track, world.car.x, world.car.y).index;
  world.progress = 0;
  world.wrongWay = 0;
  world.wrongWayShown = false;
  world.message = '';
  world.messageTime = 0;
}

/** Advance the world by dt seconds with the given driving input. */
export function stepWorld(world, dt, input) {
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.screen = SCREEN_RACE;
      world.message = 'GO!';
      world.messageTime = 1;
    }
    return;
  }
  if (world.screen !== SCREEN_RACE) return;
  let left = dt;
  while (left > 0) {
    const h = Math.min(left, STEP);
    stepFixed(world, h, input);
    left -= h;
  }
}

function stepFixed(world, dt, input) {
  const { sample } = stepCar(world.car, world.track, dt, input);
  world.raceTime += dt;
  if (world.messageTime > 0) world.messageTime -= dt;

  // Lap progress: forward motion along the centreline, gates in order.
  const total = world.track.total;
  const prevIndex = world.lastIndex;
  let delta = sample.index - prevIndex;
  if (delta > total / 2) delta -= total;
  if (delta < -total / 2) delta += total;
  world.lastIndex = sample.index;
  world.progress += delta;
  if (delta < 0) {
    world.wrongWay += -delta;
    if (world.wrongWay > total * 0.02) world.wrongWayShown = true;
  } else {
    world.wrongWay = Math.max(0, world.wrongWay - delta * 2);
    if (world.wrongWay === 0) world.wrongWayShown = false;
  }
  for (let g = 0; g < 3; g += 1) {
    if (world.gatesHit[g]) continue;
    if (g > 0 && !world.gatesHit[g - 1]) continue;
    const gateIndex = world.track.gates[g];
    const crossed = delta > 0 && prevIndex < gateIndex && sample.index >= gateIndex;
    if (crossed) {
      world.gatesHit[g] = true;
      world.message = `CHECKPOINT ${g + 1}/3`;
      world.messageTime = 1.2;
    }
  }
  // Finish line: the index wraps past the start with every gate hit, moving forward.
  const wrappedFinish = delta > 0 && prevIndex > total * 0.85 && sample.index < total * 0.15;
  if (wrappedFinish && world.gatesHit.every(Boolean)) {
    const lapTime = world.raceTime - world.lapStart;
    world.lapTimes.push(lapTime);
    if (world.bestLap === 0 || lapTime < world.bestLap) world.bestLap = lapTime;
    world.lap += 1;
    world.gatesHit = [false, false, false];
    world.lapStart = world.raceTime;
    if (world.lap > LAPS_TO_WIN) {
      world.screen = SCREEN_FINISH;
      world.message = '';
    } else {
      world.message = `LAP ${world.lap}/${LAPS_TO_WIN}`;
      world.messageTime = 1.4;
    }
  }
}

/** Seconds formatted m:ss.t for the HUD and the finish panel. */
export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
