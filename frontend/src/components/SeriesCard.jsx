import { Link } from 'react-router-dom'
import { PlayIcon, StarIcon } from './Icons.jsx'
import { ratingLabel } from '../rating.js'

export function SeriesCard({ series }) {
  const genreLine = series.genres
    ?.slice(0, 2)
    .map((genre) => genre.name)
    .join(' · ')

  return (
    <article className="movie-card">
      <Link
        to={`/series/${series.id}`}
        className="movie-card-link"
        aria-label={`Сторінка серіалу «${series.title}»`}
      >
        <div className="movie-poster">
          <img
            src={series.posterUrl}
            alt={`Постер серіалу «${series.title}»`}
            loading="lazy"
          />
          <div className="poster-shade" />
          <span className="poster-play" aria-hidden="true">
            <PlayIcon size={22} />
          </span>
          <span className="rating-chip">
            <StarIcon size={14} />
            {ratingLabel(series)}
          </span>
        </div>
        <div className="movie-card-info">
          <h3>{series.title}</h3>
          <div className="movie-card-meta">
            <span>{series.year || '—'}</span>
            {genreLine && <span>{genreLine}</span>}
          </div>
        </div>
      </Link>
    </article>
  )
}
