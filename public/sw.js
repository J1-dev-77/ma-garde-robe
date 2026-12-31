// Reçoit la notification du soir. Le message ne voyage pas avec elle : il est lu sur le site, avec ta session.
const DEFAUT = { titre: 'Choisis ta tenue de demain', corps: 'Tes idées t’attendent dans ton dressing.' }

async function lireAnnonce() {
  try {
    const reponse = await fetch('/api/annonce')
    return reponse.ok ? { ...DEFAUT, ...await reponse.json() } : DEFAUT
  } catch { return DEFAUT }
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()))
self.addEventListener('push', ev => ev.waitUntil(lireAnnonce().then(({ titre, corps }) =>
  self.registration.showNotification(titre, { body: corps, icon: '/icone-180.png', tag: 'tenue', lang: 'fr' }))))
self.addEventListener('notificationclick', ev => {
  ev.notification.close()
  ev.waitUntil((async () => {
    const [page] = await self.clients.matchAll({ type: 'window' })
    if (!page) return self.clients.openWindow('/#choix')
    page.postMessage('choix')
    return page.focus()
  })())
})
