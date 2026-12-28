// Systemmitteilungen, solange die App geöffnet ist (auch im Hintergrund-Tab).
import { settings } from '../data/settings.js';
import { play } from '../audio/sound.js';
export const notifySupported = () => 'Notification' in globalThis;
export async function askNotify() { if (!notifySupported()) return false; try { return (await Notification.requestPermission()) === 'granted'; } catch { return false; } }
export async function notifyUser(title, body) {
  if (!settings.notify || !notifySupported() || Notification.permission !== 'granted') return; play('notify');
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.showNotification(title, { body, icon: 'icon-192.png', tag: 'chessnova' }); else new Notification(title, { body, icon: 'icon-192.png', tag: 'chessnova' }); } catch { /* nicht erlaubt */ }
}
