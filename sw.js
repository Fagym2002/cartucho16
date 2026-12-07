// FSNES 16 — guarda a página e o emulador no aparelho, para abrir mesmo sem internet
// (necessário para o "Jogar por perto" num lugar sem internet).
// A página (index.html) sempre tenta buscar a versão nova primeiro; sem internet, usa a guardada.
// Os arquivos do emulador (pasta data e o emulador da internet) são guardados na primeira vez que abrem.
const CACHE = 'fsnes16-v1';
const PRECACHE = [
  './', './index.html',
  'data/loader.js', 'data/emulator.min.js', 'data/emulator.min.css', 'data/version.json',
  'data/localization/pt-BR.json', 'data/cores/reports/snes9x.json', 'data/fsnes-qr.js'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  // um arquivo que falte não impede os outros de serem guardados
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(u => c.add(u).catch(() => {})))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('fsnes16-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

const guardavel = url =>
  url.origin === self.location.origin ||
  url.hostname === 'cdn.emulatorjs.org' ||
  url.hostname === 'cdnjs.cloudflare.com' ||
  url.hostname === 'cdn.jsdelivr.net';

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (!guardavel(url)) return;                                    // servidor do online e outros: sempre direto
  if (url.hostname === 'cdn.emulatorjs.org' && url.pathname.includes('/latest/')) return;  // modo transmissão: sempre a versão nova

  // página: internet primeiro (pega as atualizações), sem internet usa a guardada
  if (req.mode === 'navigate' || (url.origin === self.location.origin && /\/(index\.html)?$/.test(url.pathname))){
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
        const r = await fetch(req, { signal: ctl.signal, cache: 'no-store' });
        clearTimeout(t);
        if (r.ok) c.put('./index.html', r.clone());
        return r;
      } catch(err){
        return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  // emulador e bibliotecas: usa o guardado; se não tiver, baixa e guarda
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreVary: true });
    if (hit) return hit;
    const r = await fetch(req);
    if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(() => {});
    return r;
  })());
});
