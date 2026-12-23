const NOTE_FREQ = {
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
  D6: 1174.66,
  E6: 1318.51,
  G6: 1567.98
};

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

export class CardAudioController {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.delayNode = null;

    this.volume = 0.65;
    this.isMuted = false;
    this.isPlaying = false;
    this.sourceMode = 'synth'; // 'synth' | 'custom'

    this.customAudio = new Audio();
    this.customAudio.loop = true;
    this.customAudio.volume = this.volume;
    this._customObjectUrl = null;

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
    this.masterGain.gain.value = this.isMuted ? 0 : this.volume;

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

  setCustomTrack(blob, autoPlay = false) {
    if (this._customObjectUrl) {
      URL.revokeObjectURL(this._customObjectUrl);
    }
    this._customObjectUrl = URL.createObjectURL(blob);
    this.customAudio.src = this._customObjectUrl;
    this.customAudio.volume = this.isMuted ? 0 : this.volume;
    this.sourceMode = 'custom';

    if (autoPlay && !this.isMuted) {
      this._stopSynth();
      this.customAudio.play().then(() => {
        this.isPlaying = true;
      }).catch(() => {});
    }
  }

  useSynthTrack() {
    this.customAudio.pause();
    this.sourceMode = 'synth';
    if (!this.isMuted && this.isPlaying) {
      this._startSynth();
    }
  }

  unlockAndStart() {
    this._ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.isPlaying = true;
    this.isMuted = false;

    if (this.sourceMode === 'custom' && this.customAudio.src) {
      this.customAudio.volume = this.volume;
      this.customAudio.play().catch(() => {
        this.sourceMode = 'synth';
        this._startSynth();
      });
    } else {
      this._startSynth();
    }
  }

  _startSynth() {
    if (!this._ensureContext()) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this._timerId) return;
    this._nextNoteTime = this.ctx.currentTime + 0.1;
    this._timerId = window.setInterval(() => this._schedule(), 80);
  }

  _stopSynth() {
    if (this._timerId) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  }

  setVolume(val0to100) {
    this.volume = Math.max(0, Math.min(1, Number(val0to100) / 100));
    if (this.masterGain && this.ctx && !this.isMuted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
    if (!this.isMuted) {
      this.customAudio.volume = this.volume;
    }
  }

  replay() {
    this.isMuted = false;
    this.isPlaying = true;
    if (this.sourceMode === 'custom' && this.customAudio.src) {
      this.customAudio.currentTime = 0;
      this.customAudio.volume = this.volume;
      this.customAudio.play().catch(() => {});
    } else {
      this._stepIndex = 0;
      this._startSynth();
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
      }
    }
  }

  togglePlayPause() {
    if (!this.isPlaying) {
      this.unlockAndStart();
      return true;
    }

    this.isMuted = !this.isMuted;
    if (this.sourceMode === 'custom' && this.customAudio.src) {
      if (this.isMuted) {
        this.customAudio.pause();
      } else {
        this.customAudio.volume = this.volume;
        this.customAudio.play().catch(() => {});
      }
    } else if (this.masterGain && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(
        this.isMuted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04
      );
      if (!this.isMuted && !this._timerId) {
        this._startSynth();
      }
    }
    return !this.isMuted;
  }

  _playBellTone(freq, startTime, vol = 0.14, decay = 1.4) {
    if (!this.ctx || !freq) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const overtoneGain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    overtoneGain.gain.setValueAtTime(0.18, startTime);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.22);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(vol, startTime + 0.012);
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
    if (!this.ctx || this.sourceMode !== 'synth' || this.ctx.state !== 'running') return;
    while (this._nextNoteTime < this.ctx.currentTime + 0.28) {
      const [melody, beats, harmony] = MELODY_SEQUENCE[this._stepIndex];
      if (melody && NOTE_FREQ[melody]) {
        this._playBellTone(NOTE_FREQ[melody], this._nextNoteTime, 0.14, 1.35);
      }
      if (harmony && NOTE_FREQ[harmony]) {
        this._playBellTone(NOTE_FREQ[harmony], this._nextNoteTime, 0.07, 1.65);
      }
      this._nextNoteTime += beats * this._beatDuration;
      this._stepIndex = (this._stepIndex + 1) % MELODY_SEQUENCE.length;
    }
  }

  playUnwrapChime() {
    if (!this._ensureContext() || this.isMuted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const notes = ['C5', 'E5', 'G5', 'B5', 'D6', 'G6'];
    const base = this.ctx.currentTime + 0.02;
    notes.forEach((n, i) => this._playBellTone(NOTE_FREQ[n], base + i * 0.07, 0.12, 1.7));
  }

  playChime(type = 'focus') {
    if (!this.ctx || this.isMuted || this.ctx.state !== 'running') return;
    const base = this.ctx.currentTime + 0.01;
    const seq = type === 'star' ? ['E5', 'B5', 'E6'] : ['G5', 'D6'];
    seq.forEach((n, i) => this._playBellTone(NOTE_FREQ[n], base + i * 0.055, 0.09, 1.15));
  }
}
