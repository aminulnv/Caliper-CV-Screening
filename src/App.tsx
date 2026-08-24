import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthGuard, RedirectIfSignedIn } from '@/components/AuthGuard'
import { AuthenticatedLayout } from '@/layout'
import { CaliperNavProvider } from '@/caliper/CaliperNavContext'
import CaliperShellLayout from '@/caliper/CaliperShellLayout'
import MarketingLanding from '@/pages/MarketingLanding'
import Login from '@/pages/Login'
import {
  RunsPageRoute,
  JobsPageRoute,
  ResultsPageRoute,
  CaliperSettingsRoute,
  UsagePageRoute,
  ActivityPageRoute,
  ProfilePageRoute,
  TalentSearchPageRoute,
} from '@/caliper/CaliperPageRoutes'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <RedirectIfSignedIn>
              <MarketingLanding />
            </RedirectIfSignedIn>
          }
        />
        <Route
          path="/login"
          element={
            <RedirectIfSignedIn>
              <Login />
            </RedirectIfSignedIn>
          }
        />
        <Route element={<AuthGuard><AuthenticatedLayout /></AuthGuard>}>
          <Route element={<CaliperNavProvider><CaliperShellLayout /></CaliperNavProvider>}>
            <Route path="runs" element={<RunsPageRoute />} />
            <Route path="runs/:runId" element={<ResultsPageRoute />} />
            <Route path="jobs" element={<JobsPageRoute />} />
            <Route path="jobs/:jobId" element={<JobsPageRoute />} />
            <Route path="talent-search" element={<TalentSearchPageRoute />} />
            <Route path="usage" element={<UsagePageRoute />} />
            <Route path="activity" element={<ActivityPageRoute />} />
            <Route path="settings" element={<CaliperSettingsRoute />} />
            <Route path="profile" element={<ProfilePageRoute />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
