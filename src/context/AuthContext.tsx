import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  can,
  type AppSettingsDTO,
  type PolicyAction,
  type PolicyResource,
  type UserDTO,
} from '../../shared/domain/index.ts';
import { apiClient, DATA_MODE } from '../api/index.ts';

interface AuthContextValue {
  user: UserDTO | null;
  settings: AppSettingsDTO;
  loading: boolean;
  dataMode: 'mock' | 'api';
  login: (login: string, password: string) => Promise<UserDTO>;
  demoLogin: (userId: string) => Promise<UserDTO>;
  activateStudent: (matricule: string, password: string, confirmPassword: string) => Promise<UserDTO>;
  logout: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  canDo: (action: PolicyAction, resource?: PolicyResource) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEFAULT_SETTINGS: AppSettingsDTO = {
  ENABLE_STUDENT_COMPLEMENT: true,
  ENABLE_REJECTION: false,
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [settings, setSettings] = useState<AppSettingsDTO>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    try {
      const next = await apiClient.getSettings();
      setSettings(next);
    } catch {
      // Ignore if signed out
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const refreshed = await apiClient.tryRefresh();
        if (active && refreshed) {
          setUser(refreshed.user);
          const s = await apiClient.getSettings().catch(() => DEFAULT_SETTINGS);
          if (active) setSettings(s);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const session = await apiClient.login(identifier, password);
    setUser(session.user);
    const s = await apiClient.getSettings().catch(() => DEFAULT_SETTINGS);
    setSettings(s);
    return session.user;
  }, []);

  const demoLogin = useCallback(async (userId: string) => {
    if (!apiClient.demoLogin) {
      throw new Error('Mode démo indisponible.');
    }
    const session = await apiClient.demoLogin(userId);
    setUser(session.user);
    const s = await apiClient.getSettings().catch(() => DEFAULT_SETTINGS);
    setSettings(s);
    return session.user;
  }, []);

  const activateStudent = useCallback(
    async (matricule: string, password: string, confirmPassword: string) => {
      const session = await apiClient.activateStudent(matricule, password, confirmPassword);
      setUser(session.user);
      const s = await apiClient.getSettings().catch(() => DEFAULT_SETTINGS);
      setSettings(s);
      return session.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await apiClient.logout();
    setUser(null);
  }, []);

  const canDo = useCallback(
    (action: PolicyAction, resource?: PolicyResource) => {
      if (!user) return false;
      return can(user, action, resource);
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        dataMode: DATA_MODE,
        login,
        demoLogin,
        activateStudent,
        logout,
        refreshSettings,
        canDo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}
