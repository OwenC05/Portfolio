import type { DimmedPlace } from './dimmed'

const FORM_FADE_MS = 180

/** Only the real button handles input. Its outgoing glass and lettering ride
 * the same transform until the incoming form has finished fading in. */
export function fadeCardForm(card: HTMLElement, previous: DimmedPlace) {
  const face = card.querySelector('button')!
  const doc = card.ownerDocument
  const glass = doc.createElement('li')
  glass.className = card.className
  glass.inert = true
  glass.setAttribute('aria-hidden', 'true')
  glass.style.pointerEvents = 'none'
  glass.style.transform = card.style.transform
  glass.dataset.dimmed = 'true'
  glass.dataset.dimmedPlace = previous
  if (card.dataset.cited) glass.dataset.cited = card.dataset.cited
  const lettering = doc.createElement('span')
  lettering.className = face.className
  for (const label of Array.from(face.children)) lettering.appendChild(label.cloneNode(true))
  glass.appendChild(lettering)
  card.before(glass)
  const outgoing = glass.animate([{}, { opacity: 0 }], { duration: FORM_FADE_MS, id: 'passage-form-out' })
  const incoming = card.animate([{ opacity: 0 }, {}], { duration: FORM_FADE_MS, id: 'passage-form-in' })
  outgoing.onfinish = () => glass.remove()
  return { glass, cancel() { outgoing.cancel(); incoming.cancel(); glass.remove() } }
}
