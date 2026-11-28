import { useEffect, useState, useRef } from 'react'
import { flushSync } from 'react-dom'
import {
  ShieldAlert,
  Vault,
  CheckCircle2,
  XCircle,
} from 'lucide-react'

import SettingsPanel from './components/SettingsPanel'
import PlansModal from './components/PlansModal'
import Sidebar from './components/Sidebar'
import DashboardHeader from './components/DashboardHeader'
import DashboardHome from './pages/DashboardHome'

import PredictionForm from './pages/PredictionForm'
import HistoryReport from './pages/HistoryReport'
import { loadHistory } from './services/api'
import './styles/theme.css'
import './Dashboard.css'
import './styles/predictions.css'

const LOGOUT_PROMPTS = [
  {
    title: 'Close the Vault?',
    subtitle: 'Stepping off the trading floor? Risk watchdogs set to standby.',
    stayLabel: 'Stay on Watch',
    leaveLabel: 'Lock Vault',
  },
  {
    title: 'Pause Risk Surveillance?',
    subtitle: 'Your ledger stays sealed while anomaly scanners go on standby.',
    stayLabel: 'Resume Monitoring',
    leaveLabel: 'Seal & Exit',
  },
  {
    title: 'Clock Out of Risk Desk?',
    subtitle: 'All portfolios reconciled—closing your active audit session.',
    stayLabel: 'Keep Auditing',
    leaveLabel: 'End Shift',
  },
  {
    title: 'Lock Down the Ledger?',
    subtitle: 'Securing your workspace before you step away from the desk.',
    stayLabel: 'Stay Signed In',
    leaveLabel: 'Lock & Log Out',
  },
  {
    title: 'Put Fraud Radar on Standby?',
    subtitle: 'Saved risk models stay intact while live session access locks.',
    stayLabel: 'Keep Scanning',
    leaveLabel: 'Go Offline',
  },
]

export default function Dashboard({
  accessToken,
  currentUser,
  onCurrentUserChange,
  activePage,
  setActivePage,
  settings,
  setSettings,
  modelStatus,
  refreshModelStatus,
  onNotification,
  notifications = [],
  markNotificationRead,
  markAllNotificationsRead,
  welcomeVisible,
  onWelcomeDismiss,
  onLogout,
}) {
  const [history, setHistory] = useState([])
  const [revision, setRevision] = useState(0)
  const [historyStatus, setHistoryStatus] = useState('Loading history…')
  const [historyState, setHistoryState] = useState('loading')
  const [historyToken, setHistoryToken] = useState(null)
  const visibleHistoryState = historyToken === accessToken ? historyState : 'loading'
  useEffect(() => {
    const controller = new AbortController()
    setHistoryStatus('Loading history…')
    setHistoryState('loading')
    setHistoryToken(accessToken)
    setHistory([])
    loadHistory(accessToken, controller.signal).then(rows => {
      if (!controller.signal.aborted) {
        setHistory(rows)
        setHistoryStatus('')
        setHistoryState('ready')
      }
    }).catch(error => {
      if (!controller.signal.aborted) {
        setHistoryStatus(error.message)
        setHistoryState('error')
      }
    })
    return () => controller.abort()
  }, [accessToken, revision])

  function predictionSaved(data, kind) {
    setRevision(value => value + 1)
    if ((kind === 'fraud' && data.prediction && settings.notifyFraud) ||
        (data.risk_level === 'High' && settings.notifyHighRisk)) {
      onNotification({title: data.prediction_label, description: 'Prediction #' + data.history_id,
        severity: 'warning'})
    }
  }

  const safeNotifications = Array.isArray(notifications) ? notifications : []

  const userName = settings.profileName?.split(' ')[0] || 'there'
  const notificationsEnabled = settings.notifyHighRisk || settings.notifyFraud
  const accountCreatedAt = currentUser?.created_at
    ? new Date(currentUser.created_at)
    : null
  const oneMonthAgo = new Date()
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1)
  const isEstablishedUser = Boolean(
    accountCreatedAt &&
    !Number.isNaN(accountCreatedAt.getTime()) &&
    accountCreatedAt <= oneMonthAgo
  )

  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [themeToast, setThemeToast] = useState('')
  const [themeToastPhase, setThemeToastPhase] = useState('hidden')
  const [accountToast, setAccountToast] = useState(null)
  const themeInitialized = useRef(false)
  const notificationWrapperRef = useRef(null)

  function showAccountToast(message, type = 'success') {
    setAccountToast({ message, type })
  }

  useEffect(() => {
    if (!accountToast) return

    const timer = setTimeout(() => {
      setAccountToast(null)
    }, 3000)

    return () => clearTimeout(timer)
  }, [accountToast])

  const [sidebarWidth, setSidebarWidth] = useState(() =>
    window.localStorage.getItem('fraudshield-sidebar-collapsed') === 'true'
      ? 72
      : 240
  )
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    window.localStorage.getItem('fraudshield-sidebar-collapsed') === 'true'
  )
  const sidebarRef = useRef(null)
  const expandedSidebarWidthRef = useRef(240)

  useEffect(() => {
    window.localStorage.setItem(
      'fraudshield-sidebar-collapsed',
      String(sidebarCollapsed)
    )
  }, [sidebarCollapsed])

  const [welcomePhase, setWelcomePhase] = useState(
    welcomeVisible ? 'visible' : 'hidden'
  )

  useEffect(() => {
    if (!welcomeVisible) return

    setWelcomePhase('visible')

    const exitTimer = setTimeout(() => {
      setWelcomePhase('exiting')
    }, 3500)

    const dismissTimer = setTimeout(() => {
      setWelcomePhase('hidden')
      onWelcomeDismiss?.()
    }, 4100)

    return () => {
      clearTimeout(exitTimer)
      clearTimeout(dismissTimer)
    }
  }, [welcomeVisible, onWelcomeDismiss])

  useEffect(() => {
    function handleClickOutside(event) {
      if (
        notificationWrapperRef.current &&
        !notificationWrapperRef.current.contains(event.target)
      ) {
        setNotificationsOpen(false)
      }
    }

    if (notificationsOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [notificationsOpen])

  useEffect(() => {
    if (!themeInitialized.current) {
      themeInitialized.current = true
      return
    }

    setThemeToast(
      settings.theme === 'dark' ? 'Dark mode enabled' : 'Light mode enabled'
    )
  }, [settings.theme])

  useEffect(() => {
    if (!themeToast) {
      setThemeToastPhase('hidden')
      return
    }

    setThemeToastPhase('visible')

    const exitTimer = setTimeout(() => {
      setThemeToastPhase('exiting')
    }, 1900)

    const dismissTimer = setTimeout(() => {
      setThemeToast('')
      setThemeToastPhase('hidden')
    }, 2450)

    return () => {
      clearTimeout(exitTimer)
      clearTimeout(dismissTimer)
    }
  }, [themeToast])

  function toggleSidebar() {
    setSidebarCollapsed((current) => {
      const next = !current
      setSidebarWidth(
        next ? 72 : Math.max(240, expandedSidebarWidthRef.current)
      )
      return next
    })
  }

  function handleSidebarDoubleClick(event) {
    if (event.target.closest('button')) return
    toggleSidebar()
  }

  function navigateTo(page, sectionId) {
    setActivePage(page)

    if (page === 'Dashboard' || page === 'Settings') {
      requestAnimationFrame(() => {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior: 'smooth',
        })
      })
      return
    }

    if (sectionId) {
      requestAnimationFrame(() => {
        document.getElementById(sectionId)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        })
      })
    }
  }

  const themeTransitionRef = useRef(false)
  const logoutDialogRef = useRef(null)
  const [logoutPrompt, setLogoutPrompt] = useState(() => LOGOUT_PROMPTS[0])
  const [logoutError, setLogoutError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)

  function openLogoutDialog() {
    setLogoutPrompt((current) => {
      const otherPrompts = LOGOUT_PROMPTS.filter(
        (prompt) => prompt.title !== current.title
      )
      return otherPrompts[Math.floor(Math.random() * otherPrompts.length)]
    })
    setLogoutError('')
    logoutDialogRef.current?.showModal()
  }

  async function confirmLogout() {
    setLoggingOut(true)
    setLogoutError('')
    try {
      await onLogout()
    } catch {
      setLogoutError('Could not end the session. Check the connection and try again.')
      setLoggingOut(false)
    }
  }
  const [plansOpen, setPlansOpen] = useState(false)
  const currentPlan = 'free'

  function handlePlanRequest(plan) {
    setPlansOpen(false)
    setThemeToast(
      plan === 'enterprise'
        ? 'Enterprise enquiries are not connected yet.'
        : plan === 'pro'
          ? 'Pro subscriptions are coming soon.'
          : 'Subscription management is not connected yet.'
    )
  }

  async function toggleDashboardTheme(event) {
    if (themeTransitionRef.current) return
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark'
    const applyTheme = () => {
      flushSync(() => setSettings(previous => ({ ...previous, theme: nextTheme })))
      document.documentElement.classList.toggle('dark', nextTheme === 'dark')
    }
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyTheme()
      return
    }
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = bounds.left + bounds.width / 2
    const y = bounds.top + bounds.height / 2
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
    themeTransitionRef.current = true
    document.documentElement.classList.add('dashboard-theme-reveal')
    try {
      const transition = document.startViewTransition(applyTheme)
      await transition.ready
      await document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
      ).finished
      await transition.finished
    } catch {
      document.documentElement.classList.toggle('dark', nextTheme === 'dark')
    } finally {
      document.documentElement.classList.remove('dashboard-theme-reveal')
      themeTransitionRef.current = false
    }
  }

  return (
    <div
      className={`dashboard-layout dashboard-enter ${
        sidebarCollapsed ? 'dashboard-sidebar-is-collapsed' : ''
      }`}
      style={{ '--dashboard-sidebar-width': `${sidebarWidth}px` }}
    >
      <PlansModal
        open={plansOpen}
        onClose={() => setPlansOpen(false)}
        currentPlan={currentPlan}
        onUpgrade={handlePlanRequest}
      />

      {accountToast && (
        <div
          className={`account-toast account-toast-${accountToast.type}`}
          role={accountToast.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
        >
          {accountToast.type === 'error' ? (
            <XCircle size={21} />
          ) : (
            <CheckCircle2 size={21} />
          )}

          <strong>{accountToast.message}</strong>
        </div>
      )}

      <dialog
        ref={logoutDialogRef}
        className="logout-confirm-dialog"
        aria-labelledby="logout-confirm-title"
        aria-describedby="logout-confirm-description"
        onClick={(event) => {
          if (event.target === event.currentTarget && !loggingOut) {
            logoutDialogRef.current.close()
          }
        }}
      >
        <div className="logout-confirm-content">
          <div className="logout-confirm-icon">
            <Vault size={24} aria-hidden="true" />
          </div>

          <h2 id="logout-confirm-title">{logoutPrompt.title}</h2>
          <p id="logout-confirm-description">“{logoutPrompt.subtitle}”</p>

          {currentUser?.email && (
            <div className="logout-user-pill">
              <span className="logout-user-dot" aria-hidden="true" />
              <span>{currentUser.email}</span>
            </div>
          )}

          {logoutError && (
            <p className="logout-confirm-error" role="alert">
              {logoutError}
            </p>
          )}

          <div className="logout-confirm-actions">
            <button
              type="button"
              className="logout-confirm-cancel"
              autoFocus
              disabled={loggingOut}
              onClick={() => logoutDialogRef.current.close()}
            >
              {logoutPrompt.stayLabel}
            </button>
            <button
              type="button"
              className="logout-confirm-submit"
              disabled={loggingOut}
              onClick={confirmLogout}
            >
              {loggingOut ? 'Securing...' : logoutPrompt.leaveLabel}
            </button>
          </div>
        </div>
      </dialog>

      <Sidebar
        activePage={activePage}
        userName={userName}
        sidebarCollapsed={sidebarCollapsed}
        sidebarWidth={sidebarWidth}
        sidebarRef={sidebarRef}
        onNavigate={navigateTo}
        onDoubleClick={handleSidebarDoubleClick}
        onOpenPlans={() => setPlansOpen(true)}
        onLogoutRequest={openLogoutDialog}
        onShowMessage={setThemeToast}
        onToggleSidebar={toggleSidebar}
      />

      <main className="dashboard-main">
        {welcomePhase !== 'hidden' && (
          <div
            className={`welcome-toast welcome-toast-${welcomePhase}`}
            role="status"
            aria-live="polite"
          >
            <div className="welcome-toast-icon">
              <ShieldAlert size={21} />
            </div>

            <div>
              <strong>
                {isEstablishedUser
                  ? 'Welcome back to FraudShield!'
                  : 'Welcome to FraudShield!'}
              </strong>
              <p>Your financial monitoring workspace is ready.</p>
            </div>
          </div>
        )}

        <DashboardHeader
          activePage={activePage}
          settings={settings}
          onToggleTheme={toggleDashboardTheme}
          notificationsEnabled={notificationsEnabled}
          notificationsOpen={notificationsOpen}
          setNotificationsOpen={setNotificationsOpen}
          notificationWrapperRef={notificationWrapperRef}
          notifications={safeNotifications}
          onMarkNotificationRead={markNotificationRead}
          onMarkAllNotificationsRead={markAllNotificationsRead}
          themeToast={themeToast}
          themeToastPhase={themeToastPhase}
        />

        {activePage !== 'Dashboard' && visibleHistoryState !== 'ready' && <div className="history-status-banner" role={visibleHistoryState === 'error' ? 'alert' : 'status'}>
          <span>{visibleHistoryState === 'error' ? historyStatus : 'Loading saved prediction history…'}</span>
          {visibleHistoryState === 'error' && <button className="dashboard-button" onClick={() => setRevision(n => n + 1)}>Reload history</button>}
        </div>}
        {activePage === 'Fraud Detection' || activePage === 'Credit Risk' ? (
          <PredictionForm key={activePage} kind={activePage === 'Credit Risk' ? 'credit-risk' : 'fraud'}
            token={accessToken} onSaved={predictionSaved} />
        ) : ['Analytics', 'Reports', 'Unified Risk'].includes(activePage) ? (
          visibleHistoryState === 'ready' && <HistoryReport page={activePage} history={history} ready />
        ) : activePage === 'Settings' ? (
          <section id="settings" className="dashboard-settings">
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              currentUser={currentUser}
              accessToken={accessToken}
              onCurrentUserChange={onCurrentUserChange}
              modelStatus={modelStatus}
              onRefreshModel={refreshModelStatus}
              onToast={showAccountToast}
            />
          </section>
        ) : (
          <DashboardHome
            userName={userName}
            notifications={safeNotifications}
            history={history}
            historyState={visibleHistoryState}
            historyError={historyStatus}
            onReload={() => setRevision(n => n + 1)}
            onNavigate={navigateTo}
          />
        )}

        <footer className="dashboard-footer">
          <span>FraudShield</span>
          <span>Machine Learning Financial Monitoring</span>
          <span>Educational prototype</span>
        </footer>
      </main>
    </div>
  )
}