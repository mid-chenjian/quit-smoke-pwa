import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AppStateProvider } from './providers/AppStateProvider'
import { AchievementPage } from './pages/AchievementPage'
import { CopingPage } from './pages/CopingPage'
import { HealthPage } from './pages/HealthPage'
import { HomePage } from './pages/HomePage'
import { ProfilePage } from './pages/ProfilePage'
import { RecordPage } from './pages/RecordPage'

function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="record" element={<RecordPage />} />
            <Route path="achievement" element={<AchievementPage />} />
            <Route path="health" element={<HealthPage />} />
            <Route path="coping" element={<CopingPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate replace to="/" />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppStateProvider>
  )
}

export default App
