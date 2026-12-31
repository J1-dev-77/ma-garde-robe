// Appareil photo dans le site : on enchaîne les vêtements, chaque photo part aussitôt en création.
import { $ } from './etat.js'

const QUALITE = 0.92
const FORMAT = { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }
const DUREE_ECLAIR = 180
let flux = null
let prises = 0

function couper() {
  flux?.getTracks().forEach(piste => piste.stop())
  flux = null
  $('viseur').srcObject = null
}

const message = texte => { $('camera-message').textContent = texte; $('camera-message').hidden = !texte }

/** Ouvre l'appareil photo ; `secours` ouvre celui du téléphone si le navigateur ne permet pas mieux. */
export async function ouvrirCamera(secours) {
  if (!navigator.mediaDevices?.getUserMedia) { secours(); return }
  prises = 0
  $('camera').classList.remove('refusee')
  $('camera-compte').textContent = ''
  $('camera-derniere').hidden = true
  $('declencheur').disabled = true
  message('Ouverture de l’appareil photo…')
  $('camera').showModal()
  try {
    const recu = await navigator.mediaDevices.getUserMedia({ video: FORMAT, audio: false })
    if (!$('camera').open) { recu.getTracks().forEach(piste => piste.stop()); return }
    flux = recu
    $('viseur').srcObject = flux
    await $('viseur').play()
    message('')
    $('declencheur').disabled = false
  } catch (erreur) {
    console.error('appareil photo', erreur)
    couper()
    $('camera').classList.add('refusee')
    message('L’appareil photo n’est pas accessible. Autorise-le pour ce site dans ton navigateur, ou choisis des photos.')
  }
}

export async function declencher(surPhoto) {
  const { videoWidth: l, videoHeight: h } = $('viseur')
  if (!flux || !l) return
  const toile = document.createElement('canvas')
  toile.width = l
  toile.height = h
  toile.getContext('2d').drawImage($('viseur'), 0, 0)
  $('camera').classList.add('eclair')
  setTimeout(() => $('camera').classList.remove('eclair'), DUREE_ECLAIR)
  const blob = await new Promise(ok => toile.toBlob(ok, 'image/jpeg', QUALITE))
  if (!blob) { message('La photo n’a pas pu être prise. Réessaie.'); return }
  prises += 1
  $('camera-compte').textContent = `${prises} photo${prises > 1 ? 's' : ''}`
  URL.revokeObjectURL($('camera-derniere').src)
  $('camera-derniere').src = URL.createObjectURL(blob)
  $('camera-derniere').hidden = false
  surPhoto(new File([blob], `photo-${prises}.jpg`, { type: 'image/jpeg' }))
}

export const fermerCamera = () => { if ($('camera').open) $('camera').close() }
export const brancherCamera = () => $('camera').addEventListener('close', couper)
