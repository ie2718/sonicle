/**
 * 媒体播放器组件
 * 支持音频和视频播放，带有进度条控制和字幕显示
 */
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  SkipBack,
  SkipForward,
  Subtitles,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import type { SubtitleTrack, SubtitleCue } from '../../../shared/types';

export interface MediaPlayerProps {
  /** 媒体文件路径（通过 IPC 读取） */
  mediaPath: string;
  /** 媒体类型 */
  mediaType: 'audio' | 'video';
  /** 媒体 ID（用于追踪） */
  mediaId?: string;
  /** 字幕轨道 */
  subtitles?: SubtitleTrack;
  /** 是否为暗色主题 */
  isDark?: boolean;
  /** 是否紧凑模式（用于列表项） */
  compact?: boolean;
  /** 外部控制：是否正在播放 */
  isPlaying?: boolean;
  /** 外部控制：播放/暂停回调 */
  onPlayPause?: () => void;
  /** 时间更新回调 */
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  /** 播放结束回调 */
  onEnded?: () => void;
  /** 自定义类名 */
  className?: string;
}

export function MediaPlayer({
  mediaPath,
  mediaType,
  mediaId,
  subtitles,
  isDark = true,
  compact = false,
  isPlaying: externalIsPlaying,
  onPlayPause,
  onTimeUpdate,
  onEnded,
  className,
}: MediaPlayerProps) {
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  
  const [mediaSrc, setMediaSrc] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [internalIsPlaying, setInternalIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const hideControlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // 使用外部或内部的播放状态
  const isPlaying = externalIsPlaying !== undefined ? externalIsPlaying : internalIsPlaying;

  // 获取当前时间对应的字幕
  const currentSubtitle = useMemo((): SubtitleCue | null => {
    if (!subtitles?.cues || subtitles.cues.length === 0 || !showSubtitles) {
      return null;
    }
    
    // 找到当前时间对应的字幕
    return subtitles.cues.find(
      cue => currentTime >= cue.startTime && currentTime <= cue.endTime
    ) || null;
  }, [subtitles, currentTime, showSubtitles]);

  // 加载媒体文件
  useEffect(() => {
    let mounted = true;
    
    const loadMedia = async () => {
      if (!mediaPath) return;
      
      setIsLoading(true);
      try {
        // 通过 IPC 读取媒体文件
        const data = await window.audioAPI.read(mediaPath);
        
        // 根据文件扩展名确定 MIME 类型
        const ext = mediaPath.split('.').pop()?.toLowerCase() || '';
        const mimeType = getMimeType(ext, mediaType);
        
        // 创建 Blob URL
        const blob = new Blob([data], { type: mimeType });
        const url = URL.createObjectURL(blob);
        
        if (mounted) {
          setMediaSrc(url);
          setIsLoading(false);
        }
      } catch (error) {
        console.error('[MediaPlayer] Failed to load media:', error);
        if (mounted) {
          setIsLoading(false);
        }
      }
    };
    
    loadMedia();
    
    return () => {
      mounted = false;
      if (mediaSrc) {
        URL.revokeObjectURL(mediaSrc);
      }
    };
  }, [mediaPath, mediaType]);

  // 处理播放/暂停
  const handlePlayPause = useCallback(() => {
    if (onPlayPause) {
      onPlayPause();
    } else if (mediaRef.current) {
      if (isPlaying) {
        mediaRef.current.pause();
      } else {
        mediaRef.current.play();
      }
      setInternalIsPlaying(!isPlaying);
    }
  }, [isPlaying, onPlayPause]);

  // 同步外部播放状态
  useEffect(() => {
    if (mediaRef.current && externalIsPlaying !== undefined) {
      if (externalIsPlaying && mediaRef.current.paused) {
        mediaRef.current.play().catch(console.error);
      } else if (!externalIsPlaying && !mediaRef.current.paused) {
        mediaRef.current.pause();
      }
    }
  }, [externalIsPlaying]);

  // 处理时间更新
  const handleTimeUpdate = useCallback(() => {
    if (mediaRef.current && !isDragging) {
      const time = mediaRef.current.currentTime;
      const dur = mediaRef.current.duration || 0;
      setCurrentTime(time);
      setDuration(dur);
      onTimeUpdate?.(time, dur);
    }
  }, [isDragging, onTimeUpdate]);

  // 处理加载元数据
  const handleLoadedMetadata = useCallback(() => {
    if (mediaRef.current) {
      setDuration(mediaRef.current.duration);
    }
  }, []);

  // 处理播放结束
  const handleEnded = useCallback(() => {
    setInternalIsPlaying(false);
    onEnded?.();
  }, [onEnded]);

  // 处理进度条点击
  const handleProgressClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressRef.current || !mediaRef.current || !duration) return;
    
    const rect = progressRef.current.getBoundingClientRect();
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const newTime = percent * duration;
    
    mediaRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  }, [duration]);

  // 处理进度条拖拽
  const handleProgressDrag = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging || !progressRef.current || !mediaRef.current || !duration) return;
    
    const rect = progressRef.current.getBoundingClientRect();
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const newTime = percent * duration;
    
    setCurrentTime(newTime);
  }, [isDragging, duration]);

  const handleProgressDragEnd = useCallback(() => {
    if (isDragging && mediaRef.current) {
      mediaRef.current.currentTime = currentTime;
      setIsDragging(false);
    }
  }, [isDragging, currentTime]);

  // 处理音量
  const handleVolumeChange = useCallback((newVolume: number) => {
    setVolume(newVolume);
    setIsMuted(newVolume === 0);
    if (mediaRef.current) {
      mediaRef.current.volume = newVolume;
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (mediaRef.current) {
      if (isMuted) {
        mediaRef.current.volume = volume || 0.5;
        setIsMuted(false);
      } else {
        mediaRef.current.volume = 0;
        setIsMuted(true);
      }
    }
  }, [isMuted, volume]);

  // 快进/快退
  const skip = useCallback((seconds: number) => {
    if (mediaRef.current) {
      const newTime = Math.max(0, Math.min(duration, currentTime + seconds));
      mediaRef.current.currentTime = newTime;
      setCurrentTime(newTime);
    }
  }, [currentTime, duration]);

  // 全屏切换
  const toggleFullscreen = useCallback(() => {
    if (!mediaRef.current) return;
    
    const container = mediaRef.current.parentElement;
    if (!container) return;
    
    if (isFullscreen) {
      document.exitFullscreen?.();
    } else {
      container.requestFullscreen?.();
    }
    setIsFullscreen(!isFullscreen);
  }, [isFullscreen]);

  // 监听全屏变化
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // 视频控件自动隐藏
  useEffect(() => {
    if (mediaType !== 'video' || !isPlaying) return;
    
    const hideControls = () => {
      if (hideControlsTimeoutRef.current) {
        clearTimeout(hideControlsTimeoutRef.current);
      }
      hideControlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, 3000);
    };
    
    hideControls();
    
    return () => {
      if (hideControlsTimeoutRef.current) {
        clearTimeout(hideControlsTimeoutRef.current);
      }
    };
  }, [mediaType, isPlaying]);

  const handleMouseMove = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimeoutRef.current) {
      clearTimeout(hideControlsTimeoutRef.current);
    }
    if (isPlaying && mediaType === 'video') {
      hideControlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, 3000);
    }
  }, [isPlaying, mediaType]);

  // 格式化时间
  const formatTime = (seconds: number): string => {
    if (!isFinite(seconds) || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // 进度百分比
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  // 紧凑模式（仅显示播放按钮和进度条）
  if (compact) {
    return (
      <div className={cn('flex items-center gap-3', className)}>
        {/* 播放按钮 */}
        <button
          onClick={handlePlayPause}
          disabled={isLoading || !mediaSrc}
          className={cn(
            'flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-all',
            isDark
              ? 'bg-violet-500/20 text-violet-400 hover:bg-violet-500/30'
              : 'bg-violet-500/10 text-violet-600 hover:bg-violet-500/20',
            (isLoading || !mediaSrc) && 'opacity-50 cursor-not-allowed'
          )}
        >
          {isPlaying ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </button>
        
        {/* 进度条 */}
        <div
          ref={progressRef}
          onClick={handleProgressClick}
          className={cn(
            'flex-1 h-1.5 rounded-full cursor-pointer',
            isDark ? 'bg-slate-700' : 'bg-slate-200'
          )}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-violet-400 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        
        {/* 时间 */}
        <span className={cn('text-xs tabular-nums', isDark ? 'text-slate-500' : 'text-slate-400')}>
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
        
        {/* 隐藏的媒体元素 */}
        {mediaSrc && mediaType === 'audio' && (
          <audio
            ref={mediaRef as React.RefObject<HTMLAudioElement>}
            src={mediaSrc}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onEnded={handleEnded}
            onPlay={() => setInternalIsPlaying(true)}
            onPause={() => setInternalIsPlaying(false)}
          />
        )}
      </div>
    );
  }

  // 完整模式
  return (
    <div
      className={cn(
        'relative rounded-xl overflow-hidden',
        isDark ? 'bg-slate-900' : 'bg-slate-100',
        className
      )}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => mediaType === 'video' && isPlaying && setShowControls(false)}
    >
      {/* 媒体内容 */}
      {mediaType === 'video' ? (
        <div className="relative aspect-video">
          {mediaSrc ? (
            <video
              ref={mediaRef as React.RefObject<HTMLVideoElement>}
              src={mediaSrc}
              className="w-full h-full object-contain"
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              onEnded={handleEnded}
              onPlay={() => setInternalIsPlaying(true)}
              onPause={() => setInternalIsPlaying(false)}
              onClick={handlePlayPause}
            />
          ) : (
            <div className={cn(
              'w-full h-full flex items-center justify-center',
              isDark ? 'bg-slate-800' : 'bg-slate-200'
            )}>
              <span className={cn('text-sm', isDark ? 'text-slate-500' : 'text-slate-400')}>
                {isLoading ? '加载中...' : '无法加载视频'}
              </span>
            </div>
          )}
          
          {/* 视频播放按钮覆盖层 */}
          <AnimatePresence>
            {(!isPlaying || showControls) && mediaSrc && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex items-center justify-center bg-black/20"
                onClick={handlePlayPause}
              >
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.95 }}
                  className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white"
                >
                  {isPlaying ? (
                    <Pause className="w-8 h-8" />
                  ) : (
                    <Play className="w-8 h-8 ml-1" />
                  )}
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 字幕显示 */}
          <AnimatePresence>
            {currentSubtitle && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute bottom-16 left-0 right-0 flex justify-center px-4 pointer-events-none"
              >
                <div className="bg-black/70 backdrop-blur-sm px-4 py-2 rounded-lg max-w-[80%]">
                  <p className="text-white text-center text-sm md:text-base font-medium leading-relaxed">
                    {currentSubtitle.text}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        // 音频波形占位
        <div className={cn(
          'relative',
          isDark ? 'bg-slate-800/50' : 'bg-slate-200/50'
        )}>
          {mediaSrc && (
            <audio
              ref={mediaRef as React.RefObject<HTMLAudioElement>}
              src={mediaSrc}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              onEnded={handleEnded}
              onPlay={() => setInternalIsPlaying(true)}
              onPause={() => setInternalIsPlaying(false)}
            />
          )}
          
          {/* 音频波形动画区域 */}
          <div className="h-24 flex items-center justify-center">
            <div className="flex items-center gap-1">
              {[...Array(20)].map((_, i) => (
                <motion.div
                  key={i}
                  className={cn(
                    'w-1 rounded-full',
                    isDark ? 'bg-violet-500' : 'bg-violet-400'
                  )}
                  animate={{
                    height: isPlaying ? [8, 24, 8] : 8,
                  }}
                  transition={{
                    duration: 0.5,
                    repeat: isPlaying ? Infinity : 0,
                    delay: i * 0.05,
                  }}
                  style={{ height: 8 }}
                />
              ))}
            </div>
          </div>

          {/* 音频字幕区域（固定高度，防止播放区域跳动） */}
          <div className={cn(
            'relative border-t min-h-[48px]',
            isDark ? 'border-slate-700/50 bg-slate-900/50' : 'border-slate-200 bg-white/50'
          )}>
            <AnimatePresence>
              {currentSubtitle && (
                <motion.div
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                  className="px-4 py-3"
                >
                  <p className={cn(
                    'text-sm text-center leading-relaxed',
                    isDark ? 'text-slate-200' : 'text-slate-700'
                  )}>
                    {currentSubtitle.text}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* 控制栏 */}
      <AnimatePresence>
        {(mediaType === 'audio' || showControls) && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className={cn(
              'p-4 space-y-3',
              mediaType === 'video' && 'absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent'
            )}
          >
            {/* 进度条 */}
            <div
              ref={progressRef}
              className={cn(
                'relative h-1.5 rounded-full cursor-pointer group',
                isDark ? 'bg-slate-700' : 'bg-slate-300'
              )}
              onClick={handleProgressClick}
              onMouseDown={() => setIsDragging(true)}
              onMouseMove={handleProgressDrag}
              onMouseUp={handleProgressDragEnd}
              onMouseLeave={handleProgressDragEnd}
            >
              {/* 进度 */}
              <div
                className="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-violet-500 to-violet-400"
                style={{ width: `${progress}%` }}
              />
              {/* 拖拽手柄 */}
              <div
                className={cn(
                  'absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-lg',
                  'opacity-0 group-hover:opacity-100 transition-opacity'
                )}
                style={{ left: `calc(${progress}% - 6px)` }}
              />
            </div>

            {/* 控制按钮 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {/* 快退 */}
                <button
                  onClick={() => skip(-10)}
                  className={cn(
                    'p-2 rounded-lg transition-colors',
                    mediaType === 'video'
                      ? 'text-white/70 hover:text-white hover:bg-white/10'
                      : isDark
                        ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                        : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200'
                  )}
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                
                {/* 播放/暂停 */}
                <button
                  onClick={handlePlayPause}
                  disabled={isLoading || !mediaSrc}
                  className={cn(
                    'w-10 h-10 rounded-full flex items-center justify-center transition-all',
                    mediaType === 'video'
                      ? 'bg-white/20 text-white hover:bg-white/30'
                      : isDark
                        ? 'bg-violet-500/20 text-violet-400 hover:bg-violet-500/30'
                        : 'bg-violet-500/10 text-violet-600 hover:bg-violet-500/20',
                    (isLoading || !mediaSrc) && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5" />
                  ) : (
                    <Play className="w-5 h-5 ml-0.5" />
                  )}
                </button>
                
                {/* 快进 */}
                <button
                  onClick={() => skip(10)}
                  className={cn(
                    'p-2 rounded-lg transition-colors',
                    mediaType === 'video'
                      ? 'text-white/70 hover:text-white hover:bg-white/10'
                      : isDark
                        ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                        : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200'
                  )}
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                
                {/* 时间 */}
                <span className={cn(
                  'text-sm tabular-nums ml-2',
                  mediaType === 'video' ? 'text-white/70' : isDark ? 'text-slate-500' : 'text-slate-400'
                )}>
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* 音量 */}
                <div className="flex items-center gap-2 group">
                  <button
                    onClick={toggleMute}
                    className={cn(
                      'p-2 rounded-lg transition-colors',
                      mediaType === 'video'
                        ? 'text-white/70 hover:text-white hover:bg-white/10'
                        : isDark
                          ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                          : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200'
                    )}
                  >
                    {isMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                    className={cn(
                      'w-20 h-1 rounded-full appearance-none cursor-pointer',
                      'opacity-0 group-hover:opacity-100 transition-opacity',
                      isDark ? 'bg-slate-700' : 'bg-slate-300'
                    )}
                    style={{
                      background: `linear-gradient(to right, ${isDark ? '#8b5cf6' : '#7c3aed'} ${(isMuted ? 0 : volume) * 100}%, ${isDark ? '#334155' : '#cbd5e1'} ${(isMuted ? 0 : volume) * 100}%)`,
                    }}
                  />
                </div>

                {/* 字幕开关 */}
                {subtitles && subtitles.cues && subtitles.cues.length > 0 && (
                  <button
                    onClick={() => setShowSubtitles(!showSubtitles)}
                    title={showSubtitles ? '关闭字幕' : '开启字幕'}
                    className={cn(
                      'p-2 rounded-lg transition-colors',
                      mediaType === 'video'
                        ? showSubtitles
                          ? 'text-white bg-white/20'
                          : 'text-white/70 hover:text-white hover:bg-white/10'
                        : isDark
                          ? showSubtitles
                            ? 'text-violet-400 bg-violet-500/20'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                          : showSubtitles
                            ? 'text-violet-600 bg-violet-500/10'
                            : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200'
                    )}
                  >
                    <Subtitles className="w-4 h-4" />
                  </button>
                )}
                
                {/* 全屏（仅视频） */}
                {mediaType === 'video' && (
                  <button
                    onClick={toggleFullscreen}
                    className={cn(
                      'p-2 rounded-lg transition-colors',
                      'text-white/70 hover:text-white hover:bg-white/10'
                    )}
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * 根据文件扩展名获取 MIME 类型
 */
function getMimeType(ext: string, mediaType: 'audio' | 'video'): string {
  const audioMimeTypes: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    flac: 'audio/flac',
    webm: 'audio/webm',
    opus: 'audio/opus',
  };
  
  const videoMimeTypes: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mkv: 'video/x-matroska',
    avi: 'video/x-msvideo',
    mov: 'video/quicktime',
    wmv: 'video/x-ms-wmv',
    flv: 'video/x-flv',
    m4v: 'video/mp4',
    '3gp': 'video/3gpp',
  };
  
  if (mediaType === 'video') {
    return videoMimeTypes[ext] || 'video/mp4';
  }
  return audioMimeTypes[ext] || 'audio/wav';
}

