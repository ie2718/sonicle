/**
 * 应用状态管理
 * 使用 Zustand 进行轻量级状态管理
 */
import { create } from 'zustand';
import type { AppState, AppSettings, HistoryRecord } from '@shared/types';

// ============ App Store ============
interface AppStore {
  // 状态
  status: AppState['status'];
  isRecording: boolean;
  isDictationMode: boolean;
  currentText: string;
  errorMessage: string | undefined;

  // 动作
  setStatus: (state: Partial<AppState>) => void;
  reset: () => void;
}

export const useAppStore = create<AppStore>((set) => ({
  status: 'idle',
  isRecording: false,
  isDictationMode: false,
  currentText: '',
  errorMessage: undefined,

  setStatus: (state) => set((prev) => ({ ...prev, ...state })),
  
  reset: () => set({
    status: 'idle',
    isRecording: false,
    isDictationMode: false,
    currentText: '',
    errorMessage: undefined,
  }),
}));

// ============ Settings Store ============
interface SettingsStore {
  settings: AppSettings | null;
  isLoading: boolean;

  loadSettings: () => Promise<void>;
  updateSettings: (settings: Partial<AppSettings>) => Promise<void>;
  setSettings: (settings: AppSettings) => void;
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: null,
  isLoading: false,

  loadSettings: async () => {
    set({ isLoading: true });
    try {
      const settings = await window.sonicle.getSettings();
      set({ settings, isLoading: false });
    } catch (error) {
      console.error('Failed to load settings:', error);
      set({ isLoading: false });
    }
  },

  updateSettings: async (newSettings) => {
    const current = get().settings;
    if (!current) return;

    try {
      await window.sonicle.setSettings(newSettings);
      set({ settings: { ...current, ...newSettings } as AppSettings });
    } catch (error) {
      console.error('Failed to update settings:', error);
    }
  },

  setSettings: (settings) => {
    set({ settings });
  },
}));

// ============ History Store ============
interface HistoryStore {
  records: HistoryRecord[];
  isLoading: boolean;
  hasMore: boolean;
  searchQuery: string;

  loadHistory: (reset?: boolean) => Promise<void>;
  setSearchQuery: (query: string) => void;
  deleteRecord: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
}

const PAGE_SIZE = 50;

export const useHistoryStore = create<HistoryStore>((set, get) => ({
  records: [],
  isLoading: false,
  hasMore: true,
  searchQuery: '',

  loadHistory: async (reset = false) => {
    const { records, searchQuery, isLoading } = get();
    if (isLoading) return;

    set({ isLoading: true });
    
    try {
      const offset = reset ? 0 : records.length;
      const newRecords = await window.sonicle.queryHistory({
        limit: PAGE_SIZE,
        offset,
        search: searchQuery || undefined,
      });

      set({
        records: reset ? newRecords : [...records, ...newRecords],
        hasMore: newRecords.length === PAGE_SIZE,
        isLoading: false,
      });
    } catch (error) {
      console.error('Failed to load history:', error);
      set({ isLoading: false });
    }
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query });
    get().loadHistory(true);
  },

  deleteRecord: async (id) => {
    try {
      await window.sonicle.deleteHistory(id);
      set((state) => ({
        records: state.records.filter((r) => r.id !== id),
      }));
    } catch (error) {
      console.error('Failed to delete record:', error);
    }
  },

  clearHistory: async () => {
    try {
      await window.sonicle.clearHistory();
      set({ records: [], hasMore: false });
    } catch (error) {
      console.error('Failed to clear history:', error);
    }
  },
}));




