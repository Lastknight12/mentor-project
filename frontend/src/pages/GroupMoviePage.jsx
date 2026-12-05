import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'

const SESSION_KEY = 'cinescope_group_session'
const MOODS = [
  { value: 'funny', label: 'Щось веселе', emoji: '😄' },
  { value: 'exciting', label: 'Напружене й захопливе', emoji: '⚡' },
  { value: 'heartwarming', label: 'Добре й душевне', emoji: '💛' },
  { value: 'adventure', label: 'Пригоди та фантастика', emoji: '🚀' },
  { value: 'thoughtful', label: 'Змістовне й серйозне', emoji: '🎭' },
  { value: 'any', label: 'Байдуже, здивуйте мене', emoji: '🎲' },
]
const PERIODS = [
  { value: 'any', label: 'Будь-який час' },
  { value: 'new', label: 'Нові фільми (від 2015 року)' },
  { value: 'classic', label: 'Класика (до 2005 року)' },
]

function readSession() {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    return value?.code && value?.participantId ? value : null
  } catch {
    return null
  }
}

function saveSession(value) {
  try {
    if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    // Сесія в пам’яті сторінки все одно працюватиме.
  }
}

export function GroupMoviePage() {
  const [session, setSession] = useState(readSession)
  const [room, setRoom] = useState(null)
  const [genres, setGenres] = useState([])
  const [recommendations, setRecommendations] = useState([])
  const [name, setName] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [selectedGenres, setSelectedGenres] = useState([])
  const [mood, setMood] = useState('any')
  const [period, setPeriod] = useState('any')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    api.genres()
      .then((data) => setGenres(data.genres || []))
      .catch(() => setGenres([]))
  }, [])

  const loadRecommendations = useCallback(async (activeSession) => {
    const data = await api.groupRecommendations(activeSession.code, activeSession.participantId)
    setRecommendations(data.recommendations || [])
  }, [])

  const refreshRoom = useCallback(async () => {
    if (!session) return
    try {
      const data = await api.groupRoom(session.code, session.participantId)
      setRoom(data)
      if (data.hasResults && !recommendations.length) {
        await loadRecommendations(session)
      }
    } catch (requestError) {
      if (requestError.status === 404 || requestError.status === 403) {
        saveSession(null)
        setSession(null)
        setRoom(null)
        setRecommendations([])
      } else {
        setError(requestError.message)
      }
    }
  }, [session, recommendations.length, loadRecommendations])

  useEffect(() => {
    if (!session) return undefined
    refreshRoom()
    const timer = window.setInterval(refreshRoom, 4000)
    return () => window.clearInterval(timer)
  }, [session, refreshRoom])

  const selectedGenreNames = useMemo(
    () => genres.filter((genre) => selectedGenres.includes(genre.id)).map((genre) => genre.name),
    [genres, selectedGenres],
  )

  function toggleGenre(id) {
    setSelectedGenres((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length < 3 ? [...current, id] : current,
    )
  }

  async function createRoom(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const created = await api.createGroupRoom({ name })
      const nextSession = { ...created }
      saveSession(nextSession)
      setRoom(null)
      setRecommendations([])
      setSession(nextSession)
      setName('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function joinRoom(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const joined = await api.joinGroupRoom(codeInput, { name })
      const nextSession = { ...joined }
      saveSession(nextSession)
      setRoom(null)
      setRecommendations([])
      setSession(nextSession)
      setName('')
      setCodeInput('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function submitAnswers(event) {
    event.preventDefault()
    if (!session) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data = await api.saveGroupAnswers(session.code, {
        participantId: session.participantId,
        answers: { genreIds: selectedGenres, mood, period },
      })
      setRoom(data)
      setNotice('Відповіді збережено! Чекаємо на інших учасників.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function showResults() {
    if (!session) return
    setBusy(true)
    setError('')
    try {
      await loadRecommendations(session)
      await refreshRoom()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(room.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setNotice(`Код кімнати: ${room.code}`)
    }
  }

  function leaveRoom() {
    saveSession(null)
    setSession(null)
    setRoom(null)
    setRecommendations([])
    setError('')
    setNotice('')
  }

  return (
    <div className="group-page page-container">
      <header className="group-hero">
        <span className="eyebrow">CINESCOPE · СПІЛЬНИЙ ПЕРЕГЛЯД</span>
        <h1>Кіно для компанії</h1>
        <p>Кожен відповідає на кілька запитань, а CineScope шукає фільм, який сподобається всім.</p>
      </header>

      {error && <div className="group-message group-message-error" role="alert">{error}</div>}
      {notice && <div className="group-message group-message-success" role="status">{notice}</div>}

      {!session ? (
        <section className="group-start-grid">
          <article className="group-panel is-selected">
            <div className="group-panel-icon">🍿</div>
            <h2>Створити кімнату</h2>
            <p>Створи кімнату та запроси друзів або родину за спільним кодом.</p>
            <form className="group-form" onSubmit={createRoom}>
              <label htmlFor="group-create-name">Твоє ім’я</label>
              <input id="group-create-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Наприклад, Слава" maxLength={24} required minLength={2} />
              <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Створюємо…' : 'Створити кімнату'}</button>
            </form>
          </article>

          <article className="group-panel">
            <div className="group-panel-icon">👥</div>
            <h2>Приєднатися</h2>
            <p>Введи код, який надіслав організатор, і долучися до підбору.</p>
            <form className="group-form" onSubmit={joinRoom}>
              <label htmlFor="group-join-name">Твоє ім’я</label>
              <input id="group-join-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Як до тебе звертатися?" maxLength={24} required minLength={2} />
              <label htmlFor="group-room-code">Код кімнати</label>
              <input id="group-room-code" className="group-code-input" value={codeInput} onChange={(event) => setCodeInput(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" pattern="[0-9]{6}" required />
              <button className="button button-ghost button-wide" type="submit" disabled={busy}>{busy ? 'Приєднуємося…' : 'Увійти до кімнати'}</button>
            </form>
          </article>
        </section>
      ) : (
        <section className="group-room-layout">
          <div className="group-panel group-room-panel">
            <div className="group-room-topline">
              <div>
                <span className="eyebrow">ВАША КІМНАТА</span>
                <h2>Код запрошення</h2>
              </div>
              <button className="button button-ghost button-small" type="button" onClick={leaveRoom}>Вийти</button>
            </div>
            <div className="group-code-row">
              <strong>{room?.code || session.code}</strong>
              <button type="button" className="button button-primary button-small" onClick={copyCode}>{copied ? 'Скопійовано' : 'Копіювати код'}</button>
            </div>
            <p className="group-muted">Надішли цей код друзям. Вони зможуть приєднатися зі своїх пристроїв.</p>

            <div className="group-members-heading">
              <h3>Учасники</h3>
              <span>{room?.participants.length || 1} / 12</span>
            </div>
            <ul className="group-member-list">
              {(room?.participants || []).map((person) => (
                <li key={person.id}>
                  <span className="group-member-avatar">{person.name.slice(0, 1).toUpperCase()}</span>
                  <span className="group-member-name">{person.name}{person.isHost ? ' · організатор' : ''}</span>
                  <span className={`group-member-state ${person.hasAnswered ? 'is-ready' : ''}`}>{person.hasAnswered ? 'Готово' : 'Анкета'}</span>
                </li>
              ))}
            </ul>
            <div className="group-progress-track"><span style={{ width: `${((room?.participants.filter((person) => person.hasAnswered).length || 0) / Math.max(room?.participants.length || 1, 1)) * 100}%` }} /></div>
            <p className="group-muted group-progress-text">Заповнили анкету: {room?.participants.filter((person) => person.hasAnswered).length || 0} із {room?.participants.length || 1}</p>
          </div>

          <div className="group-panel group-survey-panel">
            {recommendations.length > 0 ? (
              <div className="group-results">
                <span className="eyebrow">ВАШ СПІЛЬНИЙ ВИБІР</span>
                <h2>Що дивимося?</h2>
                <p className="group-muted">CineScope порівняв відповіді всіх учасників і знайшов найкращі збіги.</p>
                <div className="group-result-list">
                  {recommendations.map((movie, index) => (
                    <article className="group-result-card" key={movie.id}>
                      <Link to={`/movie/${movie.id}`} className="group-result-poster">
                        <img src={movie.posterUrl} alt={`Постер фільму ${movie.title}`} loading="lazy" />
                      </Link>
                      <div className="group-result-info">
                        <span className="eyebrow">{movie.label}</span>
                        <h3><Link to={`/movie/${movie.id}`}>{movie.title}</Link></h3>
                        <p>{movie.year || 'Рік невідомий'} · ★ {Number(movie.rating || 0).toFixed(1)}</p>
                        <strong className="group-match-score">{movie.matchScore}% збігу</strong>
                        <Link className="group-movie-link" to={`/movie/${movie.id}`}>Детальніше →</Link>
                      </div>
                      {index === 0 && <span className="group-winner-mark">★</span>}
                    </article>
                  ))}
                </div>
              </div>
            ) : room?.myAnswers ? (
              <div className="group-waiting-state">
                <div className="group-waiting-icon">✓</div>
                <h2>Твої відповіді збережено</h2>
                <p>Тепер чекаємо, поки інші учасники заповнять анкети. Коли всі будуть готові, можна буде підібрати спільні фільми.</p>
                {room.allAnswered && (
                  <button className="button button-primary" type="button" onClick={showResults} disabled={busy}>{busy ? 'Підбираємо…' : 'Підібрати фільми'}</button>
                )}
              </div>
            ) : (
              <form className="group-survey" onSubmit={submitAnswers}>
                <span className="eyebrow">АНКЕТА УЧАСНИКА</span>
                <h2>Який фільм тобі до вподоби?</h2>
                <div className="group-question">
                  <div className="group-question-title"><h3>1. Улюблені жанри</h3><span>До 3 варіантів</span></div>
                  <div className="group-chip-list">
                    {genres.map((genre) => (
                      <button key={genre.id} type="button" className={`group-choice-chip ${selectedGenres.includes(genre.id) ? 'is-active' : ''}`} onClick={() => toggleGenre(genre.id)} aria-pressed={selectedGenres.includes(genre.id)}>{genre.name}</button>
                    ))}
                  </div>
                  {selectedGenreNames.length > 0 && <p className="group-choice-hint">Обрано: {selectedGenreNames.join(', ')}</p>}
                </div>
                <div className="group-question">
                  <div className="group-question-title"><h3>2. Який настрій фільму?</h3></div>
                  <div className="group-mood-grid">
                    {MOODS.map((item) => (
                      <button key={item.value} type="button" className={`group-mood-choice ${mood === item.value ? 'is-active' : ''}`} onClick={() => setMood(item.value)} aria-pressed={mood === item.value}>
                        <span>{item.emoji}</span>{item.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="group-question">
                  <div className="group-question-title"><h3>3. Який період тобі більше подобається?</h3></div>
                  <div className="group-period-list">
                    {PERIODS.map((item) => (
                      <label className={`group-period-choice ${period === item.value ? 'is-active' : ''}`} key={item.value}>
                        <input type="radio" name="group-period" value={item.value} checked={period === item.value} onChange={() => setPeriod(item.value)} />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Зберігаємо…' : 'Надіслати відповіді'}</button>
                <p className="group-form-footnote">Після надсилання ти побачиш, хто ще заповнює анкету.</p>
              </form>
            )}
          </div>
        </section>
      )}

      <p className="group-expiry-note">Кімната працює до 8 годин. Для участі достатньо імені та коду — реєстрація не потрібна.</p>
    </div>
  )
}
