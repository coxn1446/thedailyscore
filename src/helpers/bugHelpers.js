import { sendBeacon } from './beacon';
import { apiJson } from './sessionClient';

export const reportBug = async (message, detail) => {
  const data = await apiJson('/api/bugs', {
    method: 'POST',
    body: JSON.stringify({ message, detail }),
  });
  sendBeacon({ event: 'element_click', element: 'Bug Submission' });
  return data;
};
