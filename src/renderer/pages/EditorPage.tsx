/**
 * 转写编辑器页面
 * 精美、专业的文本编辑器，支持 AI 校对和美化
 */
import { useEffect, useState, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileAudio,
  Sparkles,
  Check,
  Wand2,
  Download,
  Copy,
  RotateCcw,
  Loader2,
  ArrowLeft,
  X,
  ChevronDown,
  FileText,
  FileCode,
  LayoutTemplate,
  MessageSquare,
  Film,
  Mic,
  BookOpen,
  Users,
  Plus,
  Trash2,
  Pencil,
  Save,
  Languages,
  AlignLeft,
  FileSearch,
  ChevronUp,
  Video,
  Volume2,
  SplitSquareHorizontal,
} from 'lucide-react';

/**
 * ASR 文本格式化工具
 * 根据标点符号和长度智能分段，提高可读性
 */
function formatASRText(text: string): string {
  // 按句子结束符和逗号分割
  const sentences = text
    .replace(/([。！？!?；;])/g, '$1\n')
    .replace(/([,，])/g, '$1\n')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);

  const result: string[] = [];
  let buf = '';

  for (const s of sentences) {
    // 如果当前缓冲区加上新句子超过 40 字符，则换行
    if ((buf + s).length > 40) {
      if (buf) result.push(buf);
      buf = s;
    } else {
      buf += s;
    }
  }

  if (buf) result.push(buf);

  return result.join('\n\n');
}
import { cn } from '../lib/utils';
import type { TranscriptionDocument, Template } from '../../shared/types';
import { useSettings } from '../hooks/useSonicle';
import { v4 as uuidv4 } from 'uuid';
import { MediaPlayer } from '../components/ui/MediaPlayer';

type ExportFormat = 'txt' | 'md' | 'docx';

// 预设模板定义
// const TEMPLATES: Template[] ... (moved below)

const BUILTIN_TEMPLATES: (Template & { icon: React.ReactNode })[] = [
  {
    id: 'meeting',
    name: '会议纪要',
    icon: <Users className="w-4 h-4" />,
    description: '整理成结构化的会议纪要格式',
    prompt: '请将以下内容整理成会议纪要格式，包含：会议主题、参会人员（如有提及）、主要讨论内容、决议事项、待办事项。保持专业简洁的风格。',
  },
  {
    id: 'movie',
    name: '电影台词',
    icon: <Film className="w-4 h-4" />,
    description: '整理成剧本台词格式',
    prompt: '请将以下内容整理成电影/剧本台词格式，区分不同角色的对话，添加场景描述和情绪提示（如有必要）。使用标准的剧本格式。',
  },
  {
    id: 'interview',
    name: '访谈记录',
    icon: <Mic className="w-4 h-4" />,
    description: '整理成问答式访谈记录',
    prompt: '请将以下内容整理成访谈记录格式，清晰区分提问者和受访者的对话，添加时间标记（如有），保持对话的完整性和逻辑性。',
  },
  {
    id: 'lecture',
    name: '课程笔记',
    icon: <BookOpen className="w-4 h-4" />,
    description: '整理成结构化的学习笔记',
    prompt: '请将以下内容整理成课程笔记格式，包含：主题概述、核心知识点、重要概念解释、总结要点。使用清晰的层级结构，便于复习。',
  },
  {
    id: 'dialogue',
    name: '对话整理',
    icon: <MessageSquare className="w-4 h-4" />,
    description: '整理成清晰的对话格式',
    prompt: '请将以下内容整理成清晰的对话格式，区分不同说话者，修正口语化表达，保持对话的自然流畅。',
  },
];

export function EditorPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const documentId = searchParams.get('id');
  const { settings, updateSettings } = useSettings();
  
  const [document, setDocument] = useState<TranscriptionDocument | null>(null);
  const [text, setText] = useState('');
  const [originalText, setOriginalText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isProofreading, setIsProofreading] = useState(false);
  const [isBeautifying, setIsBeautifying] = useState(false);
  const [isApplyingTemplate, setIsApplyingTemplate] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showTemplateMenu, setShowTemplateMenu] = useState(false);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [showTranslateMenu, setShowTranslateMenu] = useState(false);
  const [isFormatting, setIsFormatting] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [summaryText, setSummaryText] = useState('');
  const [isMediaPanelExpanded, setIsMediaPanelExpanded] = useState(true);

  // 检测当前主题
  const isDark = settings?.general.theme === 'dark' || 
    (settings?.general.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 合并模板列表
  const allTemplates = [
    ...BUILTIN_TEMPLATES,
    ...(settings?.customTemplates || []).map(t => ({
      ...t,
      icon: <LayoutTemplate className="w-4 h-4" />
    }))
  ];

  // 处理添加/编辑模板
  const handleSaveTemplate = async (template: Template) => {
    const currentTemplates = settings?.customTemplates || [];
    let newTemplates;
    
    if (editingTemplate) {
      // 编辑现有
      newTemplates = currentTemplates.map(t => t.id === template.id ? template : t);
    } else {
      // 新增
      newTemplates = [...currentTemplates, { ...template, id: uuidv4() }];
    }
    
    await updateSettings({ customTemplates: newTemplates });
    setShowTemplateEditor(false);
    setEditingTemplate(null);
    showNotification('success', '模板已保存');
  };

  const handleDeleteTemplate = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const currentTemplates = settings?.customTemplates || [];
    const newTemplates = currentTemplates.filter(t => t.id !== id);
    await updateSettings({ customTemplates: newTemplates });
    showNotification('success', '模板已删除');
  };

  const openTemplateEditor = (template?: Template) => {
    setEditingTemplate(template || null);
    setShowTemplateEditor(true);
    setShowTemplateMenu(false);
  };

  // 显示通知 - 放在 loadDocument 之前定义
  const showNotification = useCallback((type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3000);
  }, []);

  // 加载文档
  const loadDocument = useCallback(async (id: string | null) => {
    if (!id) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setHasChanges(false);

    try {
      const doc = await window.sonicle.getTranscription(id);
      if (doc) {
        setDocument(doc);
        setText(doc.text);
        setOriginalText(doc.originalText);
      }
    } catch (error) {
      console.error('Failed to load document:', error);
      showNotification('error', '加载文档失败');
    } finally {
      setIsLoading(false);
    }
  }, [showNotification]);

  // 初始加载
  useEffect(() => {
    loadDocument(documentId);
  }, [documentId, loadDocument]);

  // 监听文档加载事件（从悬浮球或其他地方触发）
  useEffect(() => {
    const unsubscribe = window.sonicle.onEditorLoadDocument((id: string) => {
      // 更新 URL hash
      window.location.hash = `/editor?id=${id}`;
      // 直接加载新文档，无需刷新页面
      loadDocument(id);
    });

    return unsubscribe;
  }, [loadDocument]);

  // 自动保存
  useEffect(() => {
    if (!hasChanges || !documentId) return;

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(async () => {
      try {
        setIsSaving(true);
        await window.sonicle.updateTranscription(documentId, text);
        setHasChanges(false);
      } catch (error) {
        console.error('Failed to save:', error);
      } finally {
        setIsSaving(false);
      }
    }, 1000);

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [text, hasChanges, documentId]);

  // 处理文本变化
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    setHasChanges(true);
  };

  // AI 校对
  const handleProofread = async () => {
    if (!text.trim() || isProofreading) return;

    setIsProofreading(true);
    try {
      const result = await window.sonicle.aiProofread(text);
      setText(result);
      setHasChanges(true);
      showNotification('success', 'AI 校对完成');
    } catch (error) {
      console.error('Proofread failed:', error);
      showNotification('error', error instanceof Error ? error.message : 'AI 校对失败');
    } finally {
      setIsProofreading(false);
    }
  };

  // AI 美化
  const handleBeautify = async () => {
    if (!text.trim() || isBeautifying) return;

    setIsBeautifying(true);
    try {
      const result = await window.sonicle.aiBeautify(text);
      setText(result);
      setHasChanges(true);
      showNotification('success', 'AI 美化完成');
    } catch (error) {
      console.error('Beautify failed:', error);
      showNotification('error', error instanceof Error ? error.message : 'AI 美化失败');
    } finally {
      setIsBeautifying(false);
    }
  };

  // 应用模板
  const handleApplyTemplate = async (template: Template) => {
    if (!text.trim() || isApplyingTemplate) return;

    setShowTemplateMenu(false);
    setIsApplyingTemplate(true);
    
    try {
      // 使用 AI 美化接口，但传入模板的 prompt
      const fullPrompt = `${template.prompt}\n\n原文内容：\n${text}`;
      const result = await window.sonicle.aiBeautify(fullPrompt);
      setText(result);
      setHasChanges(true);
      showNotification('success', `已应用「${template.name}」模板`);
    } catch (error) {
      console.error('Apply template failed:', error);
      showNotification('error', error instanceof Error ? error.message : '应用模板失败');
    } finally {
      setIsApplyingTemplate(false);
    }
  };

  // AI 翻译
  const handleTranslate = async (targetLang: 'zh' | 'en' | 'ja' | 'ko') => {
    if (!text.trim() || isTranslating) return;

    setShowTranslateMenu(false);
    setIsTranslating(true);
    
    const langNames: Record<string, string> = {
      zh: '中文',
      en: '英文',
      ja: '日文',
      ko: '韩文',
    };
    
    try {
      const prompt = `请将以下文本翻译成${langNames[targetLang]}，只输出翻译结果，不要添加任何解释或额外内容：\n\n${text}`;
      const result = await window.sonicle.aiBeautify(prompt);
      setText(result);
      setHasChanges(true);
      showNotification('success', `已翻译为${langNames[targetLang]}`);
    } catch (error) {
      console.error('Translate failed:', error);
      showNotification('error', error instanceof Error ? error.message : '翻译失败');
    } finally {
      setIsTranslating(false);
    }
  };

  // AI 一键格式化
  const handleFormat = async () => {
    if (!text.trim() || isFormatting) return;

    setIsFormatting(true);
    try {
      const result = await window.sonicle.aiFormat(text);
      setText(result);
      setHasChanges(true);
      showNotification('success', '格式化完成');
    } catch (error) {
      console.error('Format failed:', error);
      showNotification('error', error instanceof Error ? error.message : '格式化失败');
    } finally {
      setIsFormatting(false);
    }
  };

  // 基本格式化（非 AI）- 智能分段
  const handleBasicFormat = () => {
    if (!text.trim()) return;

    const formatted = formatASRText(text);
    setText(formatted);
    setHasChanges(true);
    showNotification('success', '智能分段完成');
  };

  // AI 生成摘要
  const handleSummarize = async () => {
    if (!text.trim() || isSummarizing) return;

    setIsSummarizing(true);
    try {
      const result = await window.sonicle.aiSummarize(text);
      setSummaryText(result);
      setShowSummaryModal(true);
      showNotification('success', '摘要生成完成');
    } catch (error) {
      console.error('Summarize failed:', error);
      showNotification('error', error instanceof Error ? error.message : '摘要生成失败');
    } finally {
      setIsSummarizing(false);
    }
  };

  // 复制摘要
  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      showNotification('success', '摘要已复制到剪贴板');
    } catch (error) {
      showNotification('error', '复制失败');
    }
  };

  // 将摘要插入到文本开头
  const handleInsertSummary = () => {
    setText(`【摘要】\n${summaryText}\n\n【正文】\n${text}`);
    setHasChanges(true);
    setShowSummaryModal(false);
    showNotification('success', '摘要已插入到文本开头');
  };

  // 复制到剪贴板
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      showNotification('success', '已复制到剪贴板');
    } catch (error) {
      showNotification('error', '复制失败');
    }
  };

  // 恢复原文
  const handleRestore = () => {
    setText(originalText);
    setHasChanges(true);
    showNotification('success', '已恢复原文');
  };

  // 导出
  const handleExport = async (format: ExportFormat) => {
    if (!documentId) return;

    try {
      const filePath = await window.sonicle.exportTranscription(documentId, format);
      if (filePath) {
        showNotification('success', `已导出到 ${filePath}`);
      }
      // 用户取消时 filePath 为 null，不显示任何通知
    } catch (error) {
      showNotification('error', '导出失败');
    }
    setShowExportMenu(false);
  };

  // 返回列表
  const handleBack = () => {
    navigate('/settings?tab=voice');
  };

  // 字数统计
  const wordCount = text.length;
  const charCountNoSpace = text.replace(/\s/g, '').length;

  if (isLoading) {
    return (
      <div className={cn(
        "h-screen flex items-center justify-center",
        isDark 
          ? "bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950"
          : "bg-gradient-to-br from-slate-50 via-white to-slate-100"
      )}>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-4"
        >
          <Loader2 className={cn("w-8 h-8 animate-spin", isDark ? "text-violet-400" : "text-violet-500")} />
          <span className={isDark ? "text-slate-400" : "text-slate-500"}>加载中...</span>
        </motion.div>
      </div>
    );
  }

  return (
    <div className={cn(
      "h-screen flex flex-col overflow-hidden",
      isDark 
        ? "bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100"
        : "bg-gradient-to-br from-slate-50 via-white to-slate-100 text-slate-900"
    )}>
      {/* 标题栏 */}
      <header className={cn(
        "flex-shrink-0 h-12 flex items-center justify-between px-4 border-b backdrop-blur-sm drag-region",
        isDark ? "border-slate-800/50 bg-slate-900/50" : "border-slate-200/80 bg-white/50",
        window.sonicle.platform === 'darwin' && "pl-20" // 为红绿灯留出空间
      )}>
        {/* 左侧：返回按钮 + 面包屑导航 */}
        <div className="flex items-center gap-2 no-drag">
          <button
            onClick={handleBack}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 rounded-lg transition-all group",
              isDark 
                ? "hover:bg-slate-800 text-slate-400 hover:text-slate-200"
                : "hover:bg-slate-200 text-slate-500 hover:text-slate-700"
            )}
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span className="text-sm">语音库</span>
          </button>
          
          <span className={cn("text-sm", isDark ? "text-slate-600" : "text-slate-300")}>/</span>
          
          {/* 当前文档名 */}
          <div className="flex items-center gap-2">
            {document?.mediaType === 'video' ? (
              <Video className={cn("w-4 h-4", isDark ? "text-violet-400" : "text-violet-500")} />
            ) : (
              <FileAudio className={cn("w-4 h-4", isDark ? "text-violet-400" : "text-violet-500")} />
            )}
            <span className={cn("text-sm font-medium truncate max-w-[200px]", isDark ? "text-slate-200" : "text-slate-700")}>
              {document?.audioName || '新文档'}
            </span>
          </div>
        </div>
        
        {/* 中间：保存状态 */}
        <div className="flex items-center gap-2">
          {isSaving && (
            <span className={cn("text-xs flex items-center gap-1.5 px-2 py-1 rounded-full", 
              isDark ? "bg-slate-800 text-slate-400" : "bg-slate-100 text-slate-500"
            )}>
              <Loader2 className="w-3 h-3 animate-spin" />
              保存中
            </span>
          )}
          {hasChanges && !isSaving && (
            <span className={cn("text-xs flex items-center gap-1.5 px-2 py-1 rounded-full",
              isDark ? "bg-amber-500/20 text-amber-400" : "bg-amber-100 text-amber-600"
            )}>
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              未保存
            </span>
          )}
          {!hasChanges && !isSaving && document && (
            <span className={cn("text-xs flex items-center gap-1.5 px-2 py-1 rounded-full",
              isDark ? "bg-emerald-500/20 text-emerald-400" : "bg-emerald-100 text-emerald-600"
            )}>
              <Check className="w-3 h-3" />
              已保存
            </span>
          )}
        </div>

        {/* 右侧：窗口控制按钮 (Windows) */}
        {window.sonicle.platform !== 'darwin' ? (
          <div className="flex items-center gap-1 no-drag">
            <button
              onClick={() => window.sonicle.minimizeWindow()}
              className={cn(
                "w-8 h-8 flex items-center justify-center rounded-lg transition-colors",
                isDark ? "hover:bg-slate-800 text-slate-400" : "hover:bg-slate-200 text-slate-500"
              )}
            >
              <span className="w-3 h-0.5 bg-current rounded-full" />
            </button>
            <button
              onClick={() => window.sonicle.closeWindow()}
              className={cn(
                "w-8 h-8 flex items-center justify-center rounded-lg transition-colors",
                "hover:bg-red-500/20 hover:text-red-400"
              )}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="w-20" /> // macOS 占位
        )}
      </header>

      {/* 工具栏 */}
      <div className={cn(
        "flex-shrink-0 px-6 py-3 border-b",
        isDark ? "border-slate-800/50 bg-slate-900/30" : "border-slate-200/80 bg-slate-50/50"
      )}>
        <div className="flex items-center justify-between">
          {/* 左侧工具 */}
          <div className="flex items-center gap-2">
            <ToolButton
              icon={<Check className="w-4 h-4" />}
              label="AI 校对"
              onClick={handleProofread}
              loading={isProofreading}
              disabled={!text.trim()}
              variant="primary"
              isDark={isDark}
            />
            <ToolButton
              icon={<AlignLeft className="w-4 h-4" />}
              label="AI格式化"
              onClick={handleFormat}
              loading={isFormatting}
              disabled={!text.trim()}
              isDark={isDark}
            />
            <ToolButton
              icon={<SplitSquareHorizontal className="w-4 h-4" />}
              label="智能分段"
              onClick={handleBasicFormat}
              disabled={!text.trim()}
              isDark={isDark}
            />
            
            <ToolButton
              icon={<FileSearch className="w-4 h-4" />}
              label="摘要"
              onClick={handleSummarize}
              loading={isSummarizing}
              disabled={!text.trim()}
              isDark={isDark}
            />
            
            {/* 模板下拉菜单 */}
            <div className="relative">
              <ToolButton
                icon={isApplyingTemplate ? <Loader2 className="w-4 h-4 animate-spin" /> : <LayoutTemplate className="w-4 h-4" />}
                label="模板"
                onClick={() => setShowTemplateMenu(!showTemplateMenu)}
                disabled={!text.trim() || isApplyingTemplate}
                suffix={<ChevronDown className="w-3 h-3 ml-1" />}
                isDark={isDark}
              />
              <AnimatePresence>
                {showTemplateMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className={cn(
                      "absolute left-0 top-full mt-2 w-56 py-1 border rounded-lg shadow-xl z-50",
                      isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"
                    )}
                  >
                    <div className={cn(
                      "px-3 py-2 border-b flex items-center justify-between",
                      isDark ? "border-slate-700" : "border-slate-200"
                    )}>
                      <p className={cn("text-xs", isDark ? "text-slate-400" : "text-slate-500")}>选择模板整理内容</p>
                      <button
                        onClick={() => openTemplateEditor()}
                        className={cn(
                          "p-1 rounded transition-colors",
                          isDark 
                            ? "hover:bg-slate-700 text-slate-400 hover:text-slate-200"
                            : "hover:bg-slate-100 text-slate-500 hover:text-slate-700"
                        )}
                        title="新建模板"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className={cn(
                      "max-h-[300px] overflow-y-auto scrollbar-thin scrollbar-track-transparent",
                      isDark ? "scrollbar-thumb-slate-700" : "scrollbar-thumb-slate-300"
                    )}>
                      {allTemplates.map((template) => {
                        const isCustom = !BUILTIN_TEMPLATES.some(t => t.id === template.id);
                        return (
                          <div
                            key={template.id}
                            className={cn(
                              "group relative flex items-center transition-colors",
                              isDark ? "hover:bg-slate-700/50" : "hover:bg-slate-100"
                            )}
                          >
                            <button
                              onClick={() => handleApplyTemplate(template)}
                              className="flex-1 flex items-start gap-3 px-3 py-2.5 text-left min-w-0"
                            >
                              <span className={cn("flex-shrink-0 mt-0.5", isDark ? "text-slate-400" : "text-slate-500")}>{template.icon}</span>
                              <div className="min-w-0 flex-1">
                                <p className={cn("text-sm font-medium truncate", isDark ? "text-slate-200" : "text-slate-700")}>{template.name}</p>
                                <p className={cn("text-xs mt-0.5 truncate", isDark ? "text-slate-500" : "text-slate-400")}>{template.description}</p>
                              </div>
                            </button>
                            {isCustom && (
                              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                  onClick={(e) => { e.stopPropagation(); openTemplateEditor(template); }}
                                  className={cn(
                                    "p-1.5 rounded",
                                    isDark 
                                      ? "hover:bg-slate-600 text-slate-400 hover:text-slate-200"
                                      : "hover:bg-slate-200 text-slate-500 hover:text-slate-700"
                                  )}
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={(e) => handleDeleteTemplate(template.id, e)}
                                  className="p-1.5 rounded hover:bg-red-500/20 text-slate-400 hover:text-red-400"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 翻译下拉菜单 */}
            <div className="relative">
              <ToolButton
                icon={isTranslating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4" />}
                label="翻译"
                onClick={() => setShowTranslateMenu(!showTranslateMenu)}
                disabled={!text.trim() || isTranslating}
                suffix={<ChevronDown className="w-3 h-3 ml-1" />}
                isDark={isDark}
              />
              <AnimatePresence>
                {showTranslateMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className={cn(
                      "absolute left-0 top-full mt-2 w-40 py-1 border rounded-lg shadow-xl z-50",
                      isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"
                    )}
                  >
                    {[
                      { code: 'zh' as const, label: '翻译为中文' },
                      { code: 'en' as const, label: '翻译为英文' },
                      { code: 'ja' as const, label: '翻译为日文' },
                      { code: 'ko' as const, label: '翻译为韩文' },
                    ].map(({ code, label }) => (
                      <button
                        key={code}
                        onClick={() => handleTranslate(code)}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2 text-sm transition-colors",
                          isDark 
                            ? "text-slate-300 hover:bg-slate-700/50"
                            : "text-slate-600 hover:bg-slate-100"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            
            <div className={cn("w-px h-6 mx-2", isDark ? "bg-slate-700" : "bg-slate-300")} />
            <ToolButton
              icon={<Copy className="w-4 h-4" />}
              label="复制"
              onClick={handleCopy}
              disabled={!text.trim()}
              isDark={isDark}
            />
            <ToolButton
              icon={<RotateCcw className="w-4 h-4" />}
              label="恢复原文"
              onClick={handleRestore}
              disabled={text === originalText}
              isDark={isDark}
            />
          </div>

          {/* 右侧工具 */}
          <div className="flex items-center gap-2">
            {/* 导出下拉菜单 */}
            <div className="relative">
              <ToolButton
                icon={<Download className="w-4 h-4" />}
                label="导出"
                onClick={() => setShowExportMenu(!showExportMenu)}
                disabled={!documentId}
                suffix={<ChevronDown className="w-3 h-3 ml-1" />}
                isDark={isDark}
              />
              <AnimatePresence>
                {showExportMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className={cn(
                      "absolute right-0 top-full mt-2 w-40 py-1 border rounded-lg shadow-xl z-50",
                      isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"
                    )}
                  >
                    <ExportMenuItem
                      icon={<FileText className="w-4 h-4" />}
                      label="纯文本 (.txt)"
                      onClick={() => handleExport('txt')}
                      isDark={isDark}
                    />
                    <ExportMenuItem
                      icon={<FileCode className="w-4 h-4" />}
                      label="Markdown (.md)"
                      onClick={() => handleExport('md')}
                      isDark={isDark}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* 编辑器主体 */}
      <div className="flex-1 flex flex-col min-h-0 p-6 bg-transparent gap-4">
        {/* 媒体播放器面板 */}
        {document && (document.originalMediaPath || document.audioPath) && (
          <motion.div
            initial={false}
            animate={{ height: isMediaPanelExpanded ? 'auto' : 48 }}
            className={cn(
              "flex-shrink-0 rounded-2xl overflow-hidden shadow-sm",
              isDark ? "bg-slate-900 border border-slate-800" : "bg-white border border-slate-200"
            )}
          >
            {/* 面板头部 */}
            <div
              className={cn(
                "h-12 flex items-center justify-between px-4 cursor-pointer",
                isDark ? "hover:bg-slate-800/50" : "hover:bg-slate-50"
              )}
              onClick={() => setIsMediaPanelExpanded(!isMediaPanelExpanded)}
            >
              <div className="flex items-center gap-2">
                {document.mediaType === 'video' ? (
                  <Video className={cn("w-4 h-4", isDark ? "text-violet-400" : "text-violet-500")} />
                ) : (
                  <Volume2 className={cn("w-4 h-4", isDark ? "text-violet-400" : "text-violet-500")} />
                )}
                <span className={cn("text-sm font-medium", isDark ? "text-slate-300" : "text-slate-700")}>
                  {document.mediaType === 'video' ? '视频播放' : '音频播放'}
                </span>
              </div>
              <button
                className={cn(
                  "p-1 rounded-lg transition-colors",
                  isDark ? "hover:bg-slate-700 text-slate-400" : "hover:bg-slate-200 text-slate-500"
                )}
              >
                {isMediaPanelExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
            
            {/* 媒体播放器 */}
            <AnimatePresence>
              {isMediaPanelExpanded && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="px-4 pb-4"
                >
                  <MediaPlayer
                    mediaPath={document.originalMediaPath || document.audioPath}
                    mediaType={document.mediaType || 'audio'}
                    mediaId={document.id}
                    subtitles={document.subtitles}
                    isDark={isDark}
                    className={document.mediaType === 'video' ? 'max-h-[300px]' : ''}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {/* 文本编辑区 */}
        <div className={cn(
          "flex-1 relative rounded-2xl overflow-hidden shadow-sm",
          isDark ? "bg-slate-900 border border-slate-800" : "bg-white border border-slate-200"
        )}>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={handleTextChange}
            placeholder="转写的文本将显示在这里..."
            className={cn(
              "w-full h-full resize-none bg-transparent p-8",
              "focus:outline-none",
              "text-base leading-relaxed tracking-wide",
              "font-[system-ui]",
              "scrollbar-thin scrollbar-track-transparent",
              isDark 
                ? "text-slate-200 placeholder:text-slate-600 scrollbar-thumb-slate-700"
                : "text-slate-900 placeholder:text-slate-400 scrollbar-thumb-slate-300"
            )}
            style={{
              fontFamily: "'SF Pro Text', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif",
            }}
          />
        </div>
      </div>

      {/* 状态栏 */}
      <footer className={cn(
        "flex-shrink-0 h-8 flex items-center justify-between px-6 border-t text-xs",
        isDark ? "border-slate-800/50 bg-slate-900/30 text-slate-500" : "border-slate-200 bg-slate-50/50 text-slate-400"
      )}>
        <div className="flex items-center gap-4">
          <span>{wordCount} 字符</span>
          <span>{charCountNoSpace} 字（不含空格）</span>
        </div>
        {document?.duration && (
          <span>音频时长: {Math.round(document.duration)}秒</span>
        )}
      </footer>

      {/* 通知 */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className={cn(
              "fixed bottom-20 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full shadow-lg",
              "flex items-center gap-2 text-sm font-medium",
              notification.type === 'success'
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "bg-red-500/20 text-red-400 border border-red-500/30"
            )}
          >
            {notification.type === 'success' ? (
              <Sparkles className="w-4 h-4" />
            ) : (
              <X className="w-4 h-4" />
            )}
            {notification.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 点击外部关闭菜单 */}
      {(showExportMenu || showTemplateMenu || showTranslateMenu) && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => {
            setShowExportMenu(false);
            setShowTemplateMenu(false);
            setShowTranslateMenu(false);
          }}
        />
      )}

      {/* 摘要弹窗 */}
      <AnimatePresence>
        {showSummaryModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={cn(
                "w-full max-w-lg border rounded-xl shadow-2xl p-6",
                isDark ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
              )}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className={cn("text-lg font-medium flex items-center gap-2", isDark ? "text-slate-200" : "text-slate-800")}>
                  <FileSearch className="w-5 h-5 text-violet-500" />
                  文本摘要
                </h3>
                <button
                  onClick={() => setShowSummaryModal(false)}
                  className={cn(
                    "p-1.5 rounded-lg transition-colors",
                    isDark ? "hover:bg-slate-800 text-slate-400" : "hover:bg-slate-100 text-slate-500"
                  )}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              
              <div className={cn(
                "p-4 rounded-lg border max-h-[300px] overflow-y-auto",
                isDark ? "bg-slate-800/50 border-slate-700" : "bg-slate-50 border-slate-200"
              )}>
                <p className={cn(
                  "text-sm leading-relaxed whitespace-pre-wrap",
                  isDark ? "text-slate-300" : "text-slate-700"
                )}>
                  {summaryText}
                </p>
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={handleCopySummary}
                  className={cn(
                    "flex items-center gap-2 px-4 py-2 text-sm transition-colors rounded-lg",
                    isDark 
                      ? "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
                      : "text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                  )}
                >
                  <Copy className="w-4 h-4" />
                  复制摘要
                </button>
                <button
                  onClick={handleInsertSummary}
                  className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  插入到文本
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 模板编辑器弹窗 */}
      <AnimatePresence>
        {showTemplateEditor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={cn(
                "w-full max-w-md border rounded-xl shadow-2xl p-6",
                isDark ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
              )}
            >
              <h3 className={cn("text-lg font-medium mb-4", isDark ? "text-slate-200" : "text-slate-800")}>
                {editingTemplate ? '编辑模板' : '新建模板'}
              </h3>
              
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);
                  handleSaveTemplate({
                    id: editingTemplate?.id || '',
                    name: formData.get('name') as string,
                    description: formData.get('description') as string,
                    prompt: formData.get('prompt') as string,
                  });
                }}
                className="space-y-4"
              >
                <div>
                  <label className={cn("block text-sm mb-1", isDark ? "text-slate-400" : "text-slate-500")}>名称</label>
                  <input
                    name="name"
                    defaultValue={editingTemplate?.name}
                    required
                    className={cn(
                      "w-full px-3 py-2 border rounded-lg focus:border-violet-500 focus:outline-none transition-colors",
                      isDark 
                        ? "bg-slate-800 border-slate-700 text-slate-200"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    )}
                    placeholder="例如：周报生成"
                  />
                </div>
                
                <div>
                  <label className={cn("block text-sm mb-1", isDark ? "text-slate-400" : "text-slate-500")}>描述</label>
                  <input
                    name="description"
                    defaultValue={editingTemplate?.description}
                    required
                    className={cn(
                      "w-full px-3 py-2 border rounded-lg focus:border-violet-500 focus:outline-none transition-colors",
                      isDark 
                        ? "bg-slate-800 border-slate-700 text-slate-200"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    )}
                    placeholder="简短描述模板的功能"
                  />
                </div>
                
                <div>
                  <label className={cn("block text-sm mb-1", isDark ? "text-slate-400" : "text-slate-500")}>提示词 (Prompt)</label>
                  <textarea
                    name="prompt"
                    defaultValue={editingTemplate?.prompt}
                    required
                    rows={4}
                    className={cn(
                      "w-full px-3 py-2 border rounded-lg focus:border-violet-500 focus:outline-none transition-colors resize-none",
                      isDark 
                        ? "bg-slate-800 border-slate-700 text-slate-200"
                        : "bg-slate-50 border-slate-200 text-slate-800"
                    )}
                    placeholder="输入发送给 AI 的指令..."
                  />
                </div>

                <div className="flex justify-end gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setShowTemplateEditor(false)}
                    className={cn(
                      "px-4 py-2 text-sm transition-colors",
                      isDark ? "text-slate-400 hover:text-slate-200" : "text-slate-500 hover:text-slate-700"
                    )}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    保存
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// 工具按钮组件
interface ToolButtonProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'default' | 'primary' | 'secondary';
  suffix?: React.ReactNode;
  isDark?: boolean;
}

function ToolButton({
  icon,
  label,
  onClick,
  loading,
  disabled,
  variant = 'default',
  suffix,
  isDark = true,
}: ToolButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        "flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        variant === 'primary' && [
          isDark 
            ? "bg-violet-500/20 text-violet-400 border border-violet-500/30 hover:bg-violet-500/30 hover:border-violet-500/50"
            : "bg-violet-500/10 text-violet-600 border border-violet-500/20 hover:bg-violet-500/20 hover:border-violet-500/40",
        ],
        variant === 'secondary' && [
          isDark
            ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/30 hover:border-indigo-500/50"
            : "bg-indigo-500/10 text-indigo-600 border border-indigo-500/20 hover:bg-indigo-500/20 hover:border-indigo-500/40",
        ],
        variant === 'default' && [
          isDark
            ? "bg-slate-800/50 text-slate-400 border border-slate-700/50 hover:bg-slate-800 hover:text-slate-300 hover:border-slate-600"
            : "bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 hover:text-slate-700 hover:border-slate-300",
        ]
      )}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      <span>{label}</span>
      {suffix}
    </button>
  );
}

// 导出菜单项组件
interface ExportMenuItemProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  isDark?: boolean;
}

function ExportMenuItem({ icon, label, onClick, isDark = true }: ExportMenuItemProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-3 py-2 text-sm transition-colors",
        isDark ? "text-slate-300 hover:bg-slate-700/50" : "text-slate-600 hover:bg-slate-100"
      )}
    >
      {icon}
      {label}
    </button>
  );
}

