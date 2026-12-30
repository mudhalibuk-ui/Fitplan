/**
 * Client-side alarm sound, vibration, and Service Worker / Notification API helpers
 * so FitPlan reminders work reliably across desktop browsers, Android Chrome PWAs, and iOS.
 */

export interface SystemNotificationAction {
  action: 'yes' | 'no';
  title: string;
}

export interface SystemNotificationData {
  category?: string;
  mealSlot?: string;
  dedupKey?: string;
}

export async function dispatchSystemNotification(opts: {
  title: string;
  body: string;
  tag?: string;
  actions?: SystemNotificationAction[];
  data?: SystemNotificationData;
  requireInteraction?: boolean;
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
        const swOptions: NotificationOptions & {
          renotify?: boolean;
          actions?: SystemNotificationAction[];
          data?: SystemNotificationData;
          requireInteraction?: boolean;
        } = {
          body: opts.body,
          tag: opts.tag || 'fitplan-reminder',
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          renotify: true,
          requireInteraction: opts.requireInteraction ?? true,
          data: opts.data || {},
        };
        if (opts.actions && opts.actions.length > 0) {
          swOptions.actions = opts.actions;
        }
        await reg.showNotification(opts.title, swOptions);
        return 'sw';
      }
    } catch {
      // fall through to window.Notification
    }
  }

  try {
    const n = new Notification(opts.title, {
      body: opts.body,
      tag: opts.tag || 'fitplan-reminder',
      icon: '/pwa-192x192.png',
      data: opts.data || {},
      requireInteraction: opts.requireInteraction ?? false,
    });
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      window.dispatchEvent(
        new CustomEvent('fitplan-notification-action', {
          detail: {
            action: 'open',
            category: opts.data?.category || '',
            mealSlot: opts.data?.mealSlot || '',
            dedupKey: opts.data?.dedupKey || '',
          },
        }),
      );
      n.close();
    };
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

// ---------------------------------------------------------------------------
// TRUE BACKGROUND WEB PUSH (VAPID) CLIENT HELPERS
// ---------------------------------------------------------------------------

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface WebPushSyncPayload {
  reminders: unknown;
  timezone: string;
  language: 'so' | 'en';
  passCode?: string;
}

export async function subscribeAndSyncWebPush(
  payload: WebPushSyncPayload,
): Promise<{ ok: boolean; status: 'subscribed' | 'unsupported' | 'denied' | 'error'; endpoint?: string }> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return { ok: false, status: 'unsupported' };
  }
  if (Notification.permission !== 'granted') {
    return { ok: false, status: 'denied' };
  }

  try {
    const keyRes = await fetch('/api/push/public-key');
    const keyJson = (await keyRes.json().catch(() => null)) as
      | { success?: boolean; publicKey?: string }
      | null;
    if (!keyRes.ok || !keyJson?.publicKey) {
      return { ok: false, status: 'error' };
    }

    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
    ]);
    if (!reg || !reg.pushManager) {
      return { ok: false, status: 'unsupported' };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
      });
    }

    const jsonSub = sub.toJSON();
    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: jsonSub,
        timezone: payload.timezone,
        language: payload.language,
        passCode: payload.passCode || '',
        reminders: payload.reminders,
      }),
    });
    if (!saveRes.ok) {
      return { ok: false, status: 'error' };
    }
    return { ok: true, status: 'subscribed', endpoint: sub.endpoint };
  } catch {
    return { ok: false, status: 'error' };
  }
}

export async function unsubscribeFromWebPush(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager?.getSubscription();
    if (sub) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } catch {
    // ignore
  }
}

export async function sendServerTestPush(language: 'so' | 'en'): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2000)),
    ]);
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return false;
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint, language }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
