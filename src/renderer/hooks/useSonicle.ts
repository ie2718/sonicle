/**
 * Sonicle 核心 Hooks
 * 封装与主进程的通信逻辑
 */
import { useEffect, useCallback } from 'react';
import { useAppStore, useSettingsStore, useHistoryStore } from '../stores/appStore';
import type { AppState, RecognitionResult } from '@shared/types';

/**
 * 应用状态监听 Hook
 */
export function useAppStatus() {
  const { status, isRecording, isDictationMode, currentText, errorMessage, setStatus, reset } = useAppStore();

  useEffect(() => {
    // 监听状态变化
    const unsubscribe = window.sonicle.onStatusChanged((state: AppState) => {
      setStatus(state);
    });

    return () => {
      unsubscribe();
    };
  }, [setStatus]);

  return {
    status,
    isRecording,
    isDictationMode,
    currentText,
    errorMessage,
    reset,
  };
}

/**
 * 语音识别 Hook
 */
export function useRecognition() {
  const setStatus = useAppStore((state) => state.setStatus);

  useEffect(() => {
    // 监听识别结果
    const unsubResult = window.sonicle.onRecognitionResult((result: RecognitionResult) => {
      console.log('[Recognition] Result:', result);
    });

    // 监听部分识别结果
    const unsubPartial = window.sonicle.onPartialResult((text: string) => {
      setStatus({ currentText: text });
    });

    return () => {
      unsubResult();
      unsubPartial();
    };
  }, [setStatus]);

  const startRecognition = useCallback(async () => {
    await window.sonicle.startRecognition();
  }, []);

  const stopRecognition = useCallback(async () => {
    return await window.sonicle.stopRecognition();
  }, []);

  const cancelRecognition = useCallback(async () => {
    await window.sonicle.cancelRecognition();
  }, []);

  return {
    startRecognition,
    stopRecognition,
    cancelRecognition,
  };
}

/**
 * 设置 Hook
 */
export function useSettings() {
  const { settings, isLoading, loadSettings, updateSettings, setSettings } = useSettingsStore();

  useEffect(() => {
    if (!settings) {
      loadSettings();
    }
  }, [settings, loadSettings]);

  // 监听主进程的设置变化广播
  useEffect(() => {
    const unsubscribe = window.sonicle.onSettingsChanged((newSettings) => {
      setSettings(newSettings);
    });
    return unsubscribe;
  }, [setSettings]);

  return {
    settings,
    isLoading,
    updateSettings,
    reloadSettings: loadSettings,
  };
}

/**
 * 历史记录 Hook
 */
export function useHistory() {
  const { 
    records, 
    isLoading, 
    hasMore, 
    searchQuery,
    loadHistory, 
    setSearchQuery,
    deleteRecord,
    clearHistory 
  } = useHistoryStore();

  useEffect(() => {
    loadHistory(true);
  }, [loadHistory]);

  return {
    records,
    isLoading,
    hasMore,
    searchQuery,
    loadMore: () => loadHistory(false),
    setSearchQuery,
    deleteRecord,
    clearHistory,
    refresh: () => loadHistory(true),
  };
}

/**
 * 热键监听 Hook
 */
export function useHotkey(onPress?: () => void, onRelease?: () => void) {
  useEffect(() => {
    const unsubPress = onPress 
      ? window.sonicle.onHotkeyPressed(() => onPress())
      : () => {};
      
    const unsubRelease = onRelease
      ? window.sonicle.onHotkeyReleased(() => onRelease())
      : () => {};

    return () => {
      unsubPress();
      unsubRelease();
    };
  }, [onPress, onRelease]);
}




