import { plainText } from './text.js'

/** Shows a report in a few of its own sentences. Nothing is reworded, so nothing can be said that the outlet didn't say. */

const MOST_POINTS = 4
const SHARE_OF_REPORT = 0.3
/** Below this an outlet has sent an introduction, not a report. */
const REPORT_WORDS = 110

const NOT_PROSE = /<(script|style|figure|figcaption|table|pre|h[1-6]|aside|footer|iframe|form|svg|video)\b[\s\S]*?<\/\1>|<blockquote[^>]*(twitter|instagram|tiktok|bluesky)[\s\S]*?<\/blockquote>|<!--[\s\S]*?-->/gi
const BLOCK_END = /<\/(p|li|div|blockquote|ul|ol|section|article)>|<br\s*\/?>/gi
const ABBREVIATION = /(?:^|[\s(“"])(?:[A-Z]|(?:[A-Z]\.)+[A-Z]|Inc|Corp|Ltd|Co|Dr|Mr|Ms|Mrs|Prof|Sen|Rep|Gov|Gen|St|vs|approx|Fig|Jan|Feb|Mar|Apr|Aug|Sept?|Oct|Nov|Dec|a\.m|p\.m|e\.g|i\.e)\.$/
const ENDS_LIKE_A_SENTENCE = /[.!?][”"’')\]]*$/
const CUT_SHORT = /(\[?(…|\.\.\.)\]?|\bmore)$/
const BOILERPLATE = /appeared first on|^the post |newsletter|subscribe|sign up|affiliate|patreon|donate|cookie|follow us|read more|continue reading|click here|copyright|©|all rights reserved|advertis|sponsored|leave a comment|e-?mail us|reach out to|tips@|image credit|photo(graph)? (by|credit)|featured image|disclosure|request a quote|product page|keep up with|learn more|https?:\/\/|update \d/i
/** These lean on something around them, such as "this" or "Figure 2", and mislead when they stand alone. */
const LEANS_ON_OTHERS = /^[“"‘']?(but|and|so|or|yet|nor|however|this|that|these|those|it|it[’']s|its|he|she|they|his|her|their|also|then|instead|meanwhile|still|here|here[’']s|there|therefore|thus|such|both|another|others?|in addition|additionally|moreover|furthermore|for example|for instance|as a result|because of this|that said|of course|again|below|above|finally|similarly|unlike)\b|\b(fig(ure|\.)? ?\d|(shown|pictured|listed|see|seen) (above|below|here)|(video|image|table|chart|photo) (above|below))\b|:$/i
const PERSONAL = /\b(I|I[’']m|I[’']ve|we|we[’']re|we[’']ve|my|our|us|you|your)\b/
const COMMON = new Set('a an the and or of to in on for with from by at as is are was were be been it its this that has have had will would can could more than not but which who their they he she said says also into over after about up out'.split(' '))

const wordsIn = text => text.toLowerCase().match(/[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*/gu) ?? []
const termsIn = text => new Set(wordsIn(text).filter(word => word.length > 2 && !COMMON.has(word)).map(word => word.length > 4 ? word.replace(/(ing|ed|es|s)$/, '') : word))
const count = (text, pattern) => text.match(pattern)?.length ?? 0

const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })
/** Splits a paragraph, keeping "U.S. grid" and a quotation of several sentences in one piece. */
const sentencesOf = paragraph => {
  const sentences = []
  let open = ''
  for (const { segment } of segmenter.segment(paragraph)) {
    open += segment
    const text = open.trim()
    if (ABBREVIATION.test(text) || count(text, /“/g) > count(text, /”/g)) continue
    if (text) sentences.push(text)
    open = ''
  }
  return open.trim() ? [...sentences, open.trim()] : sentences
}
/** Only tags end a paragraph. Line breaks in the feed's own source mean nothing. */
const paragraphsOf = html => String(html ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ')
  .replace(NOT_PROSE, '\n').replace(BLOCK_END, '\n').split('\n').map(plainText).filter(Boolean)

const isUsable = text => ENDS_LIKE_A_SENTENCE.test(text) && !CUT_SHORT.test(text) && !BOILERPLATE.test(text)

/** An introduction is short enough to show as it was sent, apart from a last sentence that was cut off. */
const fromIntroduction = sentences => {
  const usable = sentences.filter(isUsable)
  if (usable.length) return usable.slice(0, MOST_POINTS)
  return sentences.filter(text => !BOILERPLATE.test(text)).slice(0, 1)
}

/** Favours what the headline is about, what the report keeps returning to, figures, and what comes early. */
const fromReport = (sentences, title) => {
  const candidates = sentences
    .map((text, place) => ({ text, place, terms: termsIn(text) }))
    .filter(({ text }) => isUsable(text) && !text.endsWith('?') && text.length >= 45 && text.length <= 330)
  const uses = new Map()
  for (const { terms } of candidates) for (const term of terms) uses.set(term, (uses.get(term) ?? 0) + 1)
  const subject = termsIn(title)
  const valued = candidates.map(candidate => {
    const { text, place, terms } = candidate
    const returning = [...terms].reduce((sum, term) => sum + Math.min(uses.get(term) - 1, 4), 0) / Math.sqrt(terms.size + 4)
    const onSubject = [...terms].filter(term => subject.has(term)).length / Math.max(3, subject.size)
    return {
      ...candidate,
      value: returning * 0.5 + onSubject * 2.5 + (/\d/.test(text) ? 0.6 : 0) + 1.5 * (1 - place / sentences.length) + (place === 0 ? 1.5 : 0) -
        (PERSONAL.test(text.replace(/“[^”]*”/g, '')) ? 1.5 : 0) - (place > 0 && LEANS_ON_OTHERS.test(text) ? 5 : 0)
    }
  }).sort((a, b) => b.value - a.value)
  const wanted = Math.min(MOST_POINTS, Math.max(2, Math.round(sentences.length * SHARE_OF_REPORT)))
  const chosen = []
  for (const candidate of valued) {
    if (chosen.length === wanted || candidate.value < 0) break
    const repeats = chosen.some(({ terms }) => [...candidate.terms].filter(term => terms.has(term)).length > 0.6 * Math.min(terms.size, candidate.terms.size))
    if (!repeats) chosen.push(candidate)
  }
  return chosen.sort((a, b) => a.place - b.place).map(({ text }) => text)
}

/** `full` tells whether the outlet sent the report, or only an introduction to it. */
export const keyPoints = ({ title, content = '', description = '' }) => {
  const [longest] = [content, description].map(paragraphsOf).sort((a, b) => b.join(' ').length - a.join(' ').length)
  const sentences = longest.flatMap(sentencesOf)
  const full = wordsIn(longest.join(' ')).length >= REPORT_WORDS
  const points = full ? fromReport(sentences, title) : []
  return points.length ? { points, full } : { points: fromIntroduction(sentences), full: false }
}
