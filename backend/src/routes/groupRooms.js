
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
  funny: [35],
  exciting: [53, 28, 80, 9648, 878],
  heartwarming: [10751],
  adventure: [12, 14, 878, 28],
  thoughtful: [18, 36, 99, 9648],
  any: [],
}

const GENRE_NAME_TO_ID = new Map([
  ['бойовик', 28], ['action', 28],
  ['пригоди', 12], ['adventure', 12],
  ['анімація', 16], ['animation', 16],
  ['комедія', 35], ['comedy', 35],
  ['кримінал', 80], ['crime', 80],
  ['драма', 18], ['drama', 18],
  ['фентезі', 14], ['fantasy', 14],
  ['історія', 36], ['history', 36],
  ['жахи', 27], ['horror', 27],
  ['музика', 10402], ['music', 10402],
  ['детектив', 9648], ['mystery', 9648],
  ['романтика', 10749], ['romance', 10749],
  ['сімейний', 10751], ['family', 10751],
  ['фантастика', 878], ['science fiction', 878],
  ['трилер', 53], ['thriller', 53],
  ['війна', 10752], ['war', 10752],
  ['вестерн', 37], ['western', 37],
])

const GENRE_ID_TO_NAME = {
  12: 'Пригоди',
  14: 'Фентезі',
  16: 'Анімація',
  18: 'Драма',
  27: 'Жахи',
  28: 'Бойовик',
  35: 'Комедія',
  36: 'Історія',
  37: 'Вестерн',
  53: 'Трилер',
  80: 'Кримінал',
  878: 'Фантастика',
  9648: 'Детектив',
  10402: 'Музика',
  10749: 'Романтика',
  10751: 'Сімейний',
  10752: 'Війна',
}

function getMovieGenreIds(movie) {
  const raw = Array.isArray(movie.genre_ids) && movie.genre_ids.length
    ? movie.genre_ids
    : Array.isArray(movie.genres)
      ? movie.genres
      : []

  return [...new Set(raw.map((genre) => {
    if (genre && typeof genre === 'object') {
      const id = Number(genre.id)
      if (Number.isInteger(id) && id > 0) return id

      return GENRE_NAME_TO_ID.get(
        String(genre.name || '').trim().toLowerCase(),
      )
    }

    const numericId = Number(genre)
    if (Number.isInteger(numericId) && numericId > 0) return numericId

    return GENRE_NAME_TO_ID.get(
      String(genre || '').trim().toLowerCase(),
    )
  }).filter((id) => Number.isInteger(id) && id > 0))]
}

function normalizeMovieCandidate(movie) {
  const genreIds = getMovieGenreIds(movie)
  const sourceNames = new Map(
    (Array.isArray(movie.genres) ? movie.genres : [])
      .filter((item) => item && typeof item === 'object')
      .map((item) => [Number(item.id), item.name]),
  )

  const title = movie.title || movie.name || 'Без назви'
  const releaseDate = movie.releaseDate || movie.release_date || ''
  const year = Number(
    movie.year ?? String(releaseDate).slice(0, 4),
  ) || null

  const posterUrl =
    movie.posterUrl ||
    (movie.poster_path
      ? `/api/media/tmdb/w500${movie.poster_path}`
      : `/api/media/poster/${movie.id}?title=${encodeURIComponent(title)}`)

  return {
    ...movie,
    title,
    year,
    rating: Number(movie.rating ?? movie.vote_average ?? 0),
    voteCount: Number(movie.voteCount ?? movie.vote_count ?? 0),
    popularity: Number(movie.popularity || 0),
    posterUrl,
    genres: genreIds.map((id) => ({
      id,
      name: sourceNames.get(id) || GENRE_ID_TO_NAME[id] || `Жанр ${id}`,
    })),
  }
}

function roomCode(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6)
}

function participantId(value) {
  return String(value || '').trim().slice(0, 64)
}

function validateAnswers(value) {
  const genreIds = Array.isArray(value?.genreIds)
    ? [...new Set(
        value.genreIds
          .map(Number)
          .filter((id) => Number.isInteger(id) && id > 0),
      )].slice(0, 3)
    : []

  const mood = MOODS.has(value?.mood) ? value.mood : 'any'
  const period = PERIODS.has(value?.period) ? value.period : 'any'

  if (Array.isArray(value?.genreIds) && value.genreIds.length > 3) {
    throw new Error('Оберіть не більше трьох жанрів')
  }

  return { genreIds, mood, period }
}

function matchesParticipantPreferences(movie, answers) {
  const movieGenres = new Set(getMovieGenreIds(movie))
  const preferredGenres = answers.genreIds || []

  if (
    preferredGenres.length &&
    !preferredGenres.some((id) => movieGenres.has(id))
  ) {
    return false
  }

  if (answers.mood === 'heartwarming') {
    if (!movieGenres.has(10751)) return false

    const unsuitableGenres = [27, 53, 80, 10752]
    if (unsuitableGenres.some((id) => movieGenres.has(id))) {
      return false
    }
  } else if (answers.mood !== 'any') {
    const moodGenres = MOOD_GENRES[answers.mood] || []
    if (!moodGenres.some((id) => movieGenres.has(id))) {
      return false
    }
  }

  const year = Number(movie.year) || 0

  if (answers.period === 'new' && (!year || year < 2015)) {
    return false
  }

  if (answers.period === 'classic' && (!year || year > 2005)) {
    return false
  }

  return true
}

function scoreMovie(movie, participants) {
  const movieGenres = new Set(getMovieGenreIds(movie))

  const scores = participants.map(({ answers }) => {
    const preferredGenres = answers.genreIds || []

    const genreScore = preferredGenres.length
      ? preferredGenres.filter((id) => movieGenres.has(id)).length /
        preferredGenres.length
      : 1

    const qualityScore = Math.min(
      Math.max(Number(movie.rating || 0) / 10, 0),
      1,
    )

    return 55 * genreScore + 40 + 5 * qualityScore
  })

  const average =
    scores.reduce((sum, value) => sum + value, 0) /
    Math.max(scores.length, 1)

  const lowest = Math.min(...scores)

  return {
    matchScore: Math.round(average * 0.75 + lowest * 0.25),
    participantScores: scores.map((score) => Math.round(score)),
  }
}

async function recommendForRoom(room) {
  // Перевірка конфліктних жанрів між учасниками
  const participantGenres = room.participants.map(
    ({ answers }) => new Set(answers?.genreIds || []),
  )

  const hasGenreConflict =
    participantGenres.some((genres) => genres.has(27)) &&
    participantGenres.some((genres) => genres.has(10751))

  const selectedGenreIds = [
    ...new Set(
      room.participants.flatMap(
        ({ answers }) => answers?.genreIds || [],
      ),
    ),
  ]

  const genreFilter = selectedGenreIds.length
    ? selectedGenreIds.join('|')
    : undefined

  const firstPage = await browseMovies({
    page: 1,
    genreId: genreFilter,
    sort: 'popularity_desc',
  })

  const pageCount = Math.min(
    Math.max(Number(firstPage.totalPages) || 1, 1),
    5,
  )

  const otherPages = await Promise.all(
    Array.from(
      { length: pageCount - 1 },
      (_, index) =>
        browseMovies({
          page: index + 2,
          genreId: genreFilter,
          sort: 'popularity_desc',
        }),
    ),
  )

  const seen = new Set()

  const candidates = [firstPage, ...otherPages]
    .flatMap((page) => page.results || [])
    .map(normalizeMovieCandidate)
    .filter((movie) => {
      const id = String(movie?.id || '')

      if (!id || seen.has(id) || !movie.posterUrl) {
        return false
      }

      seen.add(id)

      // Не рекомендуємо фільми при конфлікті жанрів
      if (hasGenreConflict) return false

      return room.participants.every(({ answers }) =>
        matchesParticipantPreferences(movie, answers),
      )
    })

  return candidates
    .map((movie) => ({
      ...movie,
      ...scoreMovie(movie, room.participants),
    }))
    .sort(
      (a, b) =>
        b.matchScore - a.matchScore ||
        Number(b.rating || 0) - Number(a.rating || 0) ||
        Number(b.voteCount || 0) - Number(a.voteCount || 0) ||
        Number(b.popularity || 0) - Number(a.popularity || 0),
    )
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
      label:
        index === 0
          ? 'Найкращий спільний збіг'
          : index === 1
            ? 'Ще один варіант'
            : 'Спробуйте щось нове',
    }))
}

export const groupRoomsRouter = Router()

groupRoomsRouter.post('/', async (req, res) => {
  try {
    const created = await createGroupRoom(req.body?.name)
    res.status(201).json(created)
  } catch (error) {
    res.status(400).json({
      error: error.message || 'Не вдалося створити кімнату',
    })
  }
})

groupRoomsRouter.post('/:code/join', async (req, res) => {
  try {
    const joined = await joinGroupRoom(
      roomCode(req.params.code),
      req.body?.name,
    )

    if (!joined) {
      return res.status(404).json({
        error: 'Кімнату не знайдено або її термін дії завершився',
      })
    }

    res.status(201).json(joined)
  } catch (error) {
    res.status(400).json({
      error: error.message || 'Не вдалося приєднатися до кімнати',
    })
  }
})

groupRoomsRouter.get('/:code', (req, res) => {
  const code = roomCode(req.params.code)
  const id = participantId(req.query.participantId)
  const room = getGroupRoom(code)

  if (!room) {
    return res.status(404).json({
      error: 'Кімнату не знайдено або її термін дії завершився',
    })
  }

  const result = publicGroupRoom(room, id)

  if (!result) {
    return res.status(403).json({
      error: 'Цей учасник не належить до кімнати',
    })
  }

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

    if (!room) {
      return res.status(404).json({
        error: 'Кімнату або учасника не знайдено',
      })
    }

    res.json(
      publicGroupRoom(room, participantId(req.body?.participantId)),
    )
  } catch (error) {
    res.status(400).json({
      error: error.message || 'Не вдалося зберегти відповіді',
    })
  }
})

groupRoomsRouter.get('/:code/recommendations', async (req, res) => {
  const code = roomCode(req.params.code)
  const id = participantId(req.query.participantId)
  const room = getGroupRoom(code)

  if (!room) {
    return res.status(404).json({
      error: 'Кімнату не знайдено або її термін дії завершився',
    })
  }

  if (!publicGroupRoom(room, id)) {
    return res.status(403).json({
      error: 'Цей учасник не належить до кімнати',
    })
  }

  if (room.recommendations) {
    return res.json({
      recommendations: room.recommendations,
    })
  }

  if (room.participants.some((item) => !item.answers)) {
    return res.status(409).json({
      error: 'Ще не всі учасники заповнили анкету',
    })
  }

  try {
    const recommendations = await recommendForRoom(room)

    if (!recommendations.length) {
      return res.status(422).json({
        error:
          'Не знайшли фільмів, які одночасно відповідають жанрам, настрою та періоду всіх учасників. Спробуйте змінити одну з відповідей.',
      })
    }

    const saved = await saveGroupRecommendations(
      code,
      recommendations,
    )

    res.json({
      recommendations: saved || recommendations,
    })
  } catch (error) {
    res.status(500).json({
      error: error.message || 'Не вдалося підібрати фільми',
    })
  }
})
