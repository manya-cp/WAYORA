import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setAccessToken, getAccessToken } from '../services/api';

export interface UserPreferences {
  dietaryTags: string[];
  budgetCeilingCents: number;
  homeCity: string;
  travelStyle?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'Viewer' | 'Planner' | 'Leader' | 'Admin';
  preferences: UserPreferences;
  createdAt?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    role?: string;
    dietaryTags?: string[];
  }) => Promise<AuthUser>;
  claimInitialAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tokenState, setTokenState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((nextToken: string | null, nextUser: AuthUser | null) => {
    setAccessToken(nextToken);
    setTokenState(nextToken);
    setUser(nextUser);
  }, []);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const res = await api.get('/auth/session');
        if (active && res.data?.data?.authenticated && res.data?.data?.accessToken) {
          applySession(res.data.data.accessToken, res.data.data.user);
        } else if (active) {
          applySession(null, null);
        }
      } catch {
        if (active) applySession(null, null);
      } finally {
        if (active) setLoading(false);
      }
    }
    restoreSession();
    return () => {
      active = false;
    };
  }, [applySession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.post('/auth/login', { email, password });
      const { accessToken, user: nextUser } = res.data.data;
      applySession(accessToken, nextUser);
      return nextUser;
    },
    [applySession]
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
      role?: string;
      dietaryTags?: string[];
    }) => {
      const res = await api.post('/auth/register', payload);
      const { accessToken, user: nextUser } = res.data.data;
      applySession(accessToken, nextUser);
      return nextUser;
    },
    [applySession]
  );

  const claimInitialAdmin = useCallback(
    async (payload: { name: string; email: string; password: string; confirmPassword: string }) => {
      const res = await api.post('/auth/claim-admin', payload);
      const { accessToken, user: nextUser } = res.data.data;
      applySession(accessToken, nextUser);
      return nextUser;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      applySession(null, null);
    }
  }, [applySession]);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    setUser(res.data.data.user);
    setTokenState(getAccessToken());
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken: tokenState,
        loading,
        login,
        register,
        claimInitialAdmin,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
