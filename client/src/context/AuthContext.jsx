import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { api, resetCsrfCache } from '../lib/api.js';

export const AuthContext = createContext(null);

export const AUTH_ME_QUERY_KEY = ['auth', 'me'];

function normalizeSessionUser(rawUser) {
  if (!rawUser || typeof rawUser !== 'object') return null;
  const resolvedId = rawUser.id || rawUser._id;
  if (!resolvedId) return rawUser;
  return {
    ...rawUser,
    id: String(resolvedId),
  };
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [oauthProviders, setOauthProviders] = useState({ google: false, github: false });

  const { data: user = null, isLoading, isError, error, refetch } = useQuery({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: async () => {
      try {
        const res = await api.get('/auth/session');
        if (res.data?.oauthProviders) {
          setOauthProviders({
            google: Boolean(res.data.oauthProviders.google),
            github: Boolean(res.data.oauthProviders.github),
          });
        }
        return normalizeSessionUser(res.data?.user);
      } catch (err) {
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
  });

  const setUser = useCallback(
    (nextUser) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, normalizeSessionUser(nextUser));
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      resetCsrfCache();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({
      user,
      oauthProviders,
      isLoading,
      isError,
      error,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      setUser,
      refreshUser: refetch,
      logout,
    }),
    [user, oauthProviders, isLoading, isError, error, setUser, refetch, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
