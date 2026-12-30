import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { useReader } from '../helpers/browser.js'
import { makeNews } from '../helpers/news.js'

const reader = useReader()

describe('when things go wrong', () => {
  it('shows feed text as text, never as reader.page code', async () => {
    const news = makeNews()
    news.stories[0].title = '<img src=x onerror="window.hacked=1"> GPT-6'
    await reader.open({ news })
    await reader.sees('<img src=x')
    assert.equal(await reader.page.evaluate(() => window.hacked), undefined)
  })
  it('offers another try when the news cannot be loaded', async () => {
    await reader.open({ news: null, hash: '#x' })
    await reader.context.route('**/data/news.json', route => route.abort())
    await reader.page.reload()
    await reader.sees('The news could not be loaded')
    await reader.context.unroute('**/data/news.json')
    await reader.context.route('**/data/news.json', route => route.fulfill({ json: makeNews() }))
    await reader.button('Try again').click()
    await reader.seesTitle('4 stories left')
  })
  it('warns when updates have stopped', async () => { await reader.open({ news: makeNews({ ageHours: 50 }) }); await reader.sees('Updates may have stopped') })
  it('explains a site that has no news yet', async () => { await reader.open({ news: { generatedAt: null, sources: [], stories: [] } }); await reader.sees('No news collected yet') })
  it('opens without a connection after the first visit', async () => {
    await reader.open({ news: null, serviceWorkers: 'allow' })
    await reader.page.waitForFunction(() => navigator.serviceWorker.controller)
    await reader.page.reload()
    await reader.page.getByRole('navigation').waitFor()
    await reader.context.setOffline(true)
    await reader.page.reload()
    await reader.tab('Saved').click()
    await reader.sees('Nothing saved yet')
  })
})
