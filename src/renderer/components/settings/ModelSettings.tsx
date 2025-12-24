/**
 * 模型设置组件
 * 管理语音识别模型（ONNX）及 AI 配置
 */
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SettingsSection } from './SettingsSection';
import { useSettings } from '../../hooks/useSonicle';
import { Select } from '../ui/Select';
import { Switch } from '../ui/Switch';
import {
  Download,
  Trash2,
  XCircle,
  Loader2,
  HardDrive,
  Cpu,
  ExternalLink,
  FolderOpen,
  RefreshCw,
  Sparkles,
  Globe,
  CheckCircle2,
  Zap,
  Languages,
  Settings2,
  Key
} from 'lucide-react';
import { cn } from '../../lib/utils';
import type { AIProvider } from '../../../shared/types';

// 类型定义
interface ModelInfo {
  id: string;
  name: string;
  description: string;
  size: string;
  modelId: string;
  source: 'onnx';
  downloadUrl?: string;
  extractedName?: string;
  type?: 'sensevoice' | 'whisper' | 'paraformer';
  languages?: string[];
}

interface ModelState {
  status: 'not_downloaded' | 'downloading' | 'extracting' | 'downloaded' | 'error';
  progress?: { percent: number };
  error?: string;
  localPath?: string;
}

interface ModelWithState extends ModelInfo {
  state: ModelState;
}

interface OllamaModelInfo {
  name: string;
  size?: number;
  modifiedAt?: string;
  digest?: string;
  details?: { family?: string; parameter_size?: string; quantization_level?: string; format?: string };
}

interface OllamaCheckResult {
  available: boolean;
  version?: string;
  error?: string;
}

declare global {
  interface Window {
    modelAPI: {
      getAllModels: () => Promise<ModelWithState[]>;
      getModelState: (modelId: string) => Promise<ModelState>;
      downloadModel: (modelId: string) => Promise<{ success: boolean; error?: string }>;
      cancelDownload: (modelId: string) => Promise<{ success: boolean }>;
      deleteModel: (modelId: string) => Promise<{ success: boolean }>;
      getModelsDirectory: () => Promise<string>;
      onStateChanged: (callback: (data: { modelId: string; state: ModelState }) => void) => () => void;
      onDownloaded: (callback: (data: { modelId: string }) => void) => () => void;
    };
    ollamaAPI: {
      check: () => Promise<OllamaCheckResult>;
      listModels: () => Promise<OllamaModelInfo[]>;
    };
    shellAPI: {
      openPath: (path: string) => Promise<string>;
      openExternal: (url: string) => Promise<{ success: boolean }>;
    };
  }
}

export function ModelSettings() {
  const [models, setModels] = useState<ModelWithState[]>([]);
  const [modelsDir, setModelsDir] = useState<string>('');
  const [ollamaStatus, setOllamaStatus] = useState<OllamaCheckResult | null>(null);
  const [ollamaModels, setOllamaModels] = useState<OllamaModelInfo[]>([]);
  const [ollamaLoading, setOllamaLoading] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  // AI Config Drafts
  const [ollamaBaseUrlDraft, setOllamaBaseUrlDraft] = useState<string>('');
  const [openaiKeyDraft, setOpenaiKeyDraft] = useState<string>('');
  const [openaiUrlDraft, setOpenaiUrlDraft] = useState<string>('');
  const [claudeKeyDraft, setClaudeKeyDraft] = useState<string>('');
  const [geminiKeyDraft, setGeminiKeyDraft] = useState<string>('');

  const { settings, updateSettings } = useSettings();

  const refreshOllama = async () => {
    setOllamaLoading(true);
    try {
      const status = await window.ollamaAPI.check();
      setOllamaStatus(status);
      if (status.available) {
        const list = await window.ollamaAPI.listModels();
        setOllamaModels(list);
      } else {
        setOllamaModels([]);
      }
    } catch (e) {
      setOllamaStatus({ available: false, error: e instanceof Error ? e.message : String(e) });
      setOllamaModels([]);
    } finally {
      setOllamaLoading(false);
    }
  };

  // 加载数据
  useEffect(() => {
    async function loadData() {
      try {
        const [modelsData, mdDir] = await Promise.all([
          window.modelAPI.getAllModels(),
          window.modelAPI.getModelsDirectory(),
        ]);
        setModels(modelsData);
        setModelsDir(mdDir);
        
        // 仅当 Provider 为 Ollama 时才探测
        if (settings?.ai.provider === 'ollama') {
          void refreshOllama();
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();

    // 监听状态变化
    const unsubModel = window.modelAPI.onStateChanged(({ modelId, state }) => {
      setModels((prev) =>
        prev.map((m) => (m.id === modelId ? { ...m, state } : m))
      );
    });

    return () => {
      unsubModel();
    };
  }, []);

  // 同步草稿（避免输入框每次都触发 IPC）
  useEffect(() => {
    if (settings?.ai) {
      setOllamaBaseUrlDraft(settings.ai.ollama?.baseUrl || 'http://127.0.0.1:11434');
      setOpenaiKeyDraft(settings.ai.openai?.apiKey || '');
      setOpenaiUrlDraft(settings.ai.openai?.baseUrl || '');
      setClaudeKeyDraft(settings.ai.claude?.apiKey || '');
      setGeminiKeyDraft(settings.ai.gemini?.apiKey || '');
    }
  }, [settings?.ai]);

  const handleDownloadModel = async (modelId: string) => {
    const result = await window.modelAPI.downloadModel(modelId);
    if (!result.success) {
      console.error('Download failed:', result.error);
    }
  };

  const handleDeleteModel = async (modelId: string) => {
    if (confirm('确定要删除此模型吗？')) {
      await window.modelAPI.deleteModel(modelId);
    }
  };

  const handleOpenFolder = async (path: string) => {
    await window.shellAPI.openPath(path);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Group models
  const senseVoiceModels = models.filter(m => m.type === 'sensevoice');
  const whisperModels = models.filter(m => m.type === 'whisper');

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">模型管理</h1>
        <p className="text-muted-foreground">
        </p>
      </div>

      {/* 顶部全局设置卡片 */}
      <div className="p-6 rounded-xl bg-card border border-border shadow-sm space-y-6">
        <div className="flex items-center gap-2 mb-4">
          <Settings2 className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">全局识别配置</h2>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
           {/* 当前识别模型选择 */}
           {settings && (
            <div className="space-y-3">
               <div>
                <div className="font-medium flex items-center gap-2">
                  当前识别模型
                  <span className="px-2 py-0.5 rounded-full text-xs bg-primary/10 text-primary font-medium">
                    生效中
                  </span>
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  {models.find(m => m.id === settings.recognition.modelId)?.type === 'whisper'
                    ? 'OpenAI Whisper 模型'
                    : 'SenseVoice 高精度模型'}
                </div>
              </div>
              <Select
                value={settings.recognition.modelId}
                onValueChange={async (modelId) => {
                  // 根据模型类型设置引擎
                  const selected = models.find((m) => m.id === modelId);
                  const engine = selected?.type === 'whisper' ? 'whisper' : 'sensevoice';
                  
                  await updateSettings({
                    recognition: { ...settings.recognition, engine, modelId },
                  });

                  // 选择后自动触发下载（若未下载）
                  if (selected?.state.status === 'not_downloaded') {
                    await window.modelAPI.downloadModel(modelId);
                  }
                }}
                options={models.map((m) => ({
                  value: m.id,
                  label: `${m.name}${m.type === 'whisper' ? ' (Whisper)' : ''}`,
                }))}
              />
            </div>
          )}

          {/* 默认推理语言设置 */}
          {settings && (
            <div className="space-y-3">
               <div>
                <div className="font-medium flex items-center gap-2">
                   <Languages className="w-4 h-4" />
                   默认推理语言
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  自动检测会根据系统语言智能选择
                </div>
              </div>
              <Select
                value={settings.recognition.defaultInferenceLanguage}
                onValueChange={async (language: 'auto' | 'zh' | 'en' | 'ja' | 'ko' | 'yue' | 'de' | 'fr' | 'es') => {
                  await updateSettings({
                    recognition: { ...settings.recognition, defaultInferenceLanguage: language },
                  });
                  alert('语言设置已更改，重启应用后生效');
                }}
                options={
                  models.find(m => m.id === settings.recognition.modelId)?.type === 'whisper'
                    ? [
                        { value: 'auto', label: '自动检测' },
                        { value: 'zh', label: '中文' },
                        { value: 'en', label: '英文' },
                        { value: 'ja', label: '日文' },
                        { value: 'ko', label: '韩文' },
                        { value: 'de', label: '德语' },
                        { value: 'fr', label: '法语' },
                        { value: 'es', label: '西班牙语' },
                      ]
                    : [
                        { value: 'auto', label: '自动检测' },
                        { value: 'zh', label: '中文' },
                        { value: 'en', label: '英文' },
                        { value: 'ja', label: '日文' },
                        { value: 'ko', label: '韩文' },
                        { value: 'yue', label: '粤语' },
                      ]
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* 模型列表 */}
      <div className="space-y-8 pt-2">
        {/* SenseVoice Models */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 px-1">
             <div className="p-1.5 rounded-lg bg-purple-500/10">
               <Sparkles className="w-4 h-4 text-purple-600" />
             </div>
             <div>
               <h3 className="text-lg font-semibold text-foreground">SenseVoice 模型</h3>
               <p className="text-sm text-muted-foreground">阿里达摩院出品，高精度、低延迟，推荐中文场景使用</p>
             </div>
          </div>
          <div className="grid grid-cols-1 gap-4">
            {senseVoiceModels.map((model) => (
              <ModelCard
                key={model.id}
                model={model}
                currentModelId={settings?.recognition.modelId}
                onDownload={() => handleDownloadModel(model.id)}
                onCancel={() => window.modelAPI.cancelDownload(model.id)}
                onDelete={() => handleDeleteModel(model.id)}
              />
            ))}
          </div>
        </div>

        {/* Whisper Models */}
        <div className="space-y-4">
           <div className="flex items-center gap-2 px-1">
             <div className="p-1.5 rounded-lg bg-blue-500/10">
               <Globe className="w-4 h-4 text-blue-600" />
             </div>
             <div>
               <h3 className="text-lg font-semibold text-foreground">OpenAI Whisper 模型</h3>
               <p className="text-sm text-muted-foreground">OpenAI 出品，支持多语言识别，适合英语及其他语种</p>
             </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {whisperModels.map((model) => (
              <ModelCard
                key={model.id}
                model={model}
                currentModelId={settings?.recognition.modelId}
                onDownload={() => handleDownloadModel(model.id)}
                onCancel={() => window.modelAPI.cancelDownload(model.id)}
                onDelete={() => handleDeleteModel(model.id)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* AI 配置区域 */}
      <SettingsSection title="AI 辅助处理" icon={<Cpu className="w-4 h-4" />}>
        {settings && (
          <div className="p-4 rounded-xl border border-border bg-card space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-medium">启用 AI 增强</div>
                <div className="text-sm text-muted-foreground">
                  开启后可使用 AI 对识别结果进行润色、翻译、摘要等处理。
                </div>
              </div>
              <Switch
                checked={!!settings.ai.enabled}
                onCheckedChange={async (checked) => {
                  await updateSettings({ ai: { ...settings.ai, enabled: checked } });
                }}
              />
            </div>

            {settings.ai.enabled && (
              <div className="pt-4 border-t border-border space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="text-sm font-medium">AI 服务提供商</div>
                    <Select
                      value={settings.ai.provider}
                      onValueChange={async (provider: string) => {
                        await updateSettings({ ai: { ...settings.ai, provider: provider as AIProvider } });
                        if (provider === 'ollama') {
                          void refreshOllama();
                        }
                      }}
                      options={[
                        { value: 'ollama', label: 'Ollama (本地/免费)' },
                        { value: 'openai', label: 'OpenAI (GPT-3.5/4)' },
                        { value: 'claude', label: 'Anthropic (Claude 3)' },
                        { value: 'gemini', label: 'Google (Gemini Pro)' },
                      ]}
                    />
                  </div>
                </div>

                {/* Ollama 配置 */}
                {settings.ai.provider === 'ollama' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium">API 地址</div>
                      <input
                        value={ollamaBaseUrlDraft}
                        onChange={(e) => setOllamaBaseUrlDraft(e.target.value)}
                        onBlur={async () => {
                          await updateSettings({
                            ai: { ...settings.ai, ollama: { ...settings.ai.ollama, baseUrl: ollamaBaseUrlDraft } },
                          });
                          await refreshOllama();
                        }}
                        placeholder="http://127.0.0.1:11434"
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-medium">模型选择</div>
                        <button
                          onClick={() => void refreshOllama()}
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs border border-border hover:bg-muted transition-colors',
                            ollamaLoading && 'opacity-70 cursor-not-allowed'
                          )}
                          disabled={ollamaLoading}
                        >
                          <RefreshCw className={cn('w-3 h-3', ollamaLoading && 'animate-spin')} />
                          刷新
                        </button>
                      </div>
                      <Select
                        value={settings.ai.ollama.model || ''}
                        onValueChange={async (model) => {
                          await updateSettings({ ai: { ...settings.ai, ollama: { ...settings.ai.ollama, model } } });
                        }}
                        disabled={!ollamaStatus?.available || ollamaLoading}
                        options={[
                          ...(ollamaModels.length
                            ? ollamaModels.map((m) => ({ value: m.name, label: m.name }))
                            : [{ value: '', label: ollamaStatus?.available ? '请先 pull 模型' : '服务未连接' }]),
                        ]}
                      />
                      <div className="text-xs text-muted-foreground">
                        {ollamaStatus?.available
                          ? `已连接 ${ollamaStatus.version ? `v${ollamaStatus.version}` : ''}`
                          : '未检测到 Ollama 服务'}
                      </div>
                    </div>
                  </div>
                )}

                {/* OpenAI 配置 */}
                {settings.ai.provider === 'openai' && (
                  <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium flex items-center gap-2">
                        <Key className="w-3 h-3" /> API Key
                      </div>
                      <input
                        type="password"
                        value={openaiKeyDraft}
                        onChange={(e) => setOpenaiKeyDraft(e.target.value)}
                        onBlur={async () => {
                          await updateSettings({
                            ai: { ...settings.ai, openai: { ...settings.ai.openai, apiKey: openaiKeyDraft } },
                          });
                        }}
                        placeholder="sk-..."
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium">API 地址</div>
                      <input
                        type="text"
                        value={openaiUrlDraft}
                        onChange={(e) => setOpenaiUrlDraft(e.target.value)}
                        onBlur={async () => {
                          await updateSettings({
                            ai: { ...settings.ai, openai: { ...settings.ai.openai, baseUrl: openaiUrlDraft } },
                          });
                        }}
                        placeholder="https://api.openai.com/v1 (可选)"
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                      />
                      <div className="text-xs text-muted-foreground">
                        可设置兼容 OpenAI API 的第三方服务地址
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium">模型名称</div>
                      <input
                        type="text"
                        value={settings.ai.openai?.model || ''}
                        onChange={async (e) => {
                          await updateSettings({
                            ai: { ...settings.ai, openai: { ...settings.ai.openai!, model: e.target.value } },
                          });
                        }}
                        placeholder="gpt-3.5-turbo"
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                      />
                      <div className="text-xs text-muted-foreground">
                        输入您要使用的模型名称，如 gpt-3.5-turbo、gpt-4 等
                      </div>
                    </div>
                  </div>
                )}

                {/* Claude 配置 */}
                {settings.ai.provider === 'claude' && (
                  <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium flex items-center gap-2">
                        <Key className="w-3 h-3" /> API Key
                      </div>
                      <input
                        type="password"
                        value={claudeKeyDraft}
                        onChange={(e) => setClaudeKeyDraft(e.target.value)}
                        onBlur={async () => {
                          await updateSettings({
                            ai: { ...settings.ai, claude: { ...settings.ai.claude, apiKey: claudeKeyDraft } },
                          });
                        }}
                        placeholder="sk-ant-..."
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium">模型名称</div>
                      <input
                        type="text"
                        value={settings.ai.claude?.model || ''}
                        onChange={async (e) => {
                          await updateSettings({
                            ai: { ...settings.ai, claude: { ...settings.ai.claude!, model: e.target.value } },
                          });
                        }}
                        placeholder="claude-3-haiku-20240307"
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                      />
                      <div className="text-xs text-muted-foreground">
                        输入您要使用的 Claude 模型名称，如 claude-3-haiku-20240307 等
                      </div>
                    </div>
                  </div>
                )}

                {/* Gemini 配置 */}
                {settings.ai.provider === 'gemini' && (
                  <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium flex items-center gap-2">
                        <Key className="w-3 h-3" /> API Key
                      </div>
                      <input
                        type="password"
                        value={geminiKeyDraft}
                        onChange={(e) => setGeminiKeyDraft(e.target.value)}
                        onBlur={async () => {
                          await updateSettings({
                            ai: { ...settings.ai, gemini: { ...settings.ai.gemini, apiKey: geminiKeyDraft } },
                          });
                        }}
                        placeholder="AIza..."
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium">模型名称</div>
                      <input
                        type="text"
                        value={settings.ai.gemini?.model || ''}
                        onChange={async (e) => {
                          await updateSettings({
                            ai: { ...settings.ai, gemini: { ...settings.ai.gemini!, model: e.target.value } },
                          });
                        }}
                        placeholder="gemini-pro"
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                      />
                      <div className="text-xs text-muted-foreground">
                        输入您要使用的 Gemini 模型名称，如 gemini-pro、gemini-1.5-pro 等
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </SettingsSection>

      {/* 存储位置 */}
      <SettingsSection title="存储位置" icon={<FolderOpen className="w-4 h-4" />}>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">模型目录</div>
              <div className="text-sm text-muted-foreground font-mono truncate max-w-md">
                {modelsDir}
              </div>
            </div>
            <button
              onClick={() => handleOpenFolder(modelsDir)}
              className="p-2 rounded-lg hover:bg-muted transition-colors"
              title="打开文件夹"
            >
              <FolderOpen className="w-4 h-4" />
            </button>
          </div>
        </div>
      </SettingsSection>
    </div>
  );
}

// 模型卡片
interface ModelCardProps {
  model: ModelWithState;
  currentModelId?: string;
  onDownload: () => void;
  onCancel: () => void;
  onDelete: () => void;
}

function ModelCard({ model, currentModelId, onDownload, onCancel, onDelete }: ModelCardProps) {
  const { state } = model;
  const isCurrent = currentModelId === model.id;

  const statusConfig: Record<ModelState['status'], { label: string; color: string; bg: string }> = {
    not_downloaded: { label: '未下载', color: 'text-muted-foreground', bg: 'bg-muted' },
    downloading: { label: '下载中', color: 'text-blue-500', bg: 'bg-blue-500/10' },
    extracting: { label: '解压中', color: 'text-amber-500', bg: 'bg-amber-500/10' },
    downloaded: { label: '已就绪', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
    error: { label: '错误', color: 'text-destructive', bg: 'bg-destructive/10' },
  };

  const config = statusConfig[state.status];

  return (
    <div className={cn(
      "relative p-5 rounded-xl border transition-all duration-200 overflow-hidden",
      isCurrent ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border bg-card hover:border-primary/30"
    )}>
      {isCurrent && (
         <div className="absolute top-0 right-0 px-3 py-1 bg-primary text-primary-foreground text-xs font-medium rounded-bl-xl z-10">
           当前使用
         </div>
      )}
      
      <div className="flex flex-col h-full justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <h3 className="font-semibold text-base">{model.name}</h3>
            {model.type === 'sensevoice' && <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 text-[10px] font-medium uppercase tracking-wider">High Accuracy</span>}
            {model.type === 'whisper' && <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 text-[10px] font-medium uppercase tracking-wider">Multi-lingual</span>}
          </div>
          
          <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2">
            {model.description}
          </p>
        </div>

        <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-3 text-muted-foreground">
                    <span className="flex items-center gap-1">
                        <HardDrive className="w-3 h-3" /> {model.size}
                    </span>
                    <span className={cn("flex items-center gap-1", config.color)}>
                        {state.status === 'downloaded' ? <CheckCircle2 className="w-3 h-3" /> : null}
                        {config.label}
                    </span>
                </div>
            </div>

            {/* 进度条 */}
            <AnimatePresence>
                {(state.status === 'downloading' || state.status === 'extracting') && state.progress && (
                <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="w-full"
                >
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden w-full">
                    <motion.div
                        className="h-full bg-primary rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${state.progress.percent}%` }}
                        transition={{ duration: 0.3 }}
                    />
                    </div>
                </motion.div>
                )}
            </AnimatePresence>

            <div className="flex items-center gap-2 pt-1">
                 {state.status === 'not_downloaded' && (
                    <button
                    onClick={onDownload}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                    <Download className="w-4 h-4" />
                    下载模型
                    </button>
                )}

                {(state.status === 'downloading' || state.status === 'extracting') && (
                    <button
                    onClick={onCancel}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-muted hover:bg-muted/80 transition-colors"
                    >
                    <XCircle className="w-4 h-4" />
                    取消
                    </button>
                )}

                {state.status === 'downloaded' && (
                     <button
                     onClick={onDelete}
                     className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors ml-auto"
                     title="删除模型文件"
                     >
                     <Trash2 className="w-4 h-4" />
                     </button>
                )}
                 
                 {state.status === 'error' && (
                    <div className="flex items-center gap-2 w-full">
                        <span className="text-xs text-destructive truncate flex-1">{state.error}</span>
                        <button
                        onClick={onDownload}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-muted hover:bg-muted/80"
                        >
                        <RefreshCw className="w-4 h-4" />
                        重试
                        </button>
                    </div>
                 )}
            </div>
        </div>
      </div>
    </div>
  );
}
