// main.js — game loop, race state machine, particles, timing, results.
// States: menu -> countdown -> racing -> finished (P pauses anywhere in
// a race). The whole loop fits on screen at once: no scrolling camera.

(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 800;
  var TOTAL_LAPS = 3;

  var audio = new window.RaceAudio();
  var race = {
    state: 'menu',           // menu | countdown | racing | paused | finished
    prevState: 'racing',
    cars: [],
    player: null,
    picked: 0,
    lights: 0,               // countdown lights lit, 0..3
    lightTimer: 0,
    green: false,
    falseStart: false,
    falseStartHold: 0,
    position: 6,
    clock: 0,                // race time, ms
    finishTime: 0,
    banner: '', bannerAlpha: 0, bannerColor: '#ffd34d', bannerTimer: 0,
    menuCards: [], menuStart: null, resultsRestart: null,
    muted: false,
    particles: [],           // spray, smoke, sparks, confetti
    rain: [],                // rain streaks, screen space
    speedLines: []
  };

  // ---- rain ----------------------------------------------------------------
  for (var ri = 0; ri < 130; ri++) {
    race.rain.push({
      x: Math.random() * W, y: Math.random() * H,
      len: 10 + Math.random() * 14, sp: 620 + Math.random() * 260
    });
  }

  function showBanner(text, color, seconds) {
    race.banner = text;
    race.bannerColor = color || '#ffd34d';
    race.bannerTimer = seconds || 2;
    race.bannerAlpha = 1;
  }

  // ---- race setup ----------------------------------------------------------
  function buildField() {
    race.cars = [];
    // Player always starts last on the grid (P6/6 at the lights).
    var grid = [1, 2, 3, 4, 5, race.picked];
    for (var s = 0; s < 6; s++) {
      var isPlayer = grid[s] === race.picked;
      var car = window.Cars.make(grid[s], isPlayer);
      var pose = window.Track.gridPose(s);
      car.x = pose.x; car.y = pose.y; car.angle = pose.angle;
      car.trackIndex = window.Track.nearestIndex(car.x, car.y, null).index;
      car.lap = 1;
      car.lapStart = 0;
      // Continuous lap distance: the grid sits just behind the line, so
      // raceDist starts slightly negative and only grows. A lap is a full
      // loop of raceDist — no checkpoint can fire at the green flag.
      var startD = window.Track.distAt(window.Track.startIndex);
      var d0 = window.Track.distAt(car.trackIndex) - startD;
      if (d0 > 0) d0 -= window.Track.totalLength;
      car.raceDist = d0;
      car.prevDist = window.Track.distAt(car.trackIndex);
      car.crossedHalf = false;
      race.cars.push(car);
      if (isPlayer) race.player = car;
    }
    race.position = 6;
    race.clock = 0;
    race.finishTime = 0;
    race.falseStart = false;
    race.falseStartHold = 0;
    race.particles = [];
    race.speedLines = [];
  }

  function startCountdown() {
    buildField();
    race.state = 'countdown';
    race.lights = 0;
    race.lightTimer = 0;
    race.green = false;
    audio.ensure();
  }

  function goGreen() {
    race.green = true;
    race.state = 'racing';
    race.clock = 0;
    for (var i = 0; i < race.cars.length; i++) race.cars[i].lapStart = 0;
    showBanner('GO!', '#3ddc84', 0.9);
    audio.beep(880, 0.35);
  }

  function finishRace() {
    var p = race.player;
    p.finished = true;
    p.finishTime = race.clock;
    race.finishTime = race.clock;
    race.state = 'finished';
    race.particles = race.particles.filter(function (p) { return p.kind === 'confetti'; });
    updatePositions();
    audio.chime();
    audio.setEngine(0, 0, false);
    for (var i = 0; i < 220; i++) {
      race.particles.push({
        kind: 'confetti',
        x: Math.random() * W, y: -20 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 60, vy: 90 + Math.random() * 140,
        life: 3 + Math.random() * 2,
        color: ['#ffd34d', '#19b8a6', '#ef5b4c', '#8b5cf6', '#ffffff'][i % 5],
        size: 4 + Math.random() * 5
      });
    }
  }

  function updatePositions() {
    var order = race.cars.slice().sort(function (a, b) {
      return window.HUD.rank(b, race) - window.HUD.rank(a, race);
    });
    for (var i = 0; i < order.length; i++) {
      if (order[i] === race.player) race.position = i + 1;
    }
  }

  // Lap counting on continuous distance: each frame adds the wrapped
  // centreline delta to raceDist; a lap is one full loop of it. The grid
  // starts just behind the line (raceDist slightly negative), so the first
  // crossing of the line cannot count a lap.
  function checkLap(car) {
    var T = window.Track;
    var d = T.distAt(car.trackIndex);
    var delta = d - car.prevDist;
    var half = T.totalLength / 2;
    if (delta > half) delta -= T.totalLength;
    if (delta < -half) delta += T.totalLength;
    car.prevDist = d;
    car.raceDist += delta;
    var newLap = Math.floor(car.raceDist / T.totalLength) + 1;
    if (newLap > car.lap) {
      var now = race.clock;
      var lapMs = now - car.lapStart;
      car.lapTimes.push(lapMs);
      if (!car.bestLap || lapMs < car.bestLap) car.bestLap = lapMs;
      car.lapStart = now;
      car.lap = newLap;
      if (car.isPlayer) {
        if (car.lap === TOTAL_LAPS) showBanner('FINAL LAP', '#ffd34d', 2.4);
        if (car.lap > TOTAL_LAPS) finishRace();
      }
    }
  }

  // ---- particles ------------------------------------------------------------
  function spawnWheelFx(car) {
    var a = car.angle;
    var bx = car.x - Math.cos(a) * car.def.len * 0.45;
    var by = car.y - Math.sin(a) * car.def.len * 0.45;
    var spd = Math.abs(car.speed);
    if (spd > 140) { // rain spray off the rear wheels
      for (var i = 0; i < 2; i++) {
        race.particles.push({
          kind: 'spray',
          x: bx + (Math.random() - 0.5) * 14, y: by + (Math.random() - 0.5) * 14,
          vx: -Math.cos(a) * spd * 0.25 + (Math.random() - 0.5) * 40,
          vy: -Math.sin(a) * spd * 0.25 + (Math.random() - 0.5) * 40,
          life: 0.45, max: 0.45, size: 2 + Math.random() * 3,
          color: 'rgba(200,220,240,0.5)'
        });
      }
    }
    if (car.drift) { // tyre smoke while drifting
      race.particles.push({
        kind: 'smoke',
        x: bx + (Math.random() - 0.5) * 18, y: by + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
        life: 0.8, max: 0.8, size: 6 + Math.random() * 8,
        color: 'rgba(210,210,210,0.4)'
      });
    }
    if (car.scrape > 0) { // wall sparks
      race.particles.push({
        kind: 'spark',
        x: car.x + (Math.random() - 0.5) * 20, y: car.y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260,
        life: 0.3, max: 0.3, size: 2,
        color: '#ffb13d'
      });
    }
  }

  function updateParticles(dt) {
    var ps = race.particles;
    for (var i = ps.length - 1; i >= 0; i--) {
      var p = ps[i];
      p.life -= dt;
      if (p.life <= 0) { ps.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') p.size += 26 * dt;
      if (p.kind === 'confetti') { p.vy += 30 * dt; p.x += Math.sin(p.life * 9) * 24 * dt; }
    }
    for (var r = 0; r < race.rain.length; r++) {
      var drop = race.rain[r];
      drop.y += drop.sp * dt;
      drop.x += 130 * dt;
      if (drop.y > H) { drop.y = -20; drop.x = Math.random() * W; }
      if (drop.x > W) drop.x = 0;
    }
    // Speed lines at the screen edges when flat out.
    race.speedLines = [];
    if (race.player && Math.abs(race.player.speed) > 250 && race.state === 'racing') {
      for (var s = 0; s < 7; s++) {
        race.speedLines.push({
          x: Math.random() * W, y: Math.random() * H,
          len: 40 + Math.random() * 70
        });
      }
    }
  }

  function drawParticles(ctx) {
    for (var i = 0; i < race.particles.length; i++) {
      var p = race.particles[i];
      var alpha = Math.max(0, p.life / (p.max || p.life));
      ctx.globalAlpha = p.kind === 'smoke' ? alpha * 0.5 : alpha;
      ctx.fillStyle = p.color;
      if (p.kind === 'confetti') ctx.fillRect(p.x, p.y, p.size, p.size * 0.6);
      else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // Rain streaks over everything.
    ctx.strokeStyle = 'rgba(180,205,235,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var r = 0; r < race.rain.length; r++) {
      var d = race.rain[r];
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 3, d.y + d.len);
    }
    ctx.stroke();
    // Speed lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var s = 0; s < race.speedLines.length; s++) {
      var sl = race.speedLines[s];
      ctx.moveTo(sl.x, sl.y);
      ctx.lineTo(sl.x - sl.len, sl.y);
    }
    ctx.stroke();
  }

  // ---- per-frame update ------------------------------------------------------
  var lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(1 / 30, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;

    handleClicks();
    if (race.bannerTimer > 0) {
      race.bannerTimer -= dt;
      race.bannerAlpha = Math.min(1, race.bannerTimer);
      if (race.bannerTimer <= 0) race.banner = '';
    }

    if (race.state === 'countdown') {
      race.lightTimer += dt;
      var want = Math.floor(race.lightTimer / 0.7);
      if (want > race.lights && want <= 3) {
        race.lights = want;
        audio.beep(440, 0.18);
      }
      // Jump start: throttle before green holds the car.
      var pre = window.GameInput.drive();
      if (pre.throttle > 0 && !race.falseStart) {
        race.falseStart = true;
        showBanner('JUMP START! +1s HOLD', '#ff5a3c', 1.4);
      }
      if (race.lightTimer >= 2.8) { // all three lights show before green
        goGreen();
        if (race.falseStart) race.falseStartHold = 1.0;
      }
    }

    if (race.state === 'racing') {
      race.clock += dt * 1000;
      if (race.falseStartHold > 0) race.falseStartHold -= dt;

      var input = window.GameInput.drive();
      if (race.falseStartHold > 0) input = { throttle: 0, brake: true, steer: 0, handbrake: false };
      var p = race.player;
      p.braking = input.brake;
      window.Cars.step(p, input, dt);
      spawnWheelFx(p);
      checkLap(p);

      for (var i = 0; i < race.cars.length; i++) {
        var car = race.cars[i];
        if (car.isPlayer || car.finished) continue;
        var aiInput = window.AI.drive(car, p, dt);
        car.braking = aiInput.brake;
        window.Cars.step(car, aiInput, dt);
        spawnWheelFx(car);
        checkLap(car);
        if (car.lap > TOTAL_LAPS && !car.finished) {
          car.finished = true;
          car.finishTime = race.clock;
        }
      }
      window.AI.separate(race.cars);
      updatePositions();
      audio.setEngine(
        Math.abs(p.speed) / p.def.topSpeed,
        input.throttle, p.drift);
    }

    if (race.state === 'finished' || race.state === 'racing') {
      updateParticles(dt);
    } else if (race.state === 'menu') {
      updateParticles(dt);
    }

    render(ts);
  }

  // ---- input wiring ----------------------------------------------------------
  function handleClicks() {
    var click = window.GameInput.consumeClick();
    if (!click) return;
    audio.ensure();
    if (race.state === 'menu') {
      for (var i = 0; i < race.menuCards.length; i++) {
        var c = race.menuCards[i];
        if (click.x >= c.x && click.x <= c.x + c.w && click.y >= c.y && click.y <= c.y + c.h) {
          race.picked = c.index;
          audio.beep(660, 0.08);
          return;
        }
      }
      var s = race.menuStart;
      if (s && click.x >= s.x && click.x <= s.x + s.w && click.y >= s.y && click.y <= s.y + s.h) {
        startCountdown();
      }
    } else if (race.state === 'finished') {
      var r = race.resultsRestart;
      if (r && click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
        race.state = 'menu';
      }
    }
  }

  window.GameInput.toggleMute = function () {
    race.muted = !race.muted;
    audio.setMuted(race.muted);
  };
  window.GameInput.togglePause = function () {
    if (race.state === 'racing' || race.state === 'countdown') {
      race.prevState = race.state;
      race.state = 'paused';
      audio.setEngine(0, 0, false);
    } else if (race.state === 'paused') {
      race.state = race.prevState;
    }
  };
  window.GameInput.requestReset = function () {
    if (race.state !== 'racing') return;
    var p = race.player;
    var T = window.Track;
    var pt = T.pointAt(p.trackIndex);
    p.x = pt.x; p.y = pt.y;
    p.angle = T.angleAt(p.trackIndex);
    p.speed = 0; p.lat = 0;
  };
  window.GameInput.confirm = function () {
    audio.ensure();
    if (race.state === 'menu') startCountdown();
    else if (race.state === 'finished') race.state = 'menu';
  };

  // ---- render -----------------------------------------------------------------
  function render(ts) {
    ctx.clearRect(0, 0, W, H);
    window.Track.draw(ctx, ts);
    if (race.state === 'menu') {
      drawParticles(ctx);
      window.HUD.drawMenu(ctx, race, window.GameInput.mouse);
      return;
    }
    for (var i = 0; i < race.cars.length; i++) {
      window.Cars.draw(ctx, race.cars[i], ts);
    }
    drawParticles(ctx);
    window.HUD.drawHUD(ctx, race);
    if (race.state === 'finished') window.HUD.drawResults(ctx, race, window.GameInput.mouse);
    if (race.state === 'paused') window.HUD.drawPaused(ctx);
  }

  // ---- debug hook for screenshots / play-tests only ---------------------------
  // Sets up a race state through the game's own state; the screenshots it
  // produces are still the game's own rendering.
  window.__race = {
    cars: function () {
      return race.cars.map(function (c) {
        return {
          name: c.def.name, player: c.isPlayer,
          x: Math.round(c.x), y: Math.round(c.y),
          idx: c.trackIndex, lap: c.lap,
          raceDist: Math.round(c.raceDist || 0),
          prevDist: Math.round(c.prevDist || 0),
          speedKmh: Math.round(Math.abs(c.speed) * 0.85)
        };
      });
    },
    state: function () {
      var p = race.player;
      return {
        state: race.state,
        lap: p ? p.lap : 0,
        position: race.position,
        speedKmh: p ? Math.round(Math.abs(p.speed) * 0.85) : 0,
        clockMs: Math.round(race.clock),
        finished: race.state === 'finished',
        x: p ? Math.round(p.x) : 0,
        y: p ? Math.round(p.y) : 0,
        angle: p ? p.angle : 0,
        trackIndex: p ? p.trackIndex : 0
      };
    },
    start: function (carIndex) {
      if (typeof carIndex === 'number') race.picked = carIndex;
      startCountdown();
    },
    go: function () { if (race.state === 'countdown') goGreen(); },
    banner: function (text, color, seconds) { showBanner(text, color, seconds); },
    // Place the field for a screenshot: lap, position P, speed, progress
    // fraction around the loop (0 = start line). Rivals are spread ahead
    // and behind so the position reads true.
    setScene: function (opts) {
      opts = opts || {};
      if (race.state === 'menu') startCountdown();
      race.state = 'racing';
      race.green = true;
      race.clock = opts.clockMs || 0;
      race.particles = []; // fresh frame: no smoke/spray left from a prior scene
      var p = race.player;
      var T = window.Track;
      var lap = opts.lap || 1;
      var prog = opts.progress === undefined ? 0.3 : opts.progress;
      var pos = opts.position || 6;
      p.lap = lap;
      p.lapStart = 0;
      var pIdx = Math.floor(T.count * prog);
      var pp = T.pointAt(pIdx);
      p.x = pp.x; p.y = pp.y;
      p.angle = T.angleAt(pIdx);
      p.trackIndex = pIdx;
      p.speed = (opts.speedKmh || 0) / 0.85;
      p.lat = opts.drift ? 120 : 0;
      // raceDist/prevDist need pIdx, so they are set after it is computed.
      p.raceDist = (lap - 1) * T.totalLength + prog * T.totalLength;
      p.prevDist = T.distAt(pIdx);
      var ahead = pos - 1, behind = 5 - ahead;
      var ai = 0;
      for (var i = 0; i < race.cars.length; i++) {
        var car = race.cars[i];
        if (car.isPlayer) continue;
        var off, isAhead = ai < ahead;
        if (isAhead) off = 70 + ai * 90;
        else off = -(80 + (ai - ahead) * 110);
        var idx = Math.floor(T.count * prog + off / (T.totalLength / T.count));
        var q = T.pointAt(idx);
        car.x = q.x; car.y = q.y;
        car.angle = T.angleAt(idx);
        car.trackIndex = ((idx % T.count) + T.count) % T.count;
        car.lap = lap;
        car.speed = p.speed * (0.92 + Math.random() * 0.12);
        car.raceDist = p.raceDist + off;
        car.prevDist = T.distAt(car.trackIndex);
        ai++;
      }
      updatePositions();
    },
    finish: function (position, totalMs, bestMs) {
      if (race.state === 'menu') startCountdown();
      race.state = 'racing';
      race.green = true;
      race.clock = totalMs || 95432;
      var p = race.player;
      p.lap = TOTAL_LAPS;
      p.lapTimes = [32110, 31455, 31867];
      p.bestLap = bestMs || 31455;
      p.lapStart = 0;
      var T = window.Track;
      var idx = T.startIndex + 4;
      var q = T.pointAt(idx);
      p.x = q.x; p.y = q.y;
      p.angle = T.angleAt(idx);
      p.trackIndex = idx;
      p.speed = 180;
      p.raceDist = TOTAL_LAPS * T.totalLength + 12;
      p.prevDist = T.distAt(idx);
      // Park the rivals behind the line so the results read P1.
      var rank = position || 1;
      var ai = 0;
      for (var i = 0; i < race.cars.length; i++) {
        var car = race.cars[i];
        if (car.isPlayer) continue;
        var behind = ai < (rank - 1) ? false : true;
        var off = behind ? -(60 + ai * 80) : (60 + ai * 80);
        var cIdx = idx + Math.floor(off / (T.totalLength / T.count));
        var cq = T.pointAt(cIdx);
        car.x = cq.x; car.y = cq.y;
        car.angle = T.angleAt(cIdx);
        car.trackIndex = ((cIdx % T.count) + T.count) % T.count;
        car.lap = TOTAL_LAPS;
        car.speed = 170;
        car.raceDist = p.raceDist + off;
        car.prevDist = T.distAt(car.trackIndex);
        // Rivals placed ahead already crossed the line first: mark them
        // finished with an earlier time so the results order reads true.
        if (!behind) {
          car.finished = true;
          car.finishTime = (totalMs || 95432) - 1200 - ai * 900;
        }
        ai++;
      }
      updatePositions();
      finishRace();
    }
  };

  window.GameInput.attach(canvas);
  requestAnimationFrame(frame);
})();
