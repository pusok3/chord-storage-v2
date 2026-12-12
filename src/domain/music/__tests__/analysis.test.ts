import { analyzeChart } from '@/domain/music/analysis';

const sections = (text: string) => ({
  intro: text,
  verse: '',
  preChorus: '',
  chorus: '',
  instrumental: '',
  bridge: '',
  outro: '',
});

describe('migration key-fit analysis', () => {
  it('accepts a strong source-key fit', () => {
    const result = analyzeChart(sections('D-G-Bm-A'), 'D');
    expect(result.confidence).toBe('normal');
    expect(result.fit).toBe(1);
    expect(result.recognizedChordCount).toBe(4);
  });

  it('flags a weak source-key fit for review', () => {
    const result = analyzeChart(sections('C-F-Am-G'), 'D');
    expect(result.confidence).toBe('needs_review');
    expect(result.fit).toBeLessThan(0.65);
    expect(result.bestKey).toBe('C');
  });

  it('marks an empty chart as no content', () => {
    expect(analyzeChart(sections(''), 'D').confidence).toBe('no_content');
  });

  it('flags content with no recognized chords for review', () => {
    expect(analyzeChart(sections('Pre-chorus:\nPart 1:'), 'D').confidence).toBe(
      'needs_review',
    );
  });
});
