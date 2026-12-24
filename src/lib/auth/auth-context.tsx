'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { UserProfile, UserRole } from '../schema';
import { initialUsers } from '../db/seed-data';
import { hasPermission, PermissionKey } from './index';

interface AuthContextType {
  currentUser: UserProfile;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  loginAsUser: (userId: string) => void;
  logout: () => void;
  switchUser: (userId: string) => void;
  can: (permission: PermissionKey) => boolean;
  availableUsers: UserProfile[];
  updateUserRole: (userId: string, newRole: UserRole) => Promise<boolean>;
  refreshUsers: () => Promise<UserProfile[]>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile>(initialUsers[0]);
  const [availableUsers, setAvailableUsers] = useState<UserProfile[]>(initialUsers);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Synchronize users and current user session directly from live database
  const refreshUsers = useCallback(async (): Promise<UserProfile[]> => {
    try {
      const res = await fetch('/api/users', { 
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data) && json.data.length > 0) {
        const liveUsers: UserProfile[] = json.data;
        setAvailableUsers(liveUsers);

        const savedUserId = sessionStorage.getItem('alokhandwala_active_user');
        if (savedUserId) {
          const matched = liveUsers.find(u => u.id === savedUserId);
          if (matched) {
            setCurrentUser(matched);
            sessionStorage.setItem('alokhandwala_user_profile', JSON.stringify(matched));
          }
        }
        return liveUsers;
      }
    } catch (err) {
      console.error('[Auth] Error querying database for user roles:', err);
    }
    return availableUsers;
  }, [availableUsers]);

  // Initial session hydration
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        // Clear any legacy persistent localStorage login so opening the app always starts at /login
        localStorage.removeItem('alokhandwala_logged_in');
        localStorage.removeItem('alokhandwala_active_user');
        localStorage.removeItem('alokhandwala_user_profile');

        // Verify server-side HttpOnly session cookie via /api/auth/me
        const meRes = await fetch('/api/auth/me', {
          cache: 'no-store',
          credentials: 'include',
          headers: { 'Cache-Control': 'no-cache' },
        });

        if (!meRes.ok) {
          if (isMounted) {
            setIsAuthenticated(false);
          }
          sessionStorage.removeItem('alokhandwala_logged_in');
          sessionStorage.removeItem('alokhandwala_active_user');
          sessionStorage.removeItem('alokhandwala_user_profile');
          return;
        }

        const meJson = await meRes.json().catch(() => null);
        if (!meJson?.success || !meJson?.data) {
          if (isMounted) {
            setIsAuthenticated(false);
          }
          return;
        }

        const verifiedUser: UserProfile = meJson.data;
        if (isMounted) {
          setCurrentUser(verifiedUser);
          setIsAuthenticated(true);
        }
        sessionStorage.setItem('alokhandwala_logged_in', 'true');
        sessionStorage.setItem('alokhandwala_active_user', verifiedUser.id);
        sessionStorage.setItem('alokhandwala_user_profile', JSON.stringify(verifiedUser));

        // Fetch live users list only after session is verified
        const res = await fetch('/api/users', {
          cache: 'no-store',
          credentials: 'include',
          headers: { 'Cache-Control': 'no-cache' },
        });
        const json = await res.json().catch(() => null);
        if (json?.success && Array.isArray(json.data) && json.data.length > 0 && isMounted) {
          setAvailableUsers(json.data);
        }
      } catch (e) {
        console.error('[Auth] Error initializing authentication session:', e);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    initAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (email: string, password?: string): Promise<{ success: boolean; error?: string }> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
      cache: 'no-store',
      body: JSON.stringify({ email: email.trim(), password: password || '' }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success || !json?.data) {
      return {
        success: false,
        error: json?.error || 'Authentication failed. Please verify your credentials.',
      };
    }

    const user: UserProfile = json.data;
    setCurrentUser(user);
    setIsAuthenticated(true);
    sessionStorage.setItem('alokhandwala_logged_in', 'true');
    sessionStorage.setItem('alokhandwala_active_user', user.id);
    sessionStorage.setItem('alokhandwala_user_profile', JSON.stringify(user));

    return { success: true };
  };

  const loginAsUser = (_userId: string) => {
    // Passwordless client-side user switching is disabled for security.
    router.push('/login');
  };

  const logout = () => {
    setIsAuthenticated(false);
    sessionStorage.removeItem('alokhandwala_logged_in');
    sessionStorage.removeItem('alokhandwala_active_user');
    sessionStorage.removeItem('alokhandwala_user_profile');
    localStorage.removeItem('alokhandwala_logged_in');
    localStorage.removeItem('alokhandwala_active_user');
    localStorage.removeItem('alokhandwala_user_profile');
    void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    router.push('/login');
  };

  const switchUser = (_userId: string) => {
    // Passwordless user switching is disabled for security; re-authenticate via /login.
    logout();
  };

  // Permanently update user role in database and immediately update client auth context
  const updateUserRole = async (userId: string, newRole: UserRole): Promise<boolean> => {
    try {
      const res = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: userId, role: newRole }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const updated = json.data as UserProfile;
        
        // Update availableUsers in state
        setAvailableUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
        
        // If the modified user is currently logged in, update currentUser instantly
        if (currentUser && currentUser.id === userId) {
          const fresh = { ...currentUser, role: newRole };
          setCurrentUser(fresh);
          sessionStorage.setItem('alokhandwala_user_profile', JSON.stringify(fresh));
        }
        return true;
      }
      return false;
    } catch (err) {
      console.error('[Auth] Error updating user role:', err);
      return false;
    }
  };

  const can = (permission: PermissionKey): boolean => {
    if (!isAuthenticated) return false;
    return hasPermission(currentUser.role, permission);
  };

  return (
    <AuthContext.Provider 
      value={{ 
        currentUser, 
        isAuthenticated, 
        isLoading, 
        login, 
        loginAsUser, 
        logout, 
        switchUser, 
        can, 
        availableUsers,
        updateUserRole,
        refreshUsers
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

