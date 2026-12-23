/**
 * Client-side alarm sound, vibration, and Service Worker / Notification API helpers
 * so FitPlan reminders work reliably across desktop browsers, Android Chrome PWAs, and iOS.
 */

export async function dispatchSystemNotification(opts: {
  title: string;
  body: string;
  tag?: string;
}): Promise<'sw' | 'notification' | 'blocked' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission !== 'granted') {
    return 'blocked';
  }

  // Prefer ServiceWorkerRegistration.showNotification (required on Android Chrome / mobile PWA)
  if ('serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(opts.title, {
          body: opts.body,
          tag: opts.tag || 'fitplan-reminder',
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          renotify: true,
        } as NotificationOptions);
        return 'sw';
      }
    } catch {
      // fall through to window.Notification
    }
  }

  try {
    new Notification(opts.title, {
      body: opts.body,
      tag: opts.tag || 'fitplan-reminder',
      icon: '/pwa-192x192.png',
    });
    return 'notification';
  } catch {
    return 'unsupported';
  }
}

export function playAlarmChime(): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;
  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const tones = [
      { freq: 659.25, start: 0, dur: 0.18 },
      { freq: 880, start: 0.22, dur: 0.28 },
      { freq: 659.25, start: 0.6, dur: 0.18 },
      { freq: 880, start: 0.82, dur: 0.32 },
    ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.freq, now + t.start);
      gain.gain.setValueAtTime(0.001, now + t.start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + t.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t.start);
      osc.stop(now + t.start + t.dur + 0.02);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
    return true;
  } catch {
    return false;
  }
}

export function triggerAlarmVibration(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    return navigator.vibrate([220, 120, 220]);
  } catch {
    return false;
  }
}

export interface TimezoneOption {
  value: string;
  label: string;
}

export function getReminderTimezoneOptions(currentTz?: string): TimezoneOption[] {
  const base: TimezoneOption[] = [
    { value: 'Africa/Mogadishu', label: 'Soomaaliya / Bariga Afrika (Africa/Mogadishu)' },
    { value: 'Africa/Nairobi', label: 'Kenya (Africa/Nairobi)' },
    { value: 'Europe/London', label: 'UK (Europe/London)' },
    { value: 'Europe/Stockholm', label: 'Sweden / Europe (Europe/Stockholm)' },
    { value: 'Asia/Riyadh', label: 'Saudi Arabia (Asia/Riyadh)' },
    { value: 'Asia/Dubai', label: 'UAE (Asia/Dubai)' },
    { value: 'America/New_York', label: 'USA East (America/New_York)' },
    { value: 'America/Chicago', label: 'USA Central (America/Chicago)' },
  ];
  const seen = new Set(base.map((b) => b.value));
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && !seen.has(detected)) {
      base.unshift({ value: detected, label: `Telefoonkaaga (${detected})` });
      seen.add(detected);
    }
  } catch {
    // ignore
  }
  if (currentTz && !seen.has(currentTz)) {
    base.unshift({ value: currentTz, label: currentTz });
  }
  return base;
}
