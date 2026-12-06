import { config, hasTmdbCredentials } from './config.js'
import { withCache } from './cache.js'
import {
  demoGenres,
  allDemoMovies,
  getDemoMovie,
  queryDemoMovies,
  randomDemoMovie,
} from './demo.js'
import {
  discoverMovies,
  discoverTopMovies,
  getGenres as getTmdbGenres,
  getMovieDetails as getTmdbMovieDetails,
  searchMovies,
} from './tmdb.js'

function imageUrl(path, size) {
  return path ? `/api/media/tmdb/${size}${path}` : null
}

function placeholder(kind, id, title) {
  return `/api/media/${kind}/${id}?title=${encodeURIComponent(title || '')}`
}

function genreItem(genre) {
  return { id: genre.id, name: genre.name }
}

function makeGenreMap(genres) {
  return new Map(genres.map((genre) => [genre.id, genre]))
}

function resolveGenres(raw, genreMap) {
  if (Array.isArray(raw.genres) && raw.genres.length) {
    return raw.genres.map(genreItem)
  }
  return (raw.genre_ids || [])
    .map((id) => genreMap.get(id))
    .filter(Boolean)
    .map(genreItem)
}

// Обираємо трейлер: спочатку українською (дубляж/субтитри), потім офіційний англійський
function resolveTrailer(raw) {
  const videos = (raw.videos?.results || []).filter(
    (video) => video.site === 'YouTube',
  )
  const trailers = videos.filter((video) => video.type === 'Trailer')
  const official = trailers.filter((video) => video.official)
  const ukrainian = trailers.find((video) => video.iso_639_1 === 'uk')
  const picked =
    ukrainian || official[0] || trailers[0] || videos[0]
  return picked?.key || null
}

function resolveCredits(raw) {
  if (!raw.credits) return { director: null, cast: [] }
  const director = raw.credits.crew?.find(
    (person) => person.job === 'Director',
  )
  return {
    director: director?.name || null,
    cast: (raw.credits.cast || []).slice(0, 6).map((person) => ({
      id: person.id,
      name: person.name,
      character: person.character || '',
      profileUrl: imageUrl(person.profile_path, 'w185'),
    })),
  }
}

const WATCH_REGIONS = ['UA', 'PL', 'US']

// Легальні сервіси, де фільм можна подивитися (дані TMDB / JustWatch).
function resolveWatch(raw) {
  const results = raw['watch/providers']?.results
  if (!results) return null
  const region = WATCH_REGIONS.find((code) => {
    const entry = results[code]
    return entry && ['flatrate', 'free', 'rent', 'buy'].some(
      (key) => entry[key]?.length,
    )
  })
  if (!region) return null
  const entry = results[region]
  const kinds = [
    ['flatrate', 'subscription'],
    ['free', 'free'],
    ['rent', 'rent'],
    ['buy', 'buy'],
  ]
  const providers = []
  const seen = new Set()
  for (const [key, type] of kinds) {
    for (const provider of entry[key] || []) {
      if (seen.has(provider.provider_id)) continue
      seen.add(provider.provider_id)
      providers.push({
        id: provider.provider_id,
        name: provider.provider_name,
        type,
        logoUrl: imageUrl(provider.logo_path, 'w185'),
      })
    }
  }
  if (!providers.length) return null
  return { region, link: entry.link || null, providers }
}

// Країни виробництва (коди ISO), напр. ['US', 'GB']
function resolveCountries(raw) {
  const fromDetails = (raw.production_countries || [])
    .map((country) => country.iso_3166_1)
    .filter(Boolean)
  return fromDetails.length ? fromDetails : raw.origin_country || []
}

function normalizeMovie(raw, genreMap) {
  const title = raw.title || raw.name || 'Без назви'
  const releaseDate = raw.release_date || ''
  const credits = resolveCredits(raw)
  return {
    id: raw.id,
    title,
    originalTitle: raw.original_title || title,
    overview: raw.overview || '',
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    rating: Math.round((raw.vote_average || 0) * 10) / 10,
    voteCount: raw.vote_count || 0,
    runtime: raw.runtime || null,
    tagline: raw.tagline || '',
    status: raw.status || '',
    language: raw.original_language || '',
    countries: resolveCountries(raw),
    popularity: raw.popularity || 0,
    genres: resolveGenres(raw, genreMap),
    posterUrl:
      imageUrl(raw.poster_path, 'w500') ||
      placeholder('poster', raw.id, title),
    backdropUrl:
      imageUrl(raw.backdrop_path, 'w1280') ||
      placeholder('backdrop', raw.id, title),
    trailerKey: resolveTrailer(raw),
    watch: resolveWatch(raw),
    director: credits.director,
    cast: credits.cast,
  }
}

// ---------- Захист: фільми 18+ повністю приховані ----------
const TITLE_PATTERN = /секс|\bsex|nude|naked|порно|porn|еротик|erotic|\bxxx\b/i
const SEX_KEYWORDS = /nudity|\bsex\b|sex scene|erotic|softcore|explicit sex|sexual/i
const STRICT_CERT = /^(NC-17|X|XXX|R18\+?|R-18)$/i
const ADULT_CERT = /^(R|18|18\+|-18|FSK ?18)$/i

async function fetchAgeInfo(id) {
  const params = new URLSearchParams({ append_to_response: 'release_dates,keywords' })
  if (!config.tmdbAccessToken && config.tmdbApiKey) {
    params.set('api_key', config.tmdbApiKey)
  }
  const headers = { accept: 'application/json' }
  if (config.tmdbAccessToken) {
    headers.authorization = `Bearer ${config.tmdbAccessToken}`
  }
  const response = await fetch(`${config.tmdbBaseUrl}/movie/${id}?${params}`, {
    headers,
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('age info failed')
  return response.json()
}

function decideRestricted(info) {
  if (info.adult === true) return true
  const certs = []
  for (const country of info.release_dates?.results || []) {
    for (const item of country.release_dates || []) {
      const cert = String(item.certification || '').trim()
      if (cert) certs.push(cert)
    }
  }
  if (certs.some((cert) => STRICT_CERT.test(cert))) return true
  const keywords = (info.keywords?.keywords || []).map((item) => item.name || '')
  const hasSexKeyword = keywords.some((name) => SEX_KEYWORDS.test(name))
  return hasSexKeyword && certs.some((cert) => ADULT_CERT.test(cert))
}

// true, якщо фільм 18+ (за назвою, віковим рейтингом або ключовими словами TMDB)
async function isRestricted(id, ...titles) {
  if (titles.some((title) => title && TITLE_PATTERN.test(title))) return true
  if (!hasTmdbCredentials) return false
  try {
    const { value } = await withCache(`age:${id}`, 24 * 60 * 60 * 1000, () =>
      fetchAgeInfo(id),
    )
    return decideRestricted(value)
  } catch {
    return false
  }
}

async function removeRestricted(movies) {
  const flags = await Promise.all(
    movies.map((movie) =>
      isRestricted(movie.id, movie.title, movie.originalTitle),
    ),
  )
  return movies.filter((movie, index) => !flags[index])
}

function sortResults(results, sort) {
  const sorted = [...results]
  if (sort === 'rating_desc') {
    return sorted.sort((a, b) => b.rating - a.rating)
  }
  if (sort === 'rating_asc') {
    return sorted.sort((a, b) => a.rating - b.rating)
  }
  if (sort === 'year_desc') {
    return sorted.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
  }
  if (sort === 'year_asc') {
    return sorted.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))
  }
  if (sort === 'title_asc') {
    return sorted.sort((a, b) => a.title.localeCompare(b.title, 'uk'))
  }
  if (sort === 'title_desc') {
    return sorted.sort((a, b) => b.title.localeCompare(a.title, 'uk'))
  }
  return sorted.sort((a, b) => b.popularity - a.popularity)
}

function filterSearchResults(results, { genreId, year, minRating }) {
  return results.filter((movie) => {
    if (genreId && !movie.genres.some((genre) => genre.id === Number(genreId))) {
      return false
    }
    if (year && movie.year !== Number(year)) return false
    if (minRating && movie.rating < Number(minRating)) return false
    return true
  })
}

async function loadGenres() {
  if (!hasTmdbCredentials) return { genres: demoGenres, source: 'demo' }
  try {
    const payload = await getTmdbGenres()
    return { genres: payload.genres || [], source: 'tmdb' }
  } catch {
    return { genres: demoGenres, source: 'demo' }
  }
}

export async function listGenres() {
  const result = await loadGenres()
  return result.genres
}

// Максимум сторінок каталогу, які показує сайт
const MAX_PAGES = 15

export async function browseMovies(inputOptions) {
  const options = {
    ...inputOptions,
    page: Math.min(inputOptions.page || 1, MAX_PAGES),
  }
  const { genres } = await loadGenres()
  const genreMap = makeGenreMap(genres)
  const query = String(options.query || '').trim()

  if (!hasTmdbCredentials) {
    const demo = queryDemoMovies(options)
    return { ...demo, genres, source: 'demo' }
  }

  try {
    const payload = query
      ? await searchMovies({ page: options.page, query })
      : await discoverMovies({
          page: options.page,
          genreId: options.genreId,
          year: options.year,
          minRating: options.minRating,
          sort: options.sort,
          country: options.country,
        })

    let results = (payload.results || []).map((movie) =>
      normalizeMovie(movie, genreMap),
    )

    if (query) {
      results = filterSearchResults(results, options)
      results = sortResults(results, options.sort)
    }

    results = await removeRestricted(results)

    return {
      page: payload.page || options.page || 1,
      totalPages: Math.min(payload.total_pages || 1, MAX_PAGES),
      totalResults: payload.total_results || 0,
      results,
      genres,
      source: 'tmdb',
    }
  } catch {
    const demo = queryDemoMovies(options)
    return { ...demo, genres, source: 'demo' }
  }
}

// Схожі фільми (рекомендації TMDB) без контенту 18+
async function loadSimilar(raw, genreMap) {
  try {
    const list = (raw.recommendations?.results || [])
      .filter((item) => item.poster_path)
      .slice(0, 12)
      .map((item) => normalizeMovie(item, genreMap))
    return (await removeRestricted(list)).slice(0, 6)
  } catch {
    return []
  }
}

export async function movieDetails(id, { withSimilar = false } = {}) {
  const { genres } = await loadGenres()
  const genreMap = makeGenreMap(genres)

  if (hasTmdbCredentials) {
    try {
      const raw = await getTmdbMovieDetails(id)
      const movie = normalizeMovie(raw, genreMap)
      if (await isRestricted(movie.id, movie.title, movie.originalTitle)) {
        return { movie: null, source: 'tmdb' }
      }
      if (withSimilar) movie.similar = await loadSimilar(raw, genreMap)
      return { movie, source: 'tmdb' }
    } catch (error) {
      if (error.status === 404) return { movie: null, source: 'tmdb' }
    }
  }

  const demo = getDemoMovie(id)
  if (!demo) return { movie: null, source: 'demo' }
  return { movie: normalizeMovie(demo, genreMap), source: 'demo' }
}

export async function moviesByIds(ids) {
  const settled = await Promise.allSettled(ids.map((id) => movieDetails(id)))
  return settled
    .filter((item) => item.status === 'fulfilled' && item.value.movie)
    .map((item) => item.value.movie)
}

// Випадковий фільм з високим рейтингом для кнопки «Що подивитися?»
export async function randomMovie({ genreId, exclude = [] } = {}) {
  const { genres } = await loadGenres()
  const genreMap = makeGenreMap(genres)

  if (hasTmdbCredentials) {
    try {
      const page = 1 + Math.floor(Math.random() * 10)
      let payload = await discoverTopMovies({ page, genreId })
      if (!payload.results?.length && page > 1) {
        payload = await discoverTopMovies({ page: 1, genreId })
      }
      const all = (payload.results || []).filter((movie) => movie.poster_path)
      const fresh = all.filter((movie) => !exclude.includes(movie.id))
      const list = fresh.length ? fresh : all
      for (const raw of shuffle(list)) {
        if (await isRestricted(raw.id, raw.title, raw.original_title)) continue
        return normalizeMovie(raw, genreMap)
      }
    } catch {
      // нижче — демо-каталог
    }
  }

  const demo = randomDemoMovie({ genreId, exclude })
  return demo ? normalizeMovie(demo, genreMap) : null
}

// ---------- Вікторина ----------
function shuffle(list) {
  const copy = [...list]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Ховаємо назву фільму в описі, щоб не підказувати відповідь
function hideTitle(text, titles) {
  let result = text
  for (const title of titles.filter((item) => item && item.length > 2)) {
    result = result.replace(new RegExp(escapeRegExp(title), 'gi'), '«…»')
  }
  return result
}

async function loadQuizPool() {
  if (hasTmdbCredentials) {
    try {
      const pages = shuffle(Array.from({ length: 10 }, (_, i) => i + 1)).slice(0, 3)
      const payloads = await Promise.all(
        pages.map((page) => discoverTopMovies({ page })),
      )
      const seen = new Set()
      const pool = []
      for (const payload of payloads) {
        for (const raw of payload.results || []) {
          if (seen.has(raw.id) || !raw.poster_path) continue
          seen.add(raw.id)
          pool.push({ ...raw, _tmdb: true })
        }
      }
      // Для вікторини достатньо 30 фільмів: так вікове перевіряння
      // (запити до TMDB) виконується швидше, особливо при першому запуску.
      const candidates = shuffle(pool).slice(0, 30)
      const flags = await Promise.all(
        candidates.map((raw) =>
          isRestricted(raw.id, raw.title, raw.original_title),
        ),
      )
      const safePool = candidates.filter((raw, index) => !flags[index])
      if (safePool.length >= 12) return safePool
    } catch {
      // нижче — демо-каталог
    }
  }
  return allDemoMovies()
}

export async function quizQuestions(count = 10) {
  const pool = await loadQuizPool()
  const selected = shuffle(pool).slice(0, count)
  const total = selected.length

  return selected.map((raw, index) => {
    const title = raw.title || raw.name || 'Без назви'
    const hasFrame = Boolean(raw._tmdb && raw.backdrop_path)
    const hasPlot = (raw.overview || '').length >= 50
    // Чергуємо типи запитань: кадр / опис
    const wantFrame = index % 2 === 0
    const type = hasFrame && (wantFrame || !hasPlot) ? 'frame' : 'plot'

    const others = shuffle(pool.filter((item) => item.id !== raw.id)).slice(0, 3)
    const options = shuffle([raw, ...others]).map((item) => ({
      id: item.id,
      title: item.title || item.name || 'Без назви',
    }))

    const year = raw.release_date ? Number(raw.release_date.slice(0, 4)) : null
    return {
      number: index + 1,
      total,
      type,
      image: type === 'frame' ? imageUrl(raw.backdrop_path, 'w780') : null,
      text:
        type === 'plot'
          ? hideTitle(raw.overview || 'Опис відсутній.', [title, raw.original_title])
          : null,
      options,
      answerId: raw.id,
      movie: {
        id: raw.id,
        title,
        year,
        posterUrl:
          imageUrl(raw.poster_path, 'w342') || placeholder('poster', raw.id, title),
      },
    }
  })
}

// Сімейна колекція фільмів про Бетховена
const BEETHOVEN_FILMS = [
  { query: 'Beethoven', year: 1992 },
  { query: "Beethoven's 2nd", year: 1993 },
  { query: "Beethoven's 3rd", year: 2000 },
  { query: "Beethoven's 4th", year: 2001 },
  { query: "Beethoven's 5th", year: 2003 },
  { query: "Beethoven's Big Break", year: 2008 },
  { query: "Beethoven's Christmas Adventure", year: 2011 },
  { query: "Beethoven's Treasure Tail", year: 2014 },
]

export async function getBeethovenCollection() {
  if (!hasTmdbCredentials) return []

  const results = await Promise.allSettled(
    BEETHOVEN_FILMS.map(async ({ query, year }) => {
      const payload = await searchMovies({ page: 1, query })
      const normalize = (value) =>
        String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '')

      const expected = normalize(query)
      const raw = (payload.results || []).find((item) => {
        const itemYear = Number((item.release_date || '').slice(0, 4))
        const names = [item.title, item.original_title].map(normalize)
        return itemYear === year && names.includes(expected)
      })

      if (!raw) return null

      const result = await movieDetails(raw.id)
      return result.movie
    }),
  )

  return results
    .filter((result) => result.status === 'fulfilled' && result.value)
    .map((result) => result.value)
}
