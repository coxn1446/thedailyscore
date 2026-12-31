import {
  parseReleaseNotes,
  releaseNotesHaveText,
  releaseNotesPlainLines,
  serializeReleaseNotes,
} from '../helpers/releaseNotesHelpers';

describe('releaseNotesHelpers', () => {
  test('turns filed commit subjects into a bulleted list', () => {
    expect(parseReleaseNotes('Ship CineNerdle\n\nKeep headlines to three lines\n')).toEqual([
      {
        type: 'bulleted-list',
        children: [
          { type: 'list-item', children: [{ text: 'Ship CineNerdle' }] },
          { type: 'list-item', children: [{ text: 'Keep headlines to three lines' }] },
        ],
      },
    ]);
    expect(releaseNotesPlainLines('Ship CineNerdle\nKeep headlines to three lines')).toEqual([
      'Ship CineNerdle',
      'Keep headlines to three lines',
    ]);
  });

  test('keeps headers, lists, and marks from a saved document', () => {
    const body = JSON.stringify([
      { type: 'heading', children: [{ text: 'On the desk' }] },
      {
        type: 'bulleted-list',
        children: [
          { type: 'list-item', children: [{ text: 'CineNerdle', bold: true, italic: true, underline: true }] },
        ],
      },
    ]);
    expect(parseReleaseNotes(body)[0]).toEqual({ type: 'heading', children: [{ text: 'On the desk' }] });
    expect(releaseNotesPlainLines(body)).toEqual(['On the desk', 'CineNerdle']);
    expect(serializeReleaseNotes(parseReleaseNotes(body))).toBe(body);
    expect(releaseNotesHaveText(parseReleaseNotes(body))).toBe(true);
  });

  test('rejects an empty document', () => {
    expect(releaseNotesHaveText(parseReleaseNotes(''))).toBe(false);
    expect(serializeReleaseNotes([])).toBe('');
  });
});
