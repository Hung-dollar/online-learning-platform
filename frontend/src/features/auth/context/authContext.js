import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

export function getHomeRouteByRole(role) {
  if (role === 'admin') return '/admin';
  return '/courses';
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider');
  }
  return ctx;
}
