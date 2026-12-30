const HOUR = 3_600_000
export const makeNews = ({ now = Date.now(), ageHours = 1 } = {}) => {
  const generated = now - ageHours * HOUR
  const story = (id, topic, title, over = {}) => ({
    id, topic, title, url: `https://news.example/${id}`, summary: `Summary of ${id}.`, companies: [], publisher: `Outlet ${id}`,
    publishedAt: new Date(generated - 2 * HOUR).toISOString(), also: [], weight: 2, points: 0, score: 2, ...over
  })
  return {
    generatedAt: new Date(generated).toISOString(),
    sources: [{ id: 'a', name: 'Good source', homepage: 'https://good.example/', ok: true, count: 5 }, { id: 'b', name: 'Bad source', homepage: 'https://bad.example/', ok: false, count: 0, error: 'The site answered with error 403' }],
    stories: [
      story('m1', 'models', 'OpenAI launches GPT-6', { also: [{ name: 'The Verge', url: 'https://verge.example/1' }], score: 6 }),
      story('s1', 'space', 'Starship reaches orbit', { companies: ['SpaceX'] }),
      story('n1', 'neuro', 'Neuralink helps patient type', { companies: ['Neuralink'] }),
      story('g1', 'grid', 'New high-voltage line approved'),
      story('old', 'chips', 'Older chip story', { publishedAt: new Date(generated - 80 * HOUR).toISOString() })
    ]
  }
}
