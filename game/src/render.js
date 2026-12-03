// Ember Circuit — every pixel. A follow camera over a hand-built canyon: sand
// and rock off the racing line, a dusty asphalt loop with edge lines, gates,
// banners and obstacles, the rally car, its dust and skid marks, and a HUD
// that reads at a glance: lap, gate, speed, time, and a minimap.
import {
  CAR_LENGTH, CAR_WIDTH, LAPS_TO_WIN, VIEW_HEIGHT, VIEW_WIDTH,
} from './config.js';
import { displaySpeed } from './car.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE, formatTime } from './world.js';

const SAND_A = '#d9a05f';
const SAND_B = '#c98d4a';
const ROCK = '#a86a3d';
const ASPHALT = '#4c463f';
const EDGE = '#f2e3c2';
const GATE_GLOW = '#ffb02e';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function polyline(ctx, points, close) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  if (close) ctx.closePath();
}

/** Camera: the car, with a look-ahead in the direction of travel, plus shake. */
function cameraFor(world) {
  const car = world.car;
  const look = 90;
  const speed = Math.hypot(car.vx, car.vy);
  const lx = speed > 10 ? (car.vx / speed) * look : 0;
  const ly = speed > 10 ? (car.vy / speed) * look : 0;
  let shakeX = 0;
  let shakeY = 0;
  if (car.shake > 0) {
    shakeX = Math.sin(car.x * 1.7 + car.y * 0.6) * 5 * car.shake;
    shakeY = Math.cos(car.x * 0.9 - car.y * 1.3) * 5 * car.shake;
  }
  return {
    x: car.x + lx - VIEW_WIDTH / 2 + shakeX,
    y: car.y + ly - VIEW_HEIGHT / 2 + shakeY,
  };
}

export function drawWorld(ctx, world) {
  const { track, car } = world;
  const cam = cameraFor(world);
  ctx.fillStyle = SAND_A;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Sand texture: speckles and soft dunes inside the view only.
  for (const [x, y, tone] of track.decor.speckles) {
    if (x < cam.x - 20 || x > cam.x + VIEW_WIDTH + 20 || y < cam.y - 20 || y > cam.y + VIEW_HEIGHT + 20) continue;
    ctx.fillStyle = tone > 0.5 ? SAND_B : '#e2b273';
    ctx.fillRect(x, y, 3, 3);
  }
  for (const rock of track.decor.rocks) {
    if (rock.x < cam.x - 120 || rock.x > cam.x + VIEW_WIDTH + 120 || rock.y < cam.y - 120 || rock.y > cam.y + VIEW_HEIGHT + 120) continue;
    drawRock(ctx, rock);
  }
  for (const bush of track.decor.bushes) {
    if (bush.x < cam.x - 30 || bush.x > cam.x + VIEW_WIDTH + 30 || bush.y < cam.y - 30 || bush.y > cam.y + VIEW_HEIGHT + 30) continue;
    ctx.fillStyle = bush.tone > 0.5 ? '#8a7a3a' : '#7a6a2e';
    ctx.beginPath();
    ctx.arc(bush.x, bush.y, bush.r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawTrack(ctx, track);
  drawGates(ctx, track, world);
  drawObstacles(ctx, track);
  drawSkids(ctx, car);
  drawDust(ctx, car);
  drawCar(ctx, car, world);
  ctx.restore();

  drawHud(ctx, world);
  drawScreens(ctx, world);
}

function drawRock(ctx, rock) {
  ctx.fillStyle = rock.tone > 0.5 ? ROCK : '#96603a';
  ctx.beginPath();
  for (let i = 0; i < rock.crags; i += 1) {
    const a = (i / rock.crags) * Math.PI * 2;
    const r = rock.r * (0.75 + 0.25 * Math.sin(i * 2.7 + rock.x));
    const x = rock.x + Math.cos(a) * r;
    const y = rock.y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 235, 200, 0.25)';
  ctx.beginPath();
  ctx.arc(rock.x - rock.r * 0.25, rock.y - rock.r * 0.3, rock.r * 0.35, 0, Math.PI * 2);
  ctx.fill();
}

function drawTrack(ctx, track) {
  const pts = track.points;
  const half = track.halfWidth;
  // Shoulder, then asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = half * 2 + 22;
  polyline(ctx, pts, true);
  ctx.stroke();
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = half * 2;
  polyline(ctx, pts, true);
  ctx.stroke();
  // Edge lines, offset polylines on both sides.
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      const h = track.headings[i];
      const x = pts[i][0] + -Math.sin(h) * side * (half - 6);
      const y = pts[i][1] + Math.cos(h) * side * (half - 6);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  // Centre dashes, skipping the start straight.
  ctx.strokeStyle = 'rgba(242, 227, 194, 0.55)';
  ctx.lineWidth = 6;
  for (let i = 10; i < pts.length - 4; i += 9) {
    ctx.beginPath();
    ctx.moveTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[i + 2][0], pts[i + 2][1]);
    ctx.stroke();
  }
  // Start/finish checker band across the track at sample 0.
  const h0 = track.headings[0];
  const cx = pts[0][0];
  const cy = pts[0][1];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(h0);
  const rows = 2;
  const cols = 8;
  const cell = (half * 2) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f0e6' : '#22201e';
      ctx.fillRect(-14 + r * 14, -half + c * cell, 14, cell);
    }
  }
  ctx.restore();
}

function drawGates(ctx, track, world) {
  for (let g = 0; g < 3; g += 1) {
    const idx = track.gates[g];
    const p = track.points[idx];
    const h = track.headings[idx];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const hit = world.gatesHit[g];
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    ctx.fillStyle = hit ? 'rgba(80, 220, 120, 0.20)' : 'rgba(255, 176, 46, 0.20)';
    ctx.fillRect(-8, -track.halfWidth, 16, track.halfWidth * 2);
    ctx.fillStyle = hit ? '#50dc78' : GATE_GLOW;
    ctx.fillRect(-8, -track.halfWidth - 8, 16, 16);
    ctx.fillRect(-8, track.halfWidth - 8, 16, 16);
    ctx.restore();
    ctx.save();
    ctx.translate(p[0] + nx * (track.halfWidth + 26), p[1] + ny * (track.halfWidth + 26));
    let labelAngle = h + Math.PI / 2;
    if (Math.cos(labelAngle) < 0) labelAngle += Math.PI;
    ctx.rotate(labelAngle);
    ctx.fillStyle = hit ? '#2f9e50' : '#b06a00';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`GATE ${g + 1}`, 0, 0);
    ctx.restore();
  }
  // Trackside banners.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const banner of track.decor.banners) {
    const idx = banner.index;
    const p = track.points[idx];
    const h = track.headings[idx];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const bx = p[0] + nx * (track.halfWidth + 60);
    const by = p[1] + ny * (track.halfWidth + 60);
    ctx.save();
    ctx.translate(bx, by);
    let bannerAngle = h;
    if (Math.cos(bannerAngle) < 0) bannerAngle += Math.PI;
    ctx.rotate(bannerAngle);
    ctx.fillStyle = '#7a3b12';
    roundRect(ctx, -52, -16, 104, 32, 6);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(banner.word, 0, 1);
    ctx.restore();
  }
}

function drawObstacles(ctx, track) {
  for (const ob of track.obstacles) {
    if (ob.kind === 'rock') {
      ctx.fillStyle = '#8d7d6b';
      ctx.beginPath();
      ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a89a86';
      ctx.beginPath();
      ctx.arc(ob.x - ob.r * 0.3, ob.y - ob.r * 0.3, ob.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (ob.kind === 'cactus') {
      ctx.fillStyle = '#3f7d44';
      roundRect(ctx, ob.x - 6, ob.y - 22, 12, 44, 6);
      ctx.fill();
      roundRect(ctx, ob.x - 18, ob.y - 10, 9, 20, 4);
      ctx.fill();
      roundRect(ctx, ob.x + 9, ob.y - 16, 9, 22, 4);
      ctx.fill();
    } else if (ob.kind === 'barrel') {
      ctx.fillStyle = '#d97b29';
      ctx.beginPath();
      ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a4d15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ob.x, ob.y, ob.r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // A stack of three spare tyres: dark rings with a pale hub hole.
      for (let i = 0; i < 3; i += 1) {
        const tx = ob.x + (i - 1) * 15;
        ctx.fillStyle = '#26262a';
        ctx.beginPath();
        ctx.arc(tx, ob.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a8175';
        ctx.beginPath();
        ctx.arc(tx, ob.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawSkids(ctx, car) {
  ctx.fillStyle = 'rgba(20, 18, 16, 0.5)';
  for (const mark of car.skid) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, mark.life) * 0.55;
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.heading);
    ctx.fillRect(-10, -CAR_WIDTH / 2 + 2, 20, 5);
    ctx.fillRect(-10, CAR_WIDTH / 2 - 7, 20, 5);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawDust(ctx, car) {
  for (const puff of car.dust) {
    ctx.fillStyle = `rgba(216, 178, 128, ${(puff.life * 0.45).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 4, CAR_LENGTH * 0.55, CAR_WIDTH * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels: fronts angle with the steering.
  ctx.fillStyle = '#1a1a1c';
  const wheelTurn = car.steer * 0.42;
  drawWheel(ctx, CAR_LENGTH * 0.30, -CAR_WIDTH / 2 - 2, wheelTurn);
  drawWheel(ctx, CAR_LENGTH * 0.30, CAR_WIDTH / 2 - 4, wheelTurn);
  drawWheel(ctx, -CAR_LENGTH * 0.30, -CAR_WIDTH / 2 - 2, 0);
  drawWheel(ctx, -CAR_LENGTH * 0.30, CAR_WIDTH / 2 - 4, 0);
  // Body.
  ctx.fillStyle = '#e8491d';
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  ctx.fillStyle = '#f5f0e6';
  ctx.fillRect(-6, -CAR_WIDTH / 2, 12, CAR_WIDTH);
  ctx.fillStyle = '#2e3a44';
  roundRect(ctx, 2, -CAR_WIDTH / 2 + 5, 16, CAR_WIDTH - 10, 4);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(CAR_LENGTH / 2 - 4, -CAR_WIDTH / 2 + 5, 3, 0, Math.PI * 2);
  ctx.arc(CAR_LENGTH / 2 - 4, CAR_WIDTH / 2 - 5, 3, 0, Math.PI * 2);
  ctx.fill();
  // Spoiler + number roundel.
  ctx.fillStyle = '#26221f';
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 6, CAR_WIDTH + 2);
  ctx.fillStyle = '#f5f0e6';
  ctx.beginPath();
  ctx.arc(-4, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c22f0e';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('7', -4, 1);
  ctx.restore();
}

function drawWheel(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x + 5, y + 3);
  ctx.rotate(angle);
  ctx.fillRect(-5, -3, 10, 6);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(18, 14, 10, 0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 217, 138, 0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
}

function drawHud(ctx, world) {
  if (world.screen === SCREEN_TITLE) return;
  const car = world.car;
  const speed = displaySpeed(car);
  const gatesDone = world.gatesHit.filter(Boolean).length;

  panel(ctx, 16, 14, 250, 64);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(world.lap, LAPS_TO_WIN)}/${LAPS_TO_WIN}`, 30, 46);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`GATE ${gatesDone}/3`, 30, 68);

  panel(ctx, VIEW_WIDTH - 266, 14, 250, 64);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText(`${speed}`, VIEW_WIDTH - 96, 50);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_WIDTH - 30, 48);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(VIEW_WIDTH - 250, 66, 218, 6);
  ctx.fillStyle = speed > 420 ? '#ff5a2e' : '#ffd98a';
  ctx.fillRect(VIEW_WIDTH - 250, 66, 218 * Math.min(1, speed / 400), 6);

  panel(ctx, 16, 88, 250, 52);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(`TIME  ${formatTime(world.raceTime)}`, 30, 111);
  ctx.fillStyle = '#ffd98a';
  ctx.fillText(`BEST  ${formatTime(world.bestLap)}`, 30, 132);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(245, 240, 230, 0.85)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD drive · SPACE drift · R reset · P pause', 18, VIEW_HEIGHT - 16);

  drawMinimap(ctx, world);

  if (world.messageTime > 0 && world.message) {
    ctx.textAlign = 'center';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(18, 14, 10, 0.55)';
    const w = ctx.measureText(world.message).width + 48;
    roundRect(ctx, VIEW_WIDTH / 2 - w / 2, 96, w, 62, 12);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(world.message, VIEW_WIDTH / 2, 140);
  }
  if (world.wrongWayShown) {
    ctx.textAlign = 'center';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillStyle = '#ff5a2e';
    ctx.fillText('WRONG WAY — TURN AROUND', VIEW_WIDTH / 2, 200);
  }
  if (car.offTrack && world.screen === SCREEN_RACE) {
    ctx.textAlign = 'center';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('OFF TRACK — SAND SLOWS YOU DOWN', VIEW_WIDTH / 2, VIEW_HEIGHT - 44);
  }
}

function drawMinimap(ctx, world) {
  const track = world.track;
  const mw = 200;
  const mh = 132;
  const mx = VIEW_WIDTH - mw - 16;
  const my = VIEW_HEIGHT - mh - 16;
  panel(ctx, mx, my, mw, mh);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of track.points) {
    minX = Math.min(minX, p[0]);
    minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]);
    maxY = Math.max(maxY, p[1]);
  }
  const scale = Math.min((mw - 24) / (maxX - minX), (mh - 24) / (maxY - minY));
  const ox = mx + (mw - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = my + (mh - (maxY - minY) * scale) / 2 - minY * scale;
  ctx.strokeStyle = 'rgba(245, 240, 230, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < track.points.length; i += 1) {
    const x = ox + track.points[i][0] * scale;
    const y = oy + track.points[i][1] * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  for (let g = 0; g < 3; g += 1) {
    const p = track.points[track.gates[g]];
    ctx.fillStyle = world.gatesHit[g] ? '#50dc78' : '#ffb02e';
    ctx.beginPath();
    ctx.arc(ox + p[0] * scale, oy + p[1] * scale, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const start = track.points[0];
  ctx.fillStyle = '#f5f0e6';
  ctx.fillRect(ox + start[0] * scale - 4, oy + start[1] * scale - 4, 8, 8);
  ctx.fillStyle = '#ff5a2e';
  ctx.beginPath();
  ctx.arc(ox + world.car.x * scale, oy + world.car.y * scale, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawScreens(ctx, world) {
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  else if (world.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, world);
  else if (world.screen === SCREEN_FINISH) drawFinish(ctx, world);
  if (world.paused) {
    ctx.fillStyle = 'rgba(10, 8, 6, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
    ctx.fillStyle = '#f5f0e6';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText('Press P to keep racing', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 40);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(20, 12, 8, 0.62)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb02e';
  ctx.font = '800 84px system-ui, sans-serif';
  ctx.fillText('EMBER CIRCUIT', VIEW_WIDTH / 2, 218);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText('Desert canyon rally — 3 laps, 3 gates a lap, no shortcuts', VIEW_WIDTH / 2, 262);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('↑ / W  accelerate      ↓ / S  brake & reverse', VIEW_WIDTH / 2, 340);
  ctx.fillText('← → / A D  steer      SPACE  drift      R  reset      P  pause', VIEW_WIDTH / 2, 372);
  ctx.fillText('Hit every gate before the finish line, or the lap does not count.', VIEW_WIDTH / 2, 412);
  ctx.fillStyle = '#ff5a2e';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER OR CLICK TO START', VIEW_WIDTH / 2, 492);
  if (world.bestLap > 0) {
    ctx.fillStyle = '#f5f0e6';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(`Best lap this session: ${formatTime(world.bestLap)}`, VIEW_WIDTH / 2, 540);
  }
  ctx.fillStyle = 'rgba(245, 240, 230, 0.7)';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Mouse: click to start · hold the left / right side of the screen to steer', VIEW_WIDTH / 2, VIEW_HEIGHT - 30);
}

function drawCountdown(ctx, world) {
  const n = Math.ceil(world.countdown);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 110px system-ui, sans-serif';
  ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('Get ready…', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 52);
}

function drawFinish(ctx, world) {
  ctx.fillStyle = 'rgba(20, 12, 8, 0.66)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  panel(ctx, VIEW_WIDTH / 2 - 300, 168, 600, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb02e';
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE!', VIEW_WIDTH / 2, 240);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText(`Total time  ${formatTime(world.raceTime)}`, VIEW_WIDTH / 2, 296);
  for (let i = 0; i < world.lapTimes.length; i += 1) {
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(`Lap ${i + 1}   ${formatTime(world.lapTimes[i])}`, VIEW_WIDTH / 2, 336 + i * 34);
  }
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(`Best lap  ${formatTime(world.bestLap)}`, VIEW_WIDTH / 2, 336 + world.lapTimes.length * 34 + 14);
  ctx.fillStyle = '#ff5a2e';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('PRESS R TO RACE AGAIN', VIEW_WIDTH / 2, 520);
}
