
import { Router } from 'express'
import { optionalAuth, requireAuth } from '../auth.js'
import {
  browseMovies,
  getBeethovenCollection,
  listGenres,
  movieDetails,
  moviesByIds,
  quizQuestions,
  randomMovie,
} from '../catalogue.js'
import { getVideo, listVideoIds } from '../videos.js'
import {
  getReviewSummary,
  isFavorite,
  listReviews,
  upsertReview,
} from '../store.js'

function pageNumber(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 1
}

function movieId(value) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

function readFilters(req) {
  return {
    page: pageNumber(req.query.page),
    genreId: req.query.genre ? Number(req.query.genre) : null,
    year: req.query.year ? Number(req.query.year) : null,
    minRating: req.query.minRating ? Number(req.query.minRating) : null,
    country: /^[A-Za-z]{2}$/.test(String(req.query.country || ''))
      ? String(req.query.country).toUpperCase()
      : null,
    sort: String(req.query.sort || 'popularity_desc'),
    query: String(req.query.query || '').trim(),
  }
}

// Додає прапорець hasVideo фільмам, які можна дивитися на сайті
async function markVideos(moviePage) {
  const ids = new Set(await listVideoIds())
  if (!ids.size || !Array.isArray(moviePage.results)) return moviePage
  return {
    ...moviePage,
    results: moviePage.results.map((movie) =>
      ids.has(movie.id) ? { ...movie, hasVideo: true } : movie,
    ),
  }
}

export const moviesRouter = Router()

moviesRouter.get('/genres', async (req, res) => {
  const genres = await listGenres()
  res.json({ genres })
})

moviesRouter.get('/quiz', async (req, res) => {
  const count = Math.min(Math.max(Number(req.query.count) || 10, 3), 15)
  const questions = await quizQuestions(count)
  if (!questions.length) {
    return res.status(503).json({ error: 'Не вдалося підготувати вікторину' })
  }
  res.json({ questions })
})

moviesRouter.get('/online', async (req, res) => {
  const ids = await listVideoIds()
  const movies = await moviesByIds(ids)
  res.json({ items: movies.map((movie) => ({ ...movie, hasVideo: true })) })
})

// Сімейна колекція фільмів про Бетховена
moviesRouter.get('/beethoven', async (req, res) => {
  const items = await getBeethovenCollection()
  res.json({ items })
})

moviesRouter.get('/random', async (req, res) => {
  const genreId = req.query.genre ? Number(req.query.genre) : null
  const exclude = String(req.query.exclude || '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 100)
  const movie = await randomMovie({ genreId, exclude })
  if (!movie) {
    return res.status(404).json({ error: 'Не знайшли фільм за цим жанром' })
  }
  res.json(movie)
})

moviesRouter.get('/search', async (req, res) => {
  const filters = readFilters(req)
  if (!filters.query) {
    return res.status(400).json({ error: 'Введіть назву фільму для пошуку' })
  }
  const moviePage = await browseMovies(filters)
  res.json(await markVideos(moviePage))
})

moviesRouter.get('/', async (req, res) => {
  const moviePage = await browseMovies(readFilters(req))
  res.json(await markVideos(moviePage))
})

moviesRouter.get('/:id/reviews', async (req, res) => {
  const id = movieId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Некоректний ідентифікатор фільму' })
  res.json({
    reviews: listReviews(id),
    reviewSummary: getReviewSummary(id),
  })
})

moviesRouter.post('/:id/reviews', requireAuth, async (req, res) => {
  const id = movieId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Некоректний ідентифікатор фільму' })

  const rating = Number(req.body?.rating)
  const text = String(req.body?.text || '').trim()

  if (!Number.isFinite(rating) || rating < 1 || rating > 10) {
    return res.status(400).json({ error: 'Оцінка має бути від 1 до 10' })
  }
  if (text.length < 3) {
    return res.status(400).json({ error: 'Напишіть хоча б кілька слів про фільм' })
  }
  if (text.length > 1200) {
    return res.status(400).json({ error: 'Рецензія не може бути довшою за 1200 символів' })
  }

  const review = await upsertReview({
    userId: req.user.id,
    movieId: id,
    rating: Math.round(rating),
    text,
  })

  res.status(201).json({
    review,
    reviews: listReviews(id),
    reviewSummary: getReviewSummary(id),
  })
})

moviesRouter.get('/:id', optionalAuth, async (req, res) => {
  const id = movieId(req.params.id)
  if (!id) return res.status(400).json({ error: 'Некоректний ідентифікатор фільму' })

  const result = await movieDetails(id, { withSimilar: true })
  if (!result.movie) {
    return res.status(404).json({ error: 'Фільм не знайдено' })
  }

  const reviews = listReviews(id)
  const myReview = req.user
    ? reviews.find((review) => review.userId === req.user.id) || null
    : null

  res.json({
    ...result.movie,
    source: result.source,
    video: await getVideo(id),
    reviews,
    reviewSummary: getReviewSummary(id),
    isFavorite: req.user ? isFavorite(req.user.id, id) : false,
    myReview,
  })
})
