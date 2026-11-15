import { sanitizeName } from '../utils/sanitizeName';

describe('sanitizeName', () => {
  it.each([
    ['keeps accents', 'José', 'José'],
    ['keeps accents and cedilla', 'Ação', 'Ação'],
    ['keeps _ - .', 'a_b-c.d', 'a_b-c.d'],
    ['keeps exactly 20 chars', 'abcdefghijklmnopqrst', 'abcdefghijklmnopqrst'],
    ['cuts at 21 chars', 'abcdefghijklmnopqrstu', 'abcdefghijklmnopqrst'],
    ['removes emoji', 'Ana\u{1F600}', 'Ana'],
    ['removes zero-width space', 'An\u200Ba', 'Ana'],
    ['removes RTL override', '\u202EAna', 'Ana'],
    ['removes LTR isolate', 'Ana\u2066', 'Ana'],
    ['removes newline', 'An\na', 'Ana'],
    ['removes tab', 'An\ta', 'Ana'],
    ['removes NUL', 'An\u0000a', 'Ana'],
    ['removes line/paragraph separators', 'An\u2028a\u2029', 'Ana'],
    ['turns <script> into script', '<script>', 'script'],
    ['collapses spaces and trims', '  Ana   Maria  ', 'Ana Maria'],
    ['normalizes NFD to NFC', 'Jose\u0301', 'José'],
  ])('%s', (_label, input, expected) => {
    expect(sanitizeName(input, 'Jogador')).toBe(expected);
  });

  it('cuts at 20 code points, not UTF-16 units', () => {
    expect(sanitizeName('\u{10400}'.repeat(25), 'Jogador')).toBe('\u{10400}'.repeat(20));
  });

  it('a decomposed accent counts as one char after NFC', () => {
    expect(sanitizeName('e\u0301'.repeat(20), 'Jogador')).toBe('é'.repeat(20));
  });

  it('falls back when only invisibles are left', () => {
    expect(sanitizeName('\u200B\u202E\u2066 \n', 'Jogador 1')).toBe('Jogador 1');
  });

  it.each([
    ['Hangul filler', 'ㅤ'],
    ['Hangul choseong/jungseong fillers', 'ᅟᅠ'],
    ['halfwidth Hangul filler', 'ﾠﾠ'],
    ['combining grapheme joiner', '͏'],
    ['variation selector', '️'],
    ['lone combining accent', '́'],
    ['fillers, marks and spaces mixed', 'ㅤ ͏ ́'],
  ])('falls back on a name with only invisible letters/marks: %s', (_label, input) => {
    expect(sanitizeName(input, 'Jogador')).toBe('Jogador');
  });

  it.each([
    ['Devanagari with vowel signs', 'नमस्ते'],
    ['decomposed accent with no NFC form', 'q́'],
    ['only punctuation', '_.-'],
  ])('keeps names with something visible: %s', (_label, input) => {
    expect(sanitizeName(input, 'Jogador')).toBe(input);
  });

  // Rodada 2, bug BAIXA: a visible name plus invisibles passed and could pose as another player in the ranking.
  it.each([
    ['trailing Hangul filler', 'Anaㅤ', 'Ana'],
    ['trailing halfwidth Hangul filler', 'Anaﾠ', 'Ana'],
    ['choseong/jungseong fillers inside', 'Aᅟnᅠa', 'Ana'],
    ['Khitan filler', 'Ana\u{16FE4}', 'Ana'],
    ['trailing variation selector', 'Ana️', 'Ana'],
    ['ideographic variation selector', 'Ana\u{E0100}', 'Ana'],
    ['combining grapheme joiner inside', 'An͏a', 'Ana'],
    ['tag characters', 'Ana\u{E0001}\u{E0041}\u{E007F}', 'Ana'],
    ['soft hyphen and word joiner', 'A­n⁠a', 'Ana'],
    ['Mongolian vowel separator', 'Ana᠎', 'Ana'],
    ['filler between words leaves one space', 'Ana ㅤ Maria', 'Ana Maria'],
    ['fillers in front do not push letters past the cut', 'ㅤ'.repeat(20) + 'Ana', 'Ana'],
    ['CGJ between letter and accent still composes', 'e͏́', 'é'],
  ])('removes invisibles anywhere in a visible name: %s', (_label, input, expected) => {
    expect(sanitizeName(input, 'Jogador')).toBe(expected);
  });

  it('a name posing as another with invisibles is the same name', () => {
    expect(sanitizeName('Anaㅤ️‍', 'Jogador')).toBe('Ana');
  });

  it('falls back on non-strings', () => {
    expect(sanitizeName(42, 'Jogador')).toBe('Jogador');
    expect(sanitizeName(undefined, 'Jogador 2')).toBe('Jogador 2');
  });
});
