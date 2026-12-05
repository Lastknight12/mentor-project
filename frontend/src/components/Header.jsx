import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import {
  DiceIcon,
  HelpIcon,
  LogoutIcon,
  MoonIcon,
  PlayIcon,
  SearchIcon,
  StarIcon,
  SunIcon,
} from './Icons.jsx'
import { useTheme } from '../theme.js'
import { TOUR_EVENT } from './GuideTour.jsx'
import { RandomPicker } from './RandomPicker.jsx'
import { SearchSuggest } from './SearchSuggest.jsx'

export function Header() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [term, setTerm] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()

  useEffect(() => {
    if (location.pathname === '/') {
      setTerm(new URLSearchParams(location.search).get('q') || '')
    }
  }, [location.pathname, location.search])

  function handleSearch(event) {
    event.preventDefault()
    const query = term.trim()
    navigate(query ? `/?q=${encodeURIComponent(query)}` : '/')
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" to="/" aria-label="CineScope — на головну">
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-text">
            CINE<span>SCOPE</span>
          </span>
        </Link>

        <nav className="main-nav" aria-label="Головна навігація">
          <NavLink to="/" end>
            Каталог
          </NavLink>
          <NavLink to="/series">Серіали</NavLink>
          <NavLink to="/online">Онлайн</NavLink>
          <NavLink to="/quiz">Вікторина</NavLink>
          <NavLink to="/group">Для компанії</NavLink>
          <NavLink to="/favorites">Обране</NavLink>
        </nav>

        <form className="header-search" onSubmit={handleSearch} role="search">
          <SearchIcon size={18} />
          <input
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Пошук фільму..."
            aria-label="Пошук фільму"
          />
          <button type="submit" aria-label="Знайти">
            <SearchIcon size={17} />
          </button>
          <SearchSuggest term={term} onPick={() => setTerm('')} />
        </form>

        <div className="header-actions">
          <button
            type="button"
            className="random-btn"
            onClick={() => setPickerOpen(true)}
          >
            <DiceIcon size={17} />
            <span>Що подивитися?</span>
          </button>
          <button
            type="button"
            className="help-btn theme-btn"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Увімкнути темну тему' : 'Увімкнути світлу тему'}
            title={theme === 'light' ? 'Темна тема' : 'Світла тема'}
          >
            {theme === 'light' ? <MoonIcon size={19} /> : <SunIcon size={19} />}
          </button>
          <button
            type="button"
            className="help-btn"
            onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))}
            aria-label="Як користуватися сайтом"
            title="Як користуватися"
          >
            <HelpIcon size={20} />
          </button>
          {user ? (
            <>
              <Link className="user-chip" to="/favorites">
                <span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                <span className="user-name">{user.name}</span>
              </Link>
              <button
                className="icon-button"
                type="button"
                onClick={logout}
                aria-label="Вийти з акаунта"
                title="Вийти"
              >
                <LogoutIcon />
              </button>
            </>
          ) : (
            <>
              <Link className="text-link" to="/login">
                Увійти
              </Link>
              <Link className="button button-small" to="/register">
                Реєстрація
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="mobile-search">
        <form onSubmit={handleSearch} role="search">
          <SearchIcon size={18} />
          <input
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Пошук фільму..."
            aria-label="Пошук фільму"
          />
          <SearchSuggest term={term} onPick={() => setTerm('')} />
        </form>
        <Link className="mobile-rating-link" to="/online">
          <PlayIcon size={15} />
          Онлайн
        </Link>
        <Link className="mobile-rating-link" to="/quiz">
          <HelpIcon size={15} />
          Вікторина
        </Link>
        <Link className="mobile-rating-link" to="/group">
          <span aria-hidden="true">👥</span>
          Для компанії
        </Link>
        <button
          type="button"
          className="mobile-rating-link mobile-random"
          onClick={() => setPickerOpen(true)}
        >
          <DiceIcon size={15} />
          Що глянути?
        </button>
        <Link className="mobile-rating-link" to="/?sort=rating_desc">
          <StarIcon size={15} />
          Топ
        </Link>
      </div>
      {pickerOpen && <RandomPicker onClose={() => setPickerOpen(false)} />}
    </header>
  )
}
