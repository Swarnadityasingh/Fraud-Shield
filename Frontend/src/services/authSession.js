export const AUTH_STORAGE_KEY = 'fraudshield-auth-event'
export const SESSION_INVALID_EVENT = 'fraudshield:session-invalid'
export const AUTH_CHANNEL_NAME = 'fraudshield-auth'

const SESSION_EPOCH_KEY = 'fraudshield-session-epoch'
let memoryEpoch = 'initial'

export function getSessionEpoch() {
  try {
    return window.sessionStorage.getItem(SESSION_EPOCH_KEY) || memoryEpoch
  } catch {
    return memoryEpoch
  }
}

export function isSessionEpochCurrent(epoch) {
  return getSessionEpoch() === epoch
}

export function invalidateSession({ broadcast = false, reason = 'invalid' } = {}) {
  const event = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    reason,
  }

  memoryEpoch = event.id

  try {
    window.sessionStorage.setItem(SESSION_EPOCH_KEY, event.id)
  } catch {
    // The in-memory event below still clears the current tab.
  }
  window.dispatchEvent(new CustomEvent(SESSION_INVALID_EVENT, { detail: event }))

  if (broadcast) {
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(event))
    } catch {
      // Storage can be unavailable in hardened/private browser contexts.
    }

    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel(AUTH_CHANNEL_NAME)
      channel.postMessage(event)
      channel.close()
    }
  }
}
