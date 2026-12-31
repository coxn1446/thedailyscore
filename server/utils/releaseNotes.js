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

const normalizeReleaseNotes = (value) => {
  if (!Array.isArray(value) || !value.length) return null;
  const blocks = value.map((node) => normalizeBlock(node));
  return blocks.every(Boolean) ? blocks : null;
};

const nodeText = (node) => {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  return (node.children || []).map(nodeText).join('');
};

const notesHaveText = (value) => value.some((node) => nodeText(node).trim());

const notesBody = (value) => {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return '';
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = normalizeReleaseNotes(parsed);
        if (!clean || !notesHaveText(clean)) return '';
        return JSON.stringify(clean);
      }
    } catch {
      // Plain notes can start with a bracket.
    }
  }
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
};

module.exports = {
  notesBody,
  normalizeReleaseNotes,
};
