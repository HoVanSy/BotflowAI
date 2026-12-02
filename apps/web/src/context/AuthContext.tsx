import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export interface Workspace {
  id: string;
  name: string;
  slug?: string;
  plan?: string;
  role?: string;
}

interface User {
  id: string;
  email: string;
  fullName?: string;
}

interface AuthContextType {
  user: User | null;
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  selectWorkspace: (workspaceId: string) => void;
  refreshWorkspaces: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentWorkspace, setCurrentWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSession = async () => {
    const token = localStorage.getItem('botflow_token');
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const wsRes = await apiFetch<any>('/api/v1/workspaces');
      const wsList: Workspace[] = Array.isArray(wsRes)
        ? wsRes
        : wsRes.workspaces || wsRes.data || [];

      setWorkspaces(wsList);

      const savedWsId = localStorage.getItem('botflow_workspace_id');
      const activeWs =
        wsList.find((w) => w.id === savedWsId) || wsList[0] || null;

      if (activeWs) {
        localStorage.setItem('botflow_workspace_id', activeWs.id);
        setCurrentWorkspace(activeWs);
      }

      const savedUser = localStorage.getItem('botflow_user');
      if (savedUser) {
        setUser(JSON.parse(savedUser));
      }
    } catch {
      localStorage.removeItem('botflow_token');
      localStorage.removeItem('botflow_workspace_id');
      localStorage.removeItem('botflow_user');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  const handleAuthSuccess = async (res: any, fallbackEmail: string) => {
    const token = res.accessToken || res.token || res.data?.accessToken;
    if (!token) throw new Error('Không nhận được token xác thực từ server');

    localStorage.setItem('botflow_token', token);
    const userObj: User = res.user || res.data?.user || { id: '', email: fallbackEmail };
    localStorage.setItem('botflow_user', JSON.stringify(userObj));
    setUser(userObj);

    if (res.workspace?.id) {
      localStorage.setItem('botflow_workspace_id', res.workspace.id);
    }

    await loadSession();
  };

  const login = async (email: string, password: string) => {
    const res = await apiFetch('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await handleAuthSuccess(res, email);
  };

  const register = async (fullName: string, email: string, password: string) => {
    const res = await apiFetch('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, name: fullName, email, password }),
    });
    await handleAuthSuccess(res, email);
  };

  const logout = () => {
    localStorage.removeItem('botflow_token');
    localStorage.removeItem('botflow_workspace_id');
    localStorage.removeItem('botflow_user');
    setUser(null);
    setWorkspaces([]);
    setCurrentWorkspace(null);
  };

  const selectWorkspace = (workspaceId: string) => {
    const found = workspaces.find((w) => w.id === workspaceId) || null;
    if (found) {
      localStorage.setItem('botflow_workspace_id', found.id);
      setCurrentWorkspace(found);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        currentWorkspace,
        loading,
        login,
        register,
        logout,
        selectWorkspace,
        refreshWorkspaces: loadSession,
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