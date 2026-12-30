import { TOPICS, COMPANIES, LENGTHS } from './brief.js'

const KEY = 'tech-brief'
const READ_LIMIT = 1000

const listOf = (value, allowed, fallback) => Array.isArray(value) ? value.filter(entry => allowed.includes(entry)) : fallback
const cleanSettings = (raw = {}) => ({
  topics: listOf(raw?.topics, TOPICS.map(topic => topic.id), TOPICS.map(topic => topic.id)),
  companies: listOf(raw?.companies, COMPANIES, ['SpaceX', 'Starlink', 'Tesla', 'Neuralink']),
  length: LENGTHS.includes(raw?.length) ? raw.length : 20
})

const load = storage => {
  try { return JSON.parse(storage.getItem(KEY)) ?? {} } catch { return {} }
}

/** What the reader has read, saved and chosen. It stays on this device. */
export const createStore = storage => {
  const raw = load(storage)
  let read = new Set(Array.isArray(raw.read) ? raw.read : [])
  let saved = Array.isArray(raw.saved) ? raw.saved.filter(story => story?.id && story.url) : []
  let settings = cleanSettings(raw.settings)

  const persist = () => {
    // Private browsing or a full disk can refuse this; the page then remembers until it is closed.
    try { storage.setItem(KEY, JSON.stringify({ read: [...read], saved, settings })) } catch {}
  }

  return {
    get settings() { return settings },
    updateSettings(change) { settings = cleanSettings({ ...settings, ...change }); persist() },
    isRead: id => read.has(id),
    setRead(ids, value) {
      for (const id of ids) { read.delete(id); if (value) read.add(id) }
      read = new Set([...read].slice(-READ_LIMIT))
      persist()
    },
    isSaved: id => saved.some(story => story.id === id),
    toggleSaved(story) {
      saved = saved.some(({ id }) => id === story.id) ? saved.filter(({ id }) => id !== story.id) : [story, ...saved]
      persist()
    },
    saved: () => [...saved]
  }
}
