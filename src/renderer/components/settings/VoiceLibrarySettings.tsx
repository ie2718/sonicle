/**
 * 语音库管理设置
 * 上传音频文件进行转写，管理已上传的内容
 * 使用 Howler.js 播放音频
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileAudio,
  Upload,
  Trash2,
  Play,
  Pause,
  FileText,
  Clock,
  Search,
  FolderOpen,
  Loader2,
  CheckCircle,
  XCircle,
  Video,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { SettingsSection } from './SettingsSection';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { MediaPlayer } from '../ui/MediaPlayer';
import type { TranscriptionDocument, TranscriptionProgress, SubtitleTrack } from '../../../shared/types';

// 支持的音频格式
const SUPPORTED_AUDIO_FORMATS = ['.mp3', '.wav', '.m4a', '.flac', '.ogg', '.webm', '.aac'];

// 支持的视频格式（将提取音频进行识别）
const SUPPORTED_VIDEO_FORMATS = ['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.m4v', '.3gp'];

// 所有支持的媒体格式
const SUPPORTED_MEDIA_FORMATS = [...SUPPORTED_AUDIO_FORMATS, ...SUPPORTED_VIDEO_FORMATS];

const PAGE_SIZE = 20;

interface VoiceItem {
  id: string;
  name: string;
  audioPath: string;
  /** 原始媒体文件路径（视频或非 WAV 音频） */
  originalMediaPath?: string;
  /** 媒体类型 */
  mediaType?: 'audio' | 'video';
  /** 字幕轨道 */
  subtitles?: SubtitleTrack;
  text: string;
  status: 'pending' | 'transcribing' | 'completed' | 'error';
  duration?: number;
  createdAt: number;
  errorMessage?: string;
  /** 识别进度 0-100 */
  progress?: number;
  /** 进度消息 */
  progressMessage?: string;
}

export function VoiceLibrarySettings() {
  const [items, setItems] = useState<VoiceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);
  const [isDragOver, setIsDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const observerTarget = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  
  // 使用 Howler.js 音频播放器
  const { isPlaying, toggleAudio, stop: stopAudio } = useAudioPlayer();

  // 映射文档到视图项
  const mapDocToItem = (doc: TranscriptionDocument): VoiceItem => ({
    id: doc.id,
    name: doc.audioName || doc.audioPath?.split('/').pop() || '未知文件',
    audioPath: doc.audioPath || '',
    originalMediaPath: doc.originalMediaPath,
    mediaType: doc.mediaType,
    subtitles: doc.subtitles,
    text: doc.text || '',
    status: doc.status,
    duration: doc.duration,
    createdAt: doc.createdAt,
    errorMessage: doc.errorMessage,
  });

  // 加载数据
  const loadItems = async (isLoadMore = false) => {
    if (isLoadMore) {
      setIsLoadingMore(true);
    } else {
      setIsLoading(true);
    }

    try {
      const currentOffset = isLoadMore ? offset : 0;
      // 调用分页接口
      const result = await window.sonicle.listTranscriptions(currentOffset, PAGE_SIZE);
      
      let newDocs: TranscriptionDocument[] = [];
      let total = 0;

      if (Array.isArray(result)) {
        newDocs = result;
        total = result.length;
      } else {
        newDocs = result.items;
        total = result.total;
      }

      const newItems = newDocs.map(mapDocToItem);

      if (isLoadMore) {
        setItems(prev => [...prev, ...newItems]);
      } else {
        setItems(newItems);
      }

      // 更新状态
      setOffset(currentOffset + newItems.length);
      setHasMore(currentOffset + newItems.length < total);

    } catch (error) {
      console.error('Failed to load voice items:', error);
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  };

  // 初始加载
  useEffect(() => {
    loadItems(false);
  }, []);

  // 监听滚动加载
  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && hasMore && !isLoading && !isLoadingMore && !searchQuery) {
          loadItems(true);
        }
      },
      { threshold: 0.1 }
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => observer.disconnect();
  }, [hasMore, isLoading, isLoadingMore, offset, searchQuery]);

  // 监听转写进度
  useEffect(() => {
    const unsubProgress = window.sonicle.onTranscriptionProgress((progress: TranscriptionProgress) => {
      setItems((prev) => {
        // 检查是否已存在
        const existing = prev.find(i => i.id === progress.documentId);
        if (existing) {
          return prev.map((item) =>
            item.id === progress.documentId
              ? {
                  ...item,
                  status: progress.status,
                  text: progress.text || item.text,
                  progress: progress.progress,
                  progressMessage: progress.message,
                }
              : item
          );
        } else {
          // 如果是新任务（例如刚刚录音完成），刷新列表以获取最新
          // 这里简单处理：如果不在列表中且是第一页，重新加载
          // 为防止频繁刷新，实际应用可能需要优化
          return prev;
        }
      });
    });

    const unsubComplete = window.sonicle.onTranscriptionComplete((doc: TranscriptionDocument) => {
      setItems((prev) => {
        const existing = prev.find(i => i.id === doc.id);
        if (existing) {
          return prev.map((item) =>
            item.id === doc.id
              ? {
                  ...item,
                  status: doc.status,
                  text: doc.text,
                  duration: doc.duration,
                  progress: 100,
                  progressMessage: undefined,
                }
              : item
          );
        } else {
          // 新完成的任务，插入到最前面
          return [mapDocToItem(doc), ...prev];
        }
      });
    });

    return () => {
      unsubProgress();
      unsubComplete();
    };
  }, []);

  // 处理文件上传
  const handleFileUpload = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    
    for (const file of fileArray) {
      const ext = '.' + file.name.split('.').pop()?.toLowerCase();
      if (!SUPPORTED_MEDIA_FORMATS.includes(ext)) {
        console.warn('Unsupported format:', ext);
        continue;
      }

      // Electron 中可以通过 file.path 获取完整路径
      const filePath = (file as File & { path?: string }).path;
      if (!filePath) {
        console.error('Cannot get file path');
        continue;
      }

      try {
        const doc = await window.sonicle.transcribeFile(filePath);
        // 新上传的文件直接添加到列表顶部
        setItems((prev) => [
          mapDocToItem(doc),
          ...prev,
        ]);
        // 重置分页偏移，防止数据错乱
        setOffset(prev => prev + 1);
      } catch (error) {
        console.error('Transcription failed:', error);
      }
    }
  }, []);

  // 拖放处理
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);

      const files = e.dataTransfer.files;
      if (files.length > 0) {
        handleFileUpload(files);
      }
    },
    [handleFileUpload]
  );

  // 点击上传
  const handleClickUpload = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileUpload(files);
    }
    // 重置 input 以便可以重复选择同一文件
    e.target.value = '';
  };

  // 播放/暂停音频 - 使用 Howler.js
  const togglePlay = useCallback(async (item: VoiceItem) => {
    try {
      await toggleAudio(item.audioPath, item.id);
    } catch (error) {
      console.error('Failed to play audio:', error);
    }
  }, [toggleAudio]);

  // 删除项目
  const handleDelete = async (id: string) => {
    try {
      // 如果正在播放该音频，先停止
      if (isPlaying(id)) {
        stopAudio();
      }
      await window.sonicle.deleteTranscription(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
      }
      // 减少偏移量
      setOffset(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  };

  // 打开编辑器
  const openInEditor = (id: string) => {
    navigate(`/editor?id=${id}`);
  };

  // 过滤项目（前端过滤当前已加载的）
  // 注意：如果需要搜索全部，应该调用后端搜索接口
  const filteredItems = items.filter(
    (item) =>
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.text.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // 格式化时长
  const formatDuration = (seconds?: number) => {
    if (!seconds) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // 格式化日期
  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return `今天 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
    } else if (diffDays === 1) {
      return '昨天';
    } else if (diffDays < 7) {
      return `${diffDays} 天前`;
    } else {
      return `${date.getMonth() + 1}/${date.getDate()}`;
    }
  };

  // 状态图标
  const StatusIcon = ({ status }: { status: VoiceItem['status'] }) => {
    switch (status) {
      case 'transcribing':
        return <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      case 'error':
        return <XCircle className="w-4 h-4 text-red-400" />;
      default:
        return <Clock className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <SettingsSection
      title="语音库"
      description=""
      icon={<FileAudio className="w-5 h-5" />}
    >
      <div className="space-y-4">
        {/* 上传区域 */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleClickUpload}
          className={cn(
            'relative border-2 border-dashed rounded-2xl p-8 transition-all cursor-pointer',
            'flex flex-col items-center justify-center gap-3',
            isDragOver
              ? 'border-primary bg-primary/5 scale-[1.02]'
              : 'border-border hover:border-primary/50 hover:bg-muted/30'
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={SUPPORTED_MEDIA_FORMATS.join(',')}
            multiple
            onChange={handleFileInputChange}
            className="hidden"
          />

          <motion.div
            animate={isDragOver ? { scale: 1.1, y: -5 } : { scale: 1, y: 0 }}
            className={cn(
              'w-14 h-14 rounded-2xl flex items-center justify-center',
              isDragOver ? 'bg-primary/20' : 'bg-muted'
            )}
          >
            <Upload className={cn('w-6 h-6', isDragOver ? 'text-primary' : 'text-muted-foreground')} />
          </motion.div>

          <div className="text-center">
            <p className={cn('font-medium', isDragOver ? 'text-primary' : 'text-foreground')}>
              {isDragOver ? '释放以上传' : '拖放音频/视频文件到这里'}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              或点击选择文件 · 支持 MP3, WAV, MP4, MKV 等音视频格式
            </p>
          </div>
        </div>

        {/* 搜索栏 */}
        {items.length > 0 && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="搜索文件名或内容..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn(
                'w-full pl-10 pr-4 py-2.5 rounded-xl',
                'bg-muted/50 border border-transparent',
                'text-sm placeholder:text-muted-foreground',
                'focus:outline-none focus:border-primary/50 focus:bg-background',
                'transition-all'
              )}
            />
          </div>
        )}

        {/* 文件列表 */}
        <div className="space-y-2">
          {isLoading && items.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <FolderOpen className="w-12 h-12 mb-3 opacity-50" />
              <p className="text-sm">
                {searchQuery ? '没有找到匹配的内容' : '暂无语音文件，上传一个试试吧'}
              </p>
            </div>
          ) : (
            <>
              <AnimatePresence mode="popLayout">
                {filteredItems.map((item, index) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ delay: index * 0.05 }}
                    onClick={() => setSelectedId(selectedId === item.id ? null : item.id)}
                    className={cn(
                      'group relative p-4 rounded-xl border transition-all cursor-pointer',
                      selectedId === item.id
                        ? 'bg-primary/5 border-primary/30'
                        : 'bg-card/50 border-border hover:bg-muted/50 hover:border-border'
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {/* 播放按钮/媒体类型图标 */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          // 视频类型点击时展开详情而不是直接播放
                          if (item.mediaType === 'video') {
                            setSelectedId(selectedId === item.id ? null : item.id);
                          } else {
                            togglePlay(item);
                          }
                        }}
                        disabled={item.status !== 'completed'}
                        className={cn(
                          'flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all',
                          item.status === 'completed'
                            ? 'bg-primary/10 text-primary hover:bg-primary/20'
                            : 'bg-muted text-muted-foreground cursor-not-allowed'
                        )}
                      >
                        {item.mediaType === 'video' ? (
                          <Video className="w-4 h-4" />
                        ) : isPlaying(item.id) ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 ml-0.5" />
                        )}
                      </button>

                      {/* 内容 */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm truncate">{item.name}</span>
                          <StatusIcon status={item.status} />
                        </div>
                        
                        {/* 转写进度条 */}
                        {item.status === 'transcribing' && (
                          <div className="mt-2 space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-blue-400">
                                {item.progressMessage || '正在转写...'}
                              </span>
                              <span className="text-muted-foreground">
                                {item.progress ?? 0}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                              <motion.div
                                className="h-full bg-gradient-to-r from-blue-500 to-primary rounded-full"
                                initial={{ width: 0 }}
                                animate={{ width: `${item.progress ?? 0}%` }}
                                transition={{ duration: 0.3, ease: 'easeOut' }}
                              />
                            </div>
                            {item.text && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                                {item.text.slice(-50)}...
                              </p>
                            )}
                          </div>
                        )}
                        
                        {/* 非转写状态显示文本 */}
                        {item.status !== 'transcribing' && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                            {item.status === 'error'
                              ? item.errorMessage || '转写失败'
                              : item.text || '暂无内容'}
                          </p>
                        )}
                        
                        <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDuration(item.duration)}
                          </span>
                          <span>{formatDate(item.createdAt)}</span>
                        </div>
                      </div>

                      {/* 操作按钮 */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openInEditor(item.id);
                          }}
                          className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                          title="在编辑器中打开"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(item.id);
                          }}
                          className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                          title="删除"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* 展开的详情 */}
                    <AnimatePresence>
                      {selectedId === item.id && item.status === 'completed' && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                          onClick={(e) => e.stopPropagation()} // 阻止点击事件冒泡到卡片
                        >
                          <div className="pt-4 mt-4 border-t border-border space-y-4">
                            {/* 媒体播放器 */}
                            {(item.originalMediaPath || item.audioPath) && (
                              <div onClick={(e) => e.stopPropagation()}> {/* 额外阻止冒泡 */}
                                <MediaPlayer
                                  mediaPath={item.originalMediaPath || item.audioPath}
                                  mediaType={item.mediaType || 'audio'}
                                  mediaId={item.id}
                                  subtitles={item.subtitles}
                                  isDark={true}
                                  className={item.mediaType === 'video' ? 'max-h-[240px]' : ''}
                                />
                              </div>
                            )}
                            
                            {/* 转写文本 */}
                            <p className="text-sm text-foreground whitespace-pre-wrap line-clamp-4">{item.text}</p>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openInEditor(item.id);
                              }}
                              className="text-sm text-primary hover:underline"
                            >
                              在编辑器中查看完整内容 →
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                ))}
              </AnimatePresence>
              
              {/* 加载更多触发器 */}
              {hasMore && !searchQuery && (
                <div ref={observerTarget} className="flex justify-center py-4">
                  {isLoadingMore && <Loader2 className="w-5 h-5 text-primary animate-spin" />}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </SettingsSection>
  );
}
