// Network first, so a deploy is never hidden behind the cache; the cache is for going offline.
const CACHE = 'new-year';
const FILES = ['/', 'style.css', 'countdown.js', 'fireworks.js', 'scene.js', 'specials.js', 'show.js', 'tutorial.js',
    'confetti.mp3', 'confetti.png', 'assets/midnight.webp', 'assets/midnight-portrait.webp', 'assets/fountain.webp',
    'assets/boat.webp', 'assets/lantern.webp', 'assets/fonts/montserrat-latin.woff2'];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
    self.skipWaiting();
});

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET' || request.headers.has('range') || !request.url.startsWith(location.origin)) return;
    event.respondWith(fetch(request).then(response => {
        if (response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
    }).catch(() => caches.match(request, { ignoreSearch: true })));
});
