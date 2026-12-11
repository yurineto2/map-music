/* Map Music Pro — PWA service worker */
const CACHE_NAME="map-music-shell-v1";
const APP_SHELL="/";
self.addEventListener("install",event=>{event.waitUntil((async()=>{const c=await caches.open(CACHE_NAME);try{await c.add(new Request(APP_SHELL,{cache:"reload"}));}catch(_){}await self.skipWaiting();})());});
self.addEventListener("activate",event=>{event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith("map-music-shell-")&&k!==CACHE_NAME).map(k=>caches.delete(k)));await self.clients.claim();})());});
// Network-first para a navegação principal; dados e APIs do Firebase permanecem online.
self.addEventListener("fetch",event=>{const r=event.request;if(r.method!=="GET"||r.mode!=="navigate")return;event.respondWith((async()=>{try{const fresh=await fetch(r);if(fresh&&fresh.ok){const c=await caches.open(CACHE_NAME);c.put(APP_SHELL,fresh.clone());}return fresh;}catch(_){const cached=await caches.match(APP_SHELL);return cached||new Response("Você está offline. Conecte-se à internet para abrir o Map Music Pro.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});}})());});
self.addEventListener("push",event=>{let d={};try{d=event.data?event.data.json():{};}catch(_){d={title:"Map Music Pro",body:event.data?event.data.text():"Você tem uma nova notificação."};}event.waitUntil(self.registration.showNotification(d.title||"Map Music Pro",{body:d.body||"Você tem uma nova notificação.",icon:"/icons/icon-192.png",badge:"/icons/icon-192.png",tag:d.tag||"map-music-notification",data:{url:d.url||"/"}}));});
self.addEventListener("notificationclick",event=>{event.notification.close();const target=new URL((event.notification.data&&event.notification.data.url)||"/",self.location.origin).href;event.waitUntil((async()=>{const ws=await self.clients.matchAll({type:"window",includeUncontrolled:true});for(const c of ws){if(c.url.startsWith(self.location.origin)&&"focus"in c){await c.focus();if("navigate"in c)await c.navigate(target);return;}}if(self.clients.openWindow)await self.clients.openWindow(target);})());});
// Temporizadores locais são best-effort: o sistema pode suspender o worker antes do horário.
const scheduledNotifications = new Map();
function scheduleLocalNotification(title, options, tag, timestamp) {
  const delay = timestamp - Date.now();
  if (delay <= 0) {
    scheduledNotifications.delete(tag);
    self.registration.showNotification(title, options).catch(() => {});
    return;
  }
  // Divide esperas longas para evitar o limite máximo de setTimeout.
  const timer = setTimeout(
    () => scheduleLocalNotification(title, options, tag, timestamp),
    Math.min(delay, 2147480000)
  );
  scheduledNotifications.set(tag, timer);
}
self.addEventListener("message", event => {
  const m = event.data || {};
  if (m.type === "CANCELAR_NOTIFS" && Array.isArray(m.tags)) {
    m.tags.forEach(tag => {
      const timer = scheduledNotifications.get(tag);
      if (timer) clearTimeout(timer);
      scheduledNotifications.delete(tag);
    });
    return;
  }
  if (m.type !== "AGENDAR_NOTIF") return;
  const tag = m.tag || "map-music-local";
  const existing = scheduledNotifications.get(tag);
  if (existing) clearTimeout(existing);
  const timestamp = Number(m.timestamp);
  if (!Number.isFinite(timestamp)) return;
  const title = m.title || "Map Music Pro";
  const options = { body: m.body || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag };
  const delay = timestamp - Date.now();
  if (delay <= 0) {
    event.waitUntil(self.registration.showNotification(title, options));
    scheduledNotifications.delete(tag);
    return;
  }
  scheduleLocalNotification(title, options, tag, timestamp);
});
