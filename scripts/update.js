// Collects the news and writes site/data/news.json: npm run update
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { runUpdate } from '../src/update.js'

const SOURCES = new URL('../config/sources.json', import.meta.url)
const TRUSTED = new URL('../config/trusted-sites.json', import.meta.url)
const NEWS = new URL('../site/data/news.json', import.meta.url)

const readJson = async file => JSON.parse(await readFile(file, 'utf8'))
const previous = await readJson(NEWS).catch(() => null)

try {
  const news = await runUpdate(await readJson(SOURCES), { previous, trusted: await readJson(TRUSTED) })
  await mkdir(new URL('.', NEWS), { recursive: true })
  // Written beside the old file and then swapped, so an interrupted run never leaves half a file.
  await writeFile(new URL('news.json.tmp', NEWS), JSON.stringify(news, null, 1) + '\n')
  await rename(new URL('news.json.tmp', NEWS), NEWS)
  for (const { name, ok, count, newest, error } of news.sources) console.log(ok ? `  ok    ${name}: ${count} items, newest ${newest?.slice(0, 10) ?? 'undated'}` : `  FAIL  ${name}: ${error}`)
  console.log(`${news.stories.length} stories from ${news.sources.filter(source => source.ok).length} of ${news.sources.length} sources`)
} catch (error) {
  console.error(`The news was not updated: ${error.message}. The last good version is still in place.`)
  process.exitCode = 1
}
