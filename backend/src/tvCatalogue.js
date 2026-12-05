import { hasTmdbCredentials } from './config.js'
import {
  discoverTvShows,
  getTvDetails,
  getTvSeason,
  searchTvShows,
} from './tmdb.js'

const MAX_PAGES = 15
const TITLE_PATTERN = /секс|\bsex|nude|naked|порно|porn|еротик|erotic|\bxxx\b/i

function imageUrl(path, size) {
  return path ? `/api/media/tmdb/${size}${path}` : null
}

function placeholder(kind, id, title) {
  return `/api/media/${kind}/${id}?title=${encodeURIComponent(title || '')}`
}

function pickTrailer(raw) {
  const videos = (raw.videos?.results || []).filter((v) => v.site === 'YouTube')
  const trailers = videos.filter((v) => v.type === 'Trailer')
  const picked =
    trailers.find((v) => v.iso_639_1 === 'uk') ||
    trailers.find((v) => v.official) ||
    trailers[0] ||
    videos[0]
  return picked?.key || null
}

function pickWatch(raw) {
  const results = raw['watch/providers']?.results
  if (!results) return null
  const region = ['UA', 'PL', 'US'].find((code) => results[code])
  if (!region) return null
  const entry = results[region]
  const providers = []
  const seen = new Set()
  for (const [key, type] of [
    ['flatrate', 'subscription'],
    ['free', 'free'],
    ['rent', 'rent'],
    ['buy', 'buy'],
  ]) {
    for (const p of entry[key] || []) {
      if (seen.has(p.provider_id)) continue
      seen.add(p.provider_id)
      providers.push({
        id: p.provider_id,
        name: p.provider_name,
        type,
        logoUrl: imageUrl(p.logo_path, 'w185'),
      })
    }
  }
  return providers.length ? { region, link: entry.link || null, providers } : null
}

export function normalizeSeries(raw) {
  const title = raw.name || raw.original_name || 'Без назви'
  const firstAirDate = raw.first_air_date || ''
  return {
    id: raw.id,
    title,
    originalTitle: raw.original_name || title,
    overview: raw.overview || '',
    firstAirDate,
    year: firstAirDate ? Number(firstAirDate.slice(0, 4)) : null,
    rating: Math.round((raw.vote_average || 0) * 10) / 10,
    voteCount: raw.vote_count || 0,
    popularity: raw.popularity || 0,
    status: raw.status || '',
    tagline: raw.tagline || '',
    seasonsCount: raw.number_of_seasons || null,
    episodesCount: raw.number_of_episodes || null,
    genres: (raw.genres || []).map((g) => ({ id: g.id, name: g.name })),
    posterUrl:
      imageUrl(raw.poster_path, 'w500') || placeholder('poster', raw.id, title),
    backdropUrl:
      imageUrl(raw.backdrop_path, 'w1280') ||
      placeholder('backdrop', raw.id, title),
    adult: Boolean(raw.adult),
  }
}

function isAllowed(series) {
  return !series.adult && !TITLE_PATTERN.test(`${series.title} ${series.originalTitle}`)
}

export async function browseSeries({ page = 1, query = '', genreId = null } = {}) {
  if (!hasTmdbCredentials) {
    return { page: 1, totalPages: 1, totalResults: 0, results: [], source: 'demo' }
  }
  const safePage = Math.min(Math.max(page, 1), MAX_PAGES)
  const payload = query
    ? await searchTvShows({ page: safePage, query })
    : await discoverTvShows({ page: safePage, genreId })
  const results = (payload.results || []).map(normalizeSeries).filter(isAllowed)
  return {
    page: payload.page || safePage,
    totalPages: Math.min(payload.total_pages || 1, MAX_PAGES),
    totalResults: payload.total_results || 0,
    results,
    source: 'tmdb',
  }
}

export async function seriesDetails(id) {
  if (!hasTmdbCredentials) return null
  const raw = await getTvDetails(id)
  const series = normalizeSeries(raw)
  if (!isAllowed(series)) return null
  const credits = raw.credits?.cast || []
  return {
    ...series,
    trailerKey: pickTrailer(raw),
    watch: pickWatch(raw),
    cast: credits.slice(0, 6).map((p) => ({
      id: p.id,
      name: p.name,
      character: p.character || '',
      profileUrl: imageUrl(p.profile_path, 'w185'),
    })),
    seasons: (raw.seasons || [])
      .filter((s) => s.season_number > 0)
      .map((s) => ({
        number: s.season_number,
        name: s.name,
        episodeCount: s.episode_count || 0,
        airDate: s.air_date || '',
      })),
    similar: (raw.recommendations?.results || [])
      .filter((item) => item.poster_path)
      .map(normalizeSeries)
      .filter(isAllowed)
      .slice(0, 6),
  }
}

export async function seasonEpisodes(id, seasonNumber) {
  if (!hasTmdbCredentials) return null
  const raw = await getTvSeason(id, seasonNumber)
  return {
    number: raw.season_number,
    name: raw.name,
    episodes: (raw.episodes || []).map((e) => ({
      number: e.episode_number,
      name: e.name || `Серія ${e.episode_number}`,
      overview: e.overview || '',
      airDate: e.air_date || '',
      runtime: e.runtime || null,
      stillUrl: imageUrl(e.still_path, 'w300'),
    })),
  }
}
