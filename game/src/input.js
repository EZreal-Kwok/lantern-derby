// Lantern Derby — keyboard and mouse input.
// Movement keys are held state; clicks and key presses are one-shot events
// the game loop consumes, so a click never fires twice.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 640, y: 360, down: false },
    // One-shot queues, drained by the game loop each tick.
    passClicks: [],
    shootClicks: [],
    pressedKeys: [],
  };

  const MOVE_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ]);

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS.has(event.code) || event.code === 'Space') event.preventDefault();
    if (!event.repeat) {
      input.keys.add(event.code);
      input.pressedKeys.push(event.code);
    }
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.code));
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = canvasPoint(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
    input.mouse.down = true;
    if (event.button === 0) input.passClicks.push({ x: point.x, y: point.y });
    if (event.button === 2) input.shootClicks.push({ x: point.x, y: point.y });
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Movement vector from held keys, normalised.
  input.moveVector = () => {
    let x = 0;
    let y = 0;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    }
    return { x, y };
  };

  input.isSprinting = () =>
    input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');

  input.consumePressed = () => {
    const pressed = input.pressedKeys;
    input.pressedKeys = [];
    return pressed;
  };

  input.consumePassClick = () => input.passClicks.shift() ?? null;
  input.consumeShootClick = () => input.shootClicks.shift() ?? null;
  input.clearClicks = () => {
    input.passClicks.length = 0;
    input.shootClicks.length = 0;
  };

  return input;
}
