import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { useReader } from '../helpers/browser.js'
import { makeNews } from '../helpers/news.js'

const reader = useReader()

describe('on every screen', () => {
  for (const [name, width] of [['small phone', 360], ['tablet', 768], ['laptop', 1280]]) {
    it(`fits a ${name} without sideways scrolling`, async () => {
      const news = makeNews()
      news.stories[0].title = 'Supercalifragilisticexpialidocious'.repeat(4)
      await reader.open({ news, viewport: { width, height: 800 } })
      for (const view of ['#today', '#week', '#saved', '#search', '#settings']) {
        await reader.page.goto(reader.base + view)
        await reader.page.getByRole('navigation').waitFor()
        assert.ok(await reader.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), view)
      }
    })
  }
  it('picks up new stories when the reader comes back later', async () => {
    await reader.open()
    await reader.seesTitle('4 stories left')
    const fresh = makeNews({ ageHours: 0 })
    fresh.stories[1].title = 'Fresh space story'
    await reader.context.route('**/data/news.json', route => route.fulfill({ json: fresh }))
    await reader.page.evaluate(() => { const now = Date.now(); Date.now = () => now + 3_600_000; document.dispatchEvent(new Event('visibilitychange')) })
    await reader.sees('Fresh space story')
  })
})
