// input.js — keyboard + mouse state, with edge-triggered presses.
// A "pressed" key fires once per physical press (scan, chart, pause), while
// isDown() stays true for as long as the key is held (thrust, steering).

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0, inside: false };

  function keyName(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  function updateMouse(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    mouse.inside = true;
  }
  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mouseleave', () => { mouse.inside = false; });
  canvas.addEventListener('mousedown', (e) => {
    updateMouse(e);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  });

  return {
    keys,
    mouse,
    isDown(...names) {
      return names.some((n) => keys.has(n));
    },
    // True once per physical press; consumed at the end of each frame.
    wasPressed(name) {
      return pressed.has(name);
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
