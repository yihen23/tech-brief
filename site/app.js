import { TOPICS, COMPANIES, LENGTHS, selectBrief, selectWeek, search, groupByTopic, timeAgo, readingMinutes, isStale } from './brief.js'
import { createStore } from './store.js'
import { summaryOf } from './summary.js'

const RECHECK_AFTER = 10 * 60_000
const VIEWS = ['today', 'week', 'saved', 'search', 'setup']

const $ = id => document.getElementById(id)
const deviceStorage = () => { try { return localStorage } catch { return null } }
const store = createStore(deviceStorage())

let news = null
let lastCheck = 0
let query = ''
let undo = null

/** Builds an element. Text always goes in as text, so nothing inside a feed can run as page code. */
const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value)
    else if (value === true) node.setAttribute(name, '')
    else if (value !== false && value != null) node.setAttribute(name, value)
  }
  node.append(...children.flat().filter(child => child != null && child !== false))
  return node
}
const icon = name => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  svg.setAttribute('aria-hidden', 'true')
  use.setAttribute('href', `#icon-${name}`)
  svg.append(use)
  return svg
}
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`
const outside = (url, text, props = {}) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', ...props }, text)
const storyIn = address => new URL(address).hash.match(/^#story-(.+)$/)?.[1] ?? null
/** A story opens on top of a view, so the address of a story leaves the view as it was. */
let lastView = 'today'
const view = () => {
  if (!storyIn(location.href)) lastView = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today'
  return lastView
}

/* Stories */

/** The headline beside it says what the picture is about, so screen readers skip it. A picture that fails gives its place to the text. */
const thumbnail = story => {
  const url = story.brief?.picture?.url
  if (!url) return null
  const image = el('img', { class: 'thumb', alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: () => image.remove() })
  image.src = url
  return image
}

const storyRow = story => {
  const row = el('article', { class: 'story' })
  const show = () => {
    row.classList.toggle('read', store.isRead(story.id))
    readButton.setAttribute('aria-pressed', store.isRead(story.id))
    saveButton.setAttribute('aria-pressed', store.isSaved(story.id))
  }
  const setRead = value => { store.setRead([story.id], value); undo = null; show(); showReadout() }
  const readButton = el('button', { type: 'button', 'aria-label': `Mark as read: ${story.title}`, onclick: () => setRead(!store.isRead(story.id)) }, icon('check'))
  const saveButton = el('button', { type: 'button', 'aria-label': `Save: ${story.title}`, onclick: () => { store.toggleSaved(story); show(); showReadout() } }, icon('save'))
  const link = el('a', { href: `#story-${story.id}`, onclick: () => setRead(true), onauxclick: event => event.button === 1 && setRead(true) }, story.title)

  row.append(
    el('div', { class: 'text' },
      el('p', { class: 'outlet' }, story.publisher),
      el('h3', {}, link),
      story.summary && el('p', { class: 'summary' }, story.summary)),
    thumbnail(story) ?? '',
    el('div', { class: 'foot' },
      el('p', { class: 'meta' }, timeAgo(story.publishedAt),
        story.also.length > 0 && el('span', {}, 'Also in ', story.also.slice(0, 3).flatMap((outlet, i) => [i ? ', ' : null, outside(outlet.url, outlet.name)]),
          story.also.length > 3 && ` and ${story.also.length - 3} more`)),
      el('div', { class: 'actions' }, readButton, saveButton)))
  show()
  return row
}
const section = (title, stories) => el('section', { class: 'card' }, el('h2', {}, title), stories.map(storyRow))
/** Tells the grid how tall each card is, so cards of different lengths stack without gaps between them. */
const CARD_GAP = 20
const heights = new ResizeObserver(entries => {
  for (const { target } of entries) target.style.gridRowEnd = `span ${Math.ceil(target.offsetHeight) + CARD_GAP}`
})
const cardGrid = cards => {
  heights.disconnect()
  for (const card of cards) heights.observe(card)
  return el('div', { class: 'cards' }, cards)
}
const note = (title, text, ...more) => el('div', { class: 'note' }, el('p', { class: 'note-title' }, title), text && el('p', {}, text), more)

/* Views: each returns what the main column shows */

const noTopics = () => note('Every topic is switched off', 'Turn on at least one topic in Settings to get a brief.', el('a', { class: 'button', href: '#setup' }, 'Open Settings'))

const views = {
  today() {
    const stories = selectBrief(news, store.settings)
    if (!store.settings.topics.length) return [noTopics()]
    if (!stories.length) return [note('Nothing new in the past day', 'The week view still has earlier stories.', el('a', { class: 'button', href: '#week' }, 'Open the week'))]
    return [cardGrid(groupByTopic(stories).map(group => section(group.topic.name, group.stories))), el('div', { id: 'end', class: 'note' })]
  },
  week() {
    if (!store.settings.topics.length) return [noTopics()]
    const stories = selectWeek(news, store.settings)
    return stories.length ? [section('Biggest first', stories)] : [note('Nothing from the past week yet', 'Stories collect here as updates run.')]
  },
  saved() {
    const stories = store.saved()
    return stories.length ? [section('Latest saved first', stories)] : [note('Nothing saved yet', 'Use the bookmark beside a story to keep it here. Saved stories stay until you remove them.')]
  },
  search() {
    const results = el('div', { 'aria-live': 'polite' })
    const show = () => {
      const found = search(news, query)
      results.replaceChildren(...(!query.trim() ? [note('Search the past seven days', 'Try a company, a product or a topic, such as Neuralink or perovskite.')]
        : found.length ? [section(plural(found.length, 'story', 'stories') + (found.length > 50 ? ', newest 50 shown' : ''), found.slice(0, 50))]
          : [note(`No stories from the past week match “${query.trim()}”`, 'Check the spelling or try fewer words.')]))
    }
    const box = el('input', { type: 'search', id: 'search-box', autocomplete: 'off', enterkeyhint: 'search', oninput: event => { query = event.target.value; show() } })
    box.value = query
    show()
    return [el('div', { class: 'search' }, el('label', { for: 'search-box' }, 'Company, product or topic'), box), results]
  },
  setup() {
    const toggles = (key, options) => options.map(({ id, name }) => {
      const box = el('input', { type: 'checkbox', checked: store.settings[key].includes(id), onchange: () => store.updateSettings({ [key]: options.map(o => o.id).filter(o => o === id ? box.checked : store.settings[key].includes(o)) }) })
      return el('label', { class: 'option' }, box, el('span', {}, name))
    })
    const lengths = LENGTHS.map(length => el('label', { class: 'option' },
      el('input', { type: 'radio', name: 'length', checked: store.settings.length === length, onchange: () => store.updateSettings({ length }) }),
      el('span', {}, `${length} stories, about ${readingMinutes(length)} minutes`)))
    return [
      el('fieldset', {}, el('legend', {}, 'Topics'), toggles('topics', TOPICS)),
      el('fieldset', { class: 'compact' }, el('legend', {}, 'Companies to put first'), toggles('companies', COMPANIES.map(name => ({ id: name, name })))),
      el('fieldset', {}, el('legend', {}, 'Longest brief'), lengths),
      el('section', { class: 'card' }, el('h2', {}, 'Where the news comes from'),
        el('ul', { class: 'sources' }, news.sources.map(source => el('li', {}, outside(source.homepage, source.name), el('span', { class: source.ok ? '' : 'fault' }, source.ok ? plural(source.count, 'item', 'items') : source.error))))),
      el('p', { class: 'small' }, 'Your settings, read marks and saved stories stay on this device.')
    ]
  }
}

/* The readout: how much is left, on every view */

const setReadout = (title, detail) => { $('readout').textContent = title; $('detail').textContent = detail }

const showReadout = () => {
  if (!news?.generatedAt) return
  const updated = `Updated ${timeAgo(news.generatedAt)}.`
  const brief = selectBrief(news, store.settings)
  const left = brief.filter(story => !store.isRead(story.id)).length
  const current = view()
  $('gauge').hidden = current !== 'today' || !brief.length
  if (current === 'today') {
    if (!brief.length) return setReadout('No new stories', updated)
    $('gauge').replaceChildren(...brief.map((_, index) => el('i', { class: index < brief.length - left ? 'done' : '' })))
    setReadout(left ? `${plural(left, 'story', 'stories')} left` : 'You’re up to date', left ? `About ${plural(readingMinutes(left), 'minute', 'minutes')}. ${updated}` : `That was all ${brief.length}. ${updated}`)
    showEnd(brief, left)
  }
  if (current === 'week') setReadout('This week', `The biggest stories of the past seven days. ${updated}`)
  if (current === 'saved') setReadout(plural(store.saved().length, 'saved story', 'saved stories'), 'Kept on this device until you remove them.')
  if (current === 'search') setReadout('Search', `${plural(news.stories.length, 'story', 'stories')} from the past seven days.`)
  if (current === 'setup') setReadout('Settings', 'Changes apply straight away.')
}

const showEnd = (brief, left) => {
  if (!$('end')) return
  const finish = () => {
    undo = brief.map(story => story.id).filter(id => !store.isRead(id))
    store.setRead(undo, true)
    render()
    $('end').scrollIntoView({ block: 'center' })
  }
  const back = () => { store.setRead(undo, false); undo = null; render() }
  $('end').replaceChildren(...(left
    ? [el('p', { class: 'note-title' }, 'That’s the whole brief'), el('p', {}, 'Nothing more loads below this line.'), el('button', { type: 'button', class: 'button', onclick: finish }, 'Mark the rest as read')]
    : [el('p', { class: 'note-title' }, 'All done'), el('p', {}, 'The next stories arrive with the next update, a few hours from now.'), undo && el('button', { type: 'button', class: 'button', onclick: back }, 'Undo')]
  ).filter(Boolean))
}

/* The summary of one story. It has its own address, so the back button closes it. */

let openedHere = false

const openSummary = () => {
  const id = storyIn(location.href)
  const story = news?.stories?.find(known => known.id === id) ?? store.saved().find(known => known.id === id)
  if (!story) return leaveSummary()
  const save = $('summary-save')
  const show = () => {
    save.setAttribute('aria-pressed', store.isSaved(id))
    save.setAttribute('aria-label', `Save: ${story.title}`)
  }
  save.onclick = () => { store.toggleSaved(story); show(); render() }
  show()
  $('summary-body').replaceChildren(...summaryOf(story, { el, outside }).filter(Boolean))
  $('summary').dataset.story = id
  if (!$('summary').open) $('summary').showModal()
  $('summary').scrollTop = 0
  $('summary-title').focus()
}
const leaveSummary = () => {
  if (openedHere) return history.back()
  history.replaceState(null, '', `#${lastView}`)
}
$('summary-close').addEventListener('click', () => $('summary').close())
$('summary').addEventListener('click', event => { if (event.target === $('summary')) $('summary').close() })
$('summary').addEventListener('close', () => {
  const id = $('summary').dataset.story
  // Saving redraws the list, so the browser can't always find the headline to return to by itself.
  document.querySelector(`main a[href="#story-${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
  if (storyIn(location.href)) leaveSummary()
})

/* Page */

const render = () => {
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === `#${view()}`) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  if (!news) return
  $('main').dataset.view = view()
  const needsNews = view() !== 'saved' && view() !== 'setup'
  $('gauge').hidden = true
  if (!news.generatedAt) setReadout(needsNews ? 'No news yet' : view() === 'saved' ? 'Saved stories' : 'Settings', '')
  $('main').replaceChildren(...(!news.generatedAt && needsNews
    ? [note('No news collected yet', 'The first update fills this page. If you just set the site up, run the update once.')]
    : [news.generatedAt && isStale(news.generatedAt) && needsNews && el('p', { class: 'warning' }, `Updates may have stopped. These stories were collected ${timeAgo(news.generatedAt)}.`), ...views[view()]()].filter(Boolean)))
  showReadout()
}

const showLoadError = () => {
  setReadout('Can’t reach the news', '')
  $('main').replaceChildren(note('The news could not be loaded', 'Check your connection, then try again.', el('button', { type: 'button', class: 'button', onclick: load }, 'Try again')))
}

async function load() {
  lastCheck = Date.now()
  try {
    const response = await fetch('data/news.json', { cache: 'no-cache' })
    if (!response.ok) throw new Error(`Error ${response.status}`)
    const latest = await response.json()
    const changed = latest.generatedAt !== news?.generatedAt
    news = latest
    if (changed) render()
    if (storyIn(location.href) && !$('summary').open) openSummary()
  } catch {
    // Keep showing the stories already on screen when only the re-check failed.
    if (!news) showLoadError()
  }
}

addEventListener('hashchange', event => {
  if (storyIn(location.href)) { openedHere = true; return openSummary() }
  $('summary').close()
  // Back from a story to the list it was opened from: keep the reader's place.
  if (storyIn(event.oldURL) && $('main').dataset.view === view()) return
  undo = null
  render()
  if (news) scrollTo(0, 0)
})
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - lastCheck > RECHECK_AFTER) load()
})
$('date').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
render()
load()
// Some embedded browsers refuse service workers outright; the page works without one.
try { navigator.serviceWorker?.register('sw.js').catch(() => {}) } catch {}
