import test from 'node:test'
import assert from 'node:assert/strict'
import { ajoutsEnCours, avancement, vueAjouts } from '../public/js/vues/ajouts.js'
import { estEnPause, prochaineRecharge } from '../public/js/quota.js'

const SOIR = new Date('2026-12-30T22:00:00Z')
const EPUISE = { jour: '2026-12-30', tout: true }
const LIBRE = { jour: '', tout: false }
const v = (id, plus = {}) => ({ id, nom: id, cat: 'veste', couleurs: [], img: 'x', rendu: 'attente', aVerifier: true, ajoute: 1, ...plus })
const ecran = (plus = {}) => vueAjouts({ ia: true, envois: 0, pause: LIBRE, vetements: [], enPreparation: [], ...plus }, SOIR)

test('le quota se recharge à minuit UTC et la pause s’arrête là', () => {
  assert.equal(prochaineRecharge(SOIR).toISOString(), '2026-12-31T00:00:00.000Z')
  assert.equal(estEnPause(EPUISE, SOIR), true)
  assert.equal(estEnPause(EPUISE, new Date('2026-12-31T00:00:01Z')), false)
})

test('chaque état dit l’étape franchie et ce qui se passe', () => {
  assert.equal(avancement(v('a'), { pause: LIBRE, maintenant: SOIR }).faites, 1)
  assert.match(avancement(v('a'), { pause: EPUISE, maintenant: SOIR }).texte, /^Reprend après \d+ h/)
  assert.match(avancement(v('a', { rendu: 'encours' }), { pause: LIBRE }).texte, /Reconnaissance/)
  const image = avancement(v('a', { rendu: 'encours', aVerifier: false }), { pause: LIBRE })
  assert.deepEqual([image.faites, image.active], [2, true])
  assert.match(avancement(v('a', { rendu: 'echec', renduErreur: 'fond' }), { pause: LIBRE }).texte, /Raté : fond/)
})

test('les ratées d’abord, les finies jamais', () => {
  const liste = [v('file', { ajoute: 2 }), v('fini', { rendu: 'fait' }), v('avant', { ajoute: 1 }), v('rate', { rendu: 'echec' }), v('cours', { rendu: 'encours' }), v('ancienne', { rendu: undefined })]
  assert.deepEqual(ajoutsEnCours(liste).map(x => x.id), ['rate', 'cours', 'avant', 'file'])
})

test('l’écran résume, et protège les textes', () => {
  assert.match(ecran({ enPreparation: [v('a'), v('b')], pause: EPUISE }), /2 pièces à finir\..*épuisée/s)
  assert.match(ecran(), /Tout est prêt/)
  assert.doesNotMatch(ecran({ envois: 2 }), /Tout est prêt/)
  assert.doesNotMatch(ecran({ enPreparation: [v('a', { nom: '<img onerror=1>', aVerifier: false })] }), /<img onerror/)
})
