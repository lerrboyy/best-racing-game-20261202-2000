// hud.js — everything drawn over the road: lap + position + speed,
// lap times, minimap, start lights, banners, menus and the results panel.
// The interface stays off the road: panels hug the screen edges.

(function () {
  'use strict';

  function fmtTime(ms) {
    if (!ms || ms <= 0) return '--:--.---';
    var m = Math.floor(ms / 60000);
    var s = Math.floor((ms % 60000) / 1000);
    var t = Math.floor(ms % 1000);
    return (m > 0 ? m + ':' : '') +
      (m > 0 && s < 10 ? '0' : '') + s + '.' +
      (t < 100 ? (t < 10 ? '00' : '0') : '') + t;
  }

  function panel(ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(8,12,20,' + (alpha === undefined ? 0.72 : alpha) + ')';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawHUD(ctx, race) {
    var player = race.player;
    var kmh = Math.round(Math.abs(player.speed) * 0.85);

    // Top-left: lap + live position.
    panel(ctx, 16, 14, 196, 86);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fb4d0';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('LAP', 30, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(Math.min(player.lap, 3) + '/3', 30, 70);
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('P' + race.position + '/6', 198, 70);
    ctx.textAlign = 'left';

    // Top-right: speed readout + lap times.
    panel(ctx, 1068, 14, 196, 118);
    ctx.fillStyle = '#9fb4d0';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('SPEED', 1082, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(kmh + '', 1082, 70);
    ctx.fillStyle = '#9fb4d0';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('km/h', 1180, 70);
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = '#8fa8c8';
    var last = player.lapTimes.length ? player.lapTimes[player.lapTimes.length - 1] : 0;
    ctx.fillText('LAST  ' + fmtTime(last), 1082, 96);
    ctx.fillText('BEST  ' + fmtTime(player.bestLap), 1082, 114);

    // Bottom-left: controls reminder.
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '12px monospace';
    ctx.fillText('ARROWS / WASD drive    SPACE drift    R reset    P pause    M mute', 18, 786);

    // Minimap, bottom-right: the whole loop, cars as dots.
    drawMinimap(ctx, race);

    // Centre banners.
    if (race.banner) {
      ctx.save();
      ctx.globalAlpha = race.bannerAlpha;
      ctx.font = 'bold 44px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = race.bannerColor || '#ffd34d';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 12;
      ctx.fillText(race.banner, 640, 200);
      ctx.restore();
    }

    // Countdown lights, top-centre.
    if (race.state === 'countdown') {
      var lx = 640 - 66;
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(lx + i * 66, 60, 24, 0, Math.PI * 2);
        var lit = i < race.lights;
        ctx.fillStyle = lit ? '#ff2e1f' : '#3a1512';
        ctx.fill();
        if (lit) {
          ctx.shadowColor = '#ff2e1f';
          ctx.shadowBlur = 22;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function drawMinimap(ctx, race) {
    var T = window.Track;
    var ox = 1064, oy = 618, sx = 200 / 1280, sy = 160 / 800;
    panel(ctx, 1052, 606, 212, 178, 0.78);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(sx, sy);
    ctx.beginPath();
    for (var i = 0; i <= T.count; i++) {
      var p = T.pointAt(i);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.strokeStyle = '#4a5a74';
    ctx.lineWidth = 46;
    ctx.stroke();
    ctx.strokeStyle = '#8fa8c8';
    ctx.lineWidth = 30;
    ctx.stroke();
    // Start line tick.
    var sp = T.pointAt(T.startIndex);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(sp.x - 22, sp.y);
    ctx.lineTo(sp.x + 22, sp.y);
    ctx.stroke();
    // Cars.
    for (var c = 0; c < race.cars.length; c++) {
      var car = race.cars[c];
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.def.color;
      ctx.beginPath();
      ctx.arc(car.x, car.y, car.isPlayer ? 16 : 11, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#19b8a6';
        ctx.lineWidth = 5;
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle = '#9fb4d0';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('HARBOUR LOOP', 1064, 624);
  }

  // Start screen: title, car pick grid, how-to-play.
  function drawMenu(ctx, race, mouse) {
    ctx.fillStyle = 'rgba(5,8,14,0.82)';
    ctx.fillRect(0, 0, 1280, 800);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('M O N S O O N   G R A N D   P R I X', 640, 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px monospace';
    ctx.fillText('HARBOUR LOOP', 640, 132);
    ctx.fillStyle = '#9fb4d0';
    ctx.font = '16px monospace';
    ctx.fillText('A night street circuit in the rain. 3 laps. 6 cars. One winner.', 640, 162);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('PICK YOUR CAR — click one, then press ENTER or START', 640, 212);

    var defs = window.Cars.DEFS;
    var cw = 196, ch = 150, gap = 14;
    var totalW = 6 * cw + 5 * gap;
    var x0 = (1280 - totalW) / 2;
    race.menuCards = [];
    for (var i = 0; i < defs.length; i++) {
      var x = x0 + i * (cw + gap), y = 236;
      var hover = mouse.x >= x && mouse.x <= x + cw && mouse.y >= y && mouse.y <= y + ch;
      var sel = race.picked === i;
      ctx.fillStyle = sel ? 'rgba(25,184,166,0.28)' : (hover ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.05)');
      ctx.beginPath();
      ctx.roundRect(x, y, cw, ch, 12);
      ctx.fill();
      ctx.strokeStyle = sel ? '#19b8a6' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      // Car silhouette, drawn big.
      ctx.save();
      ctx.translate(x + cw / 2, y + 62);
      ctx.scale(2.4, 2.4);
      var fake = { def: defs[i], defIndex: i, x: 0, y: 0, angle: 0, speed: 0, lat: 0, braking: false, isPlayer: false };
      window.Cars.draw(ctx, fake, 0);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(defs[i].name, x + cw / 2, y + 112);
      ctx.fillStyle = '#9fb4d0';
      ctx.font = '11px monospace';
      ctx.fillText('TOP ' + Math.round(defs[i].topSpeed * 0.85) + ' km/h   GRIP ' +
        Math.round(defs[i].grip * 100), x + cw / 2, y + 130);
      ctx.fillText(defs[i].blurb, x + cw / 2, y + 146);
      race.menuCards.push({ x: x, y: y, w: cw, h: ch, index: i });
    }

    // Start button.
    var bx = 640 - 130, by = 420, bw = 260, bh = 58;
    var bHover = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + bh;
    ctx.fillStyle = bHover ? '#22c9b4' : '#19b8a6';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.fillStyle = '#06231f';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('START RACE', 640, by + 38);
    race.menuStart = { x: bx, y: by, w: bw, h: bh };

    // How-to-play panel.
    panel(ctx, 340, 510, 600, 168, 0.6);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('HOW TO RACE', 364, 540);
    ctx.fillStyle = '#c8d6e8';
    ctx.font = '14px monospace';
    var lines = [
      'ARROWS / WASD — steer, accelerate, brake',
      'SPACE — handbrake drift (smoke + spray, faster through the hairpin)',
      'Brake BEFORE the harbour hairpin or slide wide into the tyre wall.',
      'R — reset to the track    P — pause    M — mute',
      'First across the line after 3 laps wins. Rivals rubber-band: nobody runs away.'
    ];
    for (var l = 0; l < lines.length; l++) ctx.fillText(lines[l], 364, 566 + l * 21);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7e93ad';
    ctx.font = '12px monospace';
    ctx.fillText('Rain-slick streets. Headlights on. No excuses.', 640, 706);
  }

  // Results panel after the finish.
  function drawResults(ctx, race, mouse) {
    ctx.fillStyle = 'rgba(5,8,14,0.66)';
    ctx.fillRect(0, 0, 1280, 800);
    panel(ctx, 390, 150, 500, 400, 0.94);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 40px monospace';
    ctx.fillText('RACE COMPLETE', 640, 212);
    var p = race.player;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px monospace';
    ctx.fillText('P' + race.position + ' / 6', 640, 292);
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = p.def.color;
    ctx.fillText(p.def.name + '  —  ' + p.def.blurb, 640, 324);
    ctx.fillStyle = '#c8d6e8';
    ctx.font = '17px monospace';
    ctx.textAlign = 'left';
    var rows = [
      ['TOTAL TIME', fmtTime(race.finishTime)],
      ['BEST LAP', fmtTime(p.bestLap)],
      ['LAST LAP', fmtTime(p.lapTimes.length ? p.lapTimes[p.lapTimes.length - 1] : 0)]
    ];
    for (var r = 0; r < rows.length; r++) {
      ctx.fillText(rows[r][0], 450, 372 + r * 30);
      ctx.textAlign = 'right';
      ctx.fillText(rows[r][1], 830, 372 + r * 30);
      ctx.textAlign = 'left';
    }
    // Full field order.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fb4d0';
    ctx.font = '13px monospace';
    var order = race.cars.slice().sort(function (a, b) { return raceRank(b, race) - raceRank(a, race); });
    var names = order.map(function (c, i) { return (i + 1) + '. ' + c.def.name; }).join('    ');
    ctx.fillText(names, 640, 480);

    var bx = 640 - 130, by = 500, bw = 260, bh = 52;
    var hov = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + bh;
    ctx.fillStyle = hov ? '#22c9b4' : '#19b8a6';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.fillStyle = '#06231f';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('RACE AGAIN', 640, by + 34);
    race.resultsRestart = { x: bx, y: by, w: bw, h: bh };
  }

  function raceRank(car, race) {
    if (car.finished) return 1e9 + (1e6 - car.finishTime);
    return car.raceDist || 0;
  }

  function drawPaused(ctx) {
    ctx.fillStyle = 'rgba(5,8,14,0.6)';
    ctx.fillRect(0, 0, 1280, 800);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px monospace';
    ctx.fillText('PAUSED', 640, 400);
    ctx.fillStyle = '#9fb4d0';
    ctx.font = '16px monospace';
    ctx.fillText('Press P to keep racing', 640, 436);
  }

  window.HUD = {
    fmtTime: fmtTime,
    drawHUD: drawHUD,
    drawMenu: drawMenu,
    drawResults: drawResults,
    drawPaused: drawPaused,
    rank: raceRank
  };
})();
