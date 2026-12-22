import type { Rarity } from './types';
import { CASE_SPIN_MS, CASE_STAGGER_MS, discoveryDelay, DISCOVERY_SCAN_MS } from './reveal';

type Voice = { source: AudioScheduledSourceNode; nodes: AudioNode[]; group: Set<Voice> };
const noop = () => {};
const pitches: Record<Rarity, number> = {
  common: 523.25,
  green: 659.25,
  blue: 783.99,
  pink: 987.77,
  legendary: 1174.66,
};

/** Original synthesized audio. No game recordings or external audio requests. */
export class LoadoutAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private voices = new Set<Voice>();
  private muted = false;
  constructor(private createContext: () => AudioContext = () => new AudioContext()) {}

  /** Call synchronously from a click/key gesture to satisfy browser autoplay policies. */
  unlock() {
    if (this.muted) return;
    try {
      if (!this.context || this.context.state === 'closed') {
        this.context = this.createContext();
        this.master = this.context.createGain();
        this.master.gain.value = 0.65;
        const limiter = this.context.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.knee.value = 12;
        limiter.ratio.value = 6;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.12;
        this.master.connect(limiter);
        limiter.connect(this.context.destination);
        this.noise = this.context.createBuffer(
          1,
          Math.ceil(this.context.sampleRate * 0.35),
          this.context.sampleRate,
        );
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(noop);
    } catch {
      /* Unsupported or blocked audio never interrupts a roll. */
    }
  }

  setMuted(value: boolean) {
    this.muted = value;
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(value ? 0 : 0.65, now, 0.004);
  }

  private remove(voice: Voice) {
    for (const node of voice.nodes) node.disconnect();
    this.voices.delete(voice);
    voice.group.delete(voice);
  }
  private cancel(group: Set<Voice>) {
    for (const voice of [...group]) {
      try {
        voice.source.stop();
      } catch {
        /* Already ended. */
      }
      this.remove(voice);
    }
  }
  stop() {
    this.cancel(this.voices);
  }
  dispose() {
    this.stop();
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(noop);
    this.context = null;
    this.master = null;
    this.noise = null;
  }

  private schedule(plan: (time: number, group: Set<Voice>) => void): () => void {
    if (
      this.muted ||
      !this.context ||
      this.context.state === 'closed' ||
      (typeof document !== 'undefined' && document.hidden)
    )
      return noop;
    const group = new Set<Voice>();
    try {
      // An existing context can be suspended after a tab/device interruption.
      // This may still require a new user gesture; never create a context here.
      if (this.context.state !== 'running') void this.context.resume().catch(noop);
      plan(this.context.currentTime + 0.012, group);
    } catch {
      this.cancel(group);
    }
    return () => this.cancel(group);
  }

  private tone(
    time: number,
    duration: number,
    frequency: number,
    volume: number,
    group: Set<Voice>,
    type: OscillatorType = 'sine',
    endFrequency = frequency,
  ) {
    const context = this.context!;
    const source = context.createOscillator();
    const gain = context.createGain();
    source.type = type;
    source.frequency.setValueAtTime(frequency, time);
    source.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(volume, time + Math.min(0.008, duration / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(gain);
    gain.connect(this.master!);
    const voice: Voice = { source, nodes: [source, gain], group };
    group.add(voice);
    this.voices.add(voice);
    source.onended = () => this.remove(voice);
    source.start(time);
    source.stop(time + duration + 0.01);
  }

  private hiss(
    time: number,
    duration: number,
    volume: number,
    frequency: number,
    group: Set<Voice>,
    endFrequency = frequency,
  ) {
    const context = this.context!;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = this.noise;
    source.loop = true;
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(frequency, time);
    filter.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(volume, time + Math.min(duration / 3, 0.035));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    const voice: Voice = { source, nodes: [source, filter, gain], group };
    group.add(voice);
    this.voices.add(voice);
    source.onended = () => this.remove(voice);
    source.start(time);
    source.stop(time + duration + 0.01);
  }

  spin(count: number): () => void {
    return this.schedule((time, group) => {
      const wheels = Math.max(1, Math.min(64, count));
      const duration = (CASE_SPIN_MS + (wheels - 1) * CASE_STAGGER_MS) / 1000;
      this.hiss(time, duration, 0.06, 210, group, 1050);
      this.tone(time, duration, 74, 0.035, group, 'triangle', 128);
      // Shared ticking stays legible while several wheels overlap.
      for (const delay of spinTickTimes(wheels)) {
        const progress = delay / (duration * 1000);
        this.hiss(
          time + delay / 1000,
          0.025,
          0.13 - progress * 0.035,
          1500 + progress * 1600,
          group,
        );
        this.tone(time + delay / 1000, 0.03, 760 + progress * 620, 0.035, group, 'triangle', 420);
      }
      for (let wheel = 0; wheel < Math.min(wheels, 12); wheel++) {
        this.tone(
          time + (wheel * CASE_STAGGER_MS) / 1000,
          0.1,
          220 + wheel * 28,
          0.055,
          group,
          'triangle',
          610 + wheel * 32,
        );
      }
    });
  }

  landed(rarity: Rarity = 'common') {
    this.schedule((time, group) => {
      this.tone(time, 0.16, 115, 0.13, group, 'triangle', 52);
      this.hiss(time, 0.06, 0.1, 1800, group, 900);
      this.tone(time + 0.025, 0.23, pitches[rarity], 0.07, group);
      this.tone(time + 0.075, 0.19, pitches[rarity] * 1.5, 0.045, group);
    });
  }

  reveal(rarities: Rarity[]): () => void {
    return this.schedule((time, group) => {
      this.hiss(time, 0.32, 0.075, 500, group, 2800);
      this.tone(time, 0.4, 146.83, 0.12, group, 'triangle', 73.42);
      rarities.slice(0, 16).forEach((rarity, index) => {
        const at = time + (discoveryDelay(index) + DISCOVERY_SCAN_MS * 0.55) / 1000;
        this.hiss(at, 0.055, 0.045, 2300, group, 800);
        this.tone(at, 0.17, pitches[rarity], 0.045, group);
        this.tone(at + 0.025, 0.15, pitches[rarity] * 2, 0.018, group);
      });
      const end =
        time + (discoveryDelay(Math.min(rarities.length - 1, 15)) + DISCOVERY_SCAN_MS) / 1000;
      this.tone(end, 0.3, 587.33, 0.07, group);
      this.tone(end + 0.07, 0.36, 880, 0.05, group);
      this.tone(end + 0.12, 0.42, 1174.66, 0.035, group);
    });
  }
}

/** Fast mechanical chatter gradually opens into slower anticipation clicks. */
export function spinTickTimes(count: number): number[] {
  const duration = CASE_SPIN_MS + (Math.max(1, Math.min(64, count)) - 1) * CASE_STAGGER_MS;
  const times: number[] = [];
  for (let at = 15; at < duration - 80;) {
    times.push(at);
    const progress = at / duration;
    at += 38 + 190 * progress ** 2.2;
  }
  return times;
}
