export type SoundEffect = 'start' | 'fire' | 'enemyFire' | 'brick' | 'steel' | 'boom' | 'lose' | 'clear' | 'select' | 'alarm';

export class ArcadeSound {
  enabled = true;
  private context: AudioContext | null = null;

  unlock() {
    try {
      if (!this.context) this.context = new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } catch { /* The game is fully playable without browser audio. */ }
  }

  play(effect: SoundEffect, fireLevel = 1) {
    const ctx = this.context;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const tone = (frequency: number, end: number, length: number, delay = 0, gain = .035, type: OscillatorType = 'square') => {
      const osc = ctx.createOscillator();
      const volume = ctx.createGain();
      const t = ctx.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(end, 12), t + length);
      volume.gain.setValueAtTime(.0001, t);
      volume.gain.exponentialRampToValueAtTime(gain, t + .004);
      volume.gain.exponentialRampToValueAtTime(.0001, t + length);
      osc.connect(volume);
      volume.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + length + .015);
    };
    switch (effect) {
      case 'fire': {
        const level = Math.max(1, Math.min(4, Math.round(fireLevel)));
        const pitch = Math.pow(1.12, level - 1);
        tone(210 * pitch, 42 * pitch, .13, 0, .045);
        break;
      }
      case 'enemyFire': tone(115, 38, .09, 0, .013, 'triangle'); break;
      case 'brick': tone(88, 24, .09, 0, .037, 'sawtooth'); break;
      case 'steel': tone(1040, 480, .09, 0, .026, 'triangle'); break;
      case 'boom': tone(105, 13, .32, 0, .065, 'sawtooth'); tone(58, 15, .35, .03, .06, 'triangle'); break;
      case 'select': tone(520, 680, .065, 0, .025); break;
      case 'start': [262, 330, 392, 523].forEach((n, i) => tone(n, n, .12, i * .085, .03)); break;
      case 'clear': [392, 494, 587, 784, 988].forEach((n, i) => tone(n, n, .2, i * .1, .032)); break;
      case 'lose': [330, 294, 247, 196, 131].forEach((n, i) => tone(n, n * .9, .26, i * .16, .035)); break;
      case 'alarm': tone(760, 520, .12, 0, .024); tone(620, 820, .12, .15, .022); break;
    }
  }
}
