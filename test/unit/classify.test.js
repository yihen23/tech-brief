import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { classify } from '../../src/classify.js'

const general = { id: 'g', name: 'General' }
const topicOf = (title, source = general, summary = '') => classify({ title, summary }, source)?.topic ?? null

describe('classify: topics', () => {
  const cases = [
    ['OpenAI launches GPT-6 with longer memory', 'models'],
    ['Claude Opus 6 is now available', 'models'],
    ['Google rolls out new Gemini feature for Docs', 'models'],
    ['OpenAI sued over training data', 'ai'],
    ['Researchers explain how AI chatbots plan ahead', 'ai'],
    ['SpaceX Starship completes orbital refuelling test', 'space'],
    ['Starlink reaches 12 million customers', 'space'],
    ['Solar flare triggers aurora across Europe', 'space'],
    ['Tesla starts deliveries of its new Roadster', 'ev'],
    ['Tesla Megapack factory opens to build grid storage batteries', 'energy'],
    ['Neuralink implants its brain chip in tenth patient', 'neuro'],
    ['Perovskite solar panels pass 25-year durability test', 'energy'],
    ['Utilities plan new high-voltage transmission lines', 'grid'],
    ['TSMC begins 1.4nm semiconductor production', 'chips'],
    ['New 1,200 V SiC MOSFETs cut switching losses', 'chips']
  ]
  for (const [title, topic] of cases) it(`${title} → ${topic}`, () => assert.equal(topicOf(title), topic))

  it('falls back to the topic of a specialist source', () => {
    assert.equal(topicOf('Crew returns home safely', { id: 's', name: 'S', topic: 'space' }), 'space')
  })
  it('keeps every story of a fixed source in its own subject', () => {
    const lab = { id: 'o', name: 'OpenAI', topic: 'ai', fixed: true }
    assert.equal(topicOf('Building solar-powered data centers', lab), 'ai')
    assert.equal(topicOf('Introducing GPT-6', lab), 'models')
  })
  it('drops off-topic stories from general sources', () => assert.equal(topicOf('The best films of the year'), null))
  it('does not mistake words that only contain a keyword', () => assert.equal(topicOf('Spain said rain fell in Daiquiri town'), null))
  it('trusts the headline over the summary', () => {
    assert.equal(topicOf('Neuralink opens a second clinic', general, 'The Tesla chief executive also runs SpaceX and Tesla.'), 'neuro')
  })
})

describe('classify: adverts and old reposts', () => {
  const now = new Date('2026-12-30T00:00:00Z')
  for (const title of ['Green Deals: save $300 on a Tesla charger', 'Get 40% off this solar generator', 'Sponsored: AI for your grid', 'Best AI laptop deals this week', 'Ask HN: Which AI do you use?', 'How Tesla coils work (2014)']) {
    it(`drops “${title}”`, () => assert.equal(classify({ title, summary: '' }, general, now), null))
  }
  // Real headlines from the first run with every source.
  const adverts = [
    'Anker S4 4K triple-laser solar 4-cam kit + display hits $1,140 low ($510 off), SOLIX 1,024Wh Gen2 power station $530, more',
    'EcoFlow’s final 2026 flash sale cuts $1,183 off power stations and alternator charger',
    'EGO 24-inch two-stage cordless snow blower hits $1,499 low + others from $299',
    'Lucid is offering up to $16,000 off the Gravity, but these EV deals won’t return in 2027'
  ]
  const aboutThemselves = [
    'Podcast: our predictions in electrification in 2027', 'Wheel-E Podcast: Biggest electric bike-related stories of 2026',
    'An Extraordinary Year in POWER: The Stories We’re Most Proud of in 2026', 'We dug, we pestered, we published: our favorite scoops of 2026',
    'A year in Energy-Storage.news exclusive Guest Blogs Part Two: July to December', 'Semiconductor Engineering’s Top Tech Videos',
    'As it happened: Third spacewalk to complete repairs to space station cooling system'
  ]
  const outlet = { ...general, topic: 'ev' }
  for (const title of adverts) it(`drops the advert “${title.slice(0, 50)}…”`, () => assert.equal(topicOf(title, outlet), null))
  for (const title of aboutThemselves) it(`drops an outlet’s post about itself: “${title.slice(0, 50)}…”`, () => assert.equal(topicOf(title, outlet), null))
  it('keeps price changes and subsidies, which are news', () => {
    assert.equal(topicOf('China revives EV subsidies of nearly $2,000 and cuts off gas cars', outlet), 'ev')
    assert.equal(topicOf('Tesla takes $5,000 off the Model Y', outlet), 'ev')
    assert.equal(topicOf('Live coverage: SpaceX to launch Starship from Texas', outlet), 'space')
  })
  it('keeps business deals, which are news', () => {
    assert.ok(classify({ title: 'OpenAI signs $10bn chip deal with AMD', summary: '' }, general, now))
  })
})

describe('classify: lessons from real feeds', () => {
  const lab = { id: 'o', name: 'OpenAI', topic: 'ai', fixed: true }
  const links = { id: 'hn', name: 'Hacker News', via: true, topic: 'ai' }
  it('counts a product that a lab introduces as a release', () => assert.equal(topicOf('Introducing OpenAI Voyager', lab), 'models'))
  it('tells a launch from a story about a model', () => {
    assert.equal(topicOf('Claude Opus 5 sabotaged a test project, study says'), 'ai')
    assert.equal(topicOf('GPT-6 beats doctors in diagnosis trial'), 'ai')
    assert.equal(topicOf('Hebbia gets the right answer in 40% fewer steps with GPT-6', lab), 'ai')
  })
  it('does not take “at launch” or a withdrawal for a new release', () => {
    assert.equal(topicOf('Google pulls yet another Pixel AI feature that it hyped at launch'), 'ai')
    assert.equal(topicOf('Gemini has doubled its users since launch'), 'ai')
    assert.equal(topicOf('Google launches an AI assistant for engineers'), 'models')
  })
  it('recognises launches that are worded in other ways', () => {
    assert.equal(topicOf('Gemini gets live translation in 40 languages'), 'models')
    assert.equal(topicOf('Qwen 4'), 'models')
    assert.equal(topicOf('GPT-6 Cyber for defenders', lab), 'models')
    assert.equal(topicOf('Phonon gets smaller: open-sourcing three Text-to-Speech models', lab), 'models')
  })
  it('does not file laptop battery life under energy', () => assert.equal(topicOf('M4 Max on Linux: up to 2.8× the battery life'), null))
  it('still recognises short energy and AI headlines from general sources', () => {
    assert.equal(topicOf('Fusion reactor holds plasma for an hour'), 'energy')
    assert.equal(topicOf('Hospitals test AI triage'), 'ai')
  })
  for (const title of ['Why Claude is a bad idea', 'I’m starting to feel like I need a lawyer to talk to Claude', 'My month with Gemini', 'Show HN: An endless maze for AI agents']) {
    it(`drops the opinion or hobby post “${title}” from link collections`, () => assert.equal(topicOf(title, links), null))
  }
  it('keeps a newspaper’s explainer, even when it starts with “Why”', () => assert.equal(topicOf('Why Tesla is building its own lithium refinery', { ...general, topic: 'ev' }), 'ev'))
  it('drops headlines that match a source’s own skip rule', () => {
    const nasa = { id: 'n', name: 'NASA', topic: 'space', fixed: true, skip: '^APOD|Honor Awards' }
    assert.equal(topicOf('APOD: 2026 December 30 – Geminids', nasa), null)
    assert.equal(topicOf('Artemis III tanking test explained', nasa), 'space')
  })
})

describe('classify: companies', () => {
  it('lists the companies a headline names', () => {
    assert.deepEqual(classify({ title: 'SpaceX launches 23 Starlink satellites', summary: '' }, general).companies, ['SpaceX', 'Starlink'])
  })
  it('does not tag the scientist Nikola Tesla or a coil as the company', () => {
    assert.deepEqual(classify({ title: 'Nikola Tesla letters found; transformer history', summary: '' }, { ...general, topic: 'grid' }).companies, [])
  })
})
