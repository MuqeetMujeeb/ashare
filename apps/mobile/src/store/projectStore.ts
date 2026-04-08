import { create } from 'zustand';
import type { Project, Session, PaginatedResponse } from '@ashare/types';
import { useAuthStore } from './authStore';

interface ProjectState {
  projects: Project[];
  currentProject: Project | null;
  sessions: Session[];
  isLoading: boolean;
  error: string | null;

  fetchProjects: (page?: number) => Promise<void>;
  fetchProject: (projectId: string) => Promise<void>;
  createProject: (name: string, description?: string) => Promise<Project>;
  fetchSessions: (projectId: string, page?: number) => Promise<void>;
  createSession: (projectId: string, title: string) => Promise<Session>;
  clearState: () => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  projects: [],
  currentProject: null,
  sessions: [],
  isLoading: false,
  error: null,

  fetchProjects: async (page = 1) => {
    set({ isLoading: true, error: null });
    try {
      const apiClient = useAuthStore.getState().apiClient;
      const response = await apiClient.projects.list(page);
      const data = response.data as PaginatedResponse<Project>;
      set({ projects: data.items, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch projects',
        isLoading: false,
      });
    }
  },

  fetchProject: async (projectId: string) => {
    set({ isLoading: true, error: null });
    try {
      const apiClient = useAuthStore.getState().apiClient;
      const response = await apiClient.projects.get(projectId);
      set({ currentProject: response.data as Project, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch project',
        isLoading: false,
      });
    }
  },

  createProject: async (name: string, description?: string) => {
    set({ isLoading: true, error: null });
    try {
      const apiClient = useAuthStore.getState().apiClient;
      const response = await apiClient.projects.create(name, description);
      const project = response.data as Project;
      set((state) => ({
        projects: [project, ...state.projects],
        isLoading: false,
      }));
      return project;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to create project',
        isLoading: false,
      });
      throw error;
    }
  },

  fetchSessions: async (projectId: string, page = 1) => {
    set({ isLoading: true, error: null });
    try {
      const apiClient = useAuthStore.getState().apiClient;
      const response = await apiClient.projects.listSessions(projectId, page);
      const data = response.data as PaginatedResponse<Session>;
      set({ sessions: data.items, isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch sessions',
        isLoading: false,
      });
    }
  },

  createSession: async (projectId: string, title: string) => {
    set({ isLoading: true, error: null });
    try {
      const apiClient = useAuthStore.getState().apiClient;
      const response = await apiClient.projects.createSession(projectId, title);
      const session = response.data as Session;
      set((state) => ({
        sessions: [session, ...state.sessions],
        isLoading: false,
      }));
      return session;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to create session',
        isLoading: false,
      });
      throw error;
    }
  },

  clearState: () => {
    set({ projects: [], currentProject: null, sessions: [], error: null });
  },
}));
