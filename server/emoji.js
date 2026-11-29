// One emoji (any Unicode emoji sequence: family, flag, keycap, skin tone), never plain text.
const segmenter = new Intl.Segmenter('pt', { granularity: 'grapheme' });
export function isEmoji(value) {
  if (typeof value !== 'string' || !value || value.length > 32) return false;
  if (!/^[\p{Extended_Pictographic}\p{Emoji_Component}‍️⃣]+$/u.test(value)) return false;
  if (!/\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(value)) return false;
  return [...segmenter.segment(value)].length === 1;
}
