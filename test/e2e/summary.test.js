import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { useReader } from '../helpers/browser.js'
import { makeNews } from '../helpers/news.js'

const reader = useReader()
const photo = await readFile(new URL('../../site/icons/icon-192.png', import.meta.url))

const newsWithBrief = (over = {}) => {
  const news = makeNews()
  Object.assign(news.stories[1], {
    kind: 'trade', also: [{ name: 'The Verge', url: 'https://verge.example/2' }],
    brief: { points: ['Starship reached orbit on Monday.', 'The flight lasted 90 minutes.'], full: true, author: 'Ana Ruiz', picture: { url: 'https://news.example/photo.png', alt: 'Starship at liftoff', caption: 'Liftoff. Credit: SpaceX' }, ...over }
  })
  return news
}
const openStory = async (options = {}, { photoWorks = true } = {}) => {
  await reader.open({ news: newsWithBrief(), ...options })
  if (photoWorks) await reader.context.route('https://news.example/photo.png', route => route.fulfill({ contentType: 'image/png', body: photo }))
  await reader.page.getByRole('link', { name: 'Starship reaches orbit' }).click()
  await summary().waitFor()
}
const summary = () => reader.page.getByRole('dialog', { name: 'Starship reaches orbit' })

describe('the summary of a story', () => {
  it('opens inside the site, with key points, and counts the story as read', async () => {
    await openStory()
    assert.deepEqual(await summary().getByRole('listitem').allTextContents(), ['Starship reached orbit on Monday.', 'The flight lasted 90 minutes.'])
    assert.equal(reader.context.pages().length, 1)
    assert.ok(reader.page.url().startsWith(reader.base))
    await reader.button('Close').click()
    await reader.seesTitle('3 stories left')
  })
  it('names the source, what kind it is and who wrote it, with a link to the original', async () => {
    await openStory()
    const source = summary().getByRole('region', { name: 'Source' })
    for (const text of ['Outlet s1', 'A specialist publication', 'By Ana Ruiz']) await source.getByText(text).first().waitFor()
    const link = source.getByRole('link', { name: 'Read the original at news.example' })
    assert.equal(await link.getAttribute('href'), 'https://news.example/s1')
    assert.equal(await source.getByRole('link', { name: 'The Verge' }).getAttribute('href'), 'https://verge.example/2')
  })
  it('shows the report’s own picture with its credit', async () => {
    await openStory()
    const picture = summary().getByRole('img', { name: 'Starship at liftoff' })
    await reader.page.waitForFunction(() => document.querySelector('#summary-body img').naturalWidth > 0)
    assert.equal(await picture.getAttribute('src'), 'https://news.example/photo.png')
    await summary().getByText('Credit: SpaceX').waitFor()
  })
  it('leaves no empty frame when the picture can’t be loaded', async () => {
    await openStory({}, { photoWorks: false })
    await summary().getByText('Key points').waitFor()
    assert.equal(await summary().locator('figure').isVisible(), false)
  })
  it('says so when the outlet sends only an introduction', async () => {
    await openStory({ news: newsWithBrief({ full: false }) })
    await summary().getByText('sends out only this introduction').waitFor()
  })
  it('still works for a story without key points or a picture', async () => {
    const news = makeNews()
    news.stories[1].summary = ''
    await openStory({ news })
    await summary().getByText('no key points to show').waitFor()
    await summary().getByRole('link', { name: 'Read the original at news.example' }).waitFor()
  })
  it('closes with the back button, Escape or a press outside, and keeps the reader’s place', async () => {
    await reader.open({ news: newsWithBrief(), viewport: { width: 1000, height: 500 } })
    const link = reader.page.getByRole('link', { name: 'New high-voltage line approved' })
    const dialog = reader.page.getByRole('dialog')
    await link.scrollIntoViewIfNeeded()
    const place = await reader.page.evaluate(() => scrollY)
    assert.ok(place > 0)
    for (const close of [() => reader.page.goBack(), () => reader.page.keyboard.press('Escape'), () => reader.page.mouse.click(5, 5)]) {
      await link.click()
      await dialog.waitFor()
      await close()
      await dialog.waitFor({ state: 'hidden' })
      await reader.page.waitForFunction(() => !location.hash.startsWith('#story-'))
      assert.equal(await reader.page.evaluate(() => scrollY), place)
    }
  })
  it('opens from its own address, and closes to the brief', async () => {
    await reader.open({ news: newsWithBrief(), hash: '#story-s1' })
    await summary().waitFor()
    await reader.button('Close').click()
    await reader.seesTitle(/stories left/)
  })
  it('shows the brief when the story is no longer kept', async () => {
    await reader.open({ hash: '#story-gone' })
    await reader.seesTitle('4 stories left')
    assert.equal(await reader.page.getByRole('dialog').count(), 0)
  })
  it('saves a story, which can be opened from the saved list later', async () => {
    await openStory()
    await summary().getByRole('button', { name: 'Save: Starship reaches orbit' }).click()
    await reader.button('Close').click()
    await reader.tab('Saved').click()
    await reader.page.getByRole('link', { name: 'Starship reaches orbit' }).click()
    await summary().getByText('The flight lasted 90 minutes.').waitFor()
  })
})
