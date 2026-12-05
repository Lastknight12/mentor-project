import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth.jsx'
import { Layout } from './components/Layout.jsx'
import { ServerWakeup } from './components/ServerWakeup.jsx'
import { AuthPage } from './pages/AuthPage.jsx'
import { FavoritesPage } from './pages/FavoritesPage.jsx'
import { HomePage } from './pages/HomePage.jsx'
import { MoviePage } from './pages/MoviePage.jsx'
import { WatchPage } from './pages/WatchPage.jsx'
import { QuizPage } from './pages/QuizPage.jsx'
import { OnlinePage } from './pages/OnlinePage.jsx'
import { FaqPage } from './pages/FaqPage.jsx'
import { NotFoundPage } from './pages/NotFoundPage.jsx'
import { GroupMoviePage } from './pages/GroupMoviePage.jsx'
import { SeriesPage } from './pages/SeriesPage.jsx'
import { SeriesDetailPage } from './pages/SeriesDetailPage.jsx'

function App() {
  return (
    <BrowserRouter>
      <ServerWakeup />
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="movie/:id" element={<MoviePage />} />
            <Route path="movie/:id/watch" element={<WatchPage />} />
            <Route path="series" element={<SeriesPage />} />
            <Route path="series/:id" element={<SeriesDetailPage />} />
            <Route path="quiz" element={<QuizPage />} />
            <Route path="group" element={<GroupMoviePage />} />
            <Route path="online" element={<OnlinePage />} />
            <Route path="faq" element={<FaqPage />} />
            <Route path="favorites" element={<FavoritesPage />} />
            <Route path="login" element={<AuthPage mode="login" />} />
            <Route path="register" element={<AuthPage mode="register" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
