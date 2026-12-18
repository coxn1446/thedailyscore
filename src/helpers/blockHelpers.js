import { apiJson } from './sessionClient';

export const fetchBlocks = () => apiJson('/api/blocks');

export const blockUser = (userId) => apiJson(`/api/blocks/${userId}`, { method: 'POST' });

export const unblockUser = (userId) => apiJson(`/api/blocks/${userId}`, { method: 'DELETE' });
