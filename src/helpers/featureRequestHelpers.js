import { apiJson } from './sessionClient';

export const fileFeatureRequest = async ({ feature }) => apiJson('/api/feature-requests', {
  method: 'POST',
  body: JSON.stringify({ feature }),
});
