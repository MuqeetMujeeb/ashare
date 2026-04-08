import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { AshareApiClient } from '@ashare/api-client';
import type { User, AuthResponse } from '@ashare/types';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  apiClient: AshareApiClient;

  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  setTokens: (accessToken: string, refreshToken: string) => Promise<void>;
}

const tokenStorage = {
  getAccessToken: async (): Promise<string | null> => {
    return SecureStore.getItemAsync('ashare_access_token');
  },
  getRefreshToken: async (): Promise<string | null> => {
    return SecureStore.getItemAsync('ashare_refresh_token');
  },
  setTokens: async (accessToken: string, refreshToken: string): Promise<void> => {
    await SecureStore.setItemAsync('ashare_access_token', accessToken);
    await SecureStore.setItemAsync('ashare_refresh_token', refreshToken);
  },
  clearTokens: async (): Promise<void> => {
    await SecureStore.deleteItemAsync('ashare_access_token');
    await SecureStore.deleteItemAsync('ashare_refresh_token');
  },
};

export const useAuthStore = create<AuthState>((set, get) => {
  const apiClient = new AshareApiClient({
    baseUrl: API_BASE_URL,
    tokenStorage: {
      getAccessToken: () => Promise.resolve(get().accessToken),
      getRefreshToken: () => Promise.resolve(get().refreshToken),
      setTokens: async (accessToken: string, refreshToken: string) => {
        await tokenStorage.setTokens(accessToken, refreshToken);
        set({ accessToken, refreshToken });
      },
      clearTokens: async () => {
        await tokenStorage.clearTokens();
        set({ accessToken: null, refreshToken: null, user: null, isAuthenticated: false });
      },
    },
  });

  return {
    user: null,
    accessToken: null,
    refreshToken: null,
    isLoading: true,
    isAuthenticated: false,
    apiClient,

    login: async (email: string, password: string) => {
      set({ isLoading: true });
      try {
        const response = await apiClient.auth.login(email, password);
        const data = response.data as AuthResponse;
        await tokenStorage.setTokens(data.accessToken, data.refreshToken);
        set({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          isAuthenticated: true,
          isLoading: false,
        });
      } catch (error) {
        set({ isLoading: false });
        throw error;
      }
    },

    register: async (email: string, password: string, name: string) => {
      set({ isLoading: true });
      try {
        const response = await apiClient.auth.register(email, password, name);
        const data = response.data as AuthResponse;
        await tokenStorage.setTokens(data.accessToken, data.refreshToken);
        set({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          isAuthenticated: true,
          isLoading: false,
        });
      } catch (error) {
        set({ isLoading: false });
        throw error;
      }
    },

    logout: async () => {
      const { refreshToken } = get();
      try {
        if (refreshToken) {
          await apiClient.auth.logout(refreshToken);
        }
      } catch {
        // Silent logout failure
      }
      await tokenStorage.clearTokens();
      set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false });
    },

    restoreSession: async () => {
      set({ isLoading: true });
      try {
        const accessToken = await tokenStorage.getAccessToken();
        const refreshToken = await tokenStorage.getRefreshToken();

        if (!accessToken || !refreshToken) {
          set({ isLoading: false });
          return;
        }

        set({ accessToken, refreshToken });

        const response = await apiClient.users.getMe();
        set({
          user: response.data as User,
          isAuthenticated: true,
          isLoading: false,
        });
      } catch {
        await tokenStorage.clearTokens();
        set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false, isLoading: false });
      }
    },

    setTokens: async (accessToken: string, refreshToken: string) => {
      await tokenStorage.setTokens(accessToken, refreshToken);
      set({ accessToken, refreshToken });
    },
  };
});
