const HANDLE = /@([a-z0-9_]{2,32})/gi;

export const mentionQueryAt = (text, caret) => {
  const before = String(text || '').slice(0, Math.max(0, caret));
  const match = before.match(/@([a-z0-9_]*)$/i);
  if (!match) return null;
  return { start: before.length - match[0].length, query: match[1].toLowerCase() };
};

export const insertMention = (text, caret, start, handle) => {
  const value = String(text || '');
  const after = value.slice(caret);
  const next = `${value.slice(0, start)}@${handle}${after.startsWith(' ') ? '' : ' '}${after}`;
  const nextCaret = start + handle.length + 2;
  return { text: next, caret: nextCaret };
};

export const filterFriends = (friends, query) => {
  const q = String(query || '').toLowerCase();
  const list = Array.isArray(friends) ? friends : [];
  return list
    .filter((friend) => {
      const handle = String(friend?.handle || '').toLowerCase();
      if (!handle) return false;
      if (!q) return true;
      return handle.startsWith(q) || String(friend?.display_name || '').toLowerCase().includes(q);
    })
    .slice(0, 8);
};

export const renderMentionParts = (body) => {
  const text = String(body || '');
  const parts = [];
  let last = 0;
  HANDLE.lastIndex = 0;
  let match = HANDLE.exec(text);
  while (match) {
    if (match.index > last) parts.push({ type: 'text', value: text.slice(last, match.index) });
    parts.push({ type: 'mention', value: match[0], handle: match[1].toLowerCase() });
    last = match.index + match[0].length;
    match = HANDLE.exec(text);
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  return parts.length ? parts : [{ type: 'text', value: text }];
};
