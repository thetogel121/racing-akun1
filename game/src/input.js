// Ember Circuit — keyboard and mouse. Keys are the main control; the mouse
// starts and restarts the race, and holding a side of the screen steers.
const KEYS = new Set();

export function makeInput(canvas, hooks) {
  const state = {
    steer: 0,
    throttle: 0,
    brake: false,
    drift: false,
    pointerSteer: 0,
    pointerDown: false,
  };

  function readKeys() {
    const left = KEYS.has('ArrowLeft') || KEYS.has('KeyA');
    const right = KEYS.has('ArrowRight') || KEYS.has('KeyD');
    const up = KEYS.has('ArrowUp') || KEYS.has('KeyW');
    const down = KEYS.has('ArrowDown') || KEYS.has('KeyS');
    state.steer = (right ? 1 : 0) - (left ? 1 : 0) + state.pointerSteer;
    if (state.steer > 1) state.steer = 1;
    if (state.steer < -1) state.steer = -1;
    state.throttle = up ? 1 : 0;
    state.brake = down;
    state.drift = KEYS.has('Space');
  }

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    KEYS.add(event.code);
    if (event.code === 'Enter') hooks.onConfirm();
    if (event.code === 'KeyR') hooks.onReset();
    if (event.code === 'KeyP' || event.code === 'Escape') hooks.onPause();
    readKeys();
  }

  function onKeyUp(event) {
    KEYS.delete(event.code);
    readKeys();
  }

  function onPointerDown(event) {
    state.pointerDown = true;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    state.pointerSteer = x < 0.33 ? -1 : x > 0.66 ? 1 : 0;
    if (x >= 0.33 && x <= 0.66) state.throttle = 1;
    hooks.onConfirm();
    readKeys();
  }

  function onPointerMove(event) {
    if (!state.pointerDown) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    state.pointerSteer = x < 0.33 ? -1 : x > 0.66 ? 1 : 0;
    state.throttle = x >= 0.33 && x <= 0.66 ? 1 : 0;
    readKeys();
  }

  function onPointerUp() {
    state.pointerDown = false;
    state.pointerSteer = 0;
    state.throttle = 0;
    readKeys();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  readKeys();
  return state;
}
