import { describe, expect, it } from 'vitest';
import { LoadoutAudio, spinTickTimes } from '../src/lib/sound';
import { CASE_SPIN_MS, CASE_STAGGER_MS, discoveryDelay } from '../src/lib/reveal';

describe('sound and discovery timing', () => {
  it.each([1, 6, 64])(
    'paces %i overlapping wheels without ticks after the last wheel stops',
    (count) => {
      const times = spinTickTimes(count);
      expect(times.length).toBeGreaterThan(10);
      expect(times[0]).toBeGreaterThanOrEqual(0);
      expect(times.at(-1)).toBeLessThan(CASE_SPIN_MS + (count - 1) * CASE_STAGGER_MS);
      expect(times.every((time, index) => index === 0 || time > times[index - 1])).toBe(true);
      expect(times.at(-1)! - times.at(-2)!).toBeGreaterThan(times[1] - times[0]);
    },
  );
  it('keeps discovery delays bounded for large experimental inventories', () => {
    expect(discoveryDelay(-1)).toBe(0);
    expect(discoveryDelay(1)).toBeGreaterThan(discoveryDelay(0));
    expect(discoveryDelay(60)).toBeLessThanOrEqual(1200);
  });
  it('keeps rolling available when Web Audio is unsupported', () => {
    const audio = new LoadoutAudio(() => {
      throw new Error('No audio API');
    });
    expect(() => {
      audio.unlock();
      audio.spin(6)();
      audio.landed('pink');
      audio.reveal(['pink'], false)();
      audio.setMuted(true);
      audio.stop();
      audio.dispose();
    }).not.toThrow();
  });
});
