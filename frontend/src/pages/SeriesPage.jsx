import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { FilmIcon, SearchIcon } from '../components/Icons.jsx'
import { LoadingGrid } from '../components/Loaders.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { SeriesCard } from '../components/SeriesCard.jsx'

const QUICK_SEARCHES = ['Губка Боб', 'Beethoven', 'Маша і Ведмідь']

export function SeriesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') || ''
  const page = Number(searchParams.get('page')) || 1
  const [term, setTerm] = useState(query)
  const [data, setData] = useState({ results: [], totalPages: 1, totalResults: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setTerm(query)
  }, [query])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api
      .series({ query, page })
      .then((payload) => {
        if (active) setData(payload)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [query, page])

  function go(nextQuery, nextPage = 1) {
    const next = new URLSearchParams()
    if (nextQuery) next.set('q', nextQuery)
    if (nextPage > 1) next.set('page', String(nextPage))
    setSearchParams(next)
  }

  function handleSubmit(event) {
    event.preventDefault()
    go(term.trim())
  }

  return (
    <div className="series-page page-container">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <FilmIcon size={14} />
            Серіали
          </span>
          <h1>{query ? `Пошук: ${query}` : 'Популярні серіали'}</h1>
          <p>Знайдіть мультсеріал або серіал, перегляньте сезони та серії.</p>
        </div>
        {!loading && data.totalResults > 0 && (
          <span className="collection-count">{data.totalResults} серіалів</span>
        )}
      </div>

      <form className="series-search" onSubmit={handleSubmit} role="search">
        <SearchIcon size={18} />
        <input
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Назва серіалу..."
          aria-label="Пошук серіалу"
        />
        <button className="button button-primary button-small" type="submit">
          Знайти
        </button>
      </form>

      <div className="series-quick">
        {QUICK_SEARCHES.map((name) => (
          <button
            key={name}
            type="button"
            className={`button button-ghost button-small${query === name ? ' is-active' : ''}`}
            onClick={() => go(name)}
          >
            {name}
          </button>
        ))}
        {query && (
          <button type="button" className="button button-ghost button-small" onClick={() => go('')}>
            Скинути
          </button>
        )}
      </div>

      {error && (
        <div className="error-banner">
          <strong>Не вдалося завантажити серіали.</strong>
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <LoadingGrid count={12} />
      ) : data.results.length ? (
        <>
          <div className="movie-grid">
            {data.results.map((series) => (
              <SeriesCard key={series.id} series={series} />
            ))}
          </div>
          <Pagination
            page={data.page || page}
            totalPages={data.totalPages}
            onChange={(next) => {
              go(query, next)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        </>
      ) : (
        !error && (
          <div className="empty-state">
            <h2>Нічого не знайдено</h2>
            <p>Спробуйте іншу назву.</p>
          </div>
        )
      )}
    </div>
  )
}
