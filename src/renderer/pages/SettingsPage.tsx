/**
 * 设置页面
 * 应用主窗口，包含通用设置、热键配置、指令管理、历史记录
 */
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Settings, 
  Keyboard, 
  Terminal, 
  X, 
  Minus,
  Zap,
  Brain,
  FileAudio,
  Sun,
  Moon,
  Monitor,
  Globe,
  Cpu,
  PanelLeftClose,
  PanelLeft
} from 'lucide-react';
import { useSettings } from '../hooks/useSonicle';
import { cn } from '../lib/utils';
import { GeneralSettings } from '../components/settings/GeneralSettings';
import { HotkeySettings } from '../components/settings/HotkeySettings';
import { CommandSettings } from '../components/settings/CommandSettings';
import { ModelSettings } from '../components/settings/ModelSettings';
import { VoiceLibrarySettings } from '../components/settings/VoiceLibrarySettings';

import { SetupGuide } from '../components/SetupGuide';

// 模型信息类型
interface ModelInfo {
  id: string;
  name: string;
  state: {
    status: 'not_downloaded' | 'downloading' | 'extracting' | 'downloaded' | 'error';
  };
}

type TabType = 'voice' | 'general' | 'model' | 'hotkeys' | 'commands';

const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
  { id: 'voice', label: '语音库', icon: <FileAudio className="w-4 h-4" /> },
  { id: 'general', label: '通用', icon: <Settings className="w-4 h-4" /> },
  { id: 'model', label: '模型', icon: <Brain className="w-4 h-4" /> },
  { id: 'hotkeys', label: '快捷键', icon: <Keyboard className="w-4 h-4" /> },
  { id: 'commands', label: '指令', icon: <Terminal className="w-4 h-4" /> },
];

export function SettingsPage() {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<TabType>('voice'); // 默认显示语音库
  const [currentModelName, setCurrentModelName] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(true); // 默认收起
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  
  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && ['voice', 'general', 'model', 'hotkeys', 'commands'].includes(tab)) {
      setActiveTab(tab as TabType);
    }
  }, [searchParams]);

  const { settings, updateSettings, isLoading } = useSettings();

  // 检查是否需要显示新手引导
  useEffect(() => {
    const checkGuide = async () => {
      if (!isLoading && settings?.recognition?.modelId) {
        try {
          const models = await window.modelAPI.getAllModels();
          // 检查是否有任何已下载的模型
          const hasAnyDownloaded = models.some(m => m.state.status === 'downloaded');
          
          if (!hasAnyDownloaded) {
            setShowSetupGuide(true);
          }
        } catch (error) {
          console.error('Failed to check models:', error);
        }
      }
    };
    
    checkGuide();
  }, [isLoading, settings?.recognition?.modelId]);

  // 加载当前使用的模型名称
  useEffect(() => {
    const loadCurrentModel = async () => {
      if (!settings?.recognition?.modelId) return;
      
      try {
        const models = await window.modelAPI.getAllModels();
        const currentModel = models.find(m => m.id === settings.recognition.modelId);
        if (currentModel && currentModel.state.status === 'downloaded') {
          setCurrentModelName(currentModel.name);
        } else {
          setCurrentModelName('未下载');
        }
      } catch (error) {
        console.error('Failed to load current model:', error);
        setCurrentModelName('');
      }
    };

    loadCurrentModel();
  }, [settings?.recognition?.modelId]);

  // 窗口控制
  const handleMinimize = () => window.sonicle.minimizeWindow();
  const handleClose = () => window.sonicle.closeWindow();

  // 切换主题
  const toggleTheme = () => {
    if (!settings) return;
    const currentTheme = settings.general.theme;
    let newTheme: 'light' | 'dark' | 'system' = 'system';
    
    if (currentTheme === 'system') newTheme = 'light';
    else if (currentTheme === 'light') newTheme = 'dark';
    else newTheme = 'system';
    
    updateSettings({ general: { ...settings.general, theme: newTheme } });
  };

  const getThemeIcon = () => {
    if (!settings) return <Monitor className="w-4 h-4" />;
    switch (settings.general.theme) {
      case 'light': return <Sun className="w-4 h-4" />;
      case 'dark': return <Moon className="w-4 h-4" />;
      default: return <Monitor className="w-4 h-4" />;
    }
  };

  // 切换语言
  const toggleLanguage = () => {
    if (!settings) return;
    const currentLang = settings.general.language;
    const newLang = currentLang === 'zh-CN' ? 'en-US' : 'zh-CN';
    updateSettings({ general: { ...settings.general, language: newLang } });
  };

  const getLanguageLabel = () => {
    if (!settings) return '中文';
    return settings.general.language === 'zh-CN' ? '中文' : 'English';
  };

  return (
    <div className="h-screen w-screen bg-background flex flex-col overflow-hidden">
      {/* 标题栏 */}
      <header className={cn(
        "h-12 flex items-center justify-between px-4 bg-card/50 border-b border-border drag-region",
        window.sonicle.platform === 'darwin' && "pl-20" // 为红绿灯留出空间
      )}>
        <div className="flex items-center gap-3 no-drag">
          
          <span className="text-sm font-semibold text-gradient">Sonicle</span>
          
          
        </div>

        {/* 窗口控制按钮 */}
        {window.sonicle.platform !== 'darwin' && (
          <div className="flex items-center gap-1 no-drag">
            <button
              onClick={handleMinimize}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-muted transition-colors"
            >
              <Minus className="w-4 h-4 text-muted-foreground" />
            </button>
            <button
              onClick={handleClose}
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-destructive/20 hover:text-destructive transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* 主内容区 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 侧边栏 */}
        <aside 
          className={cn(
            "bg-card/30 border-r border-border p-3 flex flex-col gap-1 transition-all duration-300 ease-in-out",
            sidebarCollapsed ? "w-14" : "w-52"
          )}
        >
          {/* 收起/展开按钮 */}
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="flex items-center justify-center w-full p-2 mb-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            title={sidebarCollapsed ? "展开菜单" : "收起菜单"}
          >
            {sidebarCollapsed ? (
              <PanelLeft className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                sidebarCollapsed && "justify-center px-2",
                activeTab === tab.id
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
              title={sidebarCollapsed ? tab.label : undefined}
            >
              {tab.icon}
              {!sidebarCollapsed && tab.label}
              {activeTab === tab.id && !sidebarCollapsed && (
                <motion.div
                  layoutId="activeTab"
                  className="absolute left-0 w-1 h-6 bg-primary rounded-r-full"
                />
              )}
            </button>
          ))}

          {/* 底部信息 */}
          <div className="mt-auto pt-4 border-t border-border">
            <div className={cn("space-y-2", sidebarCollapsed ? "px-0" : "px-3")}>
              {/* 主题切换 */}
              <button
                onClick={toggleTheme}
                className={cn(
                  "flex items-center w-full py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg transition-colors",
                  sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3"
                )}
                title={sidebarCollapsed ? (
                  settings?.general.theme === 'system' ? '跟随系统' :
                  settings?.general.theme === 'light' ? '浅色模式' : '深色模式'
                ) : "切换主题"}
              >
                {getThemeIcon()}
                {!sidebarCollapsed && (
                  <span>
                    {settings?.general.theme === 'system' && '跟随系统'}
                    {settings?.general.theme === 'light' && '浅色模式'}
                    {settings?.general.theme === 'dark' && '深色模式'}
                  </span>
                )}
              </button>

              {/* 语言切换 */}
              <button
                onClick={toggleLanguage}
                className={cn(
                  "flex items-center w-full py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg transition-colors",
                  sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3"
                )}
                title={sidebarCollapsed ? getLanguageLabel() : "切换语言 / Switch Language"}
              >
                <Globe className="w-4 h-4" />
                {!sidebarCollapsed && <span>{getLanguageLabel()}</span>}
              </button>

              {/* 当前模型 */}
              {currentModelName && (
                <button
                  onClick={() => setActiveTab('model')}
                  className={cn(
                    "flex items-center w-full py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg transition-colors",
                    sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3"
                  )}
                  title={sidebarCollapsed ? currentModelName : "当前语音识别模型"}
                >
                  <Cpu className="w-4 h-4" />
                  {!sidebarCollapsed && <span className="truncate">{currentModelName}</span>}
                </button>
              )}

              {/* {!sidebarCollapsed && (
                <div className="text-xs text-muted-foreground px-3 pt-2">
                  <div className="flex items-center gap-2 mb-2">
                    <Zap className="w-3 h-3" />
                    <span>按住 <kbd className="px-1.5 py-0.5 bg-muted rounded text-xs">Option</kbd> 说话</span>
                  </div>
                  <div className="opacity-60">v1.0.0</div>
                </div>
              )} */}
            </div>
          </div>
        </aside>

        {/* 内容区 */}
        <main className="flex-1 overflow-auto p-6 scrollbar-styled">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
          >
            {isLoading && !settings ? (
              <div className="flex items-center justify-center h-64">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <>
                {activeTab === 'general' && <GeneralSettings />}
                {activeTab === 'model' && <ModelSettings />}
                {activeTab === 'voice' && <VoiceLibrarySettings />}
                {activeTab === 'hotkeys' && <HotkeySettings />}
                {activeTab === 'commands' && <CommandSettings />}
              </>
            )}
          </motion.div>
        </main>
      </div>

      {/* 新手引导 */}
      <AnimatePresence>
        {showSetupGuide && (
          <SetupGuide onComplete={() => setShowSetupGuide(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}

