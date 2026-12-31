import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { pictureOf } from '../../src/picture.js'

const img = (src, more = '') => `<img src="${src}" ${more}>`

describe('pictureOf', () => {
  it('takes the first picture in the report, with its caption', () => {
    const html = `<figure>${img('https://a.example/plant.jpg?w=800&amp;h=400', 'alt="The plant"')}<figcaption>The plant in May. Image: Acme</figcaption></figure>${img('https://a.example/other.jpg')}`
    assert.deepEqual(pictureOf({}, html), { url: 'https://a.example/plant.jpg?w=800&h=400', alt: 'The plant', caption: 'The plant in May. Image: Acme' })
  })
  it('does not give a picture the caption of a later one', () => {
    const html = `${img('https://a.example/1.jpg')}<figure>${img('https://a.example/2.jpg')}<figcaption>Second</figcaption></figure>`
    assert.equal(pictureOf({}, html).caption, '')
  })
  it('takes a picture attached to the feed item, with its credit', () => {
    const entry = { content: { '@url': 'https://a.example/1.png', '@medium': 'image' }, credit: 'NASA', description: 'Text' }
    assert.deepEqual(pictureOf(entry), { url: 'https://a.example/1.png', alt: '', caption: 'NASA' })
  })
  it('reads pictures from escaped markup', () => assert.equal(pictureOf({}, '&lt;img src="https://a.example/1.jpg"&gt;').url, 'https://a.example/1.jpg'))
  for (const [what, html] of Object.entries({
    'a stock photo, by file name': img('https://a.example/AdobeStock_282704684.jpeg'),
    'a stock photo, by caption': `<figure>${img('https://a.example/1.jpg')}<figcaption>Photo: Shutterstock</figcaption></figure>`,
    'a stock photo whose name is wrapped in base64': img(`https://proxy.example/abc/${Buffer.from('gs://storage/GettyImages-2272402520.jpg').toString('base64')}.webp`),
    'The Verge’s own stock artwork': img('https://a.example/uploads/STK255_Google_Gemini_B.jpg'),
    'a generated picture': `<figure>${img('https://a.example/1.jpg')}<figcaption>AI-generated image</figcaption></figure>`,
    'a drawing': img('https://a.example/1.jpg', 'alt="Stylized rocket"'),
    'an address that is not secure': img('http://a.example/1.jpg'),
    'an address that is not a web page': img('javascript:alert(1)'),
    'only a tracking dot': img('https://a.example/dot.jpg', 'width="1"'),
    'only a logo': img('https://a.example/site-logo.png')
  })) it(`shows nothing for ${what}`, () => assert.equal(pictureOf({}, html), null))
  it('does not replace a refused picture with a later one', () => {
    assert.equal(pictureOf({}, img('https://a.example/shutterstock_1.jpg') + img('https://a.example/chart.jpg')), null)
  })
  it('ignores attached video and sound', () => assert.equal(pictureOf({ enclosure: { '@url': 'https://a.example/a', '@type': 'audio/mpeg' } }), null))
})
