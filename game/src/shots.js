// Ember Circuit — staged screenshot scenes. Each scene plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a
// pure-pursuit autopilot, so every frame is what a real drive looks like and
// the same seed always stages the same frame.
import { STEP } from './config.js';
import { nearestSample } from './track.js';
import { SCREEN_FINISH, SCREEN_RACE, resetRace, stepWorld } from './world.js';

function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Pure-pursuit steering toward a point ahead on the centreline. */
function autopilot(world, forceDrift) {
  const { car, track } = world;
  const speed = Math.hypot(car.vx, car.vy);
  const here = nearestSample(track, car.x, car.y);
  const lookSamples = Math.round(6 + speed * 0.022);
  const targetIndex = (here.index + lookSamples) % track.total;
  const target = track.points[targetIndex];
  const want = Math.atan2(target[1] - car.y, target[0] - car.x);
  const steer = Math.max(-1, Math.min(1, angleDelta(car.heading, want) * 2.4));
  const bend = Math.abs(angleDelta(track.headings[here.index], track.headings[(here.index + 26) % track.total]));
  let targetSpeed = 620;
  if (bend > 0.45) targetSpeed = 330;
  if (bend > 0.85) targetSpeed = 220;
  const forward = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  return {
    steer,
    throttle: forward < targetSpeed ? 1 : 0,
    brake: forward > targetSpeed + 90,
    drift: Boolean(forceDrift) || (bend > 0.7 && forward > 320),
  };
}

function drive(world, seconds, forceDrift) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, STEP, autopilot(world, forceDrift));
    if (world.screen === SCREEN_FINISH) break;
  }
}

/**
 * Set `world` to the named scene and return nothing; the caller renders one
 * frame. Unknown names stage the start grid.
 */
export function stageShot(name, world) {
  resetRace(world);
  world.screen = SCREEN_RACE;
  world.countdown = 0;
  if (name === 'start') {
    // Launching off the grid just after the lights: car clear of the HUD
    // countdown, dust rising, GO! banner still up.
    drive(world, 0.8);
    world.message = 'GO!';
    world.messageTime = 1;
    return;
  }
  if (name === 'cover') {
    drive(world, 14);
    return;
  }
  if (name === 'drift') {
    // Reach the hairpin, then hold a forced drift through it so the frame
    // shows the slide, the dust and the skid marks.
    drive(world, 8.2);
    drive(world, 1.6, true);
    return;
  }
  if (name === 'finish') {
    const cap = Math.round(420 / STEP);
    for (let i = 0; i < cap; i += 1) {
      stepWorld(world, STEP, autopilot(world));
      if (world.screen === SCREEN_FINISH) break;
    }
    return;
  }
  drive(world, 6);
}
