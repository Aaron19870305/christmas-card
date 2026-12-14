const NOTE_FREQ = {
  G3: 196.00,
  A3: 220.00,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.00,
  A4: 440.00,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.00,
  B5: 987.77,
  C6: 1046.50,
  D6: 1174.66,
  E6: 1318.51,
  G6: 1567.98
};

// "We Wish You a Merry Christmas" music box sequence: [melodyNote, beats, harmonyNote?]
const MELODY_SEQUENCE = [
  ['G4', 1, 'C4'],
  ['C5', 1, 'C4'], ['C5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 0.5],
  ['A4', 1, 'A3'], ['A4', 1], ['A4', 1],
  ['D5', 1, 'D4'], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 0.5],
  ['B4', 1, 'G3'], ['G4', 1], ['G4', 1],
  ['E5', 1, 'E4'], ['E5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5],
  ['C5', 1, 'A3'], ['A4', 1], ['G4', 0.5], ['G4', 0.5],
  ['A4', 1, 'F4'], ['D5', 1, 'G3'], ['B4', 1],
  ['C5', 2, 'C4'], [null, 1],

  ['G4', 1, 'G3'],
  ['C5', 1, 'C4'], ['C5', 1], ['C5', 1],
  ['B4', 2, 'G3'], ['B4', 1],
  ['C5', 1, 'A3'], ['B4', 1], ['A4', 1],
  ['G4', 2, 'G3'], ['D5', 1, 'B3'],
  ['E5', 1, 'C4'], ['D5', 1, 'G3'], ['C5', 1],
  ['G5', 1, 'E4'], ['G4', 1], ['G4', 0.5], ['G4', 0.5],
  ['A4', 1, 'F4'], ['D5', 1, 'G3'], ['B4', 1],
  ['C5', 2.4, 'C4'], [null, 1.6]
];

export class MusicBoxAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.delayNode = null;
    this.isMuted = false;
    this.isPlaying = false;

    this._beatDuration = 0.44;
    this._stepIndex = 0;
    this._nextNoteTime = 0;
    this._timerId = null;
  }

  _ensureContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : 0.72;

    // Gentle warm music-box echo
    this.delayNode = this.ctx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.28;
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.22;
    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.24;

    this.delayNode.connect(feedback);
    feedback.connect(this.delayNode);
    this.delayNode.connect(wetGain);
    wetGain.connect(this.masterGain);

    this.masterGain.connect(this.ctx.destination);
    return true;
  }

  unlockAndStart() {
    if (!this._ensureContext()) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.isPlaying) {
      this.isPlaying = true;
      this._stepIndex = 0;
      this._nextNoteTime = this.ctx.currentTime + 0.12;
      this._timerId = window.setInterval(() => this._schedule(), 80);
    }
  }

  setMuted(muted) {
    this.isMuted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : 0.72, now, 0.04);
    }
    return this.isMuted;
  }

  toggleMute() {
    if (!this.ctx) {
      this.unlockAndStart();
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.setMuted(!this.isMuted);
  }

  _playBellTone(freq, startTime, volume = 0.16, decay = 1.45) {
    if (!this.ctx || !freq) return;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    // Soft music-box metallic overtone
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.0, startTime);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, startTime);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.22);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    osc1.connect(env);
    osc2.connect(overtoneGain);
    overtoneGain.connect(env);

    env.connect(this.masterGain);
    env.connect(this.delayNode);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + decay + 0.05);
    osc2.stop(startTime + decay + 0.05);
  }

  _schedule() {
    if (!this.ctx || !this.isPlaying || this.ctx.state !== 'running') return;

    while (this._nextNoteTime < this.ctx.currentTime + 0.28) {
      const [melodyNote, beats, harmonyNote] = MELODY_SEQUENCE[this._stepIndex];
      if (melodyNote && NOTE_FREQ[melodyNote]) {
        this._playBellTone(NOTE_FREQ[melodyNote], this._nextNoteTime, 0.14, 1.35);
      }
      if (harmonyNote && NOTE_FREQ[harmonyNote]) {
        this._playBellTone(NOTE_FREQ[harmonyNote], this._nextNoteTime, 0.07, 1.65);
      }

      this._nextNoteTime += beats * this._beatDuration;
      this._stepIndex = (this._stepIndex + 1) % MELODY_SEQUENCE.length;
    }
  }

  playUnwrapChime() {
    if (!this._ensureContext()) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const notes = ['C5', 'E5', 'G5', 'B5', 'D6', 'G6'];
    const base = this.ctx.currentTime + 0.02;
    notes.forEach((n, i) => {
      this._playBellTone(NOTE_FREQ[n], base + i * 0.075, 0.13, 1.8);
    });
  }

  playFireworkChime() {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') return;
    const notes = ['G5', 'B5', 'D6', 'G6'];
    const base = this.ctx.currentTime + 0.01;
    const pick1 = notes[Math.floor(Math.random() * 2)];
    const pick2 = notes[2 + Math.floor(Math.random() * 2)];
    this._playBellTone(NOTE_FREQ[pick1], base, 0.09, 1.1);
    this._playBellTone(NOTE_FREQ[pick2], base + 0.06, 0.08, 1.25);
  }

  playStarSwitchChime() {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') return;
    const notes = ['E5', 'B5', 'E6'];
    const base = this.ctx.currentTime + 0.01;
    notes.forEach((n, i) => {
      this._playBellTone(NOTE_FREQ[n], base + i * 0.055, 0.11, 1.4);
    });
  }

  dispose() {
    this.isPlaying = false;
    if (this._timerId) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
