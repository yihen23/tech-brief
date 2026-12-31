import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { runUpdate } from '../../src/update.js'
import { fetchFeed } from '../../src/fetch-feeds.js'

const now = new Date('2026-12-30T12:00:00Z')
const feed = (title, link) => `<rss version="2.0"><channel><item><title>${title}</title><link>${link}</link>
  <pubDate>Wed, 30 Dec 2026 10:00:00 GMT</pubDate><description>Summary</description></item></channel></rss>`
let server, base, hits
const routes = {
  '/space': (q, r) => r.end(feed('SpaceX lands Starship booster', 'https://news.example/1')),
  '/hn': (q, r) => r.end(feed('Neuralink shows new implant', 'https://www.paper.example/2')),
  '/launch': (q, r) => r.end(feed('Introducing GPT-6', 'https://lab.example/1')),
  '/customer': (q, r) => r.end(feed('How Brex reviews code with Codex', 'https://lab.example/2')),
  '/tweet': (q, r) => r.end(`<rss><channel>${['https://x.com/a/1', 'https://mobile.twitter.com/a/2', 'https://old.reddit.com/r/3', 'https://www.youtube.com/watch?v=4']
    .map((url, i) => `<item><title>SpaceX post number ${i}</title><link>${url}</link></item>`).join('')}</channel></rss>`),
  '/described': (q, r) => r.end('<rss><channel><item><title>Rocket news of the month</title><link>https://news.example/5</link><description>Curved arc on light blue.</description></item></channel></rss>'),
  '/undated': (q, r) => r.end('<rss><channel><item><title>Rocket passes its test</title><link>https://news.example/7</link></item></channel></rss>'),
  '/shaky': (q, r) => { if (hits['/shaky'] < 4) { r.statusCode = 502; return r.end() } r.end(feed('Tesla opens plant', 'https://news.example/6')) },
  '/broken': (q, r) => { r.statusCode = 500; r.end() },
  '/missing': (q, r) => { r.statusCode = 404; r.end() },
  '/page': (q, r) => r.end('<html>Are you human?</html>'),
  '/slow': () => {},
  '/sleepy': (q, r) => { if (hits['/sleepy'] > 1) r.end(feed('Tesla opens plant', 'https://news.example/4')) },
  '/huge': (q, r) => r.end('x'.repeat(4000)),
  '/flaky': (q, r) => { if (hits['/flaky'] === 1) { r.statusCode = 503; return r.end() } r.end(feed('Tesla opens plant', 'https://news.example/3')) }
}
before(async () => {
  server = http.createServer((q, r) => { hits[q.url] = (hits[q.url] ?? 0) + 1; routes[q.url](q, r) })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${server.address().port}`
})
after(() => { server.closeAllConnections(); server.close() })
beforeEach(() => { hits = {} })

const source = (path, over = {}) => ({ id: path.slice(1), name: path.slice(1), url: base + path, homepage: base, topic: 'space', weight: 2, ...over })
const trusted = [{ host: 'paper.example', name: 'The Paper', kind: 'news' }]
const options = { now, previous: null, trusted, retryDelay: 1, pause: 0, timeout: 150 }

describe('runUpdate', () => {
  it('turns feeds into stories with a report for each source', async () => {
    const data = await runUpdate([source('/space')], options)
    assert.equal(data.generatedAt, now.toISOString())
    assert.equal(data.stories[0].title, 'SpaceX lands Starship booster')
    assert.equal(data.stories[0].publisher, 'space')
    assert.deepEqual(data.sources, [{ id: 'space', name: 'space', homepage: base, ok: true, count: 1, newest: data.stories[0].publishedAt }])
  })
  it('carries on when some sources fail and says which', async () => {
    const data = await runUpdate(['/space', '/missing', '/page', '/slow'].map(p => source(p)), options)
    assert.equal(data.stories.length, 1)
    assert.deepEqual(data.sources.map(s => s.ok), [true, false, false, false])
    assert.match(data.sources[1].error, /404/)
    assert.match(data.sources[2].error, /not a news feed/)
    assert.match(data.sources[3].error, /took too long/)
  })
  it('refuses to publish when every source fails, so the last good brief stays up', async () => {
    await assert.rejects(runUpdate([source('/missing'), source('/page')], options), /No source could be read/)
  })
  it('keeps earlier stories from a source that is down now', async () => {
    const previous = await runUpdate([source('/space')], options)
    const data = await runUpdate([source('/space', { url: base + '/missing' }), source('/flaky')], { ...options, previous })
    assert.equal(data.stories.length, 2)
  })
  it('leaves out summaries from a source that only describes its pictures', async () => {
    const data = await runUpdate([source('/described', { summary: false })], options)
    assert.equal(data.stories[0].summary, '')
    const again = await runUpdate([source('/described', { summary: false })], { ...options, previous: { stories: [{ ...data.stories[0], summary: 'Curved arc on light blue.' }] } })
    assert.equal(again.stories[0].summary, '')
  })
  it('says when a source has no dated items, so a source that has gone quiet can be noticed', async () => {
    const data = await runUpdate([source('/space'), source('/undated')], options)
    assert.equal(data.sources[1].newest, null)
  })
  it('applies today’s sorting rules to stories collected earlier', async () => {
    const { stories: [story], ...rest } = await runUpdate([source('/space')], options)
    const earlier = [{ ...story, topic: 'ai' }, { ...story, id: 'advert', title: 'Podcast: our year in space', url: 'https://news.example/9' }, { ...story, id: 'gone', title: 'Rocket Lab opens a third pad', publisher: 'no-longer-listed', url: 'https://paper.example/8' }]
    const data = await runUpdate([source('/space')], { ...options, previous: { ...rest, stories: earlier } })
    assert.deepEqual(data.stories.map(s => [s.id, s.topic]).sort(), [[story.id, 'space'], ['gone', 'space']].sort())
  })
  it('names the original outlet for stories found through Hacker News', async () => {
    const data = await runUpdate([source('/hn', { via: true, topic: undefined })], options)
    assert.deepEqual([data.stories[0].publisher, data.stories[0].kind], ['The Paper', 'news'])
  })
  it('leaves out Hacker News links to a site that is on neither list', async () => {
    const data = await runUpdate([source('/hn', { via: true, topic: undefined }), source('/space')], { ...options, trusted: [] })
    assert.deepEqual(data.stories.map(s => s.publisher), ['space'])
  })
  it('does not mistake a look-alike address for a trusted one', async () => {
    const data = await runUpdate([source('/hn', { via: true, topic: undefined }), source('/space')], { ...options, trusted: [{ host: 'aper.example', name: 'A', kind: 'news' }] })
    assert.deepEqual(data.stories.map(s => s.publisher), ['space'])
  })
  it('drops earlier stories and mentions from sites that are on neither list', async () => {
    const { stories: [story], ...rest } = await runUpdate([source('/space')], options)
    const also = [{ name: 'The Paper', url: 'https://paper.example/1' }, { name: 'blog.example', url: 'https://blog.example/1' }]
    const earlier = [{ ...story, also }, { ...story, id: 'blog', title: 'Rocket Lab opens a third pad', publisher: 'blog.example', url: 'https://blog.example/8' }]
    const data = await runUpdate([source('/space')], { ...options, previous: { ...rest, stories: earlier } })
    assert.deepEqual(data.stories.map(s => [s.id, s.also.map(o => o.name)]), [[story.id, ['The Paper']]])
  })
  it('gives each story its key points and keeps them once it has left the feed', async () => {
    const first = await runUpdate([source('/space')], options)
    assert.deepEqual(first.stories[0].brief.points, ['Summary'])
    const later = await runUpdate([source('/space', { url: `${base}/undated` })], { ...options, previous: first })
    assert.deepEqual(later.stories.find(s => s.id === first.stories[0].id).brief, first.stories[0].brief)
  })
  it('ranks a lab’s launches high but its other posts, such as customer stories, low', async () => {
    const lab = { topic: 'ai', fixed: true, weight: 1, launchWeight: 3 }
    const data = await runUpdate([source('/launch', lab), source('/customer', lab)], options)
    assert.deepEqual(Object.fromEntries(data.stories.map(s => [s.topic, s.score])), { models: 3, ai: 1 })
  })
  it('never links to social media, whatever the source', async () => {
    const data = await runUpdate([source('/space'), source('/tweet', { via: true })], options)
    assert.deepEqual(data.stories.map(s => s.url), ['https://news.example/1'])
  })
  it('skips sources that are switched off', async () => {
    const data = await runUpdate([source('/space'), source('/hn', { enabled: false })], options)
    assert.equal(data.sources.length, 1)
    assert.equal(hits['/hn'], undefined)
  })
})

describe('fetchFeed', () => {
  it('tries once more after a temporary fault', async () => {
    assert.equal((await fetchFeed(source('/flaky'), options)).length, 1)
    assert.equal(hits['/flaky'], 2)
  })
  it('tries once more when a site stalls', async () => assert.equal((await fetchFeed(source('/sleepy'), options)).length, 1))
  it('does not repeat a request for a missing page', async () => {
    await assert.rejects(fetchFeed(source('/missing'), options))
    assert.equal(hits['/missing'], 1)
  })
  it('keeps trying a site that is down for a moment, and gives up after the fourth fault', async () => {
    assert.equal((await fetchFeed(source('/shaky'), options)).length, 1)
    await assert.rejects(fetchFeed(source('/broken'), options), /500/)
    assert.equal(hits['/broken'], 4)
  })
  it('waits longer before each new try', async () => {
    const started = performance.now()
    await assert.rejects(fetchFeed(source('/broken'), { ...options, retryDelay: 10 }), /500/)
    assert.ok(performance.now() - started >= 125, 'waits of 10, 30 and 90 milliseconds')
  })
  it('refuses a reply that is far too large', async () => {
    await assert.rejects(fetchFeed(source('/huge'), { ...options, maxBytes: 1000 }), /too large/)
  })
})
