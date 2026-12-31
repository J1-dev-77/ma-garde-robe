// Notifications Web Push, sans bibliothèque ni service payant. Rien de personnel ne part avec : la page lit le message elle-même.
const HOTES = [/^web\.push\.apple\.com$/, /\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/]
const MAX_ABONNEMENTS = 10
const DUREE_JETON = 12 * 3600 // secondes
const DUREE_MESSAGE = 10 * 3600 // au-delà, la tenue du lendemain n'a plus d'intérêt
const CONTACT = 'mailto:webpush@example.com' // exigé par le protocole ; volontairement anonyme
const COURBE = { name: 'ECDSA', namedCurve: 'P-256' }

const enUrl = octets => btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deUrl = texte => Uint8Array.from(atob(texte.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const jsonEnUrl = objet => enUrl(new TextEncoder().encode(JSON.stringify(objet)))

export const adresseValide = adresse => {
  if (typeof adresse !== 'string' || adresse.length > 1000 || !URL.canParse(adresse)) return false
  const { protocol, hostname, port } = new URL(adresse)
  return protocol === 'https:' && !port && HOTES.some(h => h.test(hostname))
}

export const lireEtat = async (env, cle) => (await env.BASE.prepare('SELECT valeur FROM etats WHERE cle = ?').bind(cle).first())?.valeur ?? null
export const ecrireEtat = (env, cle, valeur) =>
  env.BASE.prepare('INSERT INTO etats (cle, valeur) VALUES (?1, ?2) ON CONFLICT (cle) DO UPDATE SET valeur = ?2').bind(cle, valeur).run()

/** La clé du site, créée une seule fois. Elle reste sur le serveur : seule sa partie publique en sort. */
async function clePrivee(env) {
  const existante = await lireEtat(env, 'cle-push')
  if (existante) return JSON.parse(existante)
  const { privateKey } = await crypto.subtle.generateKey(COURBE, true, ['sign', 'verify'])
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', privateKey)
  await env.BASE.prepare('INSERT OR IGNORE INTO etats (cle, valeur) VALUES (?, ?)').bind('cle-push', JSON.stringify({ kty, crv, x, y, d })).run()
  return JSON.parse(await lireEtat(env, 'cle-push')) // deux appareils en même temps : la première clé gagne
}

const publique = ({ x, y }) => enUrl(new Uint8Array([4, ...deUrl(x), ...deUrl(y)]))
export const clePublique = async env => publique(await clePrivee(env))

export async function entetePush(jwk, adresse, maintenant = Date.now()) {
  const cle = await crypto.subtle.importKey('jwk', jwk, COURBE, false, ['sign'])
  const contenu = `${jsonEnUrl({ typ: 'JWT', alg: 'ES256' })}.${jsonEnUrl({ aud: new URL(adresse).origin, exp: Math.floor(maintenant / 1000) + DUREE_JETON, sub: CONTACT })}`
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, cle, new TextEncoder().encode(contenu))
  return `vapid t=${contenu}.${enUrl(signature)}, k=${publique(jwk)}`
}

export async function abonner(env, adresse) {
  await env.BASE.prepare('INSERT INTO abonnements (adresse, cree) VALUES (?1, ?2) ON CONFLICT (adresse) DO UPDATE SET cree = ?2').bind(adresse, Date.now()).run()
  await env.BASE.prepare('DELETE FROM abonnements WHERE adresse NOT IN (SELECT adresse FROM abonnements ORDER BY cree DESC LIMIT ?)').bind(MAX_ABONNEMENTS).run()
}
export const desabonner = (env, adresse) => env.BASE.prepare('DELETE FROM abonnements WHERE adresse = ?').bind(adresse).run()

async function envoyer(env, jwk, adresse) {
  try {
    const { status } = await fetch(adresse, { method: 'POST', headers: { TTL: String(DUREE_MESSAGE), Urgency: 'normal', Authorization: await entetePush(jwk, adresse) } })
    if ([404, 410].includes(status)) await desabonner(env, adresse) // l'appareil s'est désabonné
    else if (status >= 300) console.error('notification refusée', new URL(adresse).hostname, status)
    return status < 300
  } catch (erreur) {
    console.error('notification', erreur)
    return false
  }
}

/** Prévient tous les appareils abonnés. Renvoie le nombre de notifications acceptées. */
export async function prevenir(env, annonce) {
  await ecrireEtat(env, 'annonce', JSON.stringify(annonce))
  const { results } = await env.BASE.prepare('SELECT adresse FROM abonnements').all()
  if (!results.length) return 0
  const jwk = await clePrivee(env)
  return (await Promise.all(results.map(({ adresse }) => envoyer(env, jwk, adresse)))).filter(Boolean).length
}
