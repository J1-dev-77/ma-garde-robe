import test from 'node:test'
import assert from 'node:assert/strict'
import { associer, messageErreur } from '../public/js/ia.js'
import { lireJson, typeImage } from '../public/js/serveur.js'
import { consignePropre, formatPour } from '../public/js/consignes.js'

test('associe chaque étiquette à sa photo même si l’IA en saute une', () => {
  const fiches = associer([{ photo: 1, nom: 'A' }, { photo: 3, nom: 'C' }], 3)
  assert.deepEqual(fiches.map(f => f?.nom ?? null), ['A', null, 'C'])
})
test('sans numéro de photo, n’accepte que le compte exact', () => {
  assert.deepEqual(associer([{ nom: 'A' }], 2), [null, null])
  assert.equal(associer({ nom: 'A' }, 1)[0].nom, 'A')
})
test('lit le JSON entouré de texte, refuse le reste', () => {
  assert.deepEqual(lireJson('Voici :\n```json\n[{"a":1}]\n```'), [{ a: 1 }])
  assert.throws(() => lireJson('désolé'), { code: 'invalid_json' })
  assert.match(messageErreur({ code: 'quota_du_jour' }), /quota gratuit/)
})
test('reconnaît le format de l’image reçue', () => {
  assert.equal(typeImage('iVBORw0'), 'image/png')
  assert.equal(typeImage('/9j/4AAQ'), 'image/jpeg')
})
test('la consigne ne nomme pas ce qu’il ne faut pas dessiner', () => {
  assert.doesNotMatch(consignePropre({ nom: 'Pull', cat: 'maille', couleurs: ['blanc'] }), /pocket|logo|label|hanger|button|body|person|mannequin/i)
})
test('le format suit la catégorie', () => {
  assert.equal(formatPour({ cat: 'accessoire' }), '1:1')
  assert.equal(formatPour({ cat: 'bas' }), '3:4')
})
test('les chaussures sont demandées une par une, de profil', () => {
  const c = consignePropre({ nom: 'Baskets', cat: 'chaussures', couleurs: ['bleu'] })
  assert.match(c, /one single shoe in strict side profile/)
  assert.doesNotMatch(c, /ironed|Top-down/)
  assert.equal(formatPour({ cat: 'chaussures' }), '1:1')
})
