import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { useReader } from '../helpers/browser.js'

const reader = useReader()

describe('other views', () => {
  it('shows the week, including older stories', async () => {
    await reader.open()
    await reader.tab('Week').click()
    await reader.sees('Older chip story')
    assert.equal(await reader.storyCount(), 5)
  })
  it('saves a story for later and keeps it after a reload', async () => {
    await reader.open()
    await reader.button('Save: OpenAI launches GPT-6').click()
    await reader.tab('Saved').click()
    await reader.page.reload()
    await reader.sees('OpenAI launches GPT-6')
    assert.equal(await reader.storyCount(), 1)
  })
  it('explains an empty saved list', async () => { await reader.open({ hash: '#saved' }); await reader.sees('Nothing saved yet') })
  it('searches the past week as you type', async () => {
    await reader.open({ hash: '#search' })
    await reader.page.getByRole('searchbox').fill('neuralink')
    await reader.sees('Neuralink helps patient type')
    assert.equal(await reader.storyCount(), 1)
    await reader.page.getByRole('searchbox').fill('zzz')
    await reader.sees('No stories from the past week match')
  })
})

describe('settings', () => {
  it('drops a topic from the brief when it is switched off', async () => {
    await reader.open({ hash: '#settings' })
    await reader.page.getByLabel('Electrical industry and grid').uncheck()
    await reader.tab('Today').click()
    await reader.seesTitle('3 stories left')
    assert.equal(await reader.page.getByText('New high-voltage line approved').count(), 0)
  })
  it('says so when every topic is off', async () => {
    await reader.open({ hash: '#settings' })
    for (const box of await reader.page.getByRole('group', { name: 'Topics' }).getByRole('checkbox').all()) await box.uncheck()
    await reader.tab('Today').click()
    await reader.sees('Every topic is switched off')
  })
  it('shows which sources could not be read', async () => {
    await reader.open({ hash: '#settings' })
    await reader.sees('Bad source')
    await reader.sees('The site answered with error 403')
  })
})
