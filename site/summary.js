// The condensed view of one story. It shows only what the outlet itself wrote and sent, with its name and a link.
import { TOPICS, timeAgo } from './brief.js'

const KINDS = {
  official: 'An official source: the organisation’s own announcement',
  news: 'An established news outlet',
  trade: 'A specialist publication for the industry',
  research: 'A research publisher'
}
const hostOf = address => new URL(address).hostname.replace(/^www\./, '')
const dateOf = iso => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))

/** Stories saved before this view existed, and those that have left their feed, still have their short summary. */
const briefOf = story => {
  const { points = [], full = false, picture = null, author = '' } = story.brief ?? {}
  return { points: points.length ? points : [story.summary].filter(Boolean), full, picture, author }
}
const explain = (points, full, publisher) => {
  if (!points.length) return `${publisher} doesn’t send out a text for this story, so there are no key points to show.`
  return full ? `Sentences taken word for word from the ${publisher} report.` : `${publisher} sends out only this introduction, shown word for word.`
}

export const summaryOf = (story, { el, outside }) => {
  const { points, full, picture, author } = briefOf(story)
  const { publisher } = story
  // The picture appears once it has loaded, so a slow or refused one never leaves an empty frame or a lone caption.
  const figure = picture && el('figure', { hidden: true },
    el('img', { referrerpolicy: 'no-referrer', onload: () => { figure.hidden = false }, src: picture.url, alt: picture.alt || picture.caption || `Picture from the ${publisher} report` }),
    el('figcaption', {}, picture.caption && `${picture.caption} `, `Picture from ${publisher}.`))
  return [
    el('p', { class: 'summary-topic' }, TOPICS.find(topic => topic.id === story.topic)?.name),
    el('h2', { id: 'summary-title', tabindex: '-1' }, story.title),
    el('p', { class: 'meta' }, el('strong', {}, publisher), ` ${timeAgo(story.publishedAt)}`),
    figure,
    points.length > 0 && el('h3', {}, full ? 'Key points' : 'In short'),
    points.length > 0 && el('ul', { class: 'points' }, points.map(point => el('li', {}, point))),
    el('p', { class: 'small' }, explain(points, full, publisher)),
    el('section', { class: 'source', 'aria-label': 'Source' },
      el('h3', {}, 'Source'),
      el('p', {}, el('strong', {}, publisher), KINDS[story.kind] && `. ${KINDS[story.kind]}.`),
      el('p', {}, [author && `By ${author}`, dateOf(story.publishedAt)].filter(Boolean).join(', ')),
      story.also.length > 0 && el('p', {}, 'Also reported by ', story.also.flatMap((outlet, i) => [i ? ', ' : null, outside(outlet.url, outlet.name)]), '.'),
      outside(story.url, `Read the original at ${hostOf(story.url)}`, { class: 'button' }))
  ]
}
