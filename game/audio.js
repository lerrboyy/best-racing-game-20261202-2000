// audio.js — all sound is synthesised with WebAudio: no audio files,
// nothing downloaded. Engine hum pitched to speed, start-light beeps,
// a finish chime, rain hiss and a skid wash.

(function () {
  'use strict';

  function RaceAudio() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.rainGain = null;
    this.skidGain = null;
  }

  RaceAudio.prototype.ensure = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = this.ctx = new AC();

    // Engine: two detuned saws through a low-pass, gain follows throttle.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    var filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 900;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 90;
    var g2 = ctx.createGain();
    g2.gain.value = 0.4;
    this.engineOsc.connect(filt);
    this.engineOsc2.connect(g2);
    g2.connect(filt);
    filt.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Rain hiss: looped filtered noise, quiet and constant.
    var rainBuf = noiseBuffer(ctx, 2);
    var rain = ctx.createBufferSource();
    rain.buffer = rainBuf;
    rain.loop = true;
    var rainFilt = ctx.createBiquadFilter();
    rainFilt.type = 'highpass';
    rainFilt.frequency.value = 3200;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.018;
    rain.connect(rainFilt);
    rainFilt.connect(this.rainGain);
    this.rainGain.connect(ctx.destination);
    rain.start();

    // Skid wash: band-passed noise, gain driven by drift.
    var skid = ctx.createBufferSource();
    skid.buffer = rainBuf;
    skid.loop = true;
    skid.playbackRate.value = 0.7;
    var skidFilt = ctx.createBiquadFilter();
    skidFilt.type = 'bandpass';
    skidFilt.frequency.value = 950;
    skidFilt.Q.value = 1.4;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    skid.connect(skidFilt);
    skidFilt.connect(this.skidGain);
    this.skidGain.connect(ctx.destination);
    skid.start();
  };

  function noiseBuffer(ctx, seconds) {
    var buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  RaceAudio.prototype.setEngine = function (speedFrac, throttle, drifting) {
    if (!this.ctx || this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      return;
    }
    var base = 55 + speedFrac * 165;
    this.engineOsc.frequency.value = base;
    this.engineOsc2.frequency.value = base * 1.5 + 3;
    this.engineGain.gain.value = 0.05 + speedFrac * 0.06 + throttle * 0.02;
    if (this.skidGain) {
      this.skidGain.gain.value = drifting ? 0.06 : 0;
    }
  };

  RaceAudio.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.ctx) {
      if (this.rainGain) this.rainGain.gain.value = m ? 0 : 0.018;
      if (!m) return;
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.skidGain) this.skidGain.gain.value = 0;
    }
  };

  RaceAudio.prototype.beep = function (freq, dur) {
    if (!this.ctx || this.muted) return;
    var ctx = this.ctx;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.22, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  };

  RaceAudio.prototype.chime = function () {
    if (!this.ctx || this.muted) return;
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      var self = this;
      (function (n, delay) {
        setTimeout(function () { self.beep(n, 0.5); }, delay);
      })(notes[i], i * 130);
    }
  };

  window.RaceAudio = RaceAudio;
})();
