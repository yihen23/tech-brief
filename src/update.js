import { classify } from './classify.js'
import { fetchFeeds } from './fetch-feeds.js'
import { buildStories } from './stories.js'

/** The point of the site is to stay out of these, so a story never links there. */
const SOCIAL = /(^|\.)(x|twitter|reddit|facebook|instagram|tiktok|threads|youtube|linkedin|snapchat)\.(com|net)$|(^|\.)(youtu\.be|redd\.it|t\.co|bsky\.app|mastodon\.social|news\.ycombinator\.com)$/
const isSocial = item => SOCIAL.test(new URL(item.url).hostname)

const weightOf = (source, topic) => (topic === 'models' ? source.launchWeight : undefined) ?? source.weight ?? 1
const hostOf = address => new URL(address).hostname.replace(/^www\./, '')

/** Finds the known outlet behind an address, so a link collection can't bring in a site nobody has checked. */
const outletFinder = (sources, trusted) => {
  const outlets = [...sources.filter(source => !source.via).map(({ homepage, name, kind }) => ({ host: hostOf(homepage), name, kind })), ...trusted]
  return address => outlets.find(({ host }) => hostOf(address) === host || hostOf(address).endsWith(`.${host}`))
}

/** Some sites send a description of the story's picture in place of a summary. */
const withoutPictureText = (item, source) => source.summary === false ? { ...item, summary: '', ...(item.brief && { brief: { ...item.brief, points: [], full: false } }) } : item

const newestOf = items => items.map(item => item.publishedAt).filter(Boolean).sort().at(-1) ?? null

/** Sorts a story from an earlier update again, so a better rule also cleans up what is already on the page. */
const sortAgain = (story, sources, outletOf, now) => {
  const source = sources.find(({ name, via }) => name === story.publisher && !via)
  const also = story.also.filter(({ url }) => outletOf(url))
  if (!source) {
    const outlet = outletOf(story.url)
    return outlet ? [{ ...story, also, publisher: outlet.name, kind: outlet.kind }] : []
  }
  const place = classify(story, source, now)
  return place ? [{ ...withoutPictureText(story, source), also, kind: source.kind, topic: place.topic, weight: weightOf(source, place.topic) }] : []
}

/** Reads every source and returns the data the website shows. Throws only when nothing at all could be read. */
export const runUpdate = async (sources, { now = new Date(), previous = null, trusted = [], ...options } = {}) => {
  const results = await fetchFeeds(sources.filter(source => source.enabled !== false), options)
  if (results.every(result => result.error)) throw new Error('No source could be read')
  const outletOf = outletFinder(sources, trusted)
  const items = results.flatMap(({ source, items }) => items.flatMap(item => {
    const outlet = source.via ? outletOf(item.url) : source
    const place = isSocial(item) || !outlet ? null : classify(item, source, now)
    return place ? [{ ...withoutPictureText(item, source), ...place, publisher: outlet.name, kind: outlet.kind, weight: weightOf(source, place.topic) }] : []
  }))
  return {
    generatedAt: now.toISOString(),
    sources: results.map(({ source, items, error }) => ({ id: source.id, name: source.name, homepage: source.homepage, ok: !error, count: items.length, newest: newestOf(items), ...(error && { error }) })),
    stories: buildStories(items, { now, previous: (previous?.stories ?? []).flatMap(story => sortAgain(story, sources, outletOf, now)) })
  }
}
