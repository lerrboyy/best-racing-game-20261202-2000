// car.js — the six cars: shapes, colours, handling, arcade physics.
// Each car is told apart by silhouette and colour, and each genuinely
// drives differently: top speed, acceleration, grip and braking.

(function () {
  'use strict';

  // length/width in px, topSpeed in px/s, accel in px/s^2, grip 0..1 (lateral),
  // brake in px/s^2. Display speed in km/h is px/s * 0.85.
  var CAR_DEFS = [
    { name: 'TEAL COUPE',   color: '#19b8a6', trim: '#0d7d71', len: 34, wid: 17,
      topSpeed: 335, accel: 235, grip: 0.86, brake: 420, kind: 'coupe',
      blurb: 'Low and quick. Balanced grip, lively tail.' },
    { name: 'MUSTARD HATCH', color: '#e8a91c', trim: '#a87608', len: 28, wid: 17,
      topSpeed: 310, accel: 265, grip: 0.94, brake: 460, kind: 'hatch',
      blurb: 'Nimble. Darts through the S-curves, tops out early.' },
    { name: 'CORAL VAN',    color: '#ef5b4c', trim: '#a82e22', len: 40, wid: 19,
      topSpeed: 285, accel: 195, grip: 0.97, brake: 380, kind: 'van',
      blurb: 'Slow but planted. Brakes early, never slides.' },
    { name: 'VIOLET SEDAN', color: '#8b5cf6', trim: '#5b34b8', len: 34, wid: 18,
      topSpeed: 322, accel: 225, grip: 0.90, brake: 430, kind: 'sedan',
      blurb: 'The all-rounder. No drama, no weakness.' },
    { name: 'LIME PICKUP',  color: '#8fd41f', trim: '#5d8f0e', len: 38, wid: 18,
      topSpeed: 318, accel: 215, grip: 0.84, brake: 480, kind: 'pickup',
      blurb: 'Brakes latest of the field. Heavy, honest.' },
    { name: 'WHITE ROADSTER', color: '#f2f0ea', trim: '#9a978c', len: 30, wid: 17,
      topSpeed: 348, accel: 250, grip: 0.78, brake: 400, kind: 'roadster',
      blurb: 'Fastest in a straight line. Slides if you bully it.' }
  ];

  function makeCar(defIndex, isPlayer) {
    var def = CAR_DEFS[defIndex];
    return {
      defIndex: defIndex, def: def, isPlayer: !!isPlayer,
      x: 0, y: 0, angle: 0,
      speed: 0,            // forward speed along heading, px/s
      lat: 0,              // lateral slide velocity, px/s
      steer: 0,            // smoothed steering input -1..1
      trackIndex: 0,       // nearest centreline sample
      offTrack: 0,         // distance outside the asphalt edge, px
      lap: 1, progress: 0, // progress = distance along the loop this lap
      raceDist: 0, prevDist: 0, // continuous distance travelled (lap-proof)
      crossedHalf: false,  // (kept for save shape; lap logic uses raceDist)
      lapTimes: [], lapStart: 0, bestLap: 0,
      finished: false, finishTime: 0,
      drift: false, scrape: 0, // scrape timer for sparks
      skill: 0.92 + Math.random() * 0.10 // AI pace jitter, seeded per race
    };
  }

  // One physics step. Input: {throttle 0..1, brake, steer -1..1, handbrake}.
  // dt in seconds. Returns nothing; mutates the car.
  function stepCar(car, input, dt) {
    var def = car.def;
    var wet = 0.92; // rain-slicked asphalt: everything grips a little less

    // Steering: less bite at very low speed, less at very high speed.
    var steerAuthority = Math.min(1, Math.abs(car.speed) / 60) *
      (1 - Math.min(0.35, Math.abs(car.speed) / def.topSpeed * 0.35));
    var targetSteer = input.steer * steerAuthority;
    car.steer += (targetSteer - car.steer) * Math.min(1, dt * 9);

    // Turn rate from steering + speed; handbrake loosens the rear.
    var gripNow = def.grip * wet * (input.handbrake ? 0.45 : 1);
    var turnRate = car.steer * (car.speed / 46) * (input.handbrake ? 1.35 : 1);
    car.angle += turnRate * dt;

    // Forward drive / braking / rolling drag.
    if (input.throttle > 0) car.speed += def.accel * input.throttle * dt;
    if (input.brake) {
      if (car.speed > 8) car.speed -= def.brake * dt;
      else car.speed -= 90 * dt; // reverse, capped below
      if (car.speed < -70) car.speed = -70;
    }
    car.speed -= car.speed * 0.28 * dt; // drag + rolling resistance
    if (car.speed > def.topSpeed) car.speed = def.topSpeed;

    // Lateral slide: velocity splits into forward + sideways; grip bleeds
    // the sideways part away. Low grip (drift) keeps the slide alive.
    var fx = Math.cos(car.angle), fy = Math.sin(car.angle);
    var px = -fy, py = fx; // perpendicular
    var vx = fx * car.speed + px * car.lat;
    var vy = fy * car.speed + py * car.lat;
    car.lat *= Math.max(0, 1 - gripNow * 7.5 * dt);
    if (input.handbrake && Math.abs(car.speed) > 90) {
      car.lat += car.steer * 260 * dt; // handbrake kicks the tail out
      car.speed *= Math.max(0, 1 - 0.55 * dt);
    }
    car.drift = Math.abs(car.lat) > 55 && Math.abs(car.speed) > 80;

    car.x += vx * dt;
    car.y += vy * dt;

    // Track limits: outside the asphalt edge = tyre wall.
    var near = window.Track.nearestIndex(car.x, car.y, car.trackIndex);
    car.trackIndex = near.index;
    var over = near.dist - window.Track.HALF_WIDTH;
    car.offTrack = Math.max(0, over);
    if (over > 0) {
      var p = window.Track.pointAt(near.index);
      var d = Math.max(1, near.dist);
      // Push the car back inside and bleed speed off the wall.
      car.x = p.x + (car.x - p.x) * (window.Track.HALF_WIDTH - 2) / d;
      car.y = p.y + (car.y - p.y) * (window.Track.HALF_WIDTH - 2) / d;
      car.speed *= Math.max(0.35, 1 - 1.6 * dt * 8);
      car.lat *= 0.4;
      car.scrape = 0.35;
    }
    if (car.scrape > 0) car.scrape -= dt;
  }

  // Draw a top-down car: body silhouette per kind, roof, glass, lights.
  function drawCar(ctx, car, time) {
    var def = car.def;
    var L = def.len, W = def.wid;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    // Soft shadow on the wet road.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(1.5, 2, L * 0.55, W * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Headlight beams in the rain (only reads at night).
    var beam = ctx.createLinearGradient(L * 0.5, 0, L * 2.1, 0);
    beam.addColorStop(0, 'rgba(255,240,180,0.30)');
    beam.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(L * 0.45, -W * 0.28);
    ctx.lineTo(L * 2.0, -W * 0.75);
    ctx.lineTo(L * 2.0, W * 0.75);
    ctx.lineTo(L * 0.45, W * 0.28);
    ctx.closePath();
    ctx.fill();

    // Body silhouette per kind.
    ctx.fillStyle = def.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (def.kind === 'van') {
      roundRect(ctx, -L / 2, -W / 2, L, W, 4);
    } else if (def.kind === 'pickup') {
      ctx.moveTo(-L / 2, -W / 2);
      ctx.lineTo(L * 0.08, -W / 2);
      ctx.lineTo(L * 0.28, -W * 0.34);
      ctx.lineTo(L / 2, -W * 0.30);
      ctx.lineTo(L / 2, W * 0.30);
      ctx.lineTo(L * 0.28, W * 0.34);
      ctx.lineTo(L * 0.08, W / 2);
      ctx.lineTo(-L / 2, W / 2);
      ctx.closePath();
    } else if (def.kind === 'hatch') {
      roundRect(ctx, -L / 2, -W / 2, L, W, 7);
    } else { // coupe, sedan, roadster: tapered nose
      ctx.moveTo(-L / 2, -W * 0.42);
      ctx.lineTo(L * 0.18, -W / 2);
      ctx.quadraticCurveTo(L / 2, -W * 0.38, L / 2, 0);
      ctx.quadraticCurveTo(L / 2, W * 0.38, L * 0.18, W / 2);
      ctx.lineTo(-L / 2, W * 0.42);
      ctx.quadraticCurveTo(-L * 0.55, 0, -L / 2, -W * 0.42);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    // Roof + glass.
    ctx.fillStyle = def.trim;
    if (def.kind === 'van') {
      ctx.fillRect(-L * 0.42, -W * 0.32, L * 0.55, W * 0.64);
      ctx.fillStyle = '#10151f';
      ctx.fillRect(L * 0.18, -W * 0.32, L * 0.16, W * 0.64);
    } else if (def.kind === 'pickup') {
      ctx.fillRect(-L * 0.34, -W * 0.30, L * 0.30, W * 0.60);
      ctx.fillStyle = '#10151f';
      ctx.fillRect(-L * 0.06, -W * 0.30, L * 0.12, W * 0.60);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; // open bed
      ctx.fillRect(L * 0.14, -W * 0.28, L * 0.30, W * 0.56);
    } else {
      ctx.beginPath();
      ctx.ellipse(-L * 0.06, 0, L * 0.26, W * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10151f';
      ctx.beginPath();
      ctx.ellipse(L * 0.14, 0, L * 0.10, W * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-L * 0.26, 0, L * 0.08, W * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Headlights + taillights.
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(L / 2 - 1.5, -W * 0.32, 2.5, 3);
    ctx.fillRect(L / 2 - 1.5, W * 0.32 - 3, 2.5, 3);
    ctx.fillStyle = car.braking ? '#ff2e1f' : '#c22';
    ctx.fillRect(-L / 2 - 0.5, -W * 0.32, 2.5, 3);
    ctx.fillRect(-L / 2 - 0.5, W * 0.32 - 3, 2.5, 3);

    // Player marker: small white chevron above the player's car.
    if (car.isPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -W / 2 - 12);
      ctx.lineTo(6, -W / 2 - 20);
      ctx.lineTo(0, -W / 2 - 16);
      ctx.lineTo(-6, -W / 2 - 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  window.Cars = {
    DEFS: CAR_DEFS,
    make: makeCar,
    step: stepCar,
    draw: drawCar
  };
})();
