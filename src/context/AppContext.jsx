import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, CircleAlert, X } from 'lucide-react'
import { api } from '../services/api.js'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [toast, setToast] = useState(null)
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('douvoyage:theme') || 'light'
    } catch {
      return 'light'
    }
  })
  const timer = useRef(null)
  const refreshUser = useCallback(async () => {
    setAuthError('')
    try {
      const updatedUser = await api('/auth/me')
      setUser(updatedUser)
      return updatedUser
    } catch (error) {
      if (error.status === 401) {
        setUser(null)
        return null
      }
      setAuthError(error.message)
      throw error
    } finally {
      setAuthLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshUser().catch(() => {})
  }, [refreshUser])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('douvoyage:theme', theme)
    } catch {
      /* Optional preference storage. */
    }
  }, [theme])
  useEffect(() => () => clearTimeout(timer.current), [])

  const notify = useCallback((message, tone = 'success') => {
    clearTimeout(timer.current)
    setToast({ message, tone })
    timer.current = setTimeout(() => setToast(null), 4600)
  }, [])
  const toggleTheme = () => setTheme((value) => (value === 'light' ? 'dark' : 'light'))

  return (
    <AppContext.Provider
      value={{ user, setUser, authLoading, authError, refreshUser, theme, toggleTheme, notify }}
    >
      {children}
      <div className="toast-region" aria-live="polite">
        <AnimatePresence>
          {toast && (
            <motion.div
              className={`toast toast--${toast.tone}`}
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 12, opacity: 0 }}
            >
              {toast.tone === 'error' ? <CircleAlert size={20} /> : <CheckCircle2 size={20} />}
              <span>{toast.message}</span>
              <button
                type="button"
                className="icon-button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notice"
              >
                <X size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppContext.Provider>
  )
}

export function useApp() {
  return useContext(AppContext)
}
