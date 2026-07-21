/*
 * Punto de compatibilidad para instalaciones locales que aún registran
 * /sw.js. No cachea respuestas; toma control sólo para purgar cachés heredadas.
 * El modo offline se incorporará junto con la estrategia PWA del producto.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  const ownedCachePrefixes = [
    "iquique-",
    "plataforma-alertas-",
    "plataforma-municipal-",
  ];
  event.waitUntil(
    self.caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) =>
              ownedCachePrefixes.some((prefix) => key.startsWith(prefix)),
            )
            .map((key) => self.caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
