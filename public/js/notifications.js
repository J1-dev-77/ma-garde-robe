// Notifications du soir : cet appareil s'abonne, le serveur envoie.
import { appeler } from './serveur.js'
import { annoncer, changer } from './etat.js'

const octets = texte => Uint8Array.from(atob(texte.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const possible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const surIphone = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const abonnement = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()

export async function lireNotifications() {
  if (!possible()) return changer({ notifications: surIphone() && !navigator.standalone ? 'installer' : 'absent' })
  if (Notification.permission === 'denied') return changer({ notifications: 'bloquees' })
  try {
    const actuel = Notification.permission === 'granted' ? await abonnement() : null
    if (actuel) await appeler('notifications', { methode: 'POST', json: { adresse: actuel.endpoint } }) // le serveur a pu l'oublier
    return changer({ notifications: actuel ? 'oui' : 'non' })
  } catch (erreur) {
    console.error('notifications', erreur)
    return changer({ notifications: 'non' })
  }
}

export async function activerNotifications() {
  try {
    if (await Notification.requestPermission() !== 'granted') return lireNotifications()
    await navigator.serviceWorker.register('/sw.js')
    const service = await navigator.serviceWorker.ready
    const { cle } = await appeler('notifications')
    const nouveau = await service.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) })
    await appeler('notifications', { methode: 'POST', json: { adresse: nouveau.endpoint } })
    changer({ notifications: 'oui' })
    return annoncer('C’est activé. Tu peux envoyer un essai pour vérifier.')
  } catch (erreur) {
    console.error('notifications', erreur)
    return annoncer('Impossible d’activer les notifications sur cet appareil.')
  }
}

export async function arreterNotifications() {
  try {
    const actuel = await abonnement()
    if (actuel) {
      await appeler('notifications', { methode: 'DELETE', json: { adresse: actuel.endpoint } })
      await actuel.unsubscribe()
    }
    changer({ notifications: 'non' })
  } catch (erreur) {
    console.error('notifications', erreur)
    annoncer('L’arrêt n’a pas fonctionné. Réessaie dans un instant.')
  }
}

export async function essayerNotification() {
  try {
    const { envoyees } = await appeler('notifications/essai', { methode: 'POST', json: {} })
    annoncer(envoyees ? 'Essai envoyé. Il arrive dans quelques secondes.' : 'L’essai n’est pas parti. Arrête puis réactive les notifications.')
  } catch (erreur) {
    console.error('notifications', erreur)
    annoncer('L’essai n’est pas parti. Réessaie dans un instant.')
  }
}
