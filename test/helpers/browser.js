// Opens the real page in a phone-sized browser. Every wait has a time limit, so a missing feature fails fast.
import { before, after, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { serve } from '../../scripts/serve.js'
import { makeNews } from './news.js'

const { chromium, devices } = createRequire(import.meta.url)('playwright')

export const useReader = () => {
  let server, browser
  const reader = { errors: [] }
  before(async () => {
    [server, browser] = await Promise.all([serve(), chromium.launch()])
    reader.base = `http://127.0.0.1:${server.address().port}/`
  })
  after(async () => { await browser.close(); server.closeAllConnections(); server.close() })
  afterEach(async () => { await reader.context?.close(); assert.deepEqual(reader.errors, []) })

  reader.open = async ({ news = makeNews(), hash = '', ...options } = {}) => {
    const { defaultBrowserType, ...phone } = devices['iPhone 13']
    const context = reader.context = await browser.newContext({ ...phone, serviceWorkers: 'block', ...options })
    context.setDefaultTimeout(3000)
    await context.route('https://**', route => route.fulfill({ contentType: 'text/html', body: 'Article' }))
    if (news) await context.route('**/data/news.json', route => route.fulfill({ json: news }))
    const page = reader.page = await context.newPage()
    reader.errors = []
    page.on('pageerror', error => reader.errors.push(error.message))
    await page.goto(reader.base + hash)
  }
  reader.sees = text => reader.page.getByText(text).first().waitFor()
  reader.seesTitle = name => reader.page.getByRole('heading', { level: 1, name }).waitFor()
  reader.button = name => reader.page.getByRole('button', { name })
  reader.tab = name => reader.page.getByRole('navigation').getByRole('link', { name, exact: true })
  reader.storyCount = () => reader.page.getByRole('article').count()
  return reader
}
