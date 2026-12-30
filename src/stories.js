import { createHash } from 'node:crypto'

const HOUR = 3_600_000
const KEEP_FOR = 7 * 24 * HOUR
const SAME_EVENT_WITHIN = 72 * HOUR
const TRACKING = /^(utm_\w+|fbclid|gclid|mc_\w+|ref|ref_src|source|cmpid)$/i
const FILLER = new Set('a an the and or of to in on for with from by at as is are was be its it this that first after new over into will has have says how why'.split(' '))

export const canonicalUrl = address => {
  const url = new URL(address)
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key)
  url.searchParams.sort()
  return url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/+$/, '') + url.search
}

const wordsOf = title => new Set(title.toLowerCase().replace(/['’]s\b/g, '').match(/[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*/gu)
  ?.filter(word => !FILLER.has(word)).map(word => word.length > 4 ? word.replace(/s$/, '') : word))
const numbersIn = words => [...words].filter(word => /\d/.test(word))

/** Routine headlines ("Group 10-12", "Group 10-14") differ only by a number, so clashing numbers mean separate events. */
const sameHeadline = (a, b) => {
  const onlyA = numbersIn(a).some(n => !b.has(n))
  const onlyB = numbersIn(b).some(n => !a.has(n))
  if (onlyA && onlyB) return false
  const shared = [...a].filter(word => b.has(word)).length
  return shared >= 3 && shared / (a.size + b.size - shared) >= 0.6
}

const outletsOf = story => [{ name: story.publisher, url: story.url }, ...story.also]
const isSame = (story, item) => {
  if (story.addresses.has(item.address)) return true
  return !outletsOf(story).some(outlet => outlet.name === item.publisher)
    && Math.abs(Date.parse(story.publishedAt) - Date.parse(item.publishedAt)) <= SAME_EVENT_WITHIN
    && sameHeadline(story.words, item.words)
}

/** Votes help a reported story rise, but are capped so that a popular post alone stays below real reporting. */
const scoreOf = ({ weight, points, also }) =>
  Math.round(10 * (weight + 2 * Math.min(also.length, 3) + Math.min(Math.log10(points || 1) / 2, 1.5))) / 10

const prepare = (item, now) => {
  const published = Math.min(Date.parse(item.publishedAt ?? now), now)
  return { ...item, publishedAt: new Date(published).toISOString(), also: item.also ?? [], words: wordsOf(item.title), address: canonicalUrl(item.url) }
}

const merge = (story, item) => {
  const [lead, other] = item.weight > story.weight ? [item, story] : [story, item]
  const seen = new Set([lead.publisher])
  const also = [...outletsOf(lead), ...outletsOf(other)].filter(({ name }) => !seen.has(name) && seen.add(name))
  return {
    ...lead, id: story.id, also, words: story.words,
    summary: lead.summary || other.summary,
    points: Math.max(story.points, item.points),
    publishedAt: story.publishedAt < item.publishedAt ? story.publishedAt : item.publishedAt,
    companies: [...new Set([...lead.companies, ...other.companies])],
    addresses: new Set([...story.addresses, item.address])
  }
}

/** Joins new items with the stories already known, so each event appears once and keeps its id between updates. */
export const buildStories = (items, { now, previous = [] }) => {
  const isRecent = story => now - Date.parse(story.publishedAt) <= KEEP_FOR
  const stories = []
  // Some feeds list years of posts, so old ones go before the pairwise comparison, not after it.
  for (const item of [...previous, ...items].map(raw => prepare(raw, now)).filter(isRecent)) {
    const match = stories.findIndex(story => isSame(story, item))
    if (match >= 0) stories[match] = merge(stories[match], item)
    else {
      const addresses = new Set([item.address, ...item.also.map(outlet => canonicalUrl(outlet.url))])
      stories.push({ ...item, id: item.id ?? createHash('sha256').update(item.address).digest('hex').slice(0, 12), addresses })
    }
  }
  return stories
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id))
    .map(story => ({
      id: story.id, title: story.title, url: story.url, summary: story.summary, topic: story.topic, companies: story.companies,
      publisher: story.publisher, publishedAt: story.publishedAt, also: story.also, weight: story.weight, points: story.points, score: scoreOf(story)
    }))
}
