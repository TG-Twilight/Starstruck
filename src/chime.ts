/** Plays the time-lapse: each stretch of nights is a note, busier ones ring higher. */
const SCALE = [0, 3, 5, 7, 10];

export class Chime {
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private lastAt = 0;
  enabled = false;

  /** Must be called from a click: browsers refuse to start audio otherwise. */
  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ctx ??= new AudioContext();
      void this.ctx.resume();
      this.out ??= this.room(this.ctx);
    } else if (this.ctx) {
      void this.ctx.suspend();
    }
    return this.enabled;
  }

  private room(ctx: AudioContext): AudioNode {
    const input = ctx.createGain();
    input.gain.value = 0.22;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.31;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 2400;
    input.connect(ctx.destination);
    input.connect(delay).connect(soft).connect(feedback).connect(delay);
    feedback.connect(ctx.destination);
    return input;
  }

  note(count: number, max: number) {
    if (!this.enabled || !this.ctx || !this.out) return;
    if (!Number.isFinite(count) || !Number.isFinite(max) || count <= 0 || max <= 0) return;
    const t = this.ctx.currentTime;
    if (t - this.lastAt < 0.06) return;
    this.lastAt = t;
    const loud = Math.max(0, Math.min(1, Math.log(count + 1) / Math.log(max + 1)));
    const step = Math.round(loud * 14);
    const semitones = SCALE[step % 5]! + 12 * Math.floor(step / 5);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 220 * 2 ** (semitones / 12);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.15 + loud * 0.6, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.5 + loud * 0.9);
    osc.connect(env).connect(this.out);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
    };
    osc.start(t);
    osc.stop(t + 1.5);
  }
}
