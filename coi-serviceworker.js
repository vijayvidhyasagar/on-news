/* ==========================================================================
   ON — cross-origin isolation helper for static hosting
   --------------------------------------------------------------------------
   GitHub Pages cannot send COOP/COEP response headers. Without them the page
   is not cross-origin isolated, SharedArrayBuffer is unavailable and ONNX
   Runtime Web has to keep the speech worker on one WASM thread.

   This one file plays two roles:
     - Registered as a service worker, it adds
       `Cross-Origin-Opener-Policy: same-origin` and
       `Cross-Origin-Embedder-Policy: credentialless` to same-origin GET
       responses so the next navigation is isolated.
     - Loaded by index.html / studio.html, it registers the service worker and
       reloads the tab once. The reload is guarded with sessionStorage so a
       browser that cannot apply headers through a service worker simply stays
       single-threaded instead of reloading in a loop.

   When server.py already sets the headers (live mode), the page script sees
   `window.crossOriginIsolated === true` and does nothing.
   ========================================================================== */

if (typeof window === 'undefined') {
  // ------------------------------------------------------------------------
  // Service worker context
  // ------------------------------------------------------------------------

  self.addEventListener('install', () => {
    self.skipWaiting();
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
  });

  self.addEventListener('message', (event) => {
    if (event.data === 'on-coi-claim') {
      event.waitUntil(self.clients.claim());
    }
  });

  self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (!request || request.method !== 'GET') return;

    let url;
    try {
      url = new URL(request.url);
    } catch {
      return;
    }
    if (url.origin !== self.location.origin) return;
    if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;

    event.respondWith(
      fetch(request)
        .then((response) => {
          if (
            !response ||
            response.status === 0 ||
            (response.type && response.type !== 'basic' && response.type !== 'default')
          ) {
            return response;
          }
          try {
            const headers = new Headers(response.headers);
            headers.set('Cross-Origin-Opener-Policy', 'same-origin');
            headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
            headers.set('Cross-Origin-Resource-Policy', 'same-origin');
            return new Response(response.body, {
              status: response.status,
              statusText: response.statusText,
              headers,
            });
          } catch {
            return response;
          }
        })
        .catch(() => fetch(request))
    );
  });
} else {
  // ------------------------------------------------------------------------
  // Page context
  // ------------------------------------------------------------------------

  (() => {
    if (window.crossOriginIsolated === true) {
      try {
        window.sessionStorage.removeItem('on-coi-reload-attempted');
      } catch {
        /* ignore */
      }
      return;
    }
    if (!('serviceWorker' in navigator)) return;

    const script = document.currentScript;
    let scriptUrl;
    try {
      scriptUrl = new URL(script && script.src ? script.src : 'coi-serviceworker.js', location.href);
    } catch {
      return;
    }
    if (scriptUrl.origin !== location.origin) return;

    const guardKey = 'on-coi-reload-attempted';
    let storage;
    try {
      storage = window.sessionStorage;
      if (storage.getItem(guardKey) === '1') return;
    } catch {
      // Without sessionStorage there is no safe reload-loop guard.
      return;
    }

    let reloading = false;
    const reload = () => {
      if (reloading) return;
      if (window.crossOriginIsolated === true) return;
      reloading = true;
      try {
        storage.setItem(guardKey, '1');
      } catch {
        return;
      }
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });

    const scopeUrl = new URL('./', scriptUrl);
    navigator.serviceWorker
      .register(scriptUrl.href, { scope: scopeUrl.href })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        if (window.crossOriginIsolated === true) return;
        if (navigator.serviceWorker.controller) {
          reload();
          return;
        }
        if (registration.active) {
          registration.active.postMessage('on-coi-claim');
        }
      })
      .catch(() => {
        // Static host without service-worker support: stay single-threaded.
      });
  })();
}
