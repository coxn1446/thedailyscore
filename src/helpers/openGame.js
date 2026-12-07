import { Capacitor } from '@capacitor/core';

const openGame = async (event) => {
  if (!Capacitor.isNativePlatform()) return;
  event.preventDefault();
  const url = event.currentTarget?.href;
  if (!url) return;
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
};

export default openGame;
