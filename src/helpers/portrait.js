const firstGrapheme = (text) => {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const first = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
      .segment(text)[Symbol.iterator]()
      .next().value;
    if (first?.segment) return first.segment;
  }
  return Array.from(text)[0] || '';
};

export const portraitInitial = (value) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return '';
  return firstGrapheme(text).toUpperCase();
};
