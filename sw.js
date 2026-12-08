const CACHE = 'verse-cards-v3';
const SOUND_FILES = ['./quiz-correct.mp3', './quiz-wrong.mp3', './quiz-result.mp3'];
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', ...SOUND_FILES];
const SOUND_URLS = new Set(SOUND_FILES.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('verse-cards-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

async function audioRange(response, range) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  if (!match || (!match[1] && !match[2])) return response;
  const bytes = await response.arrayBuffer();
  const start = match[1] ? Number(match[1]) : Math.max(0, bytes.byteLength - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
  if (start > end) {
    return new Response(null, {
      status: 416, headers: { 'Content-Range': `bytes */${bytes.byteLength}` }
    });
  }
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes'
    }
  });
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const range = request.headers.get('Range');
  event.respondWith(fetch(request).then(response => {
    if (response.status === 200 && !range) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
    }
    return response;
  }).catch(async () => {
    const cached = await caches.match(request);
    if (cached) return range && SOUND_URLS.has(request.url) ? audioRange(cached, range) : cached;
    return request.mode === 'navigate' ? (await caches.match('./index.html')) || Response.error() : Response.error();
  }));
});
