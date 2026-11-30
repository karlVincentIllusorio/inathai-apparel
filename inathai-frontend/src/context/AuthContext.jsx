import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  USER_STORAGE_KEY,
  accountApi,
  authApi,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../api/client'

const AuthContext = createContext(null)

function readStoredUser() {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeStoredUser(user) {
  try {
    if (user) {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    } else {
      window.localStorage.removeItem(USER_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

function normalizeRole(role) {
  if (!role) return ''
  const upper = String(role).replace(/[^a-zA-Z]/g, '').toUpperCase()
  if (upper === 'STOREMANAGER') return 'StoreManager'
  if (upper === 'CUSTOMER') return 'Customer'
  return String(role)
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken())
  const [user, setUserState] = useState(() => readStoredUser())
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()))

  const setUser = useCallback((nextUser) => {
    setUserState(nextUser)
    writeStoredUser(nextUser)
  }, [])

  const clearAuth = useCallback(() => {
    clearStoredToken()
    setToken('')
    setUserState(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    const activeToken = getStoredToken()
    if (!activeToken) {
      setUserState(null)
      setLoading(false)
      return null
    }
    try {
      const profile = await accountApi.getProfile()
      setUser(profile)
      return profile
    } catch (err) {
      if (err?.status === 401) {
        clearAuth()
      }
      throw err
    } finally {
      setLoading(false)
    }
  }, [clearAuth, setUser])

  useEffect(() => {
    let cancelled = false
    if (!token) {
      return undefined
    }
    accountApi
      .getProfile()
      .then((profile) => {
        if (!cancelled) {
          setUser(profile)
        }
      })
      .catch((err) => {
        if (!cancelled && err?.status === 401) {
          clearAuth()
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [token, clearAuth, setUser])

  useEffect(() => {
    const handleUnauthorized = () => {
      clearAuth()
    }
    window.addEventListener('inathai:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('inathai:unauthorized', handleUnauthorized)
  }, [clearAuth])

  const login = useCallback(
    async ({ email, password }) => {
      const res = await authApi.login({ email, password })
      setStoredToken(res.token)
      setToken(res.token)
      setUser(res.user)
      return res
    },
    [setUser]
  )

  const register = useCallback(
    async (payload) => {
      const res = await authApi.register(payload)
      setStoredToken(res.token)
      setToken(res.token)
      setUser(res.user)
      return res
    },
    [setUser]
  )

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await authApi.logout()
      }
    } catch {
      // Clear local session even if backend token was already expired
    } finally {
      clearAuth()
    }
  }, [clearAuth])

  const normalizedRole = normalizeRole(user?.role)
  const isManager = normalizedRole === 'StoreManager'
  const isCustomer = normalizedRole === 'Customer'
  const isAuthenticated = Boolean(token && user)

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      isAuthenticated,
      isManager,
      isCustomer,
      role: normalizedRole,
      login,
      register,
      logout,
      refreshProfile,
      setUser,
    }),
    [
      token,
      user,
      loading,
      isAuthenticated,
      isManager,
      isCustomer,
      normalizedRole,
      login,
      register,
      logout,
      refreshProfile,
      setUser,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return ctx
}
