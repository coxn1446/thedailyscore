import {
  filterFriends,
  insertMention,
  mentionQueryAt,
  renderMentionParts,
} from '../helpers/commentMentions';

describe('commentMentions', () => {
  test('finds an @query at the caret', () => {
    expect(mentionQueryAt('hi @be', 6)).toEqual({ start: 3, query: 'be' });
    expect(mentionQueryAt('hi there', 8)).toBeNull();
  });

  test('inserts a handle and filters friends', () => {
    expect(insertMention('hi @be', 6, 3, 'bea')).toEqual({ text: 'hi @bea ', caret: 8 });
    expect(filterFriends([
      { handle: 'bea', display_name: 'Bea' },
      { handle: 'cam', display_name: 'Cam' },
    ], 'be')).toEqual([{ handle: 'bea', display_name: 'Bea' }]);
  });

  test('splits mention links from plain text', () => {
    expect(renderMentionParts('hey @bea nice')).toEqual([
      { type: 'text', value: 'hey ' },
      { type: 'mention', value: '@bea', handle: 'bea' },
      { type: 'text', value: ' nice' },
    ]);
  });
});
