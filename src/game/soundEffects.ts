class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  playJump() {
    this.playTone(260, 0.16, 'triangle', 0.14, 0, 520);
  }

  playCoin() {
    this.playTone(880, 0.09, 'sine', 0.13, 0);
    this.playTone(1318.5, 0.16, 'sine', 0.13, 0.07);
  }

  playQuizOpen() {
    this.playTone(440, 0.1, 'triangle', 0.12, 0);
    this.playTone(554.37, 0.12, 'triangle', 0.12, 0.08);
  }

  playCorrect() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.18, 'triangle', 0.15, i * 0.075);
    });
  }

  playWrong() {
    this.playTone(320, 0.18, 'sawtooth', 0.11, 0, 190);
    this.playTone(220, 0.28, 'sawtooth', 0.1, 0.14, 120);
  }

  playFall() {
    this.playTone(420, 0.35, 'sine', 0.12, 0, 140);
  }

  playVictory() {
    const fanfare = [
      { f: 523.25, d: 0.14, t: 0 },
      { f: 659.25, d: 0.14, t: 0.12 },
      { f: 783.99, d: 0.14, t: 0.24 },
      { f: 1046.5, d: 0.38, t: 0.36 },
      { f: 783.99, d: 0.14, t: 0.58 },
      { f: 1046.5, d: 0.55, t: 0.72 },
    ];
    fanfare.forEach((n) => {
      this.playTone(n.f, n.d, 'triangle', 0.16, n.t);
    });
  }
}

export const soundFx = new SoundEffects();
