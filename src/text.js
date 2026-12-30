const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', deg: '°', euro: '€', pound: '£' }

const decode = text => text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, code) => {
  if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole
  const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1))
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : ''
})

/** Turns feed HTML into one line of plain text. Feeds often escape twice, hence the second decode. */
export const plainText = html => decode(decode(String(html ?? '')
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' '))
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<\/?[a-z!][^>]*>/gi, ' '))
  .replace(/\s+/g, ' ')
  .replace(/ ([.,;:!?])/g, '$1')
  .trim()

export const shorten = (text, max) => text.length <= max ? text
  : text.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max).replace(/[\s.,;:–—-]+$/, '') + '…'
