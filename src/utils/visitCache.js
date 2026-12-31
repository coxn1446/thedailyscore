const PREFIX = 'ds:visit:';

const memory = new Map();
let epoch = 0;

export function visitEpoch() {
  return epoch;
}

const persist = () => {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage;
  } catch {
    return null;
  }
};

export function visitWho(userId) {
  return userId ? String(userId) : 'guest';
}

export function visitKey(userId, name, extra = '') {
  return extra ? `${visitWho(userId)}:${name}:${extra}` : `${visitWho(userId)}:${name}`;
}

export function visitGet(key) {
  if (!key) return undefined;
  if (memory.has(key)) return memory.get(key);
  try {
    const store = persist();
    if (!store) return undefined;
    const raw = store.getItem(`${PREFIX}${key}`);
    if (raw == null) return undefined;
    const value = JSON.parse(raw);
    memory.set(key, value);
    return value;
  } catch {
    return undefined;
  }
}

export function visitSet(key, value) {
  if (!key) return;
  memory.set(key, value);
  try {
    const store = persist();
    if (!store) return;
    store.setItem(`${PREFIX}${key}`, JSON.stringify(value));
  } catch {
    /* quota or private mode */
  }
}

export function visitRead(userId, name, extra = '') {
  return visitGet(visitKey(userId, name, extra));
}

export function visitWrite(userId, name, extra, value) {
  visitSet(visitKey(userId, name, extra), value);
}

export function visitPatch(userId, name, extra, updater) {
  const key = visitKey(userId, name, extra);
  const current = visitGet(key);
  if (current === undefined) return;
  visitSet(key, updater(current));
}

export function visitEach(userId, name, fn) {
  const prefix = `${visitWho(userId)}:${name}`;
  const seen = new Set();
  const consider = (key) => {
    if (seen.has(key)) return;
    if (key !== prefix && !key.startsWith(`${prefix}:`)) return;
    seen.add(key);
    const extra = key === prefix ? '' : key.slice(prefix.length + 1);
    const value = visitGet(key);
    if (value !== undefined) fn(extra, value);
  };
  memory.forEach((_, key) => consider(key));
  try {
    const store = persist();
    if (!store) return;
    for (let i = 0; i < store.length; i += 1) {
      const full = store.key(i);
      if (full && full.startsWith(PREFIX)) consider(full.slice(PREFIX.length));
    }
  } catch {
    /* ignore */
  }
}

export function visitClear() {
  epoch += 1;
  memory.clear();
  try {
    const store = persist();
    if (!store) return;
    const toRemove = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key && key.startsWith(PREFIX)) toRemove.push(key);
    }
    toRemove.forEach((key) => store.removeItem(key));
  } catch {
    /* ignore */
  }
}
