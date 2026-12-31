// Une seule personne utilise le site : un mot de passe, puis un cookie signé.
const COOKIE = 'garde_robe'
const DUREE = 60 * 24 * 3600 // secondes
const encodeur = new TextEncoder()

const hexa = octets => [...new Uint8Array(octets)].map(o => o.toString(16).padStart(2, '0')).join('')

async function signer(texte, secret) {
  const cle = await crypto.subtle.importKey('raw', encodeur.encode(`session:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hexa(await crypto.subtle.sign('HMAC', cle, encodeur.encode(texte)))
}

/** Compare sans que la durée renseigne sur le contenu : les deux signatures ont la même longueur. */
export async function memeTexte(a, b, secret) {
  const [x, y] = await Promise.all([signer(a, secret), signer(b, secret)])
  let ecart = 0
  for (let i = 0; i < x.length; i++) ecart |= x.charCodeAt(i) ^ y.charCodeAt(i)
  return ecart === 0
}

export async function nouveauCookie(secret, securise, maintenant = Date.now()) {
  const fin = String(Math.floor(maintenant / 1000) + DUREE)
  return `${COOKIE}=${fin}.${await signer(fin, secret)}; Path=/; Max-Age=${DUREE}; HttpOnly; SameSite=Strict${securise ? '; Secure' : ''}`
}

export const cookieVide = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict`

export async function connecte(entete, secret, maintenant = Date.now()) {
  const jeton = (entete ?? '').split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? ''
  const [fin, signature] = jeton.split('.')
  if (!/^\d+$/.test(fin) || !signature || Number(fin) * 1000 < maintenant) return false
  return memeTexte(signature, await signer(fin, secret), secret)
}
