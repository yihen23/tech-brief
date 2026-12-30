import { classify } from './classify.js'
import { fetchFeeds } from './fetch-feeds.js'
import { buildStories } from './stories.js'

/** The point of the site is to stay out of these, so a story never links there. */
const SOCIAL = /(^|\.)(x|twitter|reddit|facebook|instagram|tiktok|threads|youtube|linkedin|snapchat)\.(com|net)$|(^|\.)(youtu\.be|redd\.it|t\.co|bsky\.app|mastodon\.social|news\.ycombinator\.com)$/
const isSocial = item => SOCIAL.test(new URL(item.url).hostname)

const weightOf = (source, topic) => (topic === 'models' ? source.launchWeight : undefined) ?? source.weight ?? 1
const publisherOf = (item, source) => source.via ? new URL(item.url).hostname.replace(/^www\./, '') : source.name

/** Some sites send a description of the story's picture in place of a summary. */
const withoutPictureText = (item, source) => source.summary === false ? { ...item, summary: '' } : item

const newestOf = items => items.map(item => item.publishedAt).filter(Boolean).sort().at(-1) ?? null

/** Sorts a story from an earlier update again, so a better rule also cleans up what is already on the page. */
const sortAgain = (story, sources, now) => {
  const source = sources.find(({ name, via }) => name === story.publisher && !via)
  if (!source) return [story]
  const place = classify(story, source, now)
  return place ? [{ ...withoutPictureText(story, source), topic: place.topic, weight: weightOf(source, place.topic) }] : []
}

/** Reads every source and returns the data the website shows. Throws only when nothing at all could be read. */
export const runUpdate = async (sources, { now = new Date(), previous = null, ...options } = {}) => {
  const results = await fetchFeeds(sources.filter(source => source.enabled !== false), options)
  if (results.every(result => result.error)) throw new Error('No source could be read')
  const items = results.flatMap(({ source, items }) => items.flatMap(item => {
    const place = isSocial(item) ? null : classify(item, source, now)
    return place ? [{ ...withoutPictureText(item, source), ...place, publisher: publisherOf(item, source), weight: weightOf(source, place.topic) }] : []
  }))
  return {
    generatedAt: now.toISOString(),
    sources: results.map(({ source, items, error }) => ({ id: source.id, name: source.name, homepage: source.homepage, ok: !error, count: items.length, newest: newestOf(items), ...(error && { error }) })),
    stories: buildStories(items, { now, previous: (previous?.stories ?? []).flatMap(story => sortAgain(story, sources, now)) })
  }
}
