import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Compass, Eye, EyeOff, KeyRound, MapPin } from 'lucide-react'
import { z } from 'zod'
import { ButtonBusy, Photo } from '../components/Common.jsx'
import { useApp } from '../context/AppContext.jsx'
import { api } from '../services/api.js'
import '../styles/planning.css'

const titles = {
  signin: ['Welcome back.', 'Sign in to continue planning your journeys.', 'Sign In'],
  signup: [
    'Make it yours.',
    'Create an account to keep your plans and travel personality in one place.',
    'Create Account',
  ],
  forgot: ['Find your way back.', 'Enter your email to request a password reset link.', 'Send Reset Link'],
  reset: ['Choose a new password.', 'Use a password with at least eight characters.', 'Reset Password'],
}
const password = z.string().min(8, 'Use at least eight characters.').max(128)
const email = z.email('Enter a valid email address.').max(254)
const schemas = {
  signin: z.object({ email, password }),
  signup: z.object({ name: z.string().trim().min(1, 'Enter your name.').max(64), email, password }),
  forgot: z.object({ email }),
  reset: z.object({ password, token: z.string().min(1, 'This link is missing a reset token.') }),
}
const endpoints = { signin: 'login', signup: 'register', forgot: 'forgot-password', reset: 'reset-password' }

function returnPath(value) {
  return value?.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/dashboard'
}

function AuthForm({ mode }) {
  const [params] = useSearchParams()
  const { user, setUser, notify } = useApp()
  const navigate = useNavigate()
  const [visible, setVisible] = useState(false)
  const [issue, setIssue] = useState('')
  const [result, setResult] = useState(null)
  const [guestBusy, setGuestBusy] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm()
  const next = returnPath(params.get('next'))
  const nextQuery = next === '/dashboard' ? '' : `?next=${encodeURIComponent(next)}`
  const [title, detail, action] = titles[mode]
  const showEmail = mode !== 'reset'
  const showPassword = mode !== 'forgot'

  async function submit(input) {
    setIssue('')
    const validation = schemas[mode].safeParse({ ...input, token: params.get('token') || '' })
    if (!validation.success) {
      for (const { path, message } of validation.error.issues) {
        if (path[0] === 'token') setIssue(message)
        else setError(path[0], { message }, { shouldFocus: true })
      }
      return
    }
    try {
      const updated = await api(`/auth/${endpoints[mode]}`, { method: 'POST', body: validation.data })
      if (mode === 'forgot') setResult(updated)
      else if (mode === 'reset') {
        setUser(updated)
        notify('Your password has been reset.')
        navigate('/dashboard', { replace: true })
      } else {
        setUser(updated)
        notify(mode === 'signup' ? 'Your account is ready.' : 'Welcome back.')
        navigate(next, { replace: true })
      }
    } catch (error) {
      setIssue(error.message)
    }
  }

  async function guest() {
    setIssue('')
    setGuestBusy(true)
    try {
      const current = user || (await api('/auth/guest', { method: 'POST', body: {} }))
      setUser(current)
      navigate(next === '/dashboard' ? '/start' : next)
    } catch (error) {
      setIssue(error.message)
    } finally {
      setGuestBusy(false)
    }
  }

  return (
    <section className="auth-layout" aria-labelledby="auth-title">
      <div className="auth-image">
        <Photo
          src="/images/srilanka.webp"
          alt="The Nine Arch Bridge among the forested hills of Ella"
          eager
        />
        <div>
          <span>
            <MapPin size={16} /> ELLA, SRI LANKA
          </span>
          <h2>
            Good journeys
            <br />
            are better together.
          </h2>
        </div>
      </div>
      <div className="auth-content">
        <div className="auth-form-wrap">
          <p className="eyebrow">
            {mode === 'forgot' || mode === 'reset' ? <KeyRound size={16} /> : <Compass size={16} />} DOUVOYAGE
          </p>
          <h1 id="auth-title">{title}</h1>
          <p className="muted">{detail}</p>
          {result ? (
            <div className="auth-result" role="status">
              <p>If an account exists for that address, a reset link has been requested.</p>
              {result.developmentResetUrl && (
                <Link
                  className="text-link"
                  to={
                    new URL(result.developmentResetUrl, window.location.origin).pathname +
                    new URL(result.developmentResetUrl, window.location.origin).search
                  }
                >
                  Open the local password reset link
                </Link>
              )}
              <Link className="text-link" to="/signin">
                Back to sign in
              </Link>
            </div>
          ) : (
            <form className="flow-form" onSubmit={handleSubmit(submit)} noValidate>
              {mode === 'signup' && (
                <label className="field">
                  Your name
                  <input autoComplete="name" aria-invalid={!!errors.name} {...register('name')} />
                  {errors.name && <span className="error-text">{errors.name.message}</span>}
                </label>
              )}
              {showEmail && (
                <label className="field">
                  Email address
                  <input
                    type="email"
                    autoComplete="email"
                    aria-invalid={!!errors.email}
                    {...register('email')}
                  />
                  {errors.email && <span className="error-text">{errors.email.message}</span>}
                </label>
              )}
              {showPassword && (
                <div className="field">
                  <label htmlFor="auth-password">Password</label>
                  <div className="password-field">
                    <input
                      id="auth-password"
                      type={visible ? 'text' : 'password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      aria-invalid={!!errors.password}
                      {...register('password')}
                    />
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={visible ? 'Hide password' : 'Show password'}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {errors.password && <span className="error-text">{errors.password.message}</span>}
                </div>
              )}
              {mode === 'signin' && (
                <Link className="text-link forgot-link" to="/forgot-password">
                  Forgot your password?
                </Link>
              )}
              {issue && (
                <p className="form-alert" role="alert">
                  {issue}
                </p>
              )}
              <ButtonBusy className="button" type="submit" busy={isSubmitting}>
                {action}
              </ButtonBusy>
              {(mode === 'signin' || mode === 'signup') && (
                <ButtonBusy className="button button--outline" type="button" onClick={guest} busy={guestBusy}>
                  Continue as a Guest
                </ButtonBusy>
              )}
            </form>
          )}
          {mode === 'signin' && (
            <p className="auth-switch">
              New to DouVoyage?{' '}
              <Link className="text-link" to={`/signup${nextQuery}`}>
                Create an account
              </Link>
            </p>
          )}
          {mode === 'signup' && (
            <p className="auth-switch">
              Already have an account?{' '}
              <Link className="text-link" to={`/signin${nextQuery}`}>
                Sign in
              </Link>
            </p>
          )}
          {mode === 'reset' && (
            <p className="auth-switch">
              <Link className="text-link" to="/forgot-password">
                Request a new link
              </Link>
            </p>
          )}
          {mode === 'forgot' && !result && (
            <p className="auth-switch">
              <Link className="text-link" to="/signin">
                Back to sign in
              </Link>
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

export default function Auth({ mode }) {
  return <AuthForm key={mode} mode={mode} />
}
