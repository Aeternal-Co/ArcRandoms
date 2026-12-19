import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURED_VIDEO,
  parseYouTubeVideoId,
  resolveFeaturedVideoId,
} from '../src/lib/youtube';

describe('featured YouTube video configuration', () => {
  it.each([
    'HHL75bBPtGc',
    '  HHL75bBPtGc  ',
    'https://www.youtube.com/watch?v=HHL75bBPtGc&t',
    'https://youtube.com/watch?v=HHL75bBPtGc&t=40s',
    'https://m.youtube.com/watch?v=HHL75bBPtGc',
    'https://youtu.be/HHL75bBPtGc?si=share-code',
    'https://www.youtube.com/embed/HHL75bBPtGc',
    'https://youtube.com/shorts/HHL75bBPtGc',
    'https://youtube.com/live/HHL75bBPtGc',
    'https://www.youtube-nocookie.com/embed/HHL75bBPtGc',
  ])('extracts the verified video ID from %s', (candidate) => {
    expect(parseYouTubeVideoId(candidate)).toBe(DEFAULT_FEATURED_VIDEO.id);
  });

  it.each([
    undefined,
    null,
    '',
    'notavideo',
    'HHL75bBPtGc/extra',
    'javascript:alert(1)',
    'http://youtube.com/watch?v=HHL75bBPtGc',
    '//youtube.com/watch?v=HHL75bBPtGc',
    'https://youtube.com.evil.example/watch?v=HHL75bBPtGc',
    'https://notyoutube.com/watch?v=HHL75bBPtGc',
    'https://youtube.com@evil.example/watch?v=HHL75bBPtGc',
    'https://evil@youtube.com/watch?v=HHL75bBPtGc',
    'https://youtube.com:444/watch?v=HHL75bBPtGc',
    'https://youtube.com/watch?v=HHL75bBPtGc&v=abcdefghijk',
    'https://youtube.com/watch?v=HHL75bBPtGc%2Fextra',
    'https://youtu.be/HHL75bBPtGc/extra',
    'https://youtube-nocookie.com/watch?v=HHL75bBPtGc',
    'https://youtube.com/playlist?list=HHL75bBPtGc',
    'https://you\ntube.com/watch?v=HHL75bBPtGc',
    'x'.repeat(2049),
  ])('rejects malformed or deceptive video input: %s', (candidate) => {
    expect(parseYouTubeVideoId(candidate)).toBeNull();
  });

  it('uses the verified configured upload when no public override is present', () => {
    expect(resolveFeaturedVideoId(undefined)).toBe(DEFAULT_FEATURED_VIDEO.id);
    expect(resolveFeaturedVideoId('')).toBe(DEFAULT_FEATURED_VIDEO.id);
    expect(resolveFeaturedVideoId('   ')).toBe(DEFAULT_FEATURED_VIDEO.id);
    expect(resolveFeaturedVideoId('https://youtube.com/watch?v=HHL75bBPtGc&t')).toBe(
      DEFAULT_FEATURED_VIDEO.id,
    );
  });

  it('keeps an explicitly malformed override unavailable instead of silently changing the video', () => {
    expect(resolveFeaturedVideoId('https://example.com/watch?v=HHL75bBPtGc')).toBeNull();
  });
});
