// track.js — the Harbour Loop circuit: shape, surface, scenery, lap geometry.
// One closed loop, recognisable at a glance: harbour hairpin (south-west),
// bridge straight along the east quay, market S-curves (north), chicane
// into the start/finish straight (south). The whole loop fits on screen.

(function () {
  'use strict';

  // Control points of the closed loop, clockwise on screen (y down).
  var CONTROL = [
    [250, 690], [1010, 690], [1105, 648], [1128, 200], [1096, 132],
    [830, 116], [648, 148], [522, 236], [372, 166], [268, 252],
    [214, 420], [164, 560], [152, 646], [214, 690]
  ];

  var HALF_WIDTH = 34;          // half the asphalt width, px
  var SAMPLES_PER_SEG = 26;     // Catmull-Rom samples per control segment

  // Catmull-Rom spline through the closed control polygon.
  function sampleSpline() {
    var pts = [];
    var n = CONTROL.length;
    for (var i = 0; i < n; i++) {
      var p0 = CONTROL[(i - 1 + n) % n];
      var p1 = CONTROL[i];
      var p2 = CONTROL[(i + 1) % n];
      var p3 = CONTROL[(i + 2) % n];
      for (var j = 0; j < SAMPLES_PER_SEG; j++) {
        var t = j / SAMPLES_PER_SEG;
        var t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        var y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        pts.push({ x: x, y: y });
      }
    }
    return pts;
  }

  var pts = sampleSpline();
  var N = pts.length;

  // Tangent angle + cumulative distance for every sample.
  var angles = new Array(N);
  var cumLen = new Array(N + 1);
  var totalLen = 0;
  for (var i = 0; i < N; i++) {
    var a = pts[i], b = pts[(i + 1) % N];
    angles[i] = Math.atan2(b.y - a.y, b.x - a.x);
    cumLen[i] = totalLen;
    totalLen += Math.hypot(b.x - a.x, b.y - a.y);
  }
  cumLen[N] = totalLen;

  // Curvature ahead of a sample: angle change over a look-ahead window.
  function curvatureAt(idx, span) {
    var a1 = angles[(idx + 2) % N];
    var a2 = angles[(idx + span) % N];
    var d = a2 - a1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d) / span;
  }

  // Index of the sample nearest the start/finish point on the south straight.
  var START_INDEX = 0;
  var bestD = Infinity;
  for (var s = 0; s < N; s++) {
    var d = Math.hypot(pts[s].x - 640, pts[s].y - 690);
    if (d < bestD) { bestD = d; START_INDEX = s; }
  }

  // Nearest sample to (x, y), searching a window around a hint index so it
  // stays O(1) per frame; falls back to a full scan when the hint is stale.
  function nearestIndex(x, y, hint) {
    var lo, hi, i, d, bd = Infinity, bi = hint | 0;
    if (hint === undefined || hint === null) { lo = 0; hi = N; }
    else { lo = hint - 60; hi = hint + 60; }
    for (i = lo; i < hi; i++) {
      var idx = ((i % N) + N) % N;
      d = (pts[idx].x - x) * (pts[idx].x - x) + (pts[idx].y - y) * (pts[idx].y - y);
      if (d < bd) { bd = d; bi = idx; }
    }
    if (bd > 220 * 220) { // hint was wrong (teleport/reset): full scan
      bd = Infinity;
      for (i = 0; i < N; i++) {
        d = (pts[i].x - x) * (pts[i].x - x) + (pts[i].y - y) * (pts[i].y - y);
        if (d < bd) { bd = d; bi = i; }
      }
    }
    return { index: bi, dist: Math.sqrt(bd) };
  }

  function pointAt(idx) { return pts[((idx % N) + N) % N]; }
  function angleAt(idx) { return angles[((idx % N) + N) % N]; }
  function distAt(idx) { return cumLen[((idx % N) + N) % N]; }

  // Grid slot for a car: two columns behind the start line, staggered.
  function gridPose(slot) {
    var col = slot % 2;              // 0 = left column, 1 = right column
    var row = Math.floor(slot / 2);
    // Grid slots sit just behind the line: a few centreline samples back
    // (~9 px per sample), staggered by row so the field reads as a grid.
    var back = START_INDEX - (3 + row * 4);
    var p = pointAt(back);
    var a = angleAt(back);
    var nx = Math.cos(a + Math.PI / 2), ny = Math.sin(a + Math.PI / 2);
    var side = (col === 0 ? -17 : 17);
    return { x: p.x + nx * side, y: p.y + ny * side, angle: a };
  }

  // ---- scenery: fixed, hand-placed, all drawn from code -----------------
  var BUILDINGS = [
    // infield blocks (north-west market square + centre)
    [330, 300, 90, 60], [450, 290, 70, 46], [560, 330, 80, 54],
    [700, 260, 96, 64], [840, 250, 80, 56], [950, 280, 90, 60],
    [420, 420, 110, 70], [600, 430, 90, 60], [780, 420, 100, 66],
    [920, 450, 90, 60], [330, 520, 80, 50], [560, 540, 90, 54],
    // outside the loop, west + south
    [40, 300, 70, 90], [60, 480, 60, 70], [420, 740, 120, 40],
    [760, 745, 130, 40]
  ];
  var STALLS = [ // market stalls near the S-curves
    [300, 330, '#e2574c'], [470, 360, '#f2b134'], [640, 300, '#4cc2a1'],
    [760, 330, '#e2574c'], [880, 330, '#f2b134'], [980, 360, '#4cc2a1']
  ];
  var CRATES = [
    [1180, 260], [1190, 300], [1178, 340], [1185, 470], [1192, 510],
    [120, 660], [90, 620], [300, 90], [700, 60], [980, 80]
  ];

  function drawPath(ctx, offset, width, style) {
    ctx.beginPath();
    for (var i = 0; i <= N; i++) {
      var p = pts[i % N];
      var a = angles[i % N];
      var nx = Math.cos(a + Math.PI / 2), ny = Math.sin(a + Math.PI / 2);
      var x = p.x + nx * offset, y = p.y + ny * offset;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.stroke();
  }

  function drawTrack(ctx, time) {
    // Night ground.
    ctx.fillStyle = '#0d1420';
    ctx.fillRect(0, 0, 1280, 800);

    // Harbour water east of the bridge straight + south-east basin.
    ctx.fillStyle = '#0a2036';
    ctx.fillRect(1152, 90, 128, 640);
    ctx.fillStyle = '#0d2a47';
    ctx.fillRect(1152, 90, 128, 640);
    ctx.strokeStyle = 'rgba(120,180,230,0.25)';
    ctx.lineWidth = 1.5;
    for (var w = 0; w < 9; w++) {
      var wy = 120 + w * 70 + Math.sin(time * 0.001 + w * 2.1) * 4;
      ctx.beginPath();
      ctx.moveTo(1162, wy);
      ctx.bezierCurveTo(1190, wy + 6, 1215, wy - 6, 1268, wy + 3);
      ctx.stroke();
    }
    // Moonlight shimmer on the water.
    ctx.fillStyle = 'rgba(190,220,255,0.10)';
    ctx.fillRect(1180, 100, 26, 620);

    // Buildings: dark blocks with a few lit windows.
    for (var b = 0; b < BUILDINGS.length; b++) {
      var bl = BUILDINGS[b];
      ctx.fillStyle = '#131c2b';
      ctx.fillRect(bl[0], bl[1], bl[2], bl[3]);
      ctx.fillStyle = '#1b2940';
      ctx.fillRect(bl[0] + 3, bl[1] + 3, bl[2] - 6, bl[3] - 6);
      ctx.fillStyle = 'rgba(255,214,130,0.75)';
      var wx = bl[0] + 8, wy = bl[1] + 8;
      var lit = (b * 7 + 3) % 5;
      for (var k = 0; k < lit; k++) {
        ctx.fillRect(wx + (k % 3) * 18, wy + Math.floor(k / 3) * 18, 9, 11);
      }
    }

    // Market stalls: striped awnings near the S-curves.
    for (var s = 0; s < STALLS.length; s++) {
      var st = STALLS[s];
      ctx.fillStyle = st[2];
      ctx.fillRect(st[0], st[1], 26, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(st[0], st[1], 26, 5);
      ctx.fillStyle = '#20293a';
      ctx.fillRect(st[0] + 3, st[1] + 18, 20, 6);
    }

    // Crates stacked by the quay and the paddock.
    ctx.fillStyle = '#5a4630';
    for (var c = 0; c < CRATES.length; c++) {
      ctx.fillRect(CRATES[c][0], CRATES[c][1], 14, 14);
      ctx.strokeStyle = '#3a2d1e';
      ctx.lineWidth = 1;
      ctx.strokeRect(CRATES[c][0], CRATES[c][1], 14, 14);
    }

    // Quay edge: pale coping stones east of the bridge straight.
    ctx.fillStyle = '#2b3a4d';
    ctx.fillRect(1140, 140, 12, 540);

    // Track shoulder, asphalt, edge lines, centre dashes.
    drawPath(ctx, 0, HALF_WIDTH * 2 + 14, '#232c3d');   // shoulder
    drawPath(ctx, 0, HALF_WIDTH * 2, '#2e2f36');        // wet asphalt
    drawPath(ctx, 0, HALF_WIDTH * 2, 'rgba(255,255,255,0.03)');
    drawPath(ctx, -HALF_WIDTH + 2, 2, 'rgba(240,240,230,0.55)');
    drawPath(ctx, HALF_WIDTH - 2, 2, 'rgba(240,240,230,0.55)');
    ctx.save();
    ctx.setLineDash([26, 30]);
    drawPath(ctx, 0, 3, 'rgba(240,220,120,0.65)');      // dashed centre line
    ctx.restore();

    // Red/white kerbs on the hairpin and the chicane corners.
    drawKerbs(ctx, 0.80, 0.90);   // hairpin (south-west)
    drawKerbs(ctx, 0.42, 0.50);   // market S-curve entry
    drawKerbs(ctx, 0.28, 0.34);   // bridge-straight exit corner

    // Tyre walls outside the hairpin.
    ctx.fillStyle = '#1a1d24';
    for (var t = 0; t < 7; t++) {
      var tp = pointAt(Math.floor(N * (0.815 + t * 0.012)));
      var ta = angleAt(Math.floor(N * (0.815 + t * 0.012)));
      var tx = tp.x + Math.cos(ta + Math.PI / 2) * (HALF_WIDTH + 12);
      var ty = tp.y + Math.sin(ta + Math.PI / 2) * (HALF_WIDTH + 12);
      ctx.beginPath();
      ctx.arc(tx, ty, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c33';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Checkered start/finish line across the south straight.
    var sp = pointAt(START_INDEX);
    var sa = angleAt(START_INDEX);
    var dx = Math.cos(sa), dy = Math.sin(sa);
    var px = Math.cos(sa + Math.PI / 2), py = Math.sin(sa + Math.PI / 2);
    for (var row = 0; row < 2; row++) {
      for (var col = -4; col < 4; col++) {
        var even = (row + col) % 2 === 0;
        ctx.fillStyle = even ? '#f2f2f2' : '#111111';
        var cx = sp.x + dx * (row * 7 - 7) + px * (col * 8.5);
        var cy = sp.y + dy * (row * 7 - 7) + py * (col * 8.5);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(sa);
        ctx.fillRect(-4.25, -3.5, 8.5, 7);
        ctx.restore();
      }
    }

    // Faded painted "HARBOUR LOOP" on the start straight.
    ctx.save();
    ctx.translate(640, 730);
    ctx.fillStyle = 'rgba(240,240,230,0.16)';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('H A R B O U R   L O O P', 0, 0);
    ctx.restore();
  }

  function drawKerbs(ctx, fromFrac, toFrac) {
    var i0 = Math.floor(N * fromFrac), i1 = Math.floor(N * toFrac);
    for (var i = i0; i < i1; i += 2) {
      var p = pts[i % N], a = angles[i % N];
      var nx = Math.cos(a + Math.PI / 2), ny = Math.sin(a + Math.PI / 2);
      var seg = Math.floor(i / 2) % 2 === 0;
      ctx.fillStyle = seg ? '#d23b2e' : '#e8e4d8';
      ctx.beginPath();
      ctx.arc(p.x + nx * (HALF_WIDTH + 4), p.y + ny * (HALF_WIDTH + 4), 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x - nx * (HALF_WIDTH + 4), p.y - ny * (HALF_WIDTH + 4), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Public API on window.Track.
  window.Track = {
    HALF_WIDTH: HALF_WIDTH,
    points: pts,
    count: N,
    totalLength: totalLen,
    startIndex: START_INDEX,
    nearestIndex: nearestIndex,
    pointAt: pointAt,
    angleAt: angleAt,
    distAt: distAt,
    curvatureAt: curvatureAt,
    gridPose: gridPose,
    draw: drawTrack
  };
})();
