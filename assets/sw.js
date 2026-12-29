/* Only for the reminders of the page on the PC: the buttons of a notification need a service worker. It tells the page what was clicked.
   It keeps no files and no tasks. The app on the phone does not use it. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', e => {
  const d = e.notification.data || {};
  e.notification.close();
  e.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const page = pages.find(p => p.focused) || pages.find(p => p.visibilityState === 'visible') || pages[0];
    if (!page) return self.clients.openWindow(d.id ? './?open=' + encodeURIComponent('task:' + d.id + '@' + d.occ) : './');
    page.postMessage({ bell: e.action || 'open', id: d.id, occ: d.occ });
    if (!e.action) await page.focus().catch(() => {});
  })());
});
