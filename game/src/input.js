// Cinder Pass Rally — input: keyboard driving + mouse for menus.
export function createInput() {
  const keys = new Set();
  const input = {
    up: false, down: false, left: false, right: false, brake: false,
    pausePressed: false, restartPressed: false, confirmPressed: false,
  };
  const map = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'brake',
  };
  function sync() {
    input.up = keys.has('ArrowUp') || keys.has('KeyW');
    input.down = keys.has('ArrowDown') || keys.has('KeyS');
    input.left = keys.has('ArrowLeft') || keys.has('KeyA');
    input.right = keys.has('ArrowRight') || keys.has('KeyD');
    input.brake = keys.has('Space');
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyP' && !e.repeat) input.pausePressed = true;
    if (e.code === 'KeyR' && !e.repeat) input.restartPressed = true;
    if (e.code === 'Enter' && !e.repeat) input.confirmPressed = true;
    keys.add(e.code);
    sync();
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); sync(); });
  window.addEventListener('blur', () => { keys.clear(); sync(); });
  return input;
}
