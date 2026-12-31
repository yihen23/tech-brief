import { plainText } from './text.js'

/** Finds the picture an outlet sent with its report. When in doubt there is no picture, never a stand-in. */

/** Picture libraries sell the same photo to anyone, so it doesn't show the event. */
const LIBRARY = /dreamstime|shutterstock|i-?stock|getty|adobe-?stock|depositphotos|alamy|123rf|unsplash|pexels|pixabay|freepik|stock-?(photo|image)|\bstock\b|\/stk\d/i
const GENERATED = /\bai[- ]?generated|generated (by|with|using) (ai|chatgpt|gemini|grok)|midjourney|dall-?e\b|chatgpt[- ]image|stable[- ]?diffusion|gemini[-_ ]generated/i
const DRAWN = /illustrat|cartoon|styli[sz]ed|clip-?art|\bicons?\b/i
const NOT_A_PICTURE = /\.(svg|gif)(\?|$)|gravatar|\/emoji\/|feedburner|\/pixel|doubleclick|stats\.wp|[-_/]logo|banner|spacer|favicon|\.mp4|\.mp3/i

const list = value => value === undefined || value === '' ? [] : [value].flat()
const textOf = node => typeof node === 'object' ? node['#text'] ?? '' : node ?? ''
const attribute = (tag, name) => plainText(tag.match(new RegExp(`\\s${name}\\s*=\\s*("[^"]*"|'[^']*')`, 'i'))?.[1].slice(1, -1) ?? '')

const inHtml = html => {
  const text = String(html ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  return [...text.matchAll(/<img\b[^>]*>/gi)].map(({ 0: tag, index }) => {
    const rest = text.slice(index + tag.length, index + tag.length + 3000)
    const caption = rest.match(/^(?:(?!<img|<\/figure>|<\/p>\s*<p)[\s\S])*?<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1]
    return { url: attribute(tag, 'src'), alt: attribute(tag, 'alt'), caption: plainText(caption), width: Number(attribute(tag, 'width')) || null }
  })
}
const attached = entry => [...list(entry.group?.content), ...list(entry.content), ...list(entry.enclosure), ...list(entry.thumbnail), ...list(entry.group?.thumbnail)]
  .filter(node => node?.['@url'] && !/^(video|audio|application)/.test(node['@type'] ?? node['@medium'] ?? ''))
  .map(node => ({
    url: plainText(node['@url']), width: Number(node['@width']) || null, alt: '',
    caption: plainText(textOf(list(node.description ?? entry.group?.description)[0])),
    credit: plainText(textOf(list(node.credit ?? entry.credit)[0]))
  }))

/** Some sites wrap the original address in base64, which would hide a name such as "GettyImages-123.jpg". */
const unwrapped = path => path.split('/').filter(part => /^[\w-]{24,}(=*)(\.\w+)?$/.test(part)).map(part => Buffer.from(part.replace(/\.\w+$/, ''), 'base64url').toString('latin1')).join(' ')

const isGenuine = ({ url, alt = '', caption = '', credit = '', width }) => {
  let name
  try {
    const address = new URL(url)
    if (address.protocol !== 'https:') return false
    const path = decodeURIComponent(address.pathname)
    name = `${path}${decodeURIComponent(address.search)} ${unwrapped(path)}`
  } catch { return false }
  const all = [name, alt, caption, credit].join(' ')
  return !(width && width < 200) && !NOT_A_PICTURE.test(name) && ![LIBRARY, GENERATED, DRAWN].some(pattern => pattern.test(all))
}

/** Only the first picture counts: a later one may show something else than the report is about. */
export const pictureOf = (entry, ...html) => {
  const [first] = [...attached(entry), ...html.flatMap(inHtml)].filter(({ url, width }) => url && !NOT_A_PICTURE.test(url) && !(width && width < 200))
  if (!first || !isGenuine(first)) return null
  const { url, alt, caption, credit } = first
  return { url, alt: alt ?? '', caption: [caption, credit].filter(Boolean).join(' Credit: ') }
}
