// Ember Circuit — the rally car. An arcade model: the engine pushes along the
// heading, grip bleeds off sideways slide, and drifting (hard steering at
// speed, or the handbrake) trades grip for angle, dust and skid marks.
import {
  BRAKE_DECEL, CAR_LENGTH, CAR_WIDTH, ENGINE_ACCEL, GRIP_DRIFT, GRIP_SAND,
  GRIP_TRACK, REVERSE_MAX, SAND_MAX_SPEED, STEER_RATE, DRIFT_STEER_BOOST,
  TRACK_HALF_WIDTH, TRACK_MAX_SPEED,
} from './config.js';
import { nearestSample } from './track.js';
import { makeRandom } from './random.js';

export function makeCar(track) {
  const start = track.points[0];
  const heading = track.headings[0];
  return {
    x: start[0], y: start[1], heading,
    vx: 0, vy: 0,
    steer: 0, throttle: 0, brake: false, drift: false,
    offTrack: false, sliding: 0, shake: 0,
    skid: [], dust: [],
    random: makeRandom(1234),
  };
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** One physics step. `input` is {steer, throttle, brake, drift} in [-1, 1] / bools. */
export function stepCar(car, track, dt, input) {
  const dirX = Math.cos(car.heading);
  const dirY = Math.sin(car.heading);
  let forward = car.vx * dirX + car.vy * dirY;
  let lateral = -car.vx * dirY + car.vy * dirX;

  const sample = nearestSample(track, car.x, car.y);
  car.offTrack = Math.abs(sample.lateral) > track.halfWidth;

  const drifting = input.drift || (Math.abs(input.steer) > 0.85 && Math.abs(forward) > 380);
  const grip = car.offTrack ? GRIP_SAND : (drifting ? GRIP_DRIFT : GRIP_TRACK);

  if (input.throttle > 0) {
    const maxSpeed = car.offTrack ? SAND_MAX_SPEED : TRACK_MAX_SPEED;
    if (forward < maxSpeed) forward += ENGINE_ACCEL * input.throttle * dt * (1 - Math.max(0, forward) / (maxSpeed * 1.35));
  }
  if (input.brake) {
    if (forward > 20) forward -= BRAKE_DECEL * dt;
    else forward = Math.max(forward - ENGINE_ACCEL * 0.55 * dt, -REVERSE_MAX);
  }
  // Rolling drag, heavier in the sand.
  forward -= forward * (car.offTrack ? 0.55 : 0.22) * dt;
  lateral *= Math.exp(-grip * dt);

  const speedNow = Math.abs(forward);
  const steerAuthority = clamp(speedNow / 230, 0, 1) * (1 - speedNow / (TRACK_MAX_SPEED * 1.7));
  const steerBoost = drifting ? DRIFT_STEER_BOOST : 1;
  car.heading += input.steer * STEER_RATE * steerAuthority * steerBoost * dt * (forward < 0 ? -1 : 1);

  const nx = Math.cos(car.heading);
  const ny = Math.sin(car.heading);
  car.vx = nx * forward - ny * lateral;
  car.vy = ny * forward + nx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.x = clamp(car.x, 30, 4170);
  car.y = clamp(car.y, 30, 2970);

  car.sliding = Math.abs(lateral);
  if (car.shake > 0) car.shake = Math.max(0, car.shake - dt * 3);

  // Obstacles: circles that shove the car out, eat speed and kick up dust.
  const carR = CAR_LENGTH * 0.42;
  for (const ob of track.obstacles) {
    const dx = car.x - ob.x;
    const dy = car.y - ob.y;
    const d = Math.hypot(dx, dy);
    const min = ob.r + carR;
    if (d < min && d > 0.001) {
      const push = (min - d) / d;
      car.x += dx * push;
      car.y += dy * push;
      const vn = (car.vx * dx + car.vy * dy) / d;
      if (vn < 0) {
        car.vx -= 1.55 * vn * dx / d;
        car.vy -= 1.55 * vn * dy / d;
      }
      car.vx *= 0.62;
      car.vy *= 0.62;
      car.shake = 1;
      spawnDust(car, 10, 0.9);
    }
  }

  // Skid marks while sliding hard on the asphalt; dust in the sand and in drifts.
  const rearX = car.x - Math.cos(car.heading) * CAR_LENGTH * 0.36;
  const rearY = car.y - Math.sin(car.heading) * CAR_LENGTH * 0.36;
  if (car.sliding > 120 && !car.offTrack) {
    car.skid.push({ x: rearX, y: rearY, heading: car.heading, life: 1 });
    if (car.skid.length > 420) car.skid.splice(0, car.skid.length - 420);
  }
  for (const mark of car.skid) mark.life -= dt * 0.05;
  car.skid = car.skid.filter((mark) => mark.life > 0);
  if ((drifting && speedNow > 200) || car.offTrack) spawnDust(car, drifting ? 3 : 2, 0.5);
  for (const puff of car.dust) {
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.life -= dt * 1.4;
    puff.r += dt * 26;
  }
  car.dust = car.dust.filter((puff) => puff.life > 0);

  return { sample, forward, lateral };
}

function spawnDust(car, count, strength) {
  for (let i = 0; i < count; i += 1) {
    const a = car.random() * Math.PI * 2;
    const rearX = car.x - Math.cos(car.heading) * CAR_LENGTH * 0.4;
    const rearY = car.y - Math.sin(car.heading) * CAR_LENGTH * 0.4;
    car.dust.push({
      x: rearX + Math.cos(a) * 8,
      y: rearY + Math.sin(a) * 8,
      vx: -car.vx * 0.25 + Math.cos(a) * 40,
      vy: -car.vy * 0.25 + Math.sin(a) * 40,
      r: 6 + car.random() * 10 * strength,
      life: 0.5 + car.random() * 0.5,
    });
  }
  if (car.dust.length > 260) car.dust.splice(0, car.dust.length - 260);
}

/** Display speed in km/h (world units read as km/h-ish for the readout). */
export function displaySpeed(car) {
  return Math.round(Math.hypot(car.vx, car.vy) * 0.62);
}

export { CAR_LENGTH, CAR_WIDTH };
