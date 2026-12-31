import { Capacitor } from '@capacitor/core';

const CLIENT_KEY = 'ds:client-id';

let currentUser = null;
let pendingEntry = null;
let backgroundedAt = null;

export function analyticsUrl() {
  return process.env.VITE_ANALYTICS_URL || '';
}

export function setBeaconUser(user) {
  currentUser = user && user.user_id ? user : null;
}

export function noteEntry(entry) {
  if (!entry?.arrival) return;
  pendingEntry = {
    arrival: entry.arrival,
    arrival_path: entry.arrival_path || undefined,
  };
}

export function noteBackground(at = new Date().toISOString()) {
  backgroundedAt = at;
}

export function resetBeaconForTests() {
  currentUser = null;
  pendingEntry = null;
  backgroundedAt = null;
}

export function surfaceOf({ native, platform, wide }) {
  if (native && platform === 'ios') return 'ios_app';
  return wide ? 'desktop_site' : 'mobile_site';
}

export function surfaceNow() {
  let native = false;
  let platform = 'web';
  try {
    native = Capacitor.isNativePlatform();
    platform = Capacitor.getPlatform();
  } catch {
    /* tests without the native bridge */
  }
  let wide = false;
  try {
    wide = window.matchMedia('(min-width: 1024px)').matches;
  } catch {
    /* no window */
  }
  return surfaceOf({ native, platform, wide });
}

function clientId() {
  try {
    const existing = localStorage.getItem(CLIENT_KEY);
    if (existing) return existing;
    const next = crypto.randomUUID();
    localStorage.setItem(CLIENT_KEY, next);
    return next;
  } catch {
    return '';
  }
}

export function buildPayload(input = {}) {
  const payload = {
    client_id: clientId(),
    event: input.event,
    route: input.route || (typeof location !== 'undefined' ? location.pathname : '/'),
    surface: input.surface || surfaceNow(),
  };
  if (currentUser?.user_id) {
    payload.user_id = Number(currentUser.user_id);
    payload.has_handle = Boolean(currentUser.handle);
  }
  if (input.element) payload.element = String(input.element).slice(0, 80);
  if (input.game_slug) payload.game_slug = input.game_slug;
  if (input.score_id) payload.score_id = Number(input.score_id);
  if (input.comment_id) payload.comment_id = Number(input.comment_id);
  if (input.friendship_id) payload.friendship_id = Number(input.friendship_id);
  if (input.gate) payload.gate = input.gate;
  if (input.source) payload.source = String(input.source).slice(0, 253);
  else if (input.element === 'Score Posted' || input.event === 'score_posted') payload.source = 'daily_score';
  if (pendingEntry) {
    payload.arrival = pendingEntry.arrival;
    if (pendingEntry.arrival_path) payload.arrival_path = pendingEntry.arrival_path;
    pendingEntry = null;
  }
  if (backgroundedAt) {
    payload.backgrounded_at = backgroundedAt;
    backgroundedAt = null;
  }
  if (payload.surface !== 'ios_app' && typeof navigator !== 'undefined' && navigator.userAgent) {
    payload.user_agent = navigator.userAgent;
  }
  return payload;
}

async function deliver(url, input) {
  try {
    const payload = buildPayload(input);
    if (!payload.client_id || !payload.event) return;
    if (payload.surface === 'ios_app') {
      try {
        const { Device } = await import('@capacitor/device');
        const info = await Device.getInfo();
        if (info?.model) payload.model = info.model;
        if (info?.manufacturer) payload.manufacturer = info.manufacturer;
        if (info?.operatingSystem) payload.operating_system = info.operatingSystem;
        if (info?.osVersion) payload.os_version = info.osVersion;
        if (typeof info?.isVirtual === 'boolean') payload.is_virtual = info.isVirtual;
      } catch {
        /* model stays blank when the device call fails */
      }
    }
    await fetch(`${url.replace(/\/$/, '')}/collect`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    /* a failed beacon does not block paste, post, or navigation */
  }
}

export function sendBeacon(input) {
  try {
    const url = analyticsUrl();
    if (!url) return;
    void deliver(url, input || {});
  } catch {
    /* a failed beacon does not block paste, post, or navigation */
  }
}
