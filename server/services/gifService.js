const uploadService = require('./uploadService');

const GIPHY_SEARCH = 'https://api.giphy.com/v1/gifs/search';
const GIPHY_TRENDING = 'https://api.giphy.com/v1/gifs/trending';
const ALLOWED_GIF = /^https:\/\/(?:media\d*\.giphy\.com|i\.giphy\.com)\//i;
const MAX_BYTES = 8 * 1024 * 1024;

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const apiKey = () => {
  const key = typeof process.env.GIPHY_API_KEY === 'string' ? process.env.GIPHY_API_KEY.trim() : '';
  if (!key) httpError(503, 'GIF search is unavailable');
  return key;
};

const present = (item) => {
  const images = item?.images || {};
  const preview = images.fixed_width_small?.url || images.preview_gif?.url || images.downsized_small?.url || '';
  const url = images.downsized?.url || images.fixed_width?.url || images.original?.url || '';
  if (!url || !ALLOWED_GIF.test(url)) return null;
  return {
    id: String(item.id || ''),
    title: item.title || 'GIF',
    preview_url: preview && ALLOWED_GIF.test(preview) ? preview : url,
    url,
  };
};

const search = async (raw) => {
  const key = apiKey();
  const q = typeof raw === 'string' ? raw.trim().slice(0, 64) : '';
  const endpoint = new URL(q ? GIPHY_SEARCH : GIPHY_TRENDING);
  endpoint.searchParams.set('api_key', key);
  endpoint.searchParams.set('limit', '24');
  endpoint.searchParams.set('rating', 'pg-13');
  if (q) endpoint.searchParams.set('q', q);
  const response = await fetch(endpoint);
  if (!response.ok) httpError(502, 'Could not load GIFs');
  const data = await response.json();
  const gifs = (Array.isArray(data?.data) ? data.data : []).map(present).filter(Boolean);
  return { gifs };
};

const importRemote = async (rawUrl) => {
  apiKey();
  if (typeof rawUrl !== 'string') httpError(400, 'GIF is not valid');
  const url = rawUrl.trim();
  if (!ALLOWED_GIF.test(url) || url.includes('..')) httpError(400, 'GIF is not valid');
  const response = await fetch(url);
  if (!response.ok) httpError(502, 'Could not load GIF');
  const type = String(response.headers.get('content-type') || '').toLowerCase();
  if (!type.includes('gif') && !type.includes('octet-stream')) httpError(400, 'GIF is not valid');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length || buffer.length > MAX_BYTES) httpError(400, 'GIF is not valid');
  return uploadService.uploadBuffer({
    buffer,
    originalname: 'comment.gif',
    mimetype: 'image/gif',
  });
};

module.exports = {
  search,
  importRemote,
  ALLOWED_GIF,
};
