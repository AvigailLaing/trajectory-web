// Registers the service worker in production only (the Vite dev client is absent there).
// Offline support: register only on a real build, never under the Vite dev server.
if ('serviceWorker' in navigator && !document.querySelector('script[src="/@vite/client"]')) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}
