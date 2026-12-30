import { XMLParser } from 'fast-xml-parser'
import { plainText, shorten } from './text.js'

const SUMMARY_LENGTH = 220
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false, processEntities: false, removeNSPrefix: true })

const list = value => value === undefined || value === '' ? [] : [value].flat()
const textOf = node => {
  const first = list(node)[0]
  return typeof first === 'object' ? first['#text'] ?? '' : first ?? ''
}
const webUrl = value => {
  try {
    const url = new URL(plainText(value))
    return /^https?:$/.test(url.protocol) ? url.href : null
  } catch { return null }
}

const linkOf = entry => {
  const links = list(entry.link)
  const chosen = links.find(l => l['@rel'] === 'alternate') ?? links.find(l => typeof l === 'string' || !l['@rel']) ?? links[0]
  return webUrl(chosen?.['@href'] ?? textOf(chosen)) ?? webUrl(textOf(entry.guid)) ?? webUrl(textOf(entry.id))
}
const dateOf = entry => {
  const time = Date.parse(textOf(entry.pubDate) || textOf(entry.published) || textOf(entry.date) || textOf(entry.updated))
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}
/** Hacker News items carry a list of links and a vote count in place of a summary. */
const describe = entry => {
  const text = plainText(textOf(entry.description) || textOf(entry.summary) || textOf(entry.encoded) || textOf(entry.content))
  if (text.includes('Comments URL:')) return { summary: '', points: Number(text.match(/Points: (\d+)/)?.[1] ?? 0) }
  return { summary: shorten(text.replace(/\s*The post .{1,300} appeared first on .*$|\s*\bmore…$/, ''), SUMMARY_LENGTH), points: 0 }
}

/** Reads RSS, Atom or RDF. Throws when the text is not a feed, for example a "prove you are human" page. */
export const parseFeed = xml => {
  let doc
  try { doc = parser.parse(xml) } catch { doc = {} }
  const root = doc.rss?.channel ?? doc.feed ?? doc.RDF
  if (root === undefined) throw new Error('This address is not a news feed')
  return list(root.item ?? root.entry).flatMap(entry => {
    const title = plainText(textOf(entry.title))
    const url = linkOf(entry)
    return title && url ? [{ title, url, publishedAt: dateOf(entry), ...describe(entry) }] : []
  })
}
