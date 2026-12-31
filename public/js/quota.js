// Le quota gratuit de l'IA se recharge chaque jour à minuit UTC.
export const PAUSE_VIDE = { jour: '', tout: false } // jour où le quota a été atteint ; `tout` : même la reconnaissance attend

export const jourQuota = (maintenant = new Date()) => maintenant.toISOString().slice(0, 10)
export const estEnPause = (pause, maintenant = new Date()) => pause.jour === jourQuota(maintenant)
export const prochaineRecharge = (maintenant = new Date()) =>
  new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate() + 1))

/** « 1 h » à Paris l'hiver, « 2 h » l'été : toujours à l'heure de l'appareil. */
export function heureRecharge(maintenant = new Date()) {
  const h = prochaineRecharge(maintenant)
  return `${h.getHours()} h${h.getMinutes() ? ` ${String(h.getMinutes()).padStart(2, '0')}` : ''}`
}
