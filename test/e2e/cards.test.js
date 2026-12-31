import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { useReader } from '../helpers/browser.js'
import { makeNews } from '../helpers/news.js'

const reader = useReader()
const photo = await readFile(new URL('../../site/icons/icon-192.png', import.meta.url))
const PHOTO = 'https://news.example/photo.png'

const withPicture = () => {
  const news = makeNews()
  news.stories[1].brief = { points: ['Starship reached orbit on Monday.'], full: true, author: '', picture: { url: PHOTO, alt: 'Starship at liftoff', caption: '' } }
  return news
}
const row = () => reader.page.getByRole('article').filter({ hasText: 'Starship reaches orbit' })

describe('topic cards', () => {
  it('shows the report’s own picture beside its headline, without telling the outlet who reads it', async () => {
    await reader.open({ news: null })
    await reader.context.route('**/data/news.json', route => route.fulfill({ json: withPicture() }))
    let referrer
    await reader.context.route(PHOTO, route => { referrer = route.request().headers().referer; return route.fulfill({ contentType: 'image/png', body: photo }) })
    await reader.page.reload()
    await reader.page.waitForFunction(() => document.querySelector('.thumb')?.naturalWidth > 0)
    assert.equal(await row().locator('.thumb').count(), 1)
    assert.equal(referrer, undefined)
  })
  it('gives the space back to the headline when a picture can’t be loaded', async () => {
    await reader.open({ news: withPicture() })
    await reader.page.waitForFunction(() => document.querySelector('.story') && !document.querySelector('.thumb'))
    await row().waitFor()
  })
  it('opens a story from anywhere in its row, but not from its buttons', async () => {
    await reader.open()
    await reader.button('Save: Starship reaches orbit').click()
    assert.equal(await reader.page.getByRole('dialog').count(), 0)
    await row().getByText('Outlet s1').click({ force: true })
    await reader.page.getByRole('dialog', { name: 'Starship reaches orbit' }).waitFor()
  })
  for (const [name, width, columns] of [['phone', 390, 1], ['tablet', 820, 2], ['laptop', 1280, 3]]) {
    it(`stands in ${columns} column${columns > 1 ? 's' : ''} on a ${name}`, async () => {
      await reader.open({ viewport: { width, height: 800 } })
      await reader.seesTitle('4 stories left')
      const lefts = await reader.page.locator('.cards .card').evaluateAll(cards => cards.map(card => Math.round(card.getBoundingClientRect().left)))
      assert.equal(new Set(lefts).size, columns)
    })
  }
})
