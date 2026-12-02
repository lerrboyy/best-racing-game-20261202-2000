// input.js — keyboard + mouse state, in canvas coordinates.
// Arrows / WASD drive, Space handbrake-drifts, R resets, P pauses, M mutes.

(function () {
  'use strict';

  var keys = {};
  var mouse = { x: -1, y: -1, clicked: false, clickX: 0, clickY: 0 };

  function keyDown(e) {
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) {
      e.preventDefault();
    }
    if (e.repeat) return;
    if (e.code === 'KeyM') window.GameInput.toggleMute();
    if (e.code === 'KeyP') window.GameInput.togglePause();
    if (e.code === 'KeyR') window.GameInput.requestReset();
    if (e.code === 'Enter') window.GameInput.confirm();
  }

  function keyUp(e) { keys[e.code] = false; }

  function attach(canvas) {
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    canvas.addEventListener('mousemove', function (e) {
      var r = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', function (e) {
      var r = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
      mouse.clicked = true;
      mouse.clickX = mouse.x;
      mouse.clickY = mouse.y;
    });
    window.addEventListener('blur', function () {
      for (var k in keys) keys[k] = false;
    });
  }

  // Drive input in car.js shape: throttle 0..1, brake, steer -1..1, handbrake.
  function driveInput() {
    var up = keys['ArrowUp'] || keys['KeyW'];
    var down = keys['ArrowDown'] || keys['KeyS'];
    var left = keys['ArrowLeft'] || keys['KeyA'];
    var right = keys['ArrowRight'] || keys['KeyD'];
    return {
      throttle: up ? 1 : 0,
      brake: !!down,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      handbrake: !!keys['Space']
    };
  }

  function consumeClick() {
    if (!mouse.clicked) return null;
    mouse.clicked = false;
    return { x: mouse.clickX, y: mouse.clickY };
  }

  window.GameInput = {
    attach: attach,
    drive: driveInput,
    mouse: mouse,
    consumeClick: consumeClick,
    toggleMute: function () {},
    togglePause: function () {},
    requestReset: function () {},
    confirm: function () {}
  };
})();
