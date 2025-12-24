/**
 * 音频播放 Hook
 * 封装 AudioPlayerService，提供 React 友好的 API
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { audioPlayer, AudioPlayerState, AudioPlayerEvent } from '../services/AudioPlayerService';

export interface UseAudioPlayerReturn {
  /** 当前播放状态 */
  state: AudioPlayerState;
  /** 是否正在播放指定音频 */
  isPlaying: (audioId: string) => boolean;
  /** 从文件路径播放 */
  playFromPath: (audioPath: string, audioId: string) => Promise<void>;
  /** 从 File 对象播放 */
  playFromFile: (file: File, audioId: string) => void;
  /** 从 Blob 播放 */
  playFromBlob: (blob: Blob, audioId: string, format?: string) => void;
  /** 暂停 */
  pause: () => void;
  /** 恢复播放 */
  resume: () => void;
  /** 切换播放/暂停 */
  toggle: () => void;
  /** 停止 */
  stop: () => void;
  /** 跳转到指定时间 */
  seek: (time: number) => void;
  /** 设置音量 */
  setVolume: (volume: number) => void;
  /** 切换指定音频的播放状态 */
  toggleAudio: (audioPath: string, audioId: string) => Promise<void>;
  /** 最后的错误 */
  error: Error | null;
}

export function useAudioPlayer(): UseAudioPlayerReturn {
  const [state, setState] = useState<AudioPlayerState>(audioPlayer.getState());
  const [error, setError] = useState<Error | null>(null);
  const mountedRef = useRef(true);

  // 监听播放器事件
  useEffect(() => {
    mountedRef.current = true;

    const handleEvent = (event: AudioPlayerEvent) => {
      if (!mountedRef.current) return;

      setState(event.state);

      if (event.type === 'error' && event.error) {
        setError(event.error);
      } else if (event.type === 'play') {
        setError(null);
      }
    };

    const unsubscribe = audioPlayer.addListener(handleEvent);

    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, []);

  // 检查是否正在播放指定音频
  const isPlaying = useCallback((audioId: string): boolean => {
    return audioPlayer.isPlayingAudio(audioId);
  }, []);

  // 从文件路径播放
  const playFromPath = useCallback(async (audioPath: string, audioId: string): Promise<void> => {
    setError(null);
    await audioPlayer.playFromPath(audioPath, audioId);
  }, []);

  // 从 File 对象播放
  const playFromFile = useCallback((file: File, audioId: string): void => {
    setError(null);
    audioPlayer.playFromFile(file, audioId);
  }, []);

  // 从 Blob 播放
  const playFromBlob = useCallback((blob: Blob, audioId: string, format?: string): void => {
    setError(null);
    audioPlayer.playFromBlob(blob, audioId, format);
  }, []);

  // 暂停
  const pause = useCallback((): void => {
    audioPlayer.pause();
  }, []);

  // 恢复播放
  const resume = useCallback((): void => {
    audioPlayer.resume();
  }, []);

  // 切换播放/暂停
  const toggle = useCallback((): void => {
    audioPlayer.toggle();
  }, []);

  // 停止
  const stop = useCallback((): void => {
    audioPlayer.stop();
  }, []);

  // 跳转到指定时间
  const seek = useCallback((time: number): void => {
    audioPlayer.seek(time);
  }, []);

  // 设置音量
  const setVolume = useCallback((volume: number): void => {
    audioPlayer.setVolume(volume);
  }, []);

  // 切换指定音频的播放状态
  const toggleAudio = useCallback(async (audioPath: string, audioId: string): Promise<void> => {
    if (audioPlayer.isPlayingAudio(audioId)) {
      audioPlayer.pause();
    } else if (state.audioId === audioId && !state.isPlaying) {
      // 如果是当前音频但已暂停，则恢复播放
      audioPlayer.resume();
    } else {
      // 播放新音频
      await playFromPath(audioPath, audioId);
    }
  }, [state.audioId, state.isPlaying, playFromPath]);

  return {
    state,
    isPlaying,
    playFromPath,
    playFromFile,
    playFromBlob,
    pause,
    resume,
    toggle,
    stop,
    seek,
    setVolume,
    toggleAudio,
    error,
  };
}



