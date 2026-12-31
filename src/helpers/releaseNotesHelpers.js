const MARKS = ['bold', 'italic', 'underline'];
const BLOCKS = new Set(['paragraph', 'heading', 'bulleted-list', 'list-item']);

const isText = (node) => Boolean(node) && typeof node === 'object' && typeof node.text === 'string' && !node.type;

const normalizeText = (node) => {
  const next = { text: node.text };
  MARKS.forEach((mark) => {
    if (node[mark] === true) next[mark] = true;
  });
  return next;
};

const normalizeChildren = (children, parentType) => {
  if (!Array.isArray(children) || !children.length) return null;
  if (parentType === 'bulleted-list') {
    const items = children.map((child) => normalizeBlock(child, 'bulleted-list'));
    return items.every(Boolean) ? items : null;
  }
  const texts = children.map((child) => (isText(child) ? normalizeText(child) : null));
  return texts.every(Boolean) ? texts : null;
};

const normalizeBlock = (node, parentType = null) => {
  if (!node || typeof node !== 'object' || !BLOCKS.has(node.type)) return null;
  if (parentType === 'bulleted-list' && node.type !== 'list-item') return null;
  if (parentType !== 'bulleted-list' && node.type === 'list-item') return null;
  const children = normalizeChildren(node.children, node.type);
  if (!children) return null;
  return { type: node.type, children };
};

export const normalizeReleaseNotes = (value) => {
  if (!Array.isArray(value) || !value.length) return null;
  const blocks = value.map((node) => normalizeBlock(node));
  return blocks.every(Boolean) ? blocks : null;
};

const plainNotes = (body) => {
  const lines = String(body || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) {
    return [{ type: 'bulleted-list', children: [{ type: 'list-item', children: [{ text: '' }] }] }];
  }
  return [{
    type: 'bulleted-list',
    children: lines.map((text) => ({ type: 'list-item', children: [{ text }] })),
  }];
};

export const parseReleaseNotes = (body) => {
  const raw = String(body || '').trim();
  if (raw.startsWith('[')) {
    try {
      const clean = normalizeReleaseNotes(JSON.parse(raw));
      if (clean) return clean;
    } catch {
      // Fall through to the plain-text notes filed at deploy.
    }
  }
  return plainNotes(raw);
};

const nodeText = (node) => {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  return (node.children || []).map(nodeText).join('');
};

export const releaseNotesHaveText = (value) => (
  (normalizeReleaseNotes(value) || []).some((node) => nodeText(node).trim())
);

export const serializeReleaseNotes = (value) => {
  const clean = normalizeReleaseNotes(value);
  return clean ? JSON.stringify(clean) : '';
};

export const releaseNotesPlainLines = (body) => {
  const lines = [];
  const walk = (node) => {
    if (!node) return;
    if (typeof node.text === 'string') return;
    if (node.type === 'bulleted-list') {
      node.children.forEach(walk);
      return;
    }
    if (node.type === 'list-item' || node.type === 'paragraph' || node.type === 'heading') {
      const text = nodeText(node).trim();
      if (text) lines.push(text);
      return;
    }
    (node.children || []).forEach(walk);
  };
  parseReleaseNotes(body).forEach(walk);
  return lines;
};
