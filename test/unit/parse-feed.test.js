import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseFeed } from '../../src/parse-feed.js'

const rss = items => `<?xml version="1.0"?><rss version="2.0"><channel><title>Demo</title>${items}</channel></rss>`
const atom = entries => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Demo</title>${entries}</feed>`

describe('parseFeed', () => {
  it('reads title, link, date and summary from RSS', () => {
    const [item] = parseFeed(rss(`<item><title>New solar cell hits 35%</title><link>https://a.example/solar</link>
      <pubDate>Tue, 29 Dec 2026 10:00:00 GMT</pubDate><description>A record for silicon.</description></item>`))
    assert.deepEqual(item, {
      title: 'New solar cell hits 35%', url: 'https://a.example/solar',
      publishedAt: '2026-12-29T10:00:00.000Z', summary: 'A record for silicon.', points: 0,
      brief: { points: ['A record for silicon.'], full: false, picture: null, author: '' }
    })
  })

  it('reads Atom entries and prefers the page link over other links', () => {
    const [item] = parseFeed(atom(`<entry><title type="html">Starship &amp;amp; Starlink</title>
      <link rel="self" href="https://a.example/api/1"/><link rel="alternate" href="https://a.example/1"/>
      <updated>2026-12-29T10:00:00Z</updated><summary>Text</summary></entry>`))
    assert.equal(item.url, 'https://a.example/1')
    assert.equal(item.title, 'Starship & Starlink')
    assert.equal(item.publishedAt, '2026-12-29T10:00:00.000Z')
  })

  it('reads RDF feeds, where items sit beside the channel', () => {
    const xml = `<rdf:RDF xmlns:rdf="r" xmlns:dc="d"><channel><title>x</title></channel>
      <item><title>Chip</title><link>https://a.example/c</link><dc:date>2026-12-29T01:00:00Z</dc:date></item></rdf:RDF>`
    assert.equal(parseFeed(xml)[0].publishedAt, '2026-12-29T01:00:00.000Z')
  })

  it('removes markup, scripts and boilerplate from summaries', () => {
    const [item] = parseFeed(rss(`<item><title>T</title><link>https://a.example/1</link>
      <description><![CDATA[<p>Hello&nbsp;<b>world</b></p><script>alert(1)</script><p>The post <a href="#">T</a> appeared first on Demo.</p>]]></description></item>`))
    assert.equal(item.summary, 'Hello world')
  })

  it('removes the “more…” link that some sites add to a summary', () => {
    const [item] = parseFeed(rss('<item><title>T</title><link>https://a.example/1</link><description><![CDATA[<p>It stores its own energy.</p> <a href="#">more…</a>]]></description></item>'))
    assert.equal(item.summary, 'It stores its own energy.')
  })

  it('shortens long summaries at a word boundary', () => {
    const [item] = parseFeed(rss(`<item><title>T</title><link>https://a.example/1</link><description>${'word '.repeat(200)}</description></item>`))
    assert.ok(item.summary.length <= 221)
    assert.match(item.summary, /word…$/)
  })

  it('keeps an undated item but leaves its date empty', () => {
    const [item] = parseFeed(rss('<item><title>T</title><link>https://a.example/1</link><pubDate>soon</pubDate></item>'))
    assert.equal(item.publishedAt, null)
  })

  it('drops items without a title or with a link that is not a web page', () => {
    const items = parseFeed(rss(`<item><link>https://a.example/1</link></item>
      <item><title>Bad</title><link>javascript:alert(1)</link></item><item><title>None</title></item>`))
    assert.deepEqual(items, [])
  })

  it('uses a permanent guid when the link is missing', () => {
    assert.equal(parseFeed(rss('<item><title>T</title><guid>https://a.example/g</guid></item>'))[0].url, 'https://a.example/g')
  })

  it('takes the points from Hacker News items and drops their link list', () => {
    const [item] = parseFeed(rss(`<item><title>T</title><link>https://a.example/1</link><description><![CDATA[
      <p>Article URL: <a href="https://a.example/1">https://a.example/1</a></p><p>Comments URL: <a href="#">x</a></p><p>Points: 312</p><p># Comments: 40</p>]]></description></item>`))
    assert.equal(item.points, 312)
    assert.equal(item.summary, '')
  })

  it('keeps the author, but never an email address', () => {
    const [named, address] = parseFeed(rss(`<item><title>T</title><link>https://a.example/1</link><dc:creator><![CDATA[Ana Ruiz]]></dc:creator></item>
      <item><title>T</title><link>https://a.example/2</link><author>desk@a.example (Desk)</author></item>`))
    assert.equal(named.brief.author, 'Ana Ruiz')
    assert.equal(address.brief.author, '')
  })

  it('returns nothing for a valid feed that is empty', () => assert.deepEqual(parseFeed(rss('')), []))

  it('rejects a web page or broken text instead of a feed', () => {
    assert.throws(() => parseFeed('<!doctype html><html><body>Blocked</body></html>'), /not a news feed/)
    assert.throws(() => parseFeed(''), /not a news feed/)
  })
})
