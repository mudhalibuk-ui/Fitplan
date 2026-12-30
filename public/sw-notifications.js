// Service Worker push & notification click handlers for FitPlan True Background Push (Haa / Maya)
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      title: 'FitPlan',
      body: event.data ? String(event.data.text() || '') : 'Xusuusin cusub oo FitPlan ah.',
    };
  }

  const title = payload.title || 'FitPlan';
  const options = {
    body: payload.body || '',
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/pwa-192x192.png',
    tag: payload.tag || 'fitplan-push',
    renotify: true,
    requireInteraction: payload.requireInteraction !== false,
    vibrate: [220, 120, 220],
    data: payload.data || {},
  };

  if (Array.isArray(payload.actions) && payload.actions.length > 0) {
    options.actions = payload.actions;
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = (notification && notification.data) || {};
  const action = event.action || 'open';
  notification.close();

  const targetParams = new URLSearchParams();
  if (action === 'yes' || action === 'no') {
    targetParams.set('fp_notif_action', action);
  } else {
    targetParams.set('fp_notif_action', 'open');
  }
  if (data.category) targetParams.set('fp_notif_cat', String(data.category));
  if (data.mealSlot) targetParams.set('fp_notif_slot', String(data.mealSlot));
  if (data.dedupKey) targetParams.set('fp_notif_key', String(data.dedupKey));
  const targetUrl = `/?${targetParams.toString()}`;

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of clientList) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'FITPLAN_REMINDER_ACTION',
            action: action === 'yes' || action === 'no' ? action : 'open',
            category: data.category || '',
            mealSlot: data.mealSlot || '',
            dedupKey: data.dedupKey || '',
          });
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })(),
  );
});
