// ============================================================
// 颜文字工坊 - Service Worker
// 版本: v1.0.0
// 策略: Cache-First（缓存优先）
// ============================================================

const CACHE_NAME = 'kaomoji-workshop-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/style.css',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png'
];

// ============================================================
// Install: 预缓存静态资源
// ============================================================
self.addEventListener('install', (event) => {
  console.log('[SW] Install 阶段');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] 预缓存静态资源');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        // 跳过等待，立即激活
        return self.skipWaiting();
      })
      .catch((err) => {
        console.warn('[SW] 预缓存失败:', err);
      })
  );
});

// ============================================================
// Activate: 清理旧缓存 + 接管所有客户端
// ============================================================
self.addEventListener('activate', (event) => {
  console.log('[SW] Activate 阶段');
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        // 删除所有不是当前版本的缓存
        const deletePromises = cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => {
            console.log('[SW] 删除旧缓存:', name);
            return caches.delete(name);
          });
        return Promise.all(deletePromises);
      })
      .then(() => {
        // 立即接管所有客户端（无需刷新即可生效）
        return self.clients.claim();
      })
  );
});

// ============================================================
// Fetch: Cache-First 策略
// ============================================================
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // 只拦截同源请求（避免跨域资源污染）
  if (url.origin !== self.location.origin) {
    return;
  }

  // 对于 HTML 请求，优先从网络获取（保证最新），缓存作为后备
  // 但根据需求 "缓存优先"，这里统一采用 Cache-First
  // 但 HTML 需要特殊处理：网络失败时返回缓存
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // 网络成功：更新缓存
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, clone);
          });
          return response;
        })
        .catch(() => {
          // 网络失败：返回缓存
          return caches.match(request)
            .then((cached) => {
              if (cached) return cached;
              // 如果连缓存都没有，返回离线页面（但本项目所有页面已缓存）
              return caches.match('/index.html');
            });
        })
    );
    return;
  }

  // 其他资源（CSS, JS, 图片等）：Cache-First
  event.respondWith(
    caches.match(request)
      .then((cached) => {
        if (cached) {
          // 缓存命中：直接返回（Cache-First）
          return cached;
        }

        // 缓存未命中：从网络获取并缓存
        return fetch(request)
          .then((response) => {
            // 检查是否为有效响应
            if (!response || response.status !== 200 || response.type === 'opaque') {
              return response;
            }

            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, clone);
            });
            return response;
          })
          .catch(() => {
            // 网络也失败：返回一个占位响应（可选）
            // 对于图片等资源，可以返回空白
            return new Response('', { status: 404, statusText: 'Not Found' });
          });
      })
  );
});

// ============================================================
// 消息监听（可选：用于从主线程触发更新）
// ============================================================
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});