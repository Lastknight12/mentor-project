import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const videosFile = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../videos.json',
)

export async function getVideo(movieId) {
  try {
    const videoCatalog = JSON.parse(await readFile(videosFile, 'utf8'))
    const movieVideos = videoCatalog[String(movieId)]
    if (!movieVideos) return null

    const sources = (Array.isArray(movieVideos.sources) ? movieVideos.sources : [])
      .filter((source) => source && /^https?:\/\//i.test(source.url || ''))
      .map((source, index) => ({
        label: String(source.label || `Джерело ${index + 1}`),
        url: source.url,
      }))

    const youtubeId = /^[a-zA-Z0-9_-]{11}$/.test(movieVideos.youtubeId || '')
      ? movieVideos.youtubeId
      : null

    if (!sources.length && !youtubeId) return null

    const subtitles = (Array.isArray(movieVideos.subtitles) ? movieVideos.subtitles : [])
      .filter((track) => track && /^(https?:\/\/|\/)/i.test(track.url || ''))
      .map((track) => ({
        label: String(track.label || 'Українська'),
        lang: String(track.lang || 'uk'),
        url: track.url,
      }))

    return {
      sources,
      subtitles,
      youtubeId,
      license: String(movieVideos.license || ''),
    }
  } catch {
    return null
  }
}

export async function listVideoIds() {
  try {
    const videoCatalog = JSON.parse(await readFile(videosFile, 'utf8'))
    return Object.keys(videoCatalog)
      .filter((key) => /^\d+$/.test(key))
      .filter((key) => {
        const movieVideos = videoCatalog[key]
        const hasMp4 = Array.isArray(movieVideos?.sources) &&
          movieVideos.sources.some((source) => /^https?:\/\//i.test(source?.url || ''))
        const hasYouTube = /^[a-zA-Z0-9_-]{11}$/.test(movieVideos?.youtubeId || '')
        return hasMp4 || hasYouTube
      })
      .map(Number)
  } catch {
    return []
  }
}
