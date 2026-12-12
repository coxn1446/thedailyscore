import { sendBeacon } from './beacon';
import { apiJson } from './sessionClient';

export const fileGameRequest = async ({ gameName, note }) => {
  const data = await apiJson('/api/game-requests', {
    method: 'POST',
    body: JSON.stringify({
      game_name: gameName,
      note,
    }),
  });
  sendBeacon({ event: 'game_requested' });
  return data;
};
