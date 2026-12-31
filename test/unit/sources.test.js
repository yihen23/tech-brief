import { it } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { TOPICS } from '../../site/brief.js'
import { classify } from '../../src/classify.js'

// Guards config/sources.json, the one file a reader is invited to edit by hand.
const readConfig = async name => JSON.parse(await readFile(new URL(`../../config/${name}.json`, import.meta.url), 'utf8'))
const [sources, trusted] = [await readConfig('sources'), await readConfig('trusted-sites')]
const KINDS = ['official', 'news', 'trade', 'research']

it('has a different id for every source', () => assert.equal(new Set(sources.map(s => s.id)).size, sources.length))
it('covers every topic with at least one specialist source', () => {
  const missing = TOPICS.map(t => t.id).filter(id => id !== 'models' && !sources.some(s => s.topic === id && s.enabled !== false))
  assert.deepEqual(missing, [])
})
it('says what kind of outlet every source and trusted site is', () => {
  for (const { name, kind, via } of [...sources, ...trusted]) assert.ok(via || KINDS.includes(kind), name)
})
it('lists trusted sites as bare hosts, each once', () => {
  for (const { host } of trusted) assert.equal(new URL(`https://${host}`).host, host)
  assert.equal(new Set(trusted.map(t => t.host)).size, trusted.length)
})
for (const source of sources) {
  it(`${source.name} is filled in correctly`, () => {
    assert.ok(source.id && source.name)
    for (const address of [source.url, source.homepage]) assert.equal(new URL(address).protocol, 'https:')
    assert.ok(source.topic === undefined || TOPICS.some(topic => topic.id === source.topic), 'unknown topic')
    assert.ok(!source.fixed || source.topic, 'a fixed source needs a topic')
    for (const weight of [source.weight, source.launchWeight ?? 0]) assert.ok(weight >= 0 && weight <= 3, 'weight must be 0 to 3')
    assert.doesNotThrow(() => new RegExp(source.skip ?? ''))
  })
}

/** Real headlines from late December 2026, sorted by each source's own settings. `null` means left out. */
const headlines = {
  'td-world': [
    ['National Grid Proposes $423 Million in Upstate New York Grid Investments', 'grid'],
    ['BAAJA prioritizes advanced conductors, but which offers the greatest benefits?', 'grid'],
    ['ICYMI: Fortifying the Houston Power Grid', null],
    ['2026 In Focus: The Top 5 News Stories from T&D World', null]
  ],
  eepower: [
    ['Grid of the Future? It’s Child’s Play—and a World Record', 'grid'],
    ['Scaling Solar: 4 Major Project Innovations Across the U.S.', 'energy'],
    ['Breaking Performance Barriers With 8th-Generation IGBT Modules', 'chips'],
    ['3-Phase GaN Devices for Humanoid Robots Wrists and Fingers', 'chips'],
    ['2026 Editorial Standouts: The EEPower Team’s Must-Read Picks', null],
    ['Energy on Display: 2027 Tradeshow Previews', null],
    ['Data Centers and Grid Modernization: Interviewing Experts in 2026', null]
  ],
  'all-about-circuits': [
    ['Nexperia Drops Idle Center Pin in 400 V, 650 V Recovery Rectifiers', 'chips'],
    ['What AI Agents Need From an IC Layout Signoff Tool', 'chips'],
    ['From ReRAM to Arduino Modules: Your 2026 Most Viewed News Stories', null],
    ['2026 Editors’ Favorites: From AI Chips to Space Telescopes', null]
  ],
  edn: [
    ['Quadruple digital pot control knob resolution', 'chips'],
    ['AI agent automates ZSP DSP code optimization', 'chips']
  ],
  'power-electronics-news': [
    ['Why DC-Link Capacitor Film Is Becoming a Limit in SiC and GaN Converters', 'chips'],
    ['Power Electronics Course with QSPICE (Episode 23): TRIACs', null]
  ],
  embedded: [
    ['Synaptics Launches Ultra-Low-Power Dual-Frequency GNSS IC', 'chips'],
    ['How AI Is Changing the Economics of Embedded Systems Development in 2027', 'chips'],
    ['Making Computer Vision More Affordable, Case Study: LoRa-Based Search and Rescue System: Embedded Week Insights', null]
  ],
  'cnx-software': [
    ['$99 16-channel USB 3.0 open-source hardware logic analyzer can work with AI agents (through an MCP server)', 'chips'],
    ['XIAO CH32X035 – A tiny, one-dollar USB-C RISC-V development board', 'chips'],
    ['Raytron Ranks No. 1 Worldwide in Microbolometer Shipments for the Second Consecutive Year (Sponsored)', null]
  ]
}
for (const [id, cases] of Object.entries(headlines)) {
  for (const [title, topic] of cases) {
    it(`${id}: “${title.slice(0, 60)}” → ${topic ?? 'left out'}`, () => {
      const source = sources.find(s => s.id === id)
      assert.ok(source, `${id} is not in config/sources.json`)
      assert.equal(classify({ title, summary: '' }, source)?.topic ?? null, topic)
    })
  }
}
