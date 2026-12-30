import { parseFeed } from './parse-feed.js'

const DEFAULTS = { timeout: 20_000, retryDelay: 5_000, pause: 1_000, maxBytes: 8_000_000 }
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; TechBrief/1.0; feed reader)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' }
const wait = ms => new Promise(done => setTimeout(done, ms))

const readText = async (response, maxBytes) => {
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > maxBytes) throw new Error('The feed is too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

const request = async (source, { timeout, maxBytes }) => {
  try {
    const response = await fetch(source.url, { headers: HEADERS, signal: AbortSignal.timeout(timeout) })
    if (!response.ok) {
      await response.body?.cancel()
      throw Object.assign(new Error(`The site answered with error ${response.status}`), { temporary: response.status === 429 || response.status >= 500 })
    }
    return await readText(response, maxBytes)
  } catch (error) {
    if (error.name === 'TimeoutError') throw Object.assign(new Error('The site took too long to answer'), { temporary: true })
    if (error instanceof TypeError) throw Object.assign(new Error('The site could not be reached'), { temporary: true })
    throw error
  }
}

/** Tries a site that is down for a moment up to four times. Each wait is three times the last, about a minute in all. */
export const fetchFeed = async (source, options = {}) => {
  const settings = { ...DEFAULTS, ...options }
  for (const factor of [1, 3, 9]) {
    try {
      return parseFeed(await request(source, settings))
    } catch (error) {
      if (!error.temporary) throw error
      await wait(settings.retryDelay * factor)
    }
  }
  return parseFeed(await request(source, settings))
}

/** Different sites are read at the same time; feeds from one site are read in turn, to be polite. */
export const fetchFeeds = async (sources, options = {}) => {
  const { pause } = { ...DEFAULTS, ...options }
  const byHost = Object.values(Object.groupBy(sources, source => new URL(source.url).host))
  const results = await Promise.all(byHost.map(async group => {
    const done = []
    for (const source of group) {
      if (done.length) await wait(pause)
      done.push(await fetchFeed(source, options).then(items => ({ source, items }), error => ({ source, items: [], error: error.message })))
    }
    return done
  }))
  const order = new Map(sources.map((source, index) => [source.id, index]))
  return results.flat().sort((a, b) => order.get(a.source.id) - order.get(b.source.id))
}
