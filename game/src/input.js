// Starfall Survey — keyboard and mouse input. The game listens on the window
// and exposes one plain object the loop reads each frame.

export function createInput(canvas) {
  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
    scan: false,
    interact: false,
  };
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
  const pressed = new Set();

  const KEYMAP = {
    KeyW: 'up',
    ArrowUp: 'up',
    KeyS: 'down',
    ArrowDown: 'down',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    ShiftLeft: 'boost',
    ShiftRight: 'boost',
    KeyE: 'scan',
    Space: 'interact',
  };

  function onKeyDown(e) {
    if (e.repeat) return;
    const name = KEYMAP[e.code];
    if (name) {
      keys[name] = true;
      e.preventDefault();
    }
    pressed.add(e.code);
  }
  function onKeyUp(e) {
    const name = KEYMAP[e.code];
    if (name) keys[name] = false;
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    keys,
    mouse,
    // True once for the frame after the key went down, then cleared by the loop.
    wasPressed(code) {
      return pressed.has(code);
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
