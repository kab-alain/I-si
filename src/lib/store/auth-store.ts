import { create } from 'zustand';
import { toast } from 'react-hot-toast';
import type { User } from '../types/user';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  checked: boolean;
  isAuthModalOpen: boolean;
  authModalTab: 'login' | 'signup';
  login: (user: User) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  setAuthModalOpen: (open: boolean) => void;
  setAuthModalTab: (tab: 'login' | 'signup') => void;
}

let revision = 0;

export const useAuthStore = create<AuthState>((set) => ({
  user: null, isAuthenticated: false, checked: false, isAuthModalOpen: false, authModalTab: 'login',
  login(user) {
    revision++;
    set({ user, checked: true, isAuthenticated: true });
  },
  async refresh() {
    const check = ++revision;
    try {
      const response = await fetch('/api/auth/session', { cache: 'no-store' });
      const user = response.ok ? (await response.json()).user : null;
      if (check === revision) set({ user, checked: true, isAuthenticated: !!user });
    } catch {
      if (check === revision) set({ user: null, checked: true, isAuthenticated: false });
    }
  },
  async logout() {
    try {
      const response = await fetch('/api/auth/session', { method: 'DELETE' });
      if (!response.ok) throw new Error();
      revision++;
      set({ user: null, isAuthenticated: false, checked: true });
    } catch {
      toast.error('Sign-out could not be confirmed. Please try again.');
    }
  },
  setAuthModalOpen: (isAuthModalOpen) => set({ isAuthModalOpen }),
  setAuthModalTab: (authModalTab) => set({ authModalTab }),
}));