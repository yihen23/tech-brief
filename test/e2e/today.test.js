import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { useReader } from '../helpers/browser.js'
import { makeNews } from '../helpers/news.js'

const reader = useReader()

describe('today’s brief', () => {
  it('shows how many stories are left, grouped by topic', async () => {
    await reader.open()
    await reader.seesTitle('4 stories left')
    assert.deepEqual(await reader.page.getByRole('heading', { level: 2 }).allTextContents(),
      ['New AI models and features', 'SpaceX, Starlink and space', 'Neuralink and brain tech', 'Electrical industry and grid'])
    assert.equal(await reader.storyCount(), 4)
  })
  it('names the outlet, the age and who else covered it', async () => {
    await reader.open()
    const lead = reader.page.getByRole('article').first()
    await lead.getByText('Outlet m1').waitFor()
    await lead.getByText('3 hours ago').waitFor()
    assert.equal(await lead.getByRole('link', { name: 'The Verge' }).getAttribute('href'), 'https://verge.example/1')
  })
  it('opens the original article and counts the story as read', async () => {
    const news = makeNews()
    const address = news.stories[1].url = `${reader.base}icons/icon-192.png`
    await reader.open({ news })
    const [article] = await Promise.all([reader.context.waitForEvent('page'), reader.page.getByRole('link', { name: 'Starship reaches orbit' }).click()])
    await article.waitForURL(address)
    await reader.seesTitle('3 stories left')
  })
  it('lets the reader skip a story and change their mind', async () => {
    await reader.open()
    await reader.button('Mark as read: Starship reaches orbit').click()
    await reader.seesTitle('3 stories left')
    await reader.button('Mark as read: Starship reaches orbit').click()
    await reader.seesTitle('4 stories left')
  })
  it('keeps the read button in place when pressed, so a double tap never saves by accident', async () => {
    await reader.open()
    const check = reader.button('Mark as read: Starship reaches orbit')
    const place = async () => { const { x } = await check.boundingBox(); return Math.round(x) }
    const before = await place()
    await check.click()
    assert.equal(await place(), before)
  })
  it('ends clearly, with a way back', async () => {
    await reader.open()
    await reader.button('Mark the rest as read').click()
    await reader.seesTitle('You’re up to date')
    await reader.button('Undo').click()
    await reader.seesTitle('4 stories left')
  })
  it('remembers read stories after a reload', async () => {
    await reader.open()
    await reader.button('Mark as read: Starship reaches orbit').click()
    await reader.page.reload()
    await reader.seesTitle('3 stories left')
  })
})
