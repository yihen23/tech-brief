import { createHash } from 'node:crypto'
import { subjectWordsIn } from './classify.js'

const HOUR = 3_600_000
const KEEP_FOR = 7 * 24 * HOUR
const SAME_EVENT_WITHIN = 72 * HOUR
const TRACKING = /^(utm_\w+|fbclid|gclid|mc_\w+|ref|ref_src|source|cmpid)$/i
const FILLER = new Set('a an the and or of to in on for with from by at as is are was be its it this that first after new over into will has have says how why but not you your he his she her they their we our i than then when where which who what can could would should may just now more most very up out off about all some say said report reports reported reportedly'.split(' '))

export const canonicalUrl = address => {
  const url = new URL(address)
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key)
  url.searchParams.sort()
  return url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/+$/, '') + url.search
}

const wordsOf = title => new Set(title.toLowerCase().replace(/['’]s\b/g, '').match(/[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*/gu)
  ?.filter(word => !FILLER.has(word)).map(word => word.length > 4 ? word.replace(/s$/, '') : word))
const ORDINALS = new Set('second third fourth fifth sixth seventh eighth ninth tenth'.split(' '))
/** "3.7M" and "3.7 million" are the same number. */
const numbersIn = words => new Set([...words].filter(word => /\d/.test(word) || ORDINALS.has(word)).map(word => word.replace(/^(\d[\d.]*)(k|m|bn?|tn?)$/, '$1')))

/** Routine headlines ("Group 10-12", "Group 10-14") differ only by a number, so clashing numbers mean separate events. */
const numbersClash = (a, b) => {
  const [inA, inB] = [numbersIn(a), numbersIn(b)]
  return [...inA].some(n => !inB.has(n)) && [...inB].some(n => !inA.has(n))
}

const sharedBy = (a, b) => [...a].filter(word => b.has(word))
const overlapOf = (a, b) => {
  const shared = sharedBy(a, b).length
  return shared / (a.size + b.size - shared || 1)
}
const sameHeadline = (a, b) => sharedBy(a, b).length >= 3 && overlapOf(a, b) >= 0.6

/** Names in a headline. When Every Word Starts Like This, capitals say nothing and there are none to find. */
const namesIn = title => {
  const long = title.match(/\p{L}{4,}/gu) ?? []
  const capitals = title.match(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{N}-]*/gu) ?? []
  return long.filter(word => /^\p{Lu}/u.test(word)).length > 0.7 * long.length ? new Set() : wordsOf(capitals.join(' '))
}
/** "Texas approves battery project", "Arizona approves battery project": another name in each headline. */
const namesClash = (a, b) => [...a.names].some(name => !b.words.has(name)) && [...b.names].some(name => !a.words.has(name))
/** Near-identical headlines that name another place, company or number are routine news about separate events. */
const isRoutinePair = (a, b) => overlapOf(a.words, b.words) >= 0.5 && (numbersClash(a.words, b.words) || namesClash(a, b))

/** The address often repeats the original headline, which helps when a report comes without a summary. */
const slugOf = address => new URL(address).pathname.split('/').filter(part => part.includes('-')).map(part => part.replace(/\.\w+$/, '')).join(' ').replace(/[-_.]/g, ' ')

/** Everything a report says about its event, with word endings removed. Bare numbers say too little without their unit. */
const termsOf = text => new Set([...wordsOf(text)]
  .flatMap(word => /^\d/.test(word) ? word : word.split(/[-.]/))
  .map(word => word.length > 4 ? word.replace(/(ing|ed|es|s)$/, '') : word)
  .filter(word => word.length > 1 && !/^[\d.-]+$/.test(word) && !FILLER.has(word)))

const MIN_SHARED_TERMS = 3
/** Of those, how many must tell what happened, not just which company, product or field it is about. */
const MIN_SHARED_FACTS = 2
const MIN_LIKENESS = 0.18

/** Compares reports by the terms they share, where a term that few stories use ("Alexandr") counts far more than a common one ("AI"). */
const likenessIn = reports => {
  const uses = new Map()
  for (const { terms } of reports) for (const term of terms) uses.set(term, (uses.get(term) ?? 0) + 1)
  const weigh = terms => [...terms].reduce((sum, term) => sum + Math.log(1 + reports.length / (uses.get(term) ?? 1)) ** 2, 0)
  return (a, b) => {
    const shared = sharedBy(a.terms, b.terms)
    if (shared.length < MIN_SHARED_TERMS || sharedBy(a.facts, b.facts).length < MIN_SHARED_FACTS) return 0
    return weigh(shared) / Math.sqrt(weigh(a.terms) * weigh(b.terms))
  }
}

/** An outlet goes by several names ("The Verge" in its own feed, "theverge.com" on Hacker News), so its address tells it apart. */
const hostOf = address => new URL(address).hostname.replace(/^www\./, '')
const outletsOf = story => [{ name: story.publisher, url: story.url }, ...story.also]
const hostsOf = story => outletsOf(story).map(outlet => hostOf(outlet.url))

/** How sure it is that two stories tell of one event, from 0 (not the same) to 1. */
const matchOf = (story, item, likeness) => {
  if (hostsOf(item).some(host => hostsOf(story).includes(host))) return 0
  if (Math.abs(Date.parse(story.publishedAt) - Date.parse(item.publishedAt)) > SAME_EVENT_WITHIN) return 0
  const pairs = story.reports.flatMap(a => item.reports.map(b => [a, b]))
  // One such pair is enough to refuse, or a third story could still bring the two together.
  if (pairs.some(([a, b]) => isRoutinePair(a, b))) return 0
  return Math.max(...pairs.map(([a, b]) => {
    if (sameHeadline(a.words, b.words)) return 1
    const alike = numbersClash(a.words, b.words) ? 0 : likeness(a, b)
    return alike >= MIN_LIKENESS ? alike : 0
  }))
}

const findMatch = (stories, item, likeness) => {
  // The same address always wins, or a story known from earlier could be pulled into a similar one.
  const known = stories.findIndex(story => [...item.addresses].some(address => story.addresses.has(address)))
  if (known >= 0) return known
  const matches = stories.map(story => matchOf(story, item, likeness))
  const best = Math.max(0, ...matches)
  return best > 0 ? matches.indexOf(best) : -1
}

/** Votes help a reported story rise, but are capped so that a popular post alone stays below real reporting. */
const scoreOf = ({ weight, points, also }) =>
  Math.round(10 * (weight + 2 * Math.min(also.length, 3) + Math.min(Math.log10(points || 1) / 2, 1.5))) / 10

const reportOf = (title, text) => {
  const terms = termsOf(text)
  const subject = termsOf(subjectWordsIn(text))
  return { words: wordsOf(title), names: namesIn(title), terms, facts: new Set([...terms].filter(term => !subject.has(term))) }
}

const prepare = (item, now) => {
  const published = Math.min(Date.parse(item.publishedAt ?? now), now)
  const also = (item.also ?? []).filter(outlet => hostOf(outlet.url) !== hostOf(item.url))
  return {
    ...item, also, publishedAt: new Date(published).toISOString(),
    addresses: new Set([item, ...also].map(({ url }) => canonicalUrl(url))),
    // Only the main outlet's headline is kept between updates; the others are known by their address.
    reports: [
      reportOf(item.title, `${item.title} ${slugOf(item.url)} ${item.summary ?? ''}`),
      ...also.map(({ url }) => reportOf('', slugOf(url)))
    ]
  }
}

const merge = (story, item) => {
  const [lead, other] = item.weight > story.weight ? [item, story] : [story, item]
  const seen = new Set([hostOf(lead.url)])
  const also = [...outletsOf(lead), ...outletsOf(other)].filter(({ url }) => !seen.has(hostOf(url)) && seen.add(hostOf(url)))
  // Key points and picture belong to one report, so they never pass to another outlet's.
  const brief = [item, story].find(({ url, brief }) => brief && canonicalUrl(url) === canonicalUrl(lead.url))?.brief
  return {
    ...lead, id: story.id, also, brief, reports: [...story.reports, ...item.reports],
    summary: lead.summary || other.summary,
    points: Math.max(story.points, item.points),
    publishedAt: story.publishedAt < item.publishedAt ? story.publishedAt : item.publishedAt,
    companies: [...new Set([...lead.companies, ...other.companies])],
    addresses: new Set([...story.addresses, ...item.addresses])
  }
}

/** Joins new items with the stories already known, so each event appears once and keeps its id between updates. */
export const buildStories = (items, { now, previous = [] }) => {
  const isRecent = story => now - Date.parse(story.publishedAt) <= KEEP_FOR
  const stories = []
  // Some feeds list years of posts, so old ones go before the pairwise comparison, not after it.
  const recent = [...previous, ...items].map(raw => prepare(raw, now)).filter(isRecent)
  // A story still in its feed arrives twice, from the feed and from the last update, but is one use of its words.
  const likeness = likenessIn([...new Map(recent.map(item => [canonicalUrl(item.url), item.reports[0]])).values()])
  for (const item of recent) {
    const match = findMatch(stories, item, likeness)
    if (match >= 0) stories[match] = merge(stories[match], item)
    else stories.push({ ...item, id: item.id ?? createHash('sha256').update(canonicalUrl(item.url)).digest('hex').slice(0, 12) })
  }
  return stories
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id))
    .map(story => ({
      id: story.id, title: story.title, url: story.url, summary: story.summary, topic: story.topic, companies: story.companies,
      publisher: story.publisher, kind: story.kind, brief: story.brief, publishedAt: story.publishedAt, also: story.also, weight: story.weight, points: story.points, score: scoreOf(story)
    }))
}
