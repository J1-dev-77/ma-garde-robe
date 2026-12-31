// Serveur du site : connexion, données (D1), photos (KV) et passage vers l'IA de Cloudflare.
import { connecte, cookieVide, memeTexte, nouveauCookie } from './session.js'
import { creerImage, demanderTexte } from './ia.js'
import { abonner, adresseValide, clePublique, desabonner, lireEtat, prevenir } from './push.js'
import { preparerSoir } from './soir.js'

const COLLECTIONS = ['vetements', 'tenues', 'meteo', 'plans', 'refus', 'looks', 'essais', 'reglages']
const ID = /^[A-Za-z0-9_-]{1,64}$/
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const TYPES_PHOTO = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO = 8_000_000
const MAX_DOCUMENT = 60_000
const MAX_DEMANDE = 8_000_000
const MAX_CONSIGNE = 60_000
const MAX_PHOTOS_IA = 4
const MAX_REFERENCE = 600_000
const USAGES = {
  vetement: { modele: 'MODELE_VETEMENT', limite: 'LIMITE_VETEMENTS' },
  mannequin: { modele: 'MODELE_MANNEQUIN', limite: 'LIMITE_MANNEQUINS' },
} // garde-fous, en plus du quota de Cloudflare
const MAX_ESSAIS_ENTREE = 10 // par heure et par adresse
const HEURE = 3600_000
const JOUR = 24 * HEURE

class Refus extends Error {
  constructor(statut, code) { super(code); this.statut = statut; this.code = code }
}
const json = (donnees, statut = 200, entetes = {}) =>
  Response.json(donnees, { status: statut, headers: { 'Cache-Control': 'no-store', ...entetes } })

async function lireJson(requete, max) {
  if (Number(requete.headers.get('content-length') ?? Infinity) > max) throw new Refus(413, 'trop_lourd')
  try { return await requete.json() } catch { throw new Refus(400, 'json_invalide') }
}

/** Compte un usage et dit s'il dépasse la limite. */
async function depasse(env, cle, limite) {
  const ligne = await env.BASE.prepare(
    'INSERT INTO compteurs (cle, n, cree) VALUES (?1, 1, ?2) ON CONFLICT (cle) DO UPDATE SET n = n + 1 RETURNING n',
  ).bind(cle, Date.now()).first()
  return ligne.n > Number(limite)
}
const jour = () => new Date().toISOString().slice(0, 10)

async function entrer(requete, env) {
  const { motdepasse } = (await lireJson(requete, 2000)) ?? {}
  const adresse = requete.headers.get('cf-connecting-ip') ?? 'local'
  await env.BASE.prepare('DELETE FROM compteurs WHERE cree < ?').bind(Date.now() - 2 * JOUR).run()
  if (await depasse(env, `entree ${adresse} ${Math.floor(Date.now() / HEURE)}`, MAX_ESSAIS_ENTREE)) throw new Refus(429, 'trop_d_essais')
  if (typeof motdepasse !== 'string' || !(await memeTexte(motdepasse, env.MOT_DE_PASSE, env.MOT_DE_PASSE))) throw new Refus(401, 'mot_de_passe')
  return json({ ok: true }, 200, { 'Set-Cookie': await nouveauCookie(env.MOT_DE_PASSE, new URL(requete.url).protocol === 'https:') })
}

async function toutLire(env) {
  const { results } = await env.BASE.prepare('SELECT collection, id, donnees FROM documents').all()
  // Assemblé en texte : inutile de lire puis réécrire chaque document.
  const lignes = results.map(l => `{"collection":"${l.collection}","id":"${l.id}","donnees":${l.donnees}}`)
  return new Response(`{"ia":${Boolean(env.AI)},"documents":[${lignes.join(',')}]}`,
    { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
}

async function document(requete, env, collection, id) {
  if (!COLLECTIONS.includes(collection) || !ID.test(id)) throw new Refus(400, 'adresse_invalide')
  if (requete.method === 'DELETE') {
    await env.BASE.prepare('DELETE FROM documents WHERE collection = ? AND id = ?').bind(collection, id).run()
    return json({ ok: true })
  }
  if (!['PUT', 'PATCH'].includes(requete.method)) throw new Refus(405, 'methode')
  const donnees = await lireJson(requete, MAX_DOCUMENT)
  if (!donnees || typeof donnees !== 'object' || Array.isArray(donnees)) throw new Refus(400, 'json_invalide')
  const texte = JSON.stringify(donnees)
  if (requete.method === 'PUT') {
    await env.BASE.prepare('INSERT INTO documents (collection, id, donnees) VALUES (?1, ?2, ?3) ON CONFLICT (collection, id) DO UPDATE SET donnees = ?3')
      .bind(collection, id, texte).run()
    return json({ ok: true })
  }
  const { meta } = await env.BASE.prepare('UPDATE documents SET donnees = json_patch(donnees, ?) WHERE collection = ? AND id = ?')
    .bind(texte, collection, id).run()
  if (!meta.changes) throw new Refus(404, 'absent')
  return json({ ok: true })
}

async function deposerPhoto(requete, env) {
  const type = requete.headers.get('content-type')
  const taille = Number(requete.headers.get('content-length') ?? Infinity)
  if (!TYPES_PHOTO.includes(type)) throw new Refus(415, 'image_rejected')
  if (!(taille > 0 && taille <= MAX_PHOTO)) throw new Refus(413, 'trop_lourd')
  const id = crypto.randomUUID()
  await env.PHOTOS.put(id, requete.body, { metadata: { type } })
  return json({ id }, 201)
}

async function servirPhoto(env, id) {
  if (!ID.test(id ?? '')) throw new Refus(400, 'adresse_invalide')
  const { value, metadata } = await env.PHOTOS.getWithMetadata(id, { type: 'stream' })
  if (!value) throw new Refus(404, 'absent')
  return new Response(value, { headers: {
    'Content-Type': TYPES_PHOTO.includes(metadata?.type) ? metadata.type : 'application/octet-stream',
    'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
  } })
}

const consigneValide = c => typeof c === 'string' && c.length > 0 && c.length <= MAX_CONSIGNE
const photoValide = p => typeof p === 'string' && BASE64.test(p)

const referenceValide = p => p instanceof File && p.type === 'image/jpeg' && p.size > 0 && p.size <= MAX_REFERENCE

async function image(requete, env) {
  if (Number(requete.headers.get('content-length') ?? Infinity) > MAX_DEMANDE) throw new Refus(413, 'trop_lourd')
  const formulaire = await requete.formData().catch(() => { throw new Refus(400, 'demande_refusee') })
  const consigne = formulaire.get('consigne')
  const usage = formulaire.get('usage')
  const photos = formulaire.getAll('photo')
  if (!consigneValide(consigne) || !Object.hasOwn(USAGES, usage) || !photos.length || photos.length > MAX_PHOTOS_IA || !photos.every(referenceValide)) throw new Refus(400, 'demande_refusee')
  if (await depasse(env, `images ${usage} ${jour()}`, env[USAGES[usage].limite])) throw new Refus(429, usage === 'mannequin' ? 'mannequins_du_jour' : 'quota_du_jour')
  const resultat = await creerImage(env, { modele: env[USAGES[usage].modele], consigne, photos, format: formulaire.get('format') })
  if (resultat.code) throw new Refus(502, resultat.code)
  return json({ image: resultat.image })
}

async function texte(requete, env) {
  const { consigne, photos = [] } = (await lireJson(requete, MAX_DEMANDE)) ?? {}
  if (!consigneValide(consigne) || !Array.isArray(photos) || photos.length > MAX_PHOTOS_IA || !photos.every(photoValide)) throw new Refus(400, 'demande_refusee')
  if (await depasse(env, `textes ${jour()}`, env.LIMITE_TEXTES)) throw new Refus(429, 'limite_du_jour')
  const resultat = await demanderTexte(env, { consigne, photos })
  if (resultat.code) throw new Refus(502, resultat.code)
  return json({ texte: resultat.texte })
}

async function notifications(requete, env, action) {
  if (requete.method === 'GET') return json({ cle: await clePublique(env) })
  if (action === 'essai' && requete.method === 'POST') {
    return json({ envoyees: await prevenir(env, { titre: 'Les notifications marchent', corps: 'Ta tenue du lendemain arrivera ici chaque soir.' }) })
  }
  const { adresse } = (await lireJson(requete, 2000)) ?? {}
  if (!adresseValide(adresse)) throw new Refus(400, 'adresse_invalide')
  if (requete.method === 'POST') await abonner(env, adresse)
  else if (requete.method === 'DELETE') await desabonner(env, adresse)
  else throw new Refus(405, 'methode')
  return json({ ok: true })
}

async function router(requete, env) {
  const url = new URL(requete.url)
  const [racine, route, ...reste] = url.pathname.slice(1).split('/')
  const methode = requete.method
  if (!['api', '_blob'].includes(racine)) return env.ASSETS.fetch(requete)
  if (!env.MOT_DE_PASSE) throw new Refus(503, 'non_configure')
  // Une autre page web ne doit pas pouvoir agir à ta place.
  if (methode !== 'GET' && requete.headers.get('origin') !== url.origin) throw new Refus(403, 'origine')
  if (racine === 'api' && route === 'entrer' && methode === 'POST') return entrer(requete, env)
  if (!(await connecte(requete.headers.get('cookie'), env.MOT_DE_PASSE))) throw new Refus(401, 'connexion')
  if (racine === '_blob' && methode === 'GET') return servirPhoto(env, route)
  if (route === 'sortir' && methode === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': cookieVide })
  if (route === 'donnees' && methode === 'GET') return toutLire(env)
  if (route === 'documents' && reste.length === 2) return document(requete, env, ...reste)
  if (route === 'notifications') return notifications(requete, env, reste[0])
  if (route === 'annonce' && methode === 'GET') return json(JSON.parse(await lireEtat(env, 'annonce') ?? '{}'))
  if (route === 'photos' && methode === 'POST') return deposerPhoto(requete, env)
  if (route === 'photos' && methode === 'DELETE' && ID.test(reste[0] ?? '')) { await env.PHOTOS.delete(reste[0]); return json({ ok: true }) }
  if (['image', 'texte'].includes(route) && methode === 'POST') {
    if (!env.AI) throw new Refus(503, 'ia_indisponible')
    return route === 'image' ? image(requete, env) : texte(requete, env)
  }
  throw new Refus(404, 'absent')
}

export default {
  async fetch(requete, env) {
    try {
      return await router(requete, env)
    } catch (erreur) {
      if (erreur instanceof Refus) return json({ code: erreur.code }, erreur.statut)
      console.error('serveur', erreur)
      return json({ code: 'serveur' }, 500)
    }
  },
  async scheduled(reveil, env) {
    const peutDemander = async () => !(await depasse(env, `textes ${jour()}`, env.LIMITE_TEXTES))
    console.info('tenue du soir :', await preparerSoir(env, reveil.scheduledTime, peutDemander))
  },
}
