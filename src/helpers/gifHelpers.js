import { apiJson as request } from './sessionClient';

export const fetchGifs = (q = '') => {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  const text = params.toString();
  return request(`/api/gifs${text ? `?${text}` : ''}`);
};

export const importGif = async (url) => {
  const data = await request('/api/uploads/gif', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
  return data?.media?.media_url || '';
};
