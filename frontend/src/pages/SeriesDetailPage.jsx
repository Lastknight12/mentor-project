import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { ArrowLeftIcon, StarIcon } from '../components/Icons.jsx'
import { PageLoader } from '../components/Loaders.jsx'
import { SeriesCard } from '../components/SeriesCard.jsx'
import { ratingLabel } from '../rating.js'

export function SeriesDetailPage() {
  const { id } = useParams()
  const [series, setSeries] = useState(null)
  const [error, setError] = useState('')
  const [season, setSeason] = useState(null)
  const [episodes, setEpisodes] = useState([])
  const [episodesLoading, setEpisodesLoading] = useState(false)

  useEffect(() => {
    let active = true
    setSeries(null)
    setError('')
    setSeason(null)
    api
      .seriesDetails(id)
      .then((data) => {
        if (!active) return
        setSeries(data)
        setSeason(data.seasons?.[0]?.number ?? null)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    if (season === null) return undefined
    let active = true
    setEpisodesLoading(true)
    api
      .seriesSeason(id, season)
      .then((data) => {
        if (active) setEpisodes(data.episodes || [])
      })
      .catch(() => {
        if (active) setEpisodes([])
      })
      .finally(() => {
        if (active) setEpisodesLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, season])

  if (error) {
    return (
      <div className="page-container">
        <div className="error-banner">
          <strong>{error}</strong>
          <Link to="/series">До списку серіалів</Link>
        </div>
      </div>
    )
  }
  if (!series) return <PageLoader />

  return (
    <div className="series-detail page-container">
      <Link className="button button-ghost button-small" to="/series">
        <ArrowLeftIcon size={16} />
        Усі серіали
      </Link>

      <div className="series-hero">
        <img className="series-hero-poster" src={series.posterUrl} alt={`Постер «${series.title}»`} />
        <div className="series-hero-info">
          <h1>{series.title}</h1>
          {series.originalTitle !== series.title && (
            <p className="series-original">{series.originalTitle}</p>
          )}
          <div className="series-facts">
            <span className="rating-chip static">
              <StarIcon size={14} />
              {ratingLabel(series)}
            </span>
            {series.year && <span>{series.year}</span>}
            {series.seasonsCount && <span>{series.seasonsCount} сез.</span>}
            {series.episodesCount && <span>{series.episodesCount} серій</span>}
            {series.genres.map((genre) => (
              <span key={genre.id}>{genre.name}</span>
            ))}
          </div>
          <p>{series.overview || 'Опису поки немає.'}</p>

          {series.watch && (
            <div className="series-watch">
              <h3>Де дивитися</h3>
              <ul>
                {series.watch.providers.map((provider) => (
                  <li key={provider.id}>
                    {provider.logoUrl && <img src={provider.logoUrl} alt="" width="28" height="28" />}
                    {provider.name}
                  </li>
                ))}
              </ul>
              {series.watch.link && (
                <a href={series.watch.link} target="_blank" rel="noreferrer">
                  Усі варіанти
                </a>
              )}
            </div>
          )}
          {series.trailerKey && (
            <a
              className="button button-primary"
              href={`https://www.youtube.com/watch?v=${series.trailerKey}`}
              target="_blank"
              rel="noreferrer"
            >
              Трейлер на YouTube
            </a>
          )}
        </div>
      </div>

      {series.seasons.length > 0 && (
        <section className="series-seasons">
          <h2>Сезони та серії</h2>
          <div className="series-quick">
            {series.seasons.map((item) => (
              <button
                key={item.number}
                type="button"
                className={`button button-ghost button-small${season === item.number ? ' is-active' : ''}`}
                onClick={() => setSeason(item.number)}
              >
                Сезон {item.number}
              </button>
            ))}
          </div>
          {episodesLoading ? (
            <PageLoader />
          ) : (
            <ol className="episode-list">
              {episodes.map((episode) => (
                <li key={episode.number}>
                  {episode.stillUrl && <img src={episode.stillUrl} alt="" loading="lazy" />}
                  <div>
                    <strong>
                      {episode.number}. {episode.name}
                    </strong>
                    <span>
                      {[episode.airDate, episode.runtime && `${episode.runtime} хв`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {episode.overview && <p>{episode.overview}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {series.similar.length > 0 && (
        <section>
          <h2>Схожі серіали</h2>
          <div className="movie-grid">
            {series.similar.map((item) => (
              <SeriesCard key={item.id} series={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
