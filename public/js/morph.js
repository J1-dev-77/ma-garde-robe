// Met à jour l'écran sans le reconstruire : les images ne clignotent plus, le défilement et la saisie restent en place.
const cleDe = n => (n.nodeType === Node.ELEMENT_NODE ? n.id || n.dataset?.k || '' : '')

function attributs(ancien, neuf) {
  for (const { name } of [...ancien.attributes]) if (!neuf.hasAttribute(name)) ancien.removeAttribute(name)
  for (const { name, value } of neuf.attributes) {
    if (ancien.getAttribute(name) === value) continue
    ancien.setAttribute(name, value)
    // Une valeur décidée par le site remplace la saisie ; sinon la saisie en cours est gardée.
    if (name === 'value' && 'value' in ancien && ancien !== document.activeElement) ancien.value = value
  }
}

function accorder(ancien, neuf) {
  if (ancien.nodeType !== Node.ELEMENT_NODE) {
    if (ancien.nodeValue !== neuf.nodeValue) ancien.nodeValue = neuf.nodeValue
    return
  }
  attributs(ancien, neuf)
  enfants(ancien, neuf)
}

/** Le nœud cherché suit-il `repere`, à quelques blancs près ? Il est alors déjà à sa place : le déplacer lui ferait perdre son défilement. */
function suitDePres(repere, cherche) {
  let n = repere
  while (n && n !== cherche && n.nodeType === Node.TEXT_NODE) n = n.nextSibling
  return n === cherche
}

function enfants(parent, source) {
  const attendues = new Set([...source.childNodes].map(cleDe))
  for (const n of [...parent.childNodes]) if (cleDe(n) && !attendues.has(cleDe(n))) n.remove()
  const parCle = new Map([...parent.childNodes].filter(cleDe).map(n => [cleDe(n), n]))
  let repere = parent.firstChild
  for (const neuf of [...source.childNodes]) {
    const cle = cleDe(neuf)
    const blanc = neuf.nodeType === Node.TEXT_NODE && repere && cleDe(repere) // un simple blanc ne fait pas sauter un bloc
    while (repere && !cle && !blanc && cleDe(repere)) repere = repere.nextSibling
    const trouve = cle ? parCle.get(cle) : blanc ? null : repere
    if (cle && trouve && suitDePres(repere, trouve)) repere = trouve
    if (trouve && trouve.nodeName === neuf.nodeName) {
      if (trouve === repere) repere = repere.nextSibling
      else parent.insertBefore(trouve, repere)
      accorder(trouve, neuf)
      trouve.garde = true
    } else {
      neuf.garde = true
      parent.insertBefore(neuf, repere)
    }
  }
  for (const n of [...parent.childNodes]) { if (n.garde) delete n.garde; else n.remove() }
}

export function morph(cible, html) {
  const modele = document.createElement('template')
  modele.innerHTML = html
  enfants(cible, modele.content)
}
