import { visitClear, visitRead, visitWrite } from '../utils/visitCache';

describe('visit cache', () => {
  afterEach(() => {
    visitClear();
  });

  test('keeps a payload for the same reader and request', () => {
    visitWrite(4, 'feed', '', { posts: [{ score_id: 3 }] });
    expect(visitRead(4, 'feed')).toEqual({ posts: [{ score_id: 3 }] });
    expect(visitRead(8, 'feed')).toBeUndefined();
  });

  test('clears every visit payload', () => {
    visitWrite('guest', 'glance', '', { rows: [] });
    visitClear();
    expect(visitRead('guest', 'glance')).toBeUndefined();
  });
});
