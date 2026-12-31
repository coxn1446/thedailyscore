const { isDbHealthy, query } = require('../db');
const tiktokQueries = require('../queries/tiktokQueries');

const HANDLE = 'thedailyscore.site';
const EMBED_URL = `https://www.tiktok.com/embed/@${HANDLE}`;
const OEMBED_URL = 'https://www.tiktok.com/oembed';
const STALE_MS = 15 * 60 * 1000;
const FETCH_MS = 8000;
const USER_AGENT = 'TheDailyScore/1.0 (+https://thedailyscore.site)';

const videoIdFrom = (value) => {
  const match = String(value || '').match(/\/video\/(\d{8,32})/);
  return match ? match[1] : '';
};

const postedAtFromId = (videoId) => {
  try {
    const seconds = Number(BigInt(videoId) >> 32n);
    if (seconds > 1_400_000_000 && seconds < 2_200_000_000) {
      return new Date(seconds * 1000);
    }
  } catch {
    return new Date();
  }
  return new Date();
};

const collectIds = (html) => {
  const ids = new Set();
  const source = String(html || '');
  const patterns = [
    /\/video\/(\d{8,32})/g,
    /"id"\s*:\s*"(\d{8,32})"/g,
    /data-video-id="(\d{8,32})"/g,
  ];
  for (const pattern of patterns) {
    let match = pattern.exec(source);
    while (match) {
      ids.add(match[1]);
      match = pattern.exec(source);
    }
  }
  return [...ids];
};

const fetchText = async (url) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return '';
    return response.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
};

const fetchJson = async (url) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const oembedFor = async (videoId) => {
  const videoUrl = `https://www.tiktok.com/@${HANDLE}/video/${videoId}`;
  const endpoint = new URL(OEMBED_URL);
  endpoint.searchParams.set('url', videoUrl);
  const payload = await fetchJson(endpoint.toString());
  if (!payload) return null;
  const url = typeof payload.author_url === 'string' && payload.author_url
    ? videoUrl
    : (typeof payload.url === 'string' && payload.url ? payload.url : videoUrl);
  const title = typeof payload.title === 'string' ? payload.title.trim().slice(0, 280) : '';
  return { video_id: videoId, url: url.startsWith('http') ? url : videoUrl, title };
};

const isStale = (fetchedAt) => {
  if (!fetchedAt) return true;
  const at = fetchedAt instanceof Date ? fetchedAt.getTime() : new Date(fetchedAt).getTime();
  if (!Number.isFinite(at)) return true;
  return Date.now() - at >= STALE_MS;
};

const refreshIfStale = async () => {
  if (!isDbHealthy()) return;
  try {
    const latest = await query(tiktokQueries.latestFetch);
    if (!isStale(latest.rows[0]?.fetched_at)) return;
    const html = await fetchText(EMBED_URL);
    const ids = collectIds(html);
    for (const videoId of ids) {
      const meta = await oembedFor(videoId);
      if (!meta) continue;
      await query(tiktokQueries.upsertPost, [
        meta.video_id,
        meta.url,
        meta.title || 'New TikTok from The Daily Score',
        postedAtFromId(meta.video_id),
      ]);
    }
    try {
      await require('./newsService').refreshGlobalTopNotice();
    } catch {
      // News still lists saved posts when a notice fails.
    }
  } catch {
    // Keep saved posts when TikTok is unreachable.
  }
};

module.exports = {
  refreshIfStale,
  collectIds,
  postedAtFromId,
  videoIdFrom,
  HANDLE,
};
