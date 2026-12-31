// Appels à l'IA de Cloudflare (Workers AI, quota gratuit quotidien). Aucune clé : le compte du site suffit.
const DIMENSIONS = { '3:4': [864, 1152], '1:1': [1024, 1024] } // au plus 1 mégapixel : c'est le tarif minimal
const MAX_REPONSE = 3000
const QUOTA_EPUISE = /3036|daily free allocation/
const BLOQUEE = /3030|flagged/ // le filtre de Cloudflare se trompe parfois : un nouvel essai suffit souvent
const SURCHARGE = /3040|capacity|429/i

/** Traduit une erreur de Cloudflare en code compris par le site. */
export function codeErreur(erreur) {
  const detail = String(erreur?.message ?? erreur)
  console.error('ia', detail.slice(0, 300))
  if (QUOTA_EPUISE.test(detail)) return 'quota_du_jour'
  if (BLOQUEE.test(detail)) return 'image_refusee'
  return SURCHARGE.test(detail) ? 'surcharge' : 'ia_indisponible'
}

/** Crée une image d'après une consigne et 1 à 4 photos de référence. Renvoie l'image en base64. */
export async function creerImage(env, { modele, consigne, photos, format }) {
  const [largeur, hauteur] = DIMENSIONS[format] ?? DIMENSIONS['3:4']
  const formulaire = new FormData()
  formulaire.append('prompt', consigne)
  formulaire.append('width', String(largeur))
  formulaire.append('height', String(hauteur))
  photos.forEach((photo, i) => formulaire.append(`input_image_${i}`, photo, `${i}.jpg`))
  const envoi = new Response(formulaire)
  try {
    const { image } = await env.AI.run(modele, { multipart: { body: envoi.body, contentType: envoi.headers.get('content-type') } })
    return image ? { image } : { code: 'sans_image' }
  } catch (erreur) { return { code: codeErreur(erreur) } }
}

export async function demanderTexte(env, { consigne, photos }) {
  const content = [{ type: 'text', text: consigne }, ...photos.map(p => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${p}` } }))]
  try {
    const reponse = await env.AI.run(env.MODELE_TEXTE, {
      messages: [{ role: 'user', content }], max_tokens: MAX_REPONSE, chat_template_kwargs: { enable_thinking: false },
    })
    return { texte: reponse?.choices?.[0]?.message?.content ?? '' }
  } catch (erreur) { return { code: codeErreur(erreur) } }
}
