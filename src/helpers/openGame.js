import { Capacitor } from '@capacitor/core';
import { sendBeacon } from './beacon';

const openGame = async (event) => {
  const slug = event.currentTarget?.getAttribute?.('data-game');
  if (slug) sendBeacon({ event: 'element_click', element: 'Game Opened', game_slug: slug });
  if (!Capacitor.isNativePlatform()) return;
  event.preventDefault();
  const url = event.currentTarget?.href;
  if (!url) return;
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
};

export default openGame;
