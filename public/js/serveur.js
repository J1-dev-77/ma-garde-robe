// Échanges avec le serveur du site. Toute erreur porte un `code` compris par messageErreur.
const versErreur = (code, statut) => Object.assign(new Error(code), { code, statut })

const TAILLE_GARDEE = 60_000 // les navigateurs refusent plus gros
/** Une petite écriture va au bout même si la page se ferme juste après. */
const enJson = (json, methode) => {
  const body = JSON.stringify(json)
  return { body, headers: { 'Content-Type': 'application/json' }, keepalive: methode !== 'GET' && body.length < TAILLE_GARDEE / 3 }
}

export async function appeler(chemin, { methode = 'GET', json, blob, formulaire } = {}) {
  let reponse
  try {
    reponse = await fetch(`/api/${chemin}`, {
      method: methode,
      ...(json !== undefined && enJson(json, methode)),
      ...(formulaire && { body: formulaire }),
      ...(blob && { body: blob, headers: { 'Content-Type': blob.type } }),
    })
  } catch { throw versErreur('hors_ligne', 0) }
  const donnees = await reponse.json().catch(() => null)
  if (!reponse.ok || !donnees) throw versErreur(donnees?.code ?? 'serveur', reponse.status)
  return donnees
}

export const enBase64 = blob => new Promise((ok, ko) => {
  const lecteur = new FileReader()
  lecteur.onload = () => ok(lecteur.result.slice(lecteur.result.indexOf(',') + 1))
  lecteur.onerror = () => ko(versErreur('image_rejected', 0))
  lecteur.readAsDataURL(blob)
})

/** Texte renvoyé par l'IA → données, même si elle a ajouté des ``` autour. */
export function lireJson(texte) {
  const debut = texte.search(/[[{]/)
  const fin = Math.max(texte.lastIndexOf(']'), texte.lastIndexOf('}'))
  try { return JSON.parse(texte.slice(debut, fin + 1)) } catch { throw versErreur('invalid_json', 0) }
}

/** Pose une question à l'IA et renvoie des données. */
export async function demanderJson(consigne, { images = [] } = {}) {
  const photos = await Promise.all(images.map(enBase64))
  return lireJson((await appeler('texte', { methode: 'POST', json: { consigne, photos } })).texte)
}

const TYPES = [['/9j/', 'image/jpeg'], ['iVBOR', 'image/png'], ['UklGR', 'image/webp']]
/** Le format se reconnaît aux premiers caractères. */
export const typeImage = base64 => TYPES.find(([debut]) => base64.startsWith(debut))?.[1] ?? 'image/jpeg'

/** Crée une image d'après des photos de référence. `usage` : vetement ou mannequin, chacun a sa part du quota. */
export async function creerImage(consigne, photos, { format, usage }) {
  const formulaire = new FormData()
  for (const [cle, valeur] of Object.entries({ consigne, format, usage })) formulaire.append(cle, valeur)
  photos.forEach((p, i) => formulaire.append('photo', p, `${i}.jpg`))
  const { image } = await appeler('image', { methode: 'POST', formulaire })
  if (!image) throw versErreur('sans_image', 0)
  return new Blob([Uint8Array.from(atob(image), c => c.charCodeAt(0))], { type: typeImage(image) })
}
