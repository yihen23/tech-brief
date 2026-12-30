import { classify } from './classify.js'
import { fetchFeeds } from './fetch-feeds.js'
import { buildStories } from './stories.js'

/** The point of the site is to stay out of these, so a story never links there. */
const SOCIAL = /(^|\.)(x|twitter|reddit|facebook|instagram|tiktok|threads|youtube|linkedin|snapchat)\.(com|net)$|(^|\.)(youtu\.be|redd\.it|t\.co|bsky\.app|mastodon\.social|news\.ycombinator\.com)$/
const isSocial = item => SOCIAL.test(new URL(item.url).hostname)

const weightOf = (source, topic) => (topic === 'models' ? source.launchWeight : undefined) ?? source.weight ?? 1
const publisherOf = (item, source) => source.via ? new URL(item.url).hostname.replace(/^www\./, '') : source.name

/** Reads every source and returns the data the website shows. Throws only when nothing at all could be read. */
export const runUpdate = async (sources, { now = new Date(), previous = null, ...options } = {}) => {
  const results = await fetchFeeds(sources.filter(source => source.enabled !== false), options)
  if (results.every(result => result.error)) throw new Error('No source could be read')
  const items = results.flatMap(({ source, items }) => items.flatMap(item => {
    const place = isSocial(item) ? null : classify(item, source, now)
    return place ? [{ ...item, ...place, publisher: publisherOf(item, source), weight: weightOf(source, place.topic) }] : []
  }))
  return {
    generatedAt: now.toISOString(),
    sources: results.map(({ source, items, error }) => ({ id: source.id, name: source.name, homepage: source.homepage, ok: !error, count: items.length, ...(error && { error }) })),
    stories: buildStories(items, { now, previous: previous?.stories ?? [] })
  }
}
