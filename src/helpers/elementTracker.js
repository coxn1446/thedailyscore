import { sendBeacon } from './beacon';

let route = '/';
const seenRoute = new WeakMap();
let observer = null;

const fieldsOf = (node) => {
  const element = node.getAttribute('data-track');
  if (!element) return null;
  const game = node.getAttribute('data-track-game');
  const score = node.getAttribute('data-track-score');
  return {
    element,
    game_slug: game || undefined,
    score_id: score || undefined,
  };
};

const impress = (node) => {
  if (seenRoute.get(node) === route) return;
  const fields = fieldsOf(node);
  if (!fields) return;
  seenRoute.set(node, route);
  sendBeacon({ event: 'element_impression', ...fields });
};

const ensureObserver = () => {
  if (observer || typeof IntersectionObserver !== 'function') return observer;
  observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting || entry.intersectionRatio < 0.5) return;
      impress(entry.target);
    });
  }, { threshold: [0.5] });
  return observer;
};

const watch = (node) => {
  const eyes = ensureObserver();
  if (!eyes || !(node instanceof Element)) return;
  if (node.matches('[data-track]')) eyes.observe(node);
  node.querySelectorAll('[data-track]').forEach((child) => eyes.observe(child));
};

export const noteTrackerRoute = (path) => {
  route = path || '/';
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-track]').forEach((node) => {
    if (!observer) return;
    observer.unobserve(node);
    observer.observe(node);
  });
};

export const bindElementTracker = () => {
  if (typeof document === 'undefined') return () => {};
  const onClick = (event) => {
    const node = event.target instanceof Element ? event.target.closest('[data-track]') : null;
    if (!node) return;
    const fields = fieldsOf(node);
    if (!fields) return;
    sendBeacon({ event: 'element_click', ...fields });
  };
  document.addEventListener('click', onClick, true);
  const eyes = ensureObserver();
  const mutations = new MutationObserver((records) => {
    records.forEach((record) => {
      record.addedNodes.forEach((node) => watch(node));
    });
  });
  mutations.observe(document.body, { childList: true, subtree: true });
  watch(document.body);
  return () => {
    document.removeEventListener('click', onClick, true);
    mutations.disconnect();
    if (eyes) eyes.disconnect();
    observer = null;
  };
};

export const resetElementTrackerForTests = () => {
  route = '/';
  if (observer) observer.disconnect();
  observer = null;
};
