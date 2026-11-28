import { useEffect, useState, useCallback, useRef } from 'react'

import Login from './components/Login'
import Dashboard from './Dashboard'
import LandingPage from './components/LandingPage'
import LandingPageIntro from './components/LandingPageIntro'
import ForgotPassword from './components/ForgotPassword'
import ResetPassword from './components/ResetPassword'
import VerifyEmail from './components/VerifyEmail'

import {
  API_URL,
  getModelStatus,
} from './services/api'
import {
  AUTH_CHANNEL_NAME,
  AUTH_STORAGE_KEY,
  SESSION_INVALID_EVENT,
  invalidateSession,
} from './services/authSession'

const PAGE_PATHS = {
  Dashboard: '/dashboard',
  'Fraud Detection': '/fraud-detection',
  'Credit Risk': '/credit-risk',
  'Unified Risk': '/unified-risk',
  Analytics: '/analytics',
  Reports: '/reports',
  Settings: '/settings',
}

const PATH_PAGES = Object.fromEntries(
  Object.entries(PAGE_PATHS).map(([page, path]) => [path, page])
)

const PROTECTED_PATHS = new Set(Object.keys(PATH_PAGES))
const TAB_AUTH_KEY = 'fraudshield-tab-authenticated'
const TAB_ID_KEY = 'fraudshield-tab-id'
const TAB_ID_CHANNEL = 'fraudshield-tab-identity'
const TAB_INSTANCE_ID = globalThis.crypto?.randomUUID?.()
  || `${Date.now()}-${Math.random().toString(16).slice(2)}`

function createTabId() {
  return globalThis.crypto?.randomUUID?.()
    || `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function getOrCreateTabId() {
  try {
    const existing = window.sessionStorage.getItem(TAB_ID_KEY)
    if (existing) return existing

    const tabId = createTabId()
    window.sessionStorage.setItem(TAB_ID_KEY, tabId)
    return tabId
  } catch {
    return TAB_INSTANCE_ID
  }
}

function replaceTabId() {
  try {
    window.sessionStorage.setItem(TAB_ID_KEY, createTabId())
  } catch {
    // The in-memory instance ID remains unique for this page load.
  }
}

function hasTabAuthentication() {
  try {
    return window.sessionStorage.getItem(TAB_AUTH_KEY) === 'true'
  } catch {
    return false
  }
}

function markTabAuthenticated() {
  try {
    window.sessionStorage.setItem(TAB_AUTH_KEY, 'true')
  } catch {
    // Without per-tab storage, this tab must authenticate again after refresh.
  }
}

function clearTabAuthentication() {
  try {
    window.sessionStorage.removeItem(TAB_AUTH_KEY)
  } catch {
    // State is still cleared in memory below.
  }
}

const DEFAULT_SETTINGS = {
  profileName: 'FraudShield Admin',
  email: 'admin@example.com',
  theme: 'light',
  notifyHighRisk: true,
  notifyFraud: true,
  mediumThreshold: 30,
  highThreshold: 70,
  soundEnabled: false,
}

function loadSettings() {
  try {
    const saved = JSON.parse(
      localStorage.getItem('fraudshield-settings') || '{}'
    )

    return { ...DEFAULT_SETTINGS, ...saved }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export default function App() {

  const [showIntro, setShowIntro] = useState(() => {
  return !sessionStorage.getItem('fraudshield-intro-seen')
})

  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [accessToken, setAccessToken] = useState(null)
  const [currentUser, setCurrentUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loggedOut, setLoggedOut] = useState(false)

  const sessionRestoreStarted = useRef(false)

  const [currentPath, setCurrentPath] = useState(
    () => window.location.pathname
  )

  const [welcomeVisible, setWelcomeVisible] = useState(false)

  const [notifications, setNotifications] = useState([])

  const [activePage, setActivePage] = useState(
    () => PATH_PAGES[window.location.pathname] || 'Dashboard'
  )
  const [settings, setSettings] = useState(loadSettings)

  const [modelStatus, setModelStatus] = useState({
    loading: false,
    online: false,
    modelConnected: false,
    error: '',
  })

  useEffect(() => {
    function handlePopState() {
      setCurrentPath(window.location.pathname)
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  function navigate(path, replace = false) {
    if (replace) {
      window.history.replaceState({}, '', path)
    } else {
      window.history.pushState({}, '', path)
    }

    setCurrentPath(path)
  }

  function handleLogin(authData) {
    if (!authData?.access_token || !authData?.user) {
      return
    }

    markTabAuthenticated()
    setLoggedOut(false)
    setAccessToken(authData.access_token)
    setCurrentUser(authData.user)
    setIsAuthenticated(true)
    setWelcomeVisible(true)

    setSettings((previous) => ({
      ...previous,
      profileName: authData.user.full_name,
      email: authData.user.email,
    }))

    navigate('/dashboard', true)
  }

  const clearAuthenticatedState = useCallback((fromLogout = false) => {
    clearTabAuthentication()
    setIsAuthenticated(false)
    setAccessToken(null)
    setCurrentUser(null)
    setWelcomeVisible(false)
    setNotifications([])
    setActivePage('Dashboard')
    setLoggedOut(fromLogout)

    if (PROTECTED_PATHS.has(window.location.pathname)) {
      window.history.replaceState({}, '', '/login')
      setCurrentPath('/login')
    }
  }, [])

  useEffect(() => {
    function handleSessionInvalid(event) {
      const reason = event?.detail?.reason
      clearAuthenticatedState(
        reason === 'logout' || reason === 'logout-from-another-tab'
      )
    }

    function handleStorage(event) {
      if (event.key === AUTH_STORAGE_KEY && event.newValue) {
        invalidateSession({ reason: 'logout-from-another-tab' })
      }
    }

    const authChannel = 'BroadcastChannel' in window
      ? new BroadcastChannel(AUTH_CHANNEL_NAME)
      : null

    if (authChannel) {
      authChannel.onmessage = () => {
        invalidateSession({ reason: 'logout-from-another-tab' })
      }
    }

    window.addEventListener(SESSION_INVALID_EVENT, handleSessionInvalid)
    window.addEventListener('storage', handleStorage)

    return () => {
      window.removeEventListener(SESSION_INVALID_EVENT, handleSessionInvalid)
      window.removeEventListener('storage', handleStorage)
      authChannel?.close()
    }
  }, [clearAuthenticatedState])

  useEffect(() => {
    if (!('BroadcastChannel' in window)) return undefined

    const tabId = getOrCreateTabId()
    const channel = new BroadcastChannel(TAB_ID_CHANNEL)

    channel.onmessage = ({ data }) => {
      if (
        data?.type === 'tab-probe'
        && data.tabId === tabId
        && data.instanceId !== TAB_INSTANCE_ID
      ) {
        channel.postMessage({
          type: 'tab-duplicate',
          targetInstanceId: data.instanceId,
        })
      }

      if (
        data?.type === 'tab-duplicate'
        && data.targetInstanceId === TAB_INSTANCE_ID
      ) {
        replaceTabId()
        clearAuthenticatedState()
      }
    }

    channel.postMessage({
      type: 'tab-probe',
      tabId,
      instanceId: TAB_INSTANCE_ID,
    })

    return () => channel.close()
  }, [clearAuthenticatedState])

  useEffect(() => {
    if (sessionRestoreStarted.current) return

    sessionRestoreStarted.current = true

    async function restoreSession() {
      if (!hasTabAuthentication()) {
        setAuthLoading(false)
        return
      }

      try {

        const refreshResponse = await fetch(
          `${API_URL}/auth/refresh`,
          {
            method: 'POST',
            credentials: 'include',
          }
        )

        if (!refreshResponse.ok) {
          clearTabAuthentication()
          return
        }

        const refreshData = await refreshResponse.json()

        if (!refreshData.access_token) {
          clearTabAuthentication()
          return
        }

        const userResponse = await fetch(
          `${API_URL}/auth/me`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${refreshData.access_token}`,
            },
          }
        )

        if (!userResponse.ok) {
          clearTabAuthentication()
          return
        }

        const user = await userResponse.json()

        setAccessToken(refreshData.access_token)
        setCurrentUser(user)
        setIsAuthenticated(true)

        setSettings((previous) => ({
          ...previous,
          profileName: user.full_name,
          email: user.email,
        }))

      } catch (error) {
        clearTabAuthentication()
        console.error('Session restoration failed:', error)
      } finally {
        setAuthLoading(false)
      }
    }

    restoreSession()
  }, [])

  async function handleLogout() {
    const response = await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    })
    if (!response.ok) throw new Error('Logout failed')
    invalidateSession({ broadcast: true, reason: 'logout' })
  }

  function handleIntroComplete() {
  sessionStorage.setItem('fraudshield-intro-seen', 'true')
  setShowIntro(false)
}

  useEffect(() => {
    if (
      !authLoading &&
      PROTECTED_PATHS.has(currentPath) &&
      !isAuthenticated
    ) {
      navigate('/login', true)
    }
  }, [currentPath, isAuthenticated, authLoading])

  useEffect(() => {
    const page = PATH_PAGES[currentPath]
    if (page) {
      setActivePage(page)
    }

    if (!authLoading && isAuthenticated && currentPath === '/login') {
      navigate('/dashboard', true)
    }
  }, [currentPath, isAuthenticated, authLoading])

  function handleWorkspaceNavigate(page) {
    const path = PAGE_PATHS[page] || '/dashboard'
    setActivePage(page)
    navigate(path)
  }

  useEffect(() => {
    const activeTheme = currentPath === '/' ? 'dark' : settings.theme

    document.documentElement.classList.toggle(
      'dark',
      activeTheme === 'dark'
    )
    document.documentElement.style.colorScheme = activeTheme
    document.documentElement.toggleAttribute('data-workspace', currentPath === '/dashboard')
  }, [currentPath, settings.theme])

  useEffect(() => {
    try {
      localStorage.setItem(
        'fraudshield-settings',
        JSON.stringify(settings)
      )
    } catch {

    }
  }, [settings])

  async function refreshModelStatus() {
    setModelStatus((previous) => ({
      ...previous,
      loading: true,
      error: '',
    }))

    try {
      const data = await getModelStatus()

      setModelStatus({
        loading: false,
        online: data.status === 'healthy',
        modelConnected: Boolean(data.models?.fraud_detection && data.models?.credit_risk),
        error: '',
      })
    } catch {
      setModelStatus({
        loading: false,
        online: false,
        modelConnected: false,
        error: 'Could not connect to the backend.',
      })
    }
  }

  useEffect(() => {
    refreshModelStatus()
  }, [])

  function addNotification(notification) {
    setNotifications((previous) => [
      {
        id: `NTF-${Date.now()}`,
        createdAt: new Date().toISOString(),
        read: false,
        ...notification,
      },
      ...previous,
    ])
  }

  function markNotificationRead(id) {
    setNotifications((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, read: true } : item
      )
    )
  }

  function markAllNotificationsRead() {
    setNotifications((previous) =>
      previous.map((item) => ({ ...item, read: true }))
    )
  }

  const dismissWelcome = useCallback(() => {
    setWelcomeVisible(false)
  }, [])

  if (authLoading && currentPath !== '/') {
    return (
      <div className="auth-loading">
        Restoring secure session...
      </div>
    )
  }

  if (currentPath === '/') {
    if (showIntro) {
      return <LandingPageIntro onComplete={handleIntroComplete} />
    }

    return <LandingPage />
  }

  if (currentPath === '/verify-email') {
    return (
      <VerifyEmail
        onNavigateLogin={() => navigate('/login', true)}
      />
    )
  }

  if (currentPath === '/forgot-password') {
    return (
      <ForgotPassword
        theme={settings.theme}
        onThemeChange={(theme) =>
          setSettings((previous) => ({ ...previous, theme }))
        }
        onNavigateLogin={() => navigate('/login')}
      />
    )
  }

  if (currentPath.startsWith('/reset-password')) {
    const queryParams = new URLSearchParams(window.location.search)
    const token = queryParams.get('token') || ''

    return (
      <ResetPassword
        theme={settings.theme}
        token={token}
        onNavigateLogin={() => navigate('/login')}
      />
    )
  }

  if (isAuthenticated && currentPath === '/login') {
    return (
      <div className="auth-loading">
        Opening your secure workspace...
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <Login
        theme={settings.theme}
        loggedOut={loggedOut}
        onThemeChange={(theme) =>
          setSettings((previous) => ({
            ...previous,
            theme,
          }))
        }
        onLogin={handleLogin}
        onNavigateForgot={() => navigate('/forgot-password')}
      />
    )
  }

  return (
    <Dashboard
      accessToken={accessToken}
      currentUser={currentUser}
      onCurrentUserChange={setCurrentUser}
      activePage={activePage}
      setActivePage={handleWorkspaceNavigate}
      settings={settings}
      setSettings={setSettings}
      modelStatus={modelStatus}
      refreshModelStatus={refreshModelStatus}
      onNotification={addNotification}
      notifications={notifications}
      markNotificationRead={markNotificationRead}
      markAllNotificationsRead={markAllNotificationsRead}
      welcomeVisible={welcomeVisible}
      onWelcomeDismiss={dismissWelcome}
      onLogout={handleLogout}
    />
  )
}
