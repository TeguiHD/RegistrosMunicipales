/*
 * Punto de compatibilidad para instalaciones locales que aún registran
 * /sw.js. No cachea respuestas ni toma control de las páginas: el manejo
 * offline se incorporará junto con la estrategia PWA del producto.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
