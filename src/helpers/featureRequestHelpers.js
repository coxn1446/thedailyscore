import { sendBeacon } from './beacon';
import { apiJson } from './sessionClient';

export const fileFeatureRequest = async ({ feature }) => {
  const data = await apiJson('/api/feature-requests', {
    method: 'POST',
    body: JSON.stringify({ feature }),
  });
  sendBeacon({ event: 'feature_requested' });
  return data;
};
