import test from 'node:test'
import assert from 'node:assert/strict'
import { codeErreur, creerImage, demanderTexte } from '../worker/ia.js'
import { repartir, consigne } from '../public/js/planche.js'
import { possibles } from '../public/js/atelier.js'

const photo = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
const env = run => ({ MODELE_TEXTE: 't', AI: { run } })

test('envoie la consigne, la taille et les photos au modèle d’image', async () => {
  let recu
  const r = await creerImage(env(async (modele, { multipart }) => {
    recu = await new Response(multipart.body, { headers: { 'content-type': multipart.contentType } }).formData()
    return { image: modele }
  }), { modele: 'i', consigne: 'c', photos: [photo, photo], format: '1:1' })
  assert.equal(r.image, 'i')
  assert.deepEqual([...recu.keys()], ['prompt', 'width', 'height', 'input_image_0', 'input_image_1'])
  assert.equal(recu.get('width'), '1024')
})
test('distingue quota atteint, surcharge et panne', async () => {
  assert.equal(codeErreur(new Error('3036: You have used up your daily free allocation')), 'quota_du_jour')
  assert.equal(codeErreur(new Error('3040: Out of capacity')), 'surcharge')
  assert.equal((await demanderTexte(env(async () => { throw new Error('x') }), { consigne: 'c', photos: [] })).code, 'ia_indisponible')
})
const p = (id, cat) => ({ id, cat, nom: id, couleurs: ['blanc'] })
test('au-delà de 4 pièces, les moins visibles partagent une image', () => {
  const tenue = [p('chemise', 'haut'), p('pull', 'maille'), p('chino', 'bas'), p('mocassins', 'chaussures'), p('bonnet', 'accessoire')]
  assert.deepEqual(repartir(tenue).map(g => g.map(v => v.id)), [['pull'], ['chino'], ['mocassins'], ['chemise', 'bonnet']])
  assert.match(consigne(tenue), /from image 3 \("bonnet"\)/)
  assert.equal(repartir(tenue.slice(0, 4)).length, 4)
})
test('quota atteint : on reconnaît encore les pièces, sans créer d’image', () => {
  const pieces = [{ id: 1, aVerifier: true }, { id: 2 }]
  assert.equal(possibles(pieces, { jour: 'hier', tout: false }, 'j').length, 2)
  assert.deepEqual(possibles(pieces, { jour: 'j', tout: false }, 'j'), [pieces[0]])
  assert.deepEqual(possibles(pieces, { jour: 'j', tout: true }, 'j'), [])
})
