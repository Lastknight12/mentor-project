import { Router } from 'express'
import { browseMovies } from '../catalogue.js'
import {
  createGroupRoom,
  getGroupRoom,
  joinGroupRoom,
  publicGroupRoom,
  saveGroupAnswers,
  saveGroupRecommendations,
} from '../store.js'

const MOODS = new Set([
  'funny',
  'exciting',
  'heartwarming',
  'adventure',
  'thoughtful',
  'any',
])
const PERIODS = new Set(['any', 'new', 'classic'])
const MOOD_GENRES = {
  funny: [35, 10751],
  exciting: [53, 28, 80, 9648],
  heartwarming: [18, 10749, 10751, 16],
  adventure: [12, 14, 878, 28],
  thoughtful: [18, 36, 99, 9648],
  any: [],
}

function roomCode(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6)
}

function participantId(value) {
  return String(value || '').trim().slice(0, 64)
}

function validateAnswers(value) {
  const genreIds = Array.isArray(value?.genreIds)
    ? [...new Set(value.genreIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))].slice(0, 3)
    : []
  const mood = MOODS.has(value?.mood) ? value.mood : 'any'
  const period = PERIODS.has(value?.period) ? value.period : 'any'

  if (Array.isArray(value?.genreIds) && value.genreIds.length > 3) {
    throw new Error('Оберіть не більше трьох жанрів')
  }
  return { genreIds, mood, period }
}

function scoreMovie(movie, participants) {
  const movieGenres = new Set((movie.genres || []).map((genre) => Number(genre.id)))
  const scores = participants.map(({ answers }) => {
    const preferredGenres = answers.genreIds || []
    const genreScore = preferredGenres.length
      ? preferredGenres.filter((id) => movieGenres.has(id)).length / preferredGenres.length
      : 0.65
    const moodGenres = MOOD_GENRES[answers.mood] || []
    const moodScore = answers.mood === 'any'
      ? 0.65
      : moodGenres.some((id) => movieGenres.has(id)) ? 1 : 0.25
    const year = Number(movie.year) || 0
    const periodScore = answers.period === 'any'
      ? 0.65
      : answers.period === 'new'
        ? (year >= 2015 ? 1 : 0.25)
        : year > 0 && year <= 2005 ? 1 : 0.25
    const qualityScore = Math.min(Math.max(Number(movie.rating || 0) / 10, 0), 1)
    return 55 * genreScore + 25 * moodScore + 15 * periodScore + 5 * qualityScore
  })

  const average = scores.reduce((sum, value) => sum + value, 0) / Math.max(scores.length, 1)
  const lowest = Math.min(...scores)
  return {
    matchScore: Math.round(average * 0.75 + lowest * 0.25),
    participantScores: scores.map((score) => Math.round(score)),
  }
}

async function recommendForRoom(room) {
  const pages = await Promise.all(
    [1, 2, 3].map((page) => browseMovies({ page, sort: 'popularity_desc' })),
  )
  const seen = new Set()
  const candidates = pages.flatMap((page) => page.results || []).filter((movie) => {
    if (!movie?.id || seen.has(movie.id) || !movie.posterUrl) return false
    seen.add(movie.id)
    return true
  })

  const ranked = candidates
    .map((movie) => ({
      ...movie,
      ...scoreMovie(movie, room.participants),
    }))
    .sort((a, b) => b.matchScore - a.matchScore || b.rating - a.rating)
    .slice(0, 3)
    .map((movie, index) => ({
      id: movie.id,
      title: movie.title,
      year: movie.year,
      rating: movie.rating,
      overview: movie.overview,
      posterUrl: movie.posterUrl,
      genres: movie.genres,
      matchScore: movie.matchScore,
      participantScores: movie.participantScores,
      label: index === 0 ? 'Найкращий спільний збіг' : index === 1 ? 'Ще один варіант' : 'Спробуйте щось нове',
    }))

  return ranked
}

export const groupRoomsRouter = Router()

groupRoomsRouter.post('/', async (req, res) => {
  try {
    const created = await createGroupRoom(req.body?.name)
    res.status(201).json(created)
  } catch (error) {
    res.status(400).json({ error: error.message || 'Не вдалося створити кімнату' })
  }
})

groupRoomsRouter.post('/:code/join', async (req, res) => {
  try {
    const joined = await joinGroupRoom(roomCode(req.params.code), req.body?.name)
    if (!joined) return res.status(404).json({ error: 'Кімнату не знайдено або її термін дії завершився' })
    res.status(201).json(joined)
  } catch (error) {
    res.status(400).json({ error: error.message || 'Не вдалося приєднатися до кімнати' })
  }
})

groupRoomsRouter.get('/:code', (req, res) => {
  const code = roomCode(req.params.code)
  const id = participantId(req.query.participantId)
  const room = getGroupRoom(code)
  if (!room) return res.status(404).json({ error: 'Кімнату не знайдено або її термін дії завершився' })
  const result = publicGroupRoom(room, id)
  if (!result) return res.status(403).json({ error: 'Цей учасник не належить до кімнати' })
  res.json(result)
})

groupRoomsRouter.post('/:code/answers', async (req, res) => {
  try {
    const answers = validateAnswers(req.body?.answers)
    const room = await saveGroupAnswers(
      roomCode(req.params.code),
      participantId(req.body?.participantId),
      answers,
    )
    if (!room) return res.status(404).json({ error: 'Кімнату або учасника не знайдено' })
    res.json(publicGroupRoom(room, participantId(req.body?.participantId)))
  } catch (error) {
    res.status(400).json({ error: error.message || 'Не вдалося зберегти відповіді' })
  }
})

groupRoomsRouter.get('/:code/recommendations', async (req, res) => {
  const code = roomCode(req.params.code)
  const id = participantId(req.query.participantId)
  const room = getGroupRoom(code)
  if (!room) return res.status(404).json({ error: 'Кімнату не знайдено або її термін дії завершився' })
  if (!publicGroupRoom(room, id)) return res.status(403).json({ error: 'Цей учасник не належить до кімнати' })

  if (room.recommendations) return res.json({ recommendations: room.recommendations })
  if (room.participants.some((item) => !item.answers)) {
    return res.status(409).json({ error: 'Ще не всі учасники заповнили анкету' })
  }

  try {
    const recommendations = await recommendForRoom(room)
    const saved = await saveGroupRecommendations(code, recommendations)
    res.json({ recommendations: saved || recommendations })
  } catch (error) {
    res.status(500).json({ error: error.message || 'Не вдалося підібрати фільми' })
  }
})
