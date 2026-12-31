// Prévision gratuite d'Open-Meteo, sans compte. Seule la ville est envoyée.
import { cleDate, ecartJours, normaliserMeteo } from './moteur.js'

const VILLES = 'https://geocoding-api.open-meteo.com/v1/search'
const PREVISIONS = 'https://api.open-meteo.com/v1/forecast'
const ARCHIVES = 'https://archive-api.open-meteo.com/v1/archive'
const PLUIE_MARQUEE = 1 // mm dans la journée
const PLUIE_PROBABLE = 70
const CIELS = [[0, 'ciel dégagé'], [2, 'quelques nuages'], [3, 'ciel couvert'], [48, 'brouillard'], [57, 'bruine'], [67, 'pluie'], [77, 'neige'], [82, 'averses'], [86, 'averses de neige'], [99, 'orages']]

export const ciel = code => (Number.isFinite(code) ? CIELS.find(([max]) => code <= max)?.[1] ?? '' : '')

async function lire(adresse, parametres) {
  let reponse
  try { reponse = await fetch(`${adresse}?${new URLSearchParams(parametres)}`) } catch { throw { code: 'meteo' } }
  if (!reponse.ok) throw { code: 'meteo' }
  return reponse.json()
}

export function lirePrevision(donnees, date) {
  const j = donnees?.daily
  const i = j?.time?.indexOf(date) ?? -1
  if (i < 0) return null
  return normaliserMeteo({
    min: j.temperature_2m_min?.[i], max: j.temperature_2m_max?.[i], pluie: j.precipitation_probability_max?.[i] ?? (j.precipitation_sum?.[i] >= PLUIE_MARQUEE ? PLUIE_PROBABLE : 0),
    vent: j.wind_speed_10m_max?.[i], resume: ciel(j.weather_code?.[i]),
  })
}

const JOURS_PREVUS = 15 // au-delà, il n'y a pas de prévision : on regarde le même jour l'an dernier
const CHAMPS = 'temperature_2m_max,temperature_2m_min,wind_speed_10m_max,weather_code'
const anDernier = date => `${Number(date.slice(0, 4)) - 1}${date.slice(4).replace('-02-29', '-02-28')}`

async function situer(ville) {
  const [nom, pays] = ville.split(',').map(t => t.trim())
  const { results = [] } = await lire(VILLES, { name: nom, count: 10, language: 'fr' })
  const lieu = (pays && results.find(r => r.country?.toLowerCase() === pays.toLowerCase())) || results[0]
  if (!lieu) throw { code: 'ville_inconnue' }
  return lieu
}

/** La météo de plusieurs jours. `estimee` : trop loin pour une prévision, c'est le temps de l'an dernier. */
export async function chercherMeteos(ville, dates, aujourdhui = cleDate(new Date())) {
  const lieu = await situer(ville)
  const estimee = ecartJours(aujourdhui, dates.at(-1)) > JOURS_PREVUS
  const jourLu = estimee ? anDernier : date => date
  const donnees = await lire(estimee ? ARCHIVES : PREVISIONS, {
    latitude: lieu.latitude, longitude: lieu.longitude, timezone: 'auto', start_date: jourLu(dates[0]), end_date: jourLu(dates.at(-1)),
    daily: `${CHAMPS},${estimee ? 'precipitation_sum' : 'precipitation_probability_max'}`,
  })
  const jours = dates.map(date => ({ date, meteo: lirePrevision(donnees, jourLu(date)) })).filter(j => j.meteo)
    .map(j => ({ ...j, meteo: { ...j.meteo, sources: ['https://open-meteo.com/'], origine: 'web' } }))
  return { lieu: [lieu.name, lieu.country].filter(Boolean).join(', '), estimee, jours }
}

export const chercherMeteo = async (ville, date) => (await chercherMeteos(ville, [date])).jours[0]?.meteo ?? null
