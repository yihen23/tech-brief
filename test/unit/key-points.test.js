import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { keyPoints } from '../../src/key-points.js'
import { plainText } from '../../src/text.js'

const title = 'Acme opens a 2 GWh battery plant in Texas'
const lead = 'Acme opened a battery plant in Texas on Monday that can build 2 GWh of cells a year.'
const filler = [
  'The company bought the land outside Austin three years ago after a long search across several states.',
  'This was not the first attempt, and it leans on what came before it in the report.',
  'Local colleges are training technicians to run the coating lines and the drying ovens.',
  'The plant uses a dry coating process that Acme says cuts energy use by 40% compared with wet coating.',
  'Texas regulators approved the plant’s 300 MW grid connection in October after a year of study.',
  'Subscribe to our newsletter for more battery news every week and never miss a story.',
  'Demand for grid batteries in Texas has doubled since 2024, according to the state grid operator ERCOT.',
  'Workers will begin the second production line in March, and Acme expects to hire 400 people for it.',
  'Analysts expect the price of cells to fall again next year as more plants open around the world.'
]
const report = [lead, ...filler].map(text => `<p>${text}</p>`).join('\n')

describe('key points of a full report', () => {
  const { points, full } = keyPoints({ title, content: report, description: lead })
  it('are a few sentences, opening with what happened', () => {
    assert.equal(full, true)
    assert.ok(points.length >= 2 && points.length <= 4)
    assert.equal(points[0], lead)
  })
  it('appear word for word in the report, in the same order', () => {
    const places = points.map(point => plainText(report).indexOf(point))
    assert.ok(places.every(place => place >= 0))
    assert.deepEqual(places, places.toSorted((a, b) => a - b))
  })
  it('leave out adverts and sentences that lean on the one before', () => {
    assert.ok(!points.some(point => /newsletter|^This/.test(point)))
  })
  it('never come from captions, tables, headings or scripts', () => {
    const extra = ['figcaption', 'h2', 'table', 'script'].map(tag => `<${tag}>Acme battery plant Texas 2 GWh in a ${tag} sentence.</${tag}>`).join('')
    assert.deepEqual(keyPoints({ title, content: extra + report }).points, points)
  })
  it('do not repeat one another', () => {
    const twice = report.replace('</p>', `</p><p>${lead.replace('Monday', 'Monday morning')}</p>`)
    assert.equal(keyPoints({ title, content: twice }).points.filter(point => point.includes('2 GWh')).length, 1)
  })
})

describe('key points of an introduction', () => {
  it('are its own sentences, marked as less than the full report', () => {
    assert.deepEqual(keyPoints({ title, description: '<p>Acme opened a plant. It can build 2 GWh a year.</p>' }), { points: ['Acme opened a plant.', 'It can build 2 GWh a year.'], full: false })
  })
  it('drop a last sentence that was cut off', () => {
    assert.deepEqual(keyPoints({ title, description: 'Acme opened a plant. The company said that […]' }).points, ['Acme opened a plant.'])
  })
  it('keep a cut sentence when there is nothing else', () => {
    assert.deepEqual(keyPoints({ title, description: 'Acme opened a plant that will […]' }).points, ['Acme opened a plant that will […]'])
  })
  it('do not break at abbreviations or inside a quotation', () => {
    const text = 'The U.S. grid needs it, said Dr. Lee of Acme Corp. in May.'
    assert.deepEqual(keyPoints({ title, description: text }).points, [text])
    const quote = '“We are ready. We start in May,” said Lee.'
    assert.deepEqual(keyPoints({ title, description: quote }).points, [quote])
  })
  it('are empty when the outlet sends no text', () => assert.deepEqual(keyPoints({ title }), { points: [], full: false }))
})
