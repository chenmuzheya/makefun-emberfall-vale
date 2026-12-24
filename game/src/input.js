// input.js — keyboard + mouse. Held keys in `keys`, one-frame presses in `pressed`
// (cleared by the main loop each frame), clicks queued with canvas coordinates.

import { W, H } from './config.js';

export const keys = new Set();
export const pressed = new Set();
export const clicks = [];
export const mouse = { x: W / 2, y: H / 2, down: false };

const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

export function attachInput(canvas, onFirstGesture) {
  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
    onFirstGesture();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  };
  canvas.addEventListener('mousemove', (e) => Object.assign(mouse, toCanvas(e)));
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    mouse.down = true;
    clicks.push({ ...p, button: e.button });
    onFirstGesture();
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export const down = (...codes) => codes.some((c) => keys.has(c));
export const hit = (...codes) => codes.some((c) => pressed.has(c));

// Movement vector from WASD / arrows, normalised; {x:0,y:0} when idle.
export function moveVector() {
  let x = 0, y = 0;
  if (down('KeyA', 'ArrowLeft')) x -= 1;
  if (down('KeyD', 'ArrowRight')) x += 1;
  if (down('KeyW', 'ArrowUp')) y -= 1;
  if (down('KeyS', 'ArrowDown')) y += 1;
  const m = Math.hypot(x, y);
  return m ? { x: x / m, y: y / m } : { x: 0, y: 0 };
}
export const sprintHeld = () => down('ShiftLeft', 'ShiftRight');
