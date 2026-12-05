// audio.js — the sound of StarBeacon, made only with WebAudio.
//
// No audio files, no network: every sound is a small oscillator
// envelope — a pickup blip, a scan ping, a relight chime, a win
// arpeggio. The module is inert in Node (no AudioContext) and only
// wakes up after the player's first gesture in the browser.

/** Create the sound board. Safe to call anywhere; silent until unlocked. */
export function createAudio() {
  const board = {
    ctx: null,
    muted: false,
    musicOn: true,
    musicTimer: null,
    thrustOsc: null,
    thrustGain: null,

    /** Call from a user gesture; browsers forbid audio before one. */
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
      }
    },

    /** One short tone: frequency, seconds, shape, volume. */
    tone(freq, seconds, type, volume, when) {
      if (!this.ctx || this.muted) return;
      const t0 = this.ctx.currentTime + (when || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(volume || 0.12, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.05);
    },

    pickup() {
      this.tone(880, 0.12, 'sine', 0.1);
      this.tone(1318, 0.16, 'sine', 0.07, 0.05);
    },
    scan() {
      this.tone(520, 0.5, 'sine', 0.09);
      this.tone(1040, 0.4, 'sine', 0.05, 0.12);
    },
    relight() {
      [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.1, i * 0.09));
    },
    denied() {
      this.tone(180, 0.18, 'square', 0.05);
    },
    win() {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.1, i * 0.12));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.6, 'sine', 0.09, i * 0.16));
    },

    /** A soft looping pad for the background music; mute toggles it. */
    startMusic() {
      if (!this.ctx || this.musicTimer || !this.musicOn) return;
      const notes = [220, 277, 330, 392];
      let step = 0;
      this.musicTimer = setInterval(() => {
        if (this.muted || !this.musicOn) return;
        const f = notes[step % notes.length];
        this.tone(f, 1.6, 'sine', 0.028);
        this.tone(f * 1.5, 1.6, 'sine', 0.016);
        step++;
      }, 900);
    },
    setMuted(muted) {
      this.muted = muted;
      if (muted) this.stopThrust();
    },
    toggleMusic() {
      this.musicOn = !this.musicOn;
      if (!this.musicOn) {
        if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
      } else {
        this.startMusic();
      }
      return this.musicOn;
    },

    /** A low filtered hum while the engines burn. */
    startThrust() {
      if (!this.ctx || this.muted || this.thrustOsc) return;
      try {
        this.thrustOsc = this.ctx.createOscillator();
        this.thrustGain = this.ctx.createGain();
        this.thrustOsc.type = 'sawtooth';
        this.thrustOsc.frequency.setValueAtTime(70, this.ctx.currentTime);
        this.thrustGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        this.thrustGain.gain.exponentialRampToValueAtTime(0.035, this.ctx.currentTime + 0.1);
        this.thrustOsc.connect(this.thrustGain);
        this.thrustGain.connect(this.ctx.destination);
        this.thrustOsc.start();
      } catch (e) {
        this.thrustOsc = null;
      }
    },
    stopThrust() {
      if (!this.thrustOsc) return;
      try {
        this.thrustGain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.1);
        this.thrustOsc.stop(this.ctx.currentTime + 0.15);
      } catch (e) { /* already stopped */ }
      this.thrustOsc = null;
      this.thrustGain = null;
    },
  };
  return board;
}
