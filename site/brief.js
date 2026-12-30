// Choosing and describing stories. No page code here, so it runs the same in the browser and in the tests.

const HOUR = 3_600_000

export const TOPICS = [
  { id: 'models', name: 'New AI models and features' },
  { id: 'ai', name: 'AI news and research' },
  { id: 'space', name: 'SpaceX, Starlink and space' },
  { id: 'ev', name: 'Tesla, EVs and robots' },
  { id: 'neuro', name: 'Neuralink and brain tech' },
  { id: 'energy', name: 'Solar, batteries and energy' },
  { id: 'grid', name: 'Electrical industry and grid' },
  { id: 'chips', name: 'Electronics and chips' }
]
export const COMPANIES = ['SpaceX', 'Starlink', 'Tesla', 'Neuralink', 'OpenAI', 'Anthropic', 'Google', 'Meta', 'xAI', 'Nvidia', 'NASA']
export const LENGTHS = [10, 20, 30]

const FOLLOWED_BONUS = 1.5
const WEEK_LENGTH = 30

/** Best first. Newer wins between equals, and the id settles exact ties so the order never shuffles. */
const rank = (stories, { generatedAt, settings, hours, agePenalty }) => {
  const now = Date.parse(generatedAt)
  return stories
    .map(story => ({ story, age: (now - Date.parse(story.publishedAt)) / HOUR }))
    .filter(({ story, age }) => age <= hours && settings.topics.includes(story.topic))
    .map(({ story, age }) => ({
      story,
      value: story.score + (story.companies.some(name => settings.companies.includes(name)) ? FOLLOWED_BONUS : 0) - agePenalty * age / hours
    }))
    .sort((a, b) => b.value - a.value || a.story.id.localeCompare(b.story.id))
    .map(({ story }) => story)
}

/** Fills the list in rounds: two from every topic, then the best of the rest without one topic taking over, then anything left. */
const pick = (ranked, length) => {
  const chosen = new Set()
  const perOutlet = Math.max(2, Math.ceil(length / 5))
  const count = test => [...chosen].filter(test).length
  for (const perTopic of [Math.min(2, length), Math.ceil(length * 0.35), length]) {
    for (const story of ranked) {
      if (chosen.size >= length) break
      if (chosen.has(story)) continue
      if (count(s => s.publisher === story.publisher) >= perOutlet || count(s => s.topic === story.topic) >= perTopic) continue
      chosen.add(story)
    }
  }
  return ranked.filter(story => chosen.has(story))
}

export const selectBrief = (data, settings) =>
  pick(rank(data.stories, { generatedAt: data.generatedAt, settings, hours: 24, agePenalty: 1 }), settings.length)

export const selectWeek = (data, settings) =>
  pick(rank(data.stories, { generatedAt: data.generatedAt, settings, hours: 7 * 24, agePenalty: 0.5 }), WEEK_LENGTH)

export const search = ({ stories }, text) => {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return stories.filter(story => {
    const content = [story.title, story.summary, story.publisher, ...story.companies, ...story.also.map(outlet => outlet.name)].join(' ').toLowerCase()
    return words.every(word => content.includes(word))
  })
}

export const groupByTopic = stories => TOPICS
  .map(topic => ({ topic, stories: stories.filter(story => story.topic === topic.id) }))
  .filter(group => group.stories.length)

export const timeAgo = (iso, now = Date.now()) => {
  const minutes = Math.round((now - Date.parse(iso)) / 60_000)
  const hours = Math.round(minutes / 60)
  if (minutes < 2) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

/** About 20 seconds for a headline and its summary. */
export const readingMinutes = count => Math.ceil(count / 3)

export const isStale = (generatedAt, now = Date.now()) => now - Date.parse(generatedAt) > 24 * HOUR
