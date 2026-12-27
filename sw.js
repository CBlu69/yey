// sw.js — کش هوشمند: هر تغییر در فایل‌ها → نسخه جدید
// ⚠️ بعد از هر تغییر، CACHE_NAME را عوض کن تا همه نسخه جدید بگیرند
const CACHE_NAME = 'yey-v14'

const coreFiles = [
    './',
    './index.html',
    './css/style.css',
    './js/app.js',
    './js/auth.js',
    './js/settings.js',
    './js/chat.js',
    './js/map.js',
    './js/games.js',
    './js/expenses.js',
    './js/memories.js',
    './js/supabase.js',
    './js/config.js',
    './js/notifications.js',
    './js/presence.js',
    './js/calendar.js',
    './manifest.json',
    './assets/avatars/helia.png',
    './assets/avatars/arad.png'
]

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            return cache.addAll(coreFiles.map(path => new Request(new URL(path, self.registration.scope), {cache: 'reload'}))).catch(err => {
                console.log('Some files not cached:', err)
            })
        }).then(() => self.skipWaiting())
    )
})

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.filter(name => name.startsWith('yey-v') && name !== CACHE_NAME).map(name => caches.delete(name))
            )
        }).then(() => self.clients.claim())
    )
})

// خبر دادن به اپ که نسخه جدید نصب شده
self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

// فقط فایل‌های خود Yey را کش کن؛ درخواست‌های زنده‌ی Supabase باید مستقیم به سرور بروند.
const scopePath = new URL(self.registration.scope).pathname
self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return
    const url = new URL(event.request.url)
    if (url.origin !== self.location.origin || !url.pathname.startsWith(scopePath)) return
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME)
        try {
            const response = await fetch(event.request, { cache: 'no-cache' })
            if (response.ok) await cache.put(event.request, response.clone())
            return response
        } catch (error) {
            const cached = await cache.match(event.request)
            if (cached) return cached
            throw error
        }
    })())
})

self.addEventListener('push', event => {
    event.waitUntil(self.registration.showNotification('Yey', {
        body: 'اعلان تازه‌ای در Yey داری.', tag: 'yey-message',
        icon: new URL('assets/icons/icon-192.png',self.registration.scope).href
    }))
})
self.addEventListener('notificationclick', event => {
    event.notification.close()
    event.waitUntil((async () => {
        const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
        const tab=tabs.find(client=>client.url.startsWith(self.registration.scope))
        if(tab)return tab.focus()
        return self.clients.openWindow(self.registration.scope)
    })())
})
