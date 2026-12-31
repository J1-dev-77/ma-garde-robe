import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { adresseValide, clePublique, abonner, entetePush, lireEtat } from '../worker/push.js'
import { annonceDe, dateLocale, heureLocale, preparerSoir } from '../worker/soir.js'

/** Une vraie base SQLite derrière la même façade que D1. */
function base() {
  const db = new DatabaseSync(':memory:')
  for (const f of ['0001_base', '0002_soir']) db.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), 'utf8'))
  const preparer = (sql, args = []) => {
    const numerotes = /\?\d/.test(sql)
    const valeurs = numerotes ? [Object.fromEntries(args.map((a, i) => [`?${i + 1}`, a]).filter(([k]) => sql.includes(k)))] : args
    return {
      bind: (...a) => preparer(sql, a),
      all: async () => ({ results: db.prepare(sql).all(...valeurs) }),
      first: async () => db.prepare(sql).get(...valeurs) ?? null,
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...valeurs).changes) } }),
    }
  }
  return { prepare: sql => preparer(sql) }
}
const VINGT_HEURES = Date.parse('2026-12-30T19:00:00Z')
const DEMAIN = '2026-12-31'
const mettre = (env, collection, id, d) => env.BASE.prepare('INSERT INTO documents (collection, id, donnees) VALUES (?1, ?2, ?3)').bind(collection, id, JSON.stringify(d)).run()
const lire = async (env, collection, id) => JSON.parse((await env.BASE.prepare('SELECT donnees FROM documents WHERE collection = ? AND id = ?').bind(collection, id).first())?.donnees ?? 'null')
async function site() {
  const env = { BASE: base() }
  for (const [id, cat] of [['h', 'haut'], ['h2', 'haut'], ['b', 'bas'], ['c', 'chaussures']]) await mettre(env, 'vetements', id, { nom: id, cat, couleurs: ['noir'], chaleur: 2, formalite: 2, dispo: true })
  return env
}

test('20 h à Paris, été comme hiver', () => {
  assert.equal(heureLocale(VINGT_HEURES), 20)
  assert.equal(heureLocale(Date.parse('2026-07-01T18:00:00Z')), 20)
  assert.equal(dateLocale(Date.parse('2026-12-30T23:30:00Z')), DEMAIN)
})

test('la tenue du lendemain est composée une fois, et jamais remplacée', async () => {
  const env = await site()
  assert.equal(await preparerSoir(env, VINGT_HEURES - 3600_000, async () => false), 'pas l’heure')
  assert.equal(await lire(env, 'tenues', DEMAIN), null)
  assert.match(await preparerSoir(env, VINGT_HEURES, async () => false), /^prête/)
  const tenue = await lire(env, 'tenues', DEMAIN)
  assert.ok(tenue.items.includes('b') && tenue.propositions.length >= 1)
  await preparerSoir(env, VINGT_HEURES, async () => false)
  assert.deepEqual(await lire(env, 'tenues', DEMAIN), tenue)
})

test('l’heure du profil décide, pas une heure fixe', async () => {
  const env = await site()
  await mettre(env, 'reglages', 'profil', { heureSoir: 22 })
  assert.equal(await preparerSoir(env, VINGT_HEURES, async () => false), 'pas l’heure')
  assert.match(await preparerSoir(env, VINGT_HEURES + 2 * 3600_000, async () => false), /^prête/)
})

test('un temps qui a beaucoup changé fait recomposer, sauf une tenue choisie', async () => {
  for (const [choisieLe, refaite] of [[null, true], [1, false]]) {
    const env = await site()
    const items = ['h', 'b', 'c']
    await mettre(env, 'meteo', DEMAIN, { min: 1, max: 4, pluie: 0, vent: 0, origine: 'main' })
    await mettre(env, 'tenues', DEMAIN, { date: DEMAIN, items, choix: 0, choisieLe, temps: { min: 12, max: 16, pluie: 0 }, propositions: [{ items, titre: 'Prévue', source: 'regles' }] })
    await preparerSoir(env, VINGT_HEURES, async () => false)
    assert.equal((await lire(env, 'tenues', DEMAIN)).propositions[0].titre !== 'Prévue', refaite)
  }
})

test('une pièce partie au lavage fait recomposer, sauf si la tenue a été choisie', async () => {
  for (const [source, refaite] of [['regles', true], ['moi', false]]) {
    const env = await site()
    const items = ['h', 'b', 'c']
    await mettre(env, 'tenues', DEMAIN, { date: DEMAIN, items, choix: 0, propositions: [{ items, titre: 'Prévue', source }] })
    await env.BASE.prepare("UPDATE documents SET donnees = json_set(donnees, '$.dispo', json('false')) WHERE id = ?").bind('h').run()
    await preparerSoir(env, VINGT_HEURES, async () => false)
    assert.equal((await lire(env, 'tenues', DEMAIN)).items.includes('h2'), refaite, source)
  }
})

test('chaque appareil abonné est prévenu, et celui qui est parti est oublié', async t => {
  const env = await site()
  await abonner(env, 'https://web.push.apple.com/a')
  await abonner(env, 'https://fcm.googleapis.com/fcm/send/b')
  t.mock.method(console, 'error', () => {})
  const appels = t.mock.method(globalThis, 'fetch', async url => new Response(null, { status: String(url).includes('apple') ? 201 : 410 }))
  assert.equal(await preparerSoir(env, VINGT_HEURES, async () => false), 'prête, 1 notification(s)')
  assert.equal(appels.mock.callCount(), 2)
  assert.equal(appels.mock.calls[0].arguments[1].body, undefined)
  assert.equal((await env.BASE.prepare('SELECT adresse FROM abonnements').all()).results.length, 1)
  assert.equal(JSON.parse(await lireEtat(env, 'annonce')).titre, 'Choisis ta tenue de demain')
})

test('la signature envoyée est vérifiable avec la clé publique du site', async () => {
  const env = { BASE: base() }
  const cle = await clePublique(env)
  assert.equal(await clePublique(env), cle)
  const entete = await entetePush(JSON.parse(await lireEtat(env, 'cle-push')), 'https://web.push.apple.com/abc')
  const [, jeton, k] = entete.match(/^vapid t=(.+), k=(.+)$/)
  const [a, b, signature] = jeton.split('.')
  const publique = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  assert.equal(k, cle)
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publique, Buffer.from(signature, 'base64url'), Buffer.from(`${a}.${b}`)))
  assert.equal(JSON.parse(Buffer.from(b, 'base64url')).aud, 'https://web.push.apple.com')
})

test('seuls les vrais services de notification sont acceptés', () => {
  for (const bonne of ['https://web.push.apple.com/x', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.ok(adresseValide(bonne), bonne)
  for (const mauvaise of ['http://web.push.apple.com/x', 'https://evil.com/x', 'https://web.push.apple.com.evil.com/', 'https://fcm.googleapis.com:8443/x', 'nimporte', null]) assert.ok(!adresseValide(mauvaise), mauvaise)
})

test('le message dit la tenue et le temps', () => {
  const tenue = { choix: 0, choisieLe: 1, propositions: [{ titre: 'Pull écru et chino beige' }] }
  assert.equal(annonceDe(tenue, { min: 4, max: 9, pluie: 80 }).corps, 'Pull écru et chino beige. 4 à 9 °C, pluie probable.')
  assert.equal(annonceDe(tenue, null).corps, 'Pull écru et chino beige.')
  assert.equal(annonceDe({ ...tenue, choisieLe: null }, null).titre, 'Choisis ta tenue de demain')
})

test('un choix fait pendant que l’IA réfléchit n’est jamais remplacé', async () => {
  const env = await site()
  await mettre(env, 'tenues', DEMAIN, { date: DEMAIN, items: ['disparue', 'b', 'c'], choix: 0, cree: 1, propositions: [{ items: ['disparue', 'b', 'c'], titre: 'Prévue', source: 'regles' }] })
  const choisie = { date: DEMAIN, items: ['h2', 'b', 'c'], choix: 0, cree: 1, choisieLe: 5, propositions: [{ items: ['h2', 'b', 'c'], titre: 'Choisie', source: 'regles' }] }
  await env.BASE.prepare("UPDATE documents SET donnees = json_set(donnees, '$.propre', 'p', '$.img', 'p', '$.rendu', 'fait') WHERE collection = 'vetements'").bind().run()
  await preparerSoir({ ...env, AI: {} }, VINGT_HEURES, async () => {
    await env.BASE.prepare("UPDATE documents SET donnees = ? WHERE collection = 'tenues'").bind(JSON.stringify(choisie)).run()
    return false
  })
  assert.deepEqual(await lire(env, 'tenues', DEMAIN), choisie)
})

test('composée sans météo, une tenue est revue quand le grand froid s’annonce', async () => {
  const env = await site()
  await mettre(env, 'meteo', DEMAIN, { min: -8, max: -3, pluie: 90, vent: 0, origine: 'main' })
  await mettre(env, 'tenues', DEMAIN, { date: DEMAIN, items: ['h', 'b', 'c'], choix: 0, temps: null, propositions: [{ items: ['h', 'b', 'c'], titre: 'Prévue', source: 'regles' }] })
  await preparerSoir(env, VINGT_HEURES, async () => false)
  assert.notEqual((await lire(env, 'tenues', DEMAIN)).propositions[0].titre, 'Prévue')
})

test('des documents abîmés ne privent pas de la notification, une pièce absente est signalée', async () => {
  const env = await site()
  for (const c of ['refus', 'looks']) await mettre(env, c, 'abime', {})
  await mettre(env, 'reglages', 'profil', { heureSoir: '20', ville: null, style: null })
  await mettre(env, 'plans', DEMAIN, { note: null })
  assert.match(await preparerSoir(env, VINGT_HEURES, async () => false), /^prête/)
  assert.equal(annonceDe({ choisieLe: 1, propositions: [{ titre: 'X' }] }, null, false).titre, 'Une pièce de ta tenue manque')
})
