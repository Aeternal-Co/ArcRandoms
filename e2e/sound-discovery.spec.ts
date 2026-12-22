import { test, expect, type Page } from '@playwright/test';

async function observeAudio(page: Page) {
  await page.addInitScript(() => {
    const NativeAudio = window.AudioContext;
    const state = {
      contexts: 0,
      cancellations: 0,
      context: null as AudioContext | null,
      master: null as GainNode | null,
      analyser: null as AnalyserNode | null,
      peak: 0,
      oscillators: 0,
    };
    Object.defineProperty(window, '__arcAudioTest', { value: state });
    window.AudioContext = class extends NativeAudio {
      constructor(options?: AudioContextOptions) {
        super(options);
        state.contexts++;
        state.context = this;
      }
      createGain() {
        const gain = super.createGain();
        if (!state.master) {
          state.master = gain;
          state.analyser = this.createAnalyser();
          const silent = super.createGain();
          silent.gain.value = 0;
          gain.connect(state.analyser);
          state.analyser.connect(silent);
          silent.connect(this.destination);
          const measure = () => {
            const samples = new Float32Array(state.analyser!.fftSize);
            state.analyser!.getFloatTimeDomainData(samples);
            const signal = Math.sqrt(
              samples.reduce((sum, value) => sum + value * value, 0) / samples.length,
            );
            state.peak = Math.max(state.peak, signal);
            requestAnimationFrame(measure);
          };
          requestAnimationFrame(measure);
        }
        return gain;
      }
      createOscillator() {
        state.oscillators++;
        const source = super.createOscillator();
        const stop = source.stop.bind(source);
        source.stop = (when?: number) => {
          if (when === undefined) state.cancellations++;
          stop(when);
        };
        return source;
      }
    };
  });
}
async function signal(page: Page) {
  return page.evaluate(() => {
    const analyser = Reflect.get(window, '__arcAudioTest').analyser as AnalyserNode | null;
    if (!analyser) return 0;
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
  });
}

test('sound starts enabled after a roll gesture, mute is immediate and remembered, and skip cancels spin audio', async ({
  page,
}) => {
  await observeAudio(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Mute sound effects' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await page.evaluate(() => Reflect.get(window, '__arcAudioTest').contexts)).toBe(0);
  await page.locator('.kit-grid:visible').getByRole('link', { name: 'Roll a rare kit' }).click();
  await expect(page.getByRole('region', { name: 'Kit reveal', exact: true })).toBeVisible();
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0005);
  expect(await page.evaluate(() => Reflect.get(window, '__arcAudioTest').contexts)).toBe(1);
  await page.getByRole('button', { name: 'Mute sound effects' }).click();
  await expect.poll(() => signal(page)).toBeLessThan(0.00005);
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  const result = page.getByRole('region', { name: 'Loadout equipment', exact: true });
  await expect(result).toBeVisible();
  expect(
    await page.evaluate(() => Reflect.get(window, '__arcAudioTest').cancellations),
  ).toBeGreaterThan(0);
  await expect(result.locator('.inventory-item[data-discovery=true]').first()).toBeVisible();
  expect(
    await result
      .locator('.inventory-item[data-discovery=true]')
      .first()
      .evaluate((item) => getComputedStyle(item, '::after').animationName),
  ).toBe('discovery-sweep');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Enable sound effects' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  await expect(result).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, '__arcAudioTest').contexts)).toBe(0);
});

test('completion scans and item chimes survive desktop reduced motion and suspended audio', async ({
  page,
}) => {
  await observeAudio(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('.kit-grid:visible').getByRole('link', { name: 'Roll an epic kit' }).click();
  await expect(page.locator('.parallel-wheel')).toHaveCount(8);
  await page.evaluate(async () => {
    const audio = Reflect.get(window, '__arcAudioTest');
    await audio.context.suspend();
    audio.peak = 0;
    audio.oscillators = 0;
  });
  await page.getByRole('button', { name: 'Skip reveal' }).click();
  const result = page.getByRole('region', { name: 'Loadout equipment', exact: true });
  await expect(result).toBeVisible();
  await expect(page.getByRole('region', { name: 'Kit reveal', exact: true })).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, '__arcAudioTest').peak))
    .toBeGreaterThan(0.0005);
  expect(await page.evaluate(() => Reflect.get(window, '__arcAudioTest').context.state)).toBe(
    'running',
  );
  expect(
    await page.evaluate(() => Reflect.get(window, '__arcAudioTest').oscillators),
  ).toBeGreaterThan(4);
  const item = result.locator('.inventory-item[data-discovery=true]').first();
  const animation = await item.evaluate((element) => ({
    display: getComputedStyle(element, '::after').display,
    name: getComputedStyle(element, '::after').animationName,
    duration: getComputedStyle(element, '::after').animationDuration,
  }));
  expect(animation).toEqual({ display: 'block', name: 'discovery-sweep', duration: '0.52s' });
  const top = await result.evaluate((element) => getComputedStyle(element, '::after').top);
  await expect
    .poll(() => result.evaluate((element) => getComputedStyle(element, '::after').top))
    .not.toBe(top);
});

test('missing audio support does not prevent guest rolls', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: undefined });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page
    .locator('.kit-grid:visible')
    .getByRole('link', { name: 'Roll an uncommon kit' })
    .click();
  await expect(page.getByRole('region', { name: 'Loadout equipment', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
