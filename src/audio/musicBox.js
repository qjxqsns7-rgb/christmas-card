// Pure Web Audio API Music Box & Winter Chimes (Zero external audio assets)

const NOTE_FREQ = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, Ab4: 415.3, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.0, Bb5: 932.33, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98,
};

// [noteName, beats, bassNoteName?]
const MELODIES = [
  {
    name: 'We Wish You a Merry Christmas',
    bpm: 100,
    notes: [
      ['D4', 1, 'G3'], ['G4', 1, 'G3'], ['G4', 0.5], ['A4', 0.5], ['G4', 0.5], ['Fs4', 0.5],
      ['E4', 1, 'C3'], ['E4', 1], ['E4', 1],
      ['A4', 1, 'D3'], ['A4', 0.5], ['B4', 0.5], ['A4', 0.5], ['G4', 0.5],
      ['Fs4', 1, 'D3'], ['D4', 1], ['D4', 1],
      ['B4', 1, 'G3'], ['B4', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 0.5],
      ['G4', 1, 'E3'], ['E4', 1], ['D4', 0.5], ['D4', 0.5],
      ['E4', 1, 'C3'], ['A4', 1, 'D3'], ['Fs4', 1],
      ['G4', 2.5, 'G3'], [null, 0.5],

      ['D4', 1, 'G3'], ['G4', 1, 'G3'], ['G4', 1], ['G4', 1],
      ['Fs4', 2, 'D3'], ['Fs4', 1], ['G4', 1], ['Fs4', 1], ['E4', 1],
      ['D4', 2, 'G3'], ['A4', 1, 'D3'], ['B4', 1], ['A4', 1], ['G4', 1],
      ['D5', 1, 'G3'], ['D4', 1], ['D4', 0.5], ['D4', 0.5],
      ['E4', 1, 'C3'], ['A4', 1, 'D3'], ['Fs4', 1],
      ['G4', 2.5, 'G3'], [null, 1.5],
    ],
  },
  {
    name: 'Silent Night',
    bpm: 78,
    notes: [
      ['G4', 1.5, 'C3'], ['A4', 0.5], ['G4', 1], ['E4', 3, 'C3'],
      ['G4', 1.5, 'C3'], ['A4', 0.5], ['G4', 1], ['E4', 3, 'C3'],
      ['D5', 2, 'G3'], ['D5', 1], ['B4', 3, 'G3'],
      ['C5', 2, 'C3'], ['C5', 1], ['G4', 3, 'C3'],
      ['A4', 2, 'F3'], ['A4', 1], ['C5', 1.5, 'F3'], ['B4', 0.5], ['A4', 1],
      ['G4', 1.5, 'C3'], ['A4', 0.5], ['G4', 1], ['E4', 3, 'C3'],
      ['A4', 2, 'F3'], ['A4', 1], ['C5', 1.5, 'F3'], ['B4', 0.5], ['A4', 1],
      ['G4', 1.5, 'C3'], ['A4', 0.5], ['G4', 1], ['E4', 3, 'C3'],
      ['D5', 2, 'G3'], ['D5', 1], ['F5', 1.5, 'G3'], ['D5', 0.5], ['B4', 1],
      ['C5', 3, 'C3'], ['E5', 3, 'C3'],
      ['C5', 1.5, 'G3'], ['G4', 0.5], ['E4', 1], ['G4', 1.5, 'G3'], ['F4', 0.5], ['D4', 1],
      ['C4', 3.5, 'C3'], [null, 1.5],
    ],
  },
];

export class MusicBoxPlayer {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.delayNode = null;
    this.isPlaying = false;
    this.melodyIndex = 0;
    this.stepIndex = 0;
    this.timerId = null;
    this.onTrackChange = null;
  }

  _ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;

      // Gentle stereo-feel delay echo for snowy music-box atmosphere
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.26;
      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 2100;

      delay.connect(echoFilter);
      echoFilter.connect(feedback);
      feedback.connect(delay);
      echoFilter.connect(this.master);

      this.delayNode = delay;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  _playBell(freq, startTime, duration = 1.6, gainLevel = 0.22) {
    if (!this.ctx || !freq) return;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const osc3 = this.ctx.createOscillator();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc3.type = 'sine';

    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    osc3.frequency.setValueAtTime(freq * 3.01, startTime);

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const g3 = this.ctx.createGain();

    g1.gain.setValueAtTime(0.0001, startTime);
    g1.gain.linearRampToValueAtTime(gainLevel, startTime + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    g2.gain.setValueAtTime(0.0001, startTime);
    g2.gain.linearRampToValueAtTime(gainLevel * 0.26, startTime + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0005, startTime + duration * 0.42);

    g3.gain.setValueAtTime(0.0001, startTime);
    g3.gain.linearRampToValueAtTime(gainLevel * 0.09, startTime + 0.005);
    g3.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.16);

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);

    g1.connect(this.master);
    g2.connect(this.master);
    g3.connect(this.master);

    if (this.delayNode) {
      const send = this.ctx.createGain();
      send.gain.value = 0.38;
      g1.connect(send);
      send.connect(this.delayNode);
    }

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration * 0.48 + 0.05);
    osc3.stop(startTime + 0.22);
  }

  _playWarmBass(freq, startTime, duration = 1.9) {
    if (!this.ctx || !freq) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.11, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.06);
  }

  playBloomChime() {
    if (!this._ensureContext()) return;
    const now = this.ctx.currentTime + 0.03;
    const arpeggio = ['C5', 'E5', 'G5', 'B5', 'D6', 'G6'];
    arpeggio.forEach((n, idx) => {
      this._playBell(NOTE_FREQ[n], now + idx * 0.14, 2.2, 0.17);
    });
  }

  playWishSparkle() {
    if (!this._ensureContext()) return;
    const now = this.ctx.currentTime + 0.02;
    const notes = ['G5', 'B5', 'D6', 'E6', 'G6'];
    notes.forEach((n, idx) => {
      this._playBell(NOTE_FREQ[n], now + idx * 0.065, 1.5, 0.16);
    });
  }

  start() {
    if (this.isPlaying) return true;
    if (!this._ensureContext()) return false;
    this.isPlaying = true;
    this._scheduleNextNote();
    if (this.onTrackChange) {
      this.onTrackChange(MELODIES[this.melodyIndex].name, true);
    }
    return true;
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.onTrackChange) {
      this.onTrackChange(MELODIES[this.melodyIndex].name, false);
    }
  }

  toggle() {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    return this.start();
  }

  _scheduleNextNote() {
    if (!this.isPlaying || !this.ctx) return;

    const melody = MELODIES[this.melodyIndex];
    const [noteName, beats, bassName] = melody.notes[this.stepIndex];
    const now = this.ctx.currentTime + 0.02;

    if (noteName && NOTE_FREQ[noteName]) {
      this._playBell(NOTE_FREQ[noteName], now, 1.65, 0.21);
    }
    if (bassName && NOTE_FREQ[bassName]) {
      this._playWarmBass(NOTE_FREQ[bassName], now, 1.85);
    }

    this.stepIndex += 1;
    if (this.stepIndex >= melody.notes.length) {
      this.stepIndex = 0;
      this.melodyIndex = (this.melodyIndex + 1) % MELODIES.length;
      if (this.onTrackChange) {
        this.onTrackChange(MELODIES[this.melodyIndex].name, true);
      }
    }

    const ms = (60 / melody.bpm) * beats * 1000;
    this.timerId = setTimeout(() => this._scheduleNextNote(), ms);
  }
}
