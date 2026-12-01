import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { Brand } from './Common.jsx'
import { useApp } from '../context/AppContext.jsx'

export const siteLinks = [
  ['Discover', '/#discover'],
  ['How It Works', '/#how-it-works'],
  ['Features', '/#features'],
  ['About', '/#about'],
]

export default function Header() {
  const { pathname, hash } = useLocation()
  const { user, theme, toggleTheme } = useApp()
  const [scrolled, setScrolled] = useState(window.scrollY > 36)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef(null)
  const isHome = pathname === '/'
  const top = isHome && !scrolled && !menuOpen
  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 36)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    setMenuOpen(false)
  }, [pathname, hash])
  useEffect(() => {
    if (!menuOpen) return
    function onKey(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        menuButton.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <header className={`site-header ${isHome ? 'site-header--home' : ''} ${top ? 'site-header--clear' : ''}`}>
      <div className="header-inner">
        <Brand onClick={() => setMenuOpen(false)} />
        <nav className="main-nav" aria-label="Main navigation">
          {siteLinks.map(([label, to]) => (
            <Link key={label} to={to}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link className="header-signin" to={user ? '/dashboard' : '/signin'}>
            {user ? 'Dashboard' : 'Sign In'}
          </Link>
          <button
            className="icon-button theme-switch"
            type="button"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Link className="button button--nav" to="/start">
            Start a Journey
          </Link>
          <button
            ref={menuButton}
            className="icon-button mobile-menu"
            type="button"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-controls="mobile-navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav className="mobile-nav" id="mobile-navigation" aria-label="Mobile navigation">
          {siteLinks.map(([label, to]) => (
            <Link key={label} to={to} onClick={() => setMenuOpen(false)}>
              {label}
            </Link>
          ))}
          <Link to={user ? '/dashboard' : '/signin'}>{user ? 'Dashboard' : 'Sign In'}</Link>
          <Link className="button" to="/start">
            Start a Journey
          </Link>
        </nav>
      )}
    </header>
  )
}
