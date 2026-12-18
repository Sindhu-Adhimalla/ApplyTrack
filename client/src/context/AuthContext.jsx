import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [authActionLoading, setAuthActionLoading] = useState(false);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const token = getStoredToken();
      if (!token) {
        if (active) setInitializing(false);
        return;
      }

      try {
        const data = await authApi.getMe();
        if (active) {
          setUser(data.user);
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const register = useCallback(async (credentials) => {
    setAuthActionLoading(true);
    try {
      const data = await authApi.register(credentials);
      setStoredToken(data.token);
      setUser(data.user);
      return data;
    } finally {
      setAuthActionLoading(false);
    }
  }, []);

  const login = useCallback(async (credentials) => {
    setAuthActionLoading(true);
    try {
      const data = await authApi.login(credentials);
      setStoredToken(data.token);
      setUser(data.user);
      return data;
    } finally {
      setAuthActionLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthActionLoading(true);
    try {
      await authApi.logout();
    } catch {
      // Stateless JWT logout proceeds locally even if network fails.
    } finally {
      clearSession();
      setAuthActionLoading(false);
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        authActionLoading,
        isAuthenticated: Boolean(user),
        register,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
