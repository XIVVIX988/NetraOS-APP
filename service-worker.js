// Registered before Firebase loads so NetraOS decides what a click opens.
const NOTIFICATION_PAGES = ["dashboard", "inventory", "power-up", "quests", "settings"];
self.addEventListener("notificationclick", event => {
  const data = event.notification.data || {};
  const requested = data.netraPage || data.FCM_MSG?.data?.page;
  const page = NOTIFICATION_PAGES.includes(requested) ? requested : "dashboard";
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter(client => client.url.startsWith(scope));
    const client = open.find(item => item.focused) || open.find(item => item.visibilityState === "visible") || open[0];
    if (!client) return self.clients.openWindow(`${scope}#${page}`);
    await client.focus().catch(() => {});
    client.postMessage({ type: "netraos-open-page", page });
  })());
});

try {
  importScripts("./js/firebase-web-config.js");
  const firebaseConfig = self.NETRAOS_FIREBASE_WEB_CONFIG;
  if (firebaseConfig && ["apiKey", "authDomain", "projectId", "messagingSenderId", "appId"].every(key => typeof firebaseConfig[key] === "string" && firebaseConfig[key].trim())) {
    importScripts("https://www.gstatic.com/firebasejs/13.3.0/firebase-app-compat.js", "https://www.gstatic.com/firebasejs/13.3.0/firebase-messaging-compat.js");
    firebase.initializeApp(firebaseConfig);
    firebase.messaging();
  }
} catch {
  // Offline shell and non-push app behavior remain available if Firebase is not configured.
}

const CACHE_NAME = "netraos-shell-20261217-05";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./css/style.css?v=settings-links-20261217-1",
  "./css/mobile-accessibility.css?v=category-label-icons-20261115-1",
  "./js/scrip.js?v=settings-links-20261217-2",
  "./js/supabase-sync.js?v=online-only-20261217-1",
  "./js/app-storage.js?v=online-only-20261217-1",
  "./js/supabase-config.js",
  "./js/firebase-web-config.js",
  "./js/theme-init.js",
  "./js/register-service-worker.js",
  "./manifest.webmanifest",
  "./assets/netraos-logo.svg",
  "./assets/netraos-logo-dark.svg",
  "./assets/netraos-app-icon.svg",
  "./assets/phone-welcome-wallet.jpeg",
  "./assets/intro.jpg",
  "./assets/mobile-app-background.jpeg",
  "./assets/log%20in.jpeg",
  "./assets/sign%20up.jpeg",
  "./assets/tour%201.png",
  "./assets/tour%202.png",
  "./assets/tour%203.png"
];
const SHELL_PATHS = new Set([
  "", "index.html", "css/style.css", "css/mobile-accessibility.css", "js/scrip.js", "js/app-storage.js", "js/supabase-sync.js",
  "js/supabase-config.js", "js/firebase-web-config.js", "js/theme-init.js", "js/register-service-worker.js", "manifest.webmanifest", "assets/netraos-logo.svg",
  "assets/netraos-logo-dark.svg", "assets/netraos-app-icon.svg", "assets/phone-welcome-wallet.jpeg", "assets/intro.jpg", "assets/mobile-app-background.jpeg", "assets/log%20in.jpeg", "assets/sign%20up.jpeg",
  "assets/tour%201.png", "assets/tour%202.png", "assets/tour%203.png"
]);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith("netraos-shell-") && key !== CACHE_NAME)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isAppNavigation = request.mode === "navigate" && url.origin === self.location.origin;
  const isShellAsset = url.origin === self.location.origin
    && SHELL_PATHS.has(url.pathname.slice(new URL(self.registration.scope).pathname.length));

  if (isAppNavigation) {
    event.respondWith(fetch(request).then(async response => {
      if (response.ok) await caches.open(CACHE_NAME).then(cache => cache.put(new URL("./", self.registration.scope), response.clone()));
      return response;
    }).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return await cache.match(new URL("./", self.registration.scope)) || cache.match(new URL("./index.html", self.registration.scope));
    }));
    return;
  }

  if (isShellAsset) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => {
      const exact = await cache.match(request);
      if (exact) return exact;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (error) {
        const previousVersion = await cache.match(request, { ignoreSearch: true });
        if (previousVersion) return previousVersion;
        throw error;
      }
    }));
    return;
  }

  // Cache only public render assets from CDNs. Auth and financial API requests
  // have no destination and are deliberately excluded from offline caching.
  if (url.origin !== self.location.origin && ["script", "style", "font"].includes(request.destination)) {
    const update = caches.open(CACHE_NAME).then(async cache => fetch(request).then(async response => {
        if (response.ok || response.type === "opaque") await cache.put(request, response.clone());
        return response;
      }));
    event.waitUntil(update.catch(() => {}));
    event.respondWith(caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      return update;
    }));
  }
});
