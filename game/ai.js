// ai.js — rival drivers: follow the racing line, brake for corners,
// rubber-band gently so the field stays close for the whole race.

(function () {
  'use strict';

  // Steer an AI car toward a point ahead on the centreline and pick a
  // target speed from the curvature ahead. Returns a car.js-style input.
  function driveAI(car, player, dt) {
    var T = window.Track;
    var def = car.def;

    // Look ahead further the faster we go.
    var look = 26 + Math.abs(car.speed) * 0.16;
    var ahead = T.pointAt(Math.floor(car.trackIndex + look));
    var dx = ahead.x - car.x, dy = ahead.y - car.y;
    var wantAngle = Math.atan2(dy, dx);
    var diff = wantAngle - car.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;

    // Slow for the corner ahead: read curvature a little further out.
    var curve = T.curvatureAt(car.trackIndex + 40, 26);
    var cornerSpeed = 150 + 240 * Math.max(0, 1 - curve * 900);
    var target = Math.min(def.topSpeed, cornerSpeed);

    // Rubber band: a rival pulling away eases off, one dropping back
    // finds a little more. Never more than +/-9% so it never feels fake.
    if (player && !player.finished) {
      var gap = raceGap(car, player); // +ve: this car is ahead of the player
      if (gap > 260) target *= 0.93;
      else if (gap > 120) target *= 0.96;
      else if (gap < -260) target *= 1.09;
      else if (gap < -120) target *= 1.05;
    }

    // Per-car pace jitter so the field spreads a little on merit.
    target *= car.skill;

    var input = { throttle: 0, brake: false, steer: 0, handbrake: false };
    input.steer = Math.max(-1, Math.min(1, diff * 2.4));
    if (car.speed < target) input.throttle = 1;
    else if (car.speed > target + 26) input.brake = true;

    // Drift the hairpin on purpose when arriving too hot: it looks alive.
    if (curve > 0.012 && Math.abs(car.speed) > 200 && Math.abs(diff) > 0.25) {
      input.handbrake = true;
    }
    return input;
  }

  // Signed distance along the loop between two cars (positive = a ahead),
  // from their continuous race distance — no wrap to get wrong.
  function raceGap(a, b) {
    return (a.raceDist || 0) - (b.raceDist || 0);
  }

  // Simple circle push-apart so cars cannot drive through each other.
  function separateCars(cars) {
    for (var i = 0; i < cars.length; i++) {
      for (var j = i + 1; j < cars.length; j++) {
        var a = cars[i], b = cars[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.hypot(dx, dy);
        var min = 30;
        if (d > 0.01 && d < min) {
          var push = (min - d) / 2;
          var nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          var swap = a.speed * 0.5 + b.speed * 0.5;
          a.speed = a.speed * 0.85 + swap * 0.15;
          b.speed = b.speed * 0.85 + swap * 0.15;
        }
      }
    }
  }

  window.AI = {
    drive: driveAI,
    gap: raceGap,
    separate: separateCars
  };
})();
