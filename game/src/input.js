// input.js — keyboard and mouse, for the browser and for tests.
//
// The browser build attaches listeners to the window and the canvas;
// the simulation builds the same shape by hand, so a playtest can drive
// the game with the exact input object the player uses.

/** The keys the game listens to, and what each one means. */
export const KEY_BINDINGS = {
  ArrowUp: 'thrust',
  KeyW: 'thrust',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'scan',
  KeyE: 'relight',
  KeyR: 'restart',
  Enter: 'confirm',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
};

/**
 * A live input state. `held` is the set of actions currently down;
 * `pressed` is the set that went down since the last frame (edge-triggered,
 * for scan / relight / confirm); `mouse` is the pointer in screen pixels.
 */
export function createInput() {
  return {
    held: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false },
    attach(target) {
      const down = (event) => {
        const action = KEY_BINDINGS[event.code];
        if (!action) return;
        if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
        if (!this.held.has(action)) this.pressed.add(action);
        this.held.add(action);
      };
      const up = (event) => {
        const action = KEY_BINDINGS[event.code];
        if (action) this.held.delete(action);
      };
      target.addEventListener('keydown', down);
      target.addEventListener('keyup', up);
      target.addEventListener('blur', () => this.held.clear());
      return () => {
        target.removeEventListener('keydown', down);
        target.removeEventListener('keyup', up);
      };
    },
    /** Pointer tracking on a canvas element. */
    attachPointer(canvas) {
      const move = (event) => {
        const rect = canvas.getBoundingClientRect();
        this.mouse.x = event.clientX - rect.left;
        this.mouse.y = event.clientY - rect.top;
      };
      const down = (event) => {
        move(event);
        this.mouse.down = true;
        this.mouse.clicked = true;
      };
      const up = () => { this.mouse.down = false; };
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerdown', down);
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointerleave', up);
    },
    /** Call at the end of each frame: edges are one frame old now. */
    endFrame() {
      this.pressed.clear();
      this.mouse.clicked = false;
    },
  };
}

/** The flat object the simulation reads each step. */
export function readInput(input) {
  return {
    left: input.held.has('left'),
    right: input.held.has('right'),
    thrust: input.held.has('thrust'),
    brake: input.held.has('brake'),
    boost: input.held.has('boost'),
    scan: input.pressed.has('scan') || input.mouse.clicked,
    relight: input.held.has('relight'),
    relightPressed: input.pressed.has('relight'),
    restart: input.pressed.has('restart'),
    confirm: input.pressed.has('confirm') || input.mouse.clicked,
  };
}

/** A synthetic input for tests and screenshots: no DOM needed. */
export function testInput(patch) {
  return {
    left: false,
    right: false,
    thrust: false,
    brake: false,
    boost: false,
    scan: false,
    relight: false,
    relightPressed: false,
    restart: false,
    confirm: false,
    ...(patch || {}),
  };
}
