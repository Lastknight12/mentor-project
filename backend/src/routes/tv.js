import { Router } from 'express'
import { browseSeries, seasonEpisodes, seriesDetails } from '../tvCatalogue.js'

function positiveInt(value) {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

export const tvRouter = Router()

tvRouter.get('/', async (req, res) => {
  try {
    res.json(
      await browseSeries({
        page: positiveInt(req.query.page) || 1,
        query: String(req.query.query || '').trim(),
        genreId: positiveInt(req.query.genre),
      }),
    )
  } catch (error) {
    res.status(error.status || 503).json({ error: 'Не вдалося завантажити серіали' })
  }
})

tvRouter.get('/:id/season/:season', async (req, res) => {
  const id = positiveInt(req.params.id)
  const season = Number(req.params.season)
  if (!id || !Number.isInteger(season) || season < 0) {
    return res.status(400).json({ error: 'Некоректні дані' })
  }
  try {
    const data = await seasonEpisodes(id, season)
    if (!data) return res.status(404).json({ error: 'Сезон не знайдено' })
    res.json(data)
  } catch (error) {
    res.status(error.status === 404 ? 404 : 503).json({ error: 'Не вдалося завантажити сезон' })
  }
})

tvRouter.get('/:id', async (req, res) => {
  const id = positiveInt(req.params.id)
  if (!id) return res.status(400).json({ error: 'Некоректний ідентифікатор серіалу' })
  try {
    const series = await seriesDetails(id)
    if (!series) return res.status(404).json({ error: 'Серіал не знайдено' })
    res.json(series)
  } catch (error) {
    res.status(error.status === 404 ? 404 : 503).json({ error: 'Не вдалося завантажити серіал' })
  }
})
