
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { PlayIcon } from '../components/Icons.jsx'
import { LoadingGrid } from '../components/Loaders.jsx'
import { MovieCard } from '../components/MovieCard.jsx'

export function OnlinePage() {
  const [items, setItems] = useState([])
  const [familyItems, setFamilyItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [familyLoading, setFamilyLoading] = useState(true)
  const [error, setError] = useState('')
  const [familyError, setFamilyError] = useState('')

  useEffect(() => {
    let active = true

    api
      .online()
      .then((data) => {
        if (active) setItems(data.items || [])
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    api
      .beethoven()
      .then((data) => {
        if (active) setFamilyItems(data.items || [])
      })
      .catch((requestError) => {
        if (active) setFamilyError(requestError.message)
      })
      .finally(() => {
        if (active) setFamilyLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <div className="online-page page-container">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <PlayIcon size={14} />
            Безкоштовно
          </span>
          <h1>Дивитися на сайті</h1>
          <p>
            Фільми з вільною ліцензією (public domain або Creative Commons):
            їх можна дивитися прямо тут, у вбудованому плеєрі.
          </p>
        </div>
        {!loading && items.length > 0 && (
          <span className="collection-count">{items.length} фільмів</span>
        )}
      </div>

      {error && (
        <div className="error-banner">
          <strong>Не вдалося завантажити список.</strong>
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <LoadingGrid count={4} />
      ) : items.length ? (
        <div className="movie-grid">
          {items.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      ) : (
        !error && (
          <div className="empty-state">
            <h2>Поки що немає фільмів з плеєром</h2>
            <p>Скоро тут зʼявляться безкоштовні фільми.</p>
            <Link className="button button-primary" to="/">
              Перейти до каталогу
            </Link>
          </div>
        )
      )}

      <section className="family-collection">
        <div className="page-heading">
          <div>
            <span className="eyebrow">Для всієї родини</span>
            <h2>Сімейні фільми</h2>
            <p>
              Пригоди знаменитого сенбернара Бетховена.
              Перегляд доступний через легальні сервіси, якщо вони
              пропонують фільм у твоєму регіоні.
            </p>
          </div>
          {!familyLoading && familyItems.length > 0 && (
            <span className="collection-count">
              {familyItems.length} фільмів
            </span>
          )}
        </div>

        {familyError && (
          <div className="error-banner">
            <strong>Не вдалося завантажити сімейну колекцію.</strong>
            <span>{familyError}</span>
          </div>
        )}

        {familyLoading ? (
          <LoadingGrid count={4} />
        ) : familyItems.length > 0 ? (
          <div className="movie-grid">
            {familyItems.map((movie) => (
              <MovieCard key={movie.id} movie={movie} />
            ))}
          </div>
        ) : (
          !familyError && (
            <div className="empty-state">
              <h3>Колекція поки порожня</h3>
              <p>Не вдалося знайти фільми в каталозі.</p>
            </div>
          )
        )}
      </section>
    </div>
  )
}
