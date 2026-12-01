import { lazy, Suspense, useEffect } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import Header from './components/Header.jsx'
import { StatusPanel } from './components/Common.jsx'
import { useApp } from './context/AppContext.jsx'
import Landing from './pages/Landing.jsx'

const Auth = lazy(() => import('./pages/Auth.jsx'))
const Start = lazy(() => import('./pages/Start.jsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const WaitingRoom = lazy(() => import('./pages/WaitingRoom.jsx'))
const Questionnaire = lazy(() => import('./pages/Questionnaire.jsx'))
const Info = lazy(() => import('./pages/Info.jsx'))
const RoomProvider = lazy(() =>
  import('./context/RoomContext.jsx').then((module) => ({ default: module.RoomProvider })),
)
const Compatibility = lazy(() => import('./trip/Compatibility.jsx'))
const Recommendations = lazy(() => import('./trip/Recommendations.jsx'))
const DestinationDetail = lazy(() => import('./trip/DestinationDetail.jsx'))
const Itinerary = lazy(() => import('./trip/Itinerary.jsx'))
const Budget = lazy(() => import('./trip/Budget.jsx'))
const Summary = lazy(() => import('./trip/Summary.jsx'))
const SharedSummary = lazy(() => import('./trip/SharedSummary.jsx'))

function Shell() {
  const { pathname, hash } = useLocation()
  const controls = useAnimationControls()
  const reducedMotion = useReducedMotion()
  useEffect(() => {
    if (pathname === '/' || reducedMotion) return
    controls.set({ opacity: 0.66 })
    controls.start({ opacity: 1, transition: { duration: 0.25 } })
  }, [pathname, controls, reducedMotion])
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0)
      return
    }
    const target = document.getElementById(hash.slice(1))
    if (target)
      target.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }, [pathname, hash])

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Header />
      <motion.main id="main-content" tabIndex={-1} animate={controls}>
        <Suspense fallback={<StatusPanel loading title="Opening the next stop" />}>
          <Outlet />
        </Suspense>
      </motion.main>
    </>
  )
}

function Protected() {
  const { user, authLoading, authError, refreshUser } = useApp()
  const { pathname, search } = useLocation()
  if (authLoading) return <StatusPanel loading title="Checking your journey" />
  if (authError && !user)
    return (
      <StatusPanel
        title="We couldn’t check your session"
        message={authError}
        retry={() => refreshUser().catch(() => {})}
      />
    )
  if (!user) return <Navigate to={`/signin?next=${encodeURIComponent(pathname + search)}`} replace />
  return <Outlet />
}

function Missing() {
  return (
    <section className="shell status-panel">
      <p className="eyebrow">404 · OFF THE MAP</p>
      <h1>This page took a detour.</h1>
      <Link className="button" to="/">
        Back to DouVoyage
      </Link>
    </section>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Landing />} />
        <Route path="signin" element={<Auth mode="signin" />} />
        <Route path="signup" element={<Auth mode="signup" />} />
        <Route path="forgot-password" element={<Auth mode="forgot" />} />
        <Route path="reset-password" element={<Auth mode="reset" />} />
        <Route path="start" element={<Start />} />
        <Route path="demo" element={<Start demo />} />
        <Route path="destinations/:destinationId" element={<DestinationDetail />} />
        <Route path="shared/:token" element={<SharedSummary />} />
        <Route path="privacy" element={<Info page="privacy" />} />
        <Route path="contact" element={<Info page="contact" />} />
        <Route element={<Protected />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="settings" element={<Dashboard settings />} />
          <Route path="rooms/:roomId" element={<RoomProvider />}>
            <Route index element={<WaitingRoom />} />
            <Route path="questionnaire/:slot" element={<Questionnaire />} />
            <Route path="compatibility" element={<Compatibility />} />
            <Route path="recommendations" element={<Recommendations />} />
            <Route path="destinations/:destinationId" element={<DestinationDetail />} />
            <Route path="itinerary" element={<Itinerary />} />
            <Route path="budget" element={<Budget />} />
            <Route path="summary" element={<Summary />} />
          </Route>
        </Route>
        <Route path="*" element={<Missing />} />
      </Route>
    </Routes>
  )
}
