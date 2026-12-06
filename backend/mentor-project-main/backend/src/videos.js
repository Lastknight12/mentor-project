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
    if (!movieVideos || !Array.isArray(movieVideos.sources)) return null

    const sources = movieVideos.sources
      .filter((source) => source && /^https?:\/\//i.test(source.url || ''))
      .map((source, index) => ({
        label: String(source.label || `Джерело ${index + 1}`),
        url: source.url,
      }))
    if (!sources.length) return null

    const subtitles = (Array.isArray(movieVideos.subtitles) ? movieVideos.subtitles : [])
      .filter((track) => track && /^(https?:\/\/|\/)/i.test(track.url || ''))
      .map((track) => ({
        label: String(track.label || 'Українська'),
        lang: String(track.lang || 'uk'),
        url: track.url,
      }))

    return { sources, subtitles, license: String(movieVideos.license || '') }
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
        return (
          movieVideos &&
          Array.isArray(movieVideos.sources) &&
          movieVideos.sources.some((source) => /^https?:\/\//i.test(source?.url || ''))
        )
      })
      .map(Number)
  } catch {
    return []
  }
}
