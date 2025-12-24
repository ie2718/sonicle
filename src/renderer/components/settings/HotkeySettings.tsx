/**
 * 快捷键设置组件
 * 采用顶级 Tab 布局，提供行业最佳实践的预设方案
 */
import { useState, useEffect } from 'react';
import { useSettings } from '../../hooks/useSonicle';
import { SettingsSection } from './SettingsSection';
import { Keyboard, MousePointerClick, Mic, Check, Settings2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Select } from '../ui/Select';
import { motion, AnimatePresence } from 'framer-motion';

// 预设方案类型
interface HotkeyPreset {
  id: string;
  name: string;
  description: string;
  hotkey: string;
  mode: 'hold' | 'toggle' | 'double_tap';
  recommended?: boolean;
}

// ============ 预设数据定义 ============

// 1. 按住说话（Hold）- 推荐 Alt, Ctrl
const HOLD_PRESETS: HotkeyPreset[] = [
  {
    id: 'alt-hold',
    name: '按住 Alt 说话',
    description: '最自然的交互方式，类似对讲机 (推荐)',
    hotkey: 'Alt',
    mode: 'hold',
    recommended: true,
  },
  {
    id: 'ctrl-hold',
    name: '按住 Ctrl 说话',
    description: '适合习惯使用 Ctrl 修饰键的用户',
    hotkey: 'Ctrl',
    mode: 'hold',
  },
];

// 2. 双击切换（Double Tap）- 推荐 Alt, Ctrl
const DOUBLE_TAP_PRESETS: HotkeyPreset[] = [
  {
    id: 'alt-double',
    name: '双击 Alt 切换',
    description: '快速连按两次 Alt 开始/停止录音',
    hotkey: 'Alt',
    mode: 'double_tap',
    recommended: true,
  },
  {
    id: 'ctrl-double',
    name: '双击 Ctrl 切换',
    description: '快速连按两次 Ctrl 开始/停止录音',
    hotkey: 'Ctrl',
    mode: 'double_tap',
  },
];

// 3. 组合键切换（Toggle）- 推荐 Alt+Space, Ctrl+Space
const TOGGLE_PRESETS: HotkeyPreset[] = [
  {
    id: 'alt-space-toggle',
    name: 'Alt + Space',
    description: '经典的触发方式，按一次开始，再按一次停止',
    hotkey: 'Alt+Space',
    mode: 'toggle',
    recommended: true,
  },
  {
    id: 'ctrl-space-toggle',
    name: 'Ctrl + Space',
    description: 'Windows 用户常用的组合键习惯',
    hotkey: 'CommandOrControl+Space',
    mode: 'toggle',
  },
];

// 自定义选项列表
const CUSTOM_HOLD_KEYS = [
  { value: 'Shift', label: 'Shift' },
  { value: 'F1', label: 'F1' },
  { value: 'F2', label: 'F2' },
  { value: 'F8', label: 'F8' },
  { value: 'Meta', label: 'Command / Win' },
];

const CUSTOM_DOUBLE_KEYS = [
  { value: 'Shift', label: 'Shift' },
  { value: 'Meta', label: 'Command / Win' },
];

const CUSTOM_TOGGLE_KEYS = [
  { value: 'Alt+Shift+Space', label: 'Alt + Shift + Space' },
  { value: 'CommandOrControl+Shift+Space', label: 'Ctrl + Shift + Space' },
  { value: 'Alt+D', label: 'Alt + D' },
  { value: 'CommandOrControl+D', label: 'Ctrl + D' },
];

// 获取按键显示名称
function getKeyDisplayName(hotkey: string): string {
  const platform = window.sonicle?.platform ?? 'darwin';
  const isMac = platform === 'darwin';
  
  const displayMap: Record<string, string> = {
    'Alt': isMac ? '⌥ Option' : 'Alt',
    'Ctrl': isMac ? '⌃ Control' : 'Ctrl',
    'Control': isMac ? '⌃ Control' : 'Ctrl',
    'Shift': isMac ? '⇧ Shift' : 'Shift',
    'Meta': isMac ? '⌘ Command' : '⊞ Win',
    'Command': '⌘ Command',
    'CommandOrControl': isMac ? '⌘ Cmd' : 'Ctrl',
    'Space': 'Space',
  };

  return hotkey.split('+').map(k => displayMap[k] || k).join(' + ');
}

type TabType = 'hold' | 'double_tap' | 'toggle';

export function HotkeySettings() {
  const { settings, updateSettings } = useSettings();
  const [activeTab, setActiveTab] = useState<TabType>('hold');
  // 是否显示自定义下拉框
  const [showCustomSelect, setShowCustomSelect] = useState(false);

  // 初始化 activeTab
  useEffect(() => {
    if (settings?.hotkeys.pushToTalkMode) {
      setActiveTab(settings.hotkeys.pushToTalkMode);
    }
  }, [settings?.hotkeys.pushToTalkMode]);

  if (!settings) return null;

  const currentMode = settings.hotkeys.pushToTalkMode;
  const currentKey = settings.hotkeys.pushToTalk;

  // 判断当前是否是"自定义"状态
  // 即：当前模式匹配 activeTab，但当前按键不在推荐列表中
  const isCustomActive = (() => {
    if (currentMode !== activeTab) return false;
    let presets: HotkeyPreset[] = [];
    if (activeTab === 'hold') presets = HOLD_PRESETS;
    else if (activeTab === 'double_tap') presets = DOUBLE_TAP_PRESETS;
    else presets = TOGGLE_PRESETS;
    
    return !presets.some(p => p.hotkey === currentKey);
  })();

  const handlePresetSelect = (preset: HotkeyPreset) => {
    setShowCustomSelect(false);
    updateSettings({
      hotkeys: {
        ...settings.hotkeys,
        pushToTalk: preset.hotkey,
        pushToTalkMode: preset.mode,
        holdThresholdMs: 0, // 重置为默认
        // 确保切换到双击模式时有默认值
        doubleTapIntervalMs: preset.mode === 'double_tap' 
          ? (settings.hotkeys.doubleTapIntervalMs || 500) 
          : settings.hotkeys.doubleTapIntervalMs,
      }
    });
  };

  const handleCustomSelect = (value: string) => {
    updateSettings({
      hotkeys: {
        ...settings.hotkeys,
        pushToTalk: value,
        pushToTalkMode: activeTab,
        // 确保切换到双击模式时有默认值
        doubleTapIntervalMs: activeTab === 'double_tap' 
          ? (settings.hotkeys.doubleTapIntervalMs || 500) 
          : settings.hotkeys.doubleTapIntervalMs,
      }
    });
  };

  const tabs = [
    { id: 'hold' as const, label: '按住说话', icon: <Mic className="w-4 h-4" /> },
    { id: 'double_tap' as const, label: '双击切换', icon: <MousePointerClick className="w-4 h-4" /> },
    { id: 'toggle' as const, label: '组合键切换', icon: <Keyboard className="w-4 h-4" /> },
  ];

  // 获取当前 Tab 对应的数据
  const getTabData = () => {
    switch (activeTab) {
      case 'hold':
        return {
          presets: HOLD_PRESETS,
          customOptions: CUSTOM_HOLD_KEYS,
          description: '按住按键说话，松开即结束。最适合高频短语输入。'
        };
      case 'double_tap':
        return {
          presets: DOUBLE_TAP_PRESETS,
          customOptions: CUSTOM_DOUBLE_KEYS,
          description: '双击修饰键（如 Alt）开始录音，再次双击结束。无需长按，也不占用组合键。'
        };
      case 'toggle':
        return {
          presets: TOGGLE_PRESETS,
          customOptions: CUSTOM_TOGGLE_KEYS,
          description: '按下组合键开始，再次按下结束。适合长语音输入。'
        };
    }
  };

  const { presets, customOptions, description } = getTabData();

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">快捷键设置</h1>
      </div>

      {/* 顶部状态栏 - 醒目展示当前设置 */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/10 p-6">
        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
              {currentMode === 'hold' && <Mic className="w-6 h-6 text-primary" />}
              {currentMode === 'double_tap' && <MousePointerClick className="w-6 h-6 text-primary" />}
              {currentMode === 'toggle' && <Keyboard className="w-6 h-6 text-primary" />}
            </div>
            <div>
              <div className="text-sm font-medium text-muted-foreground mb-1">当前触发方式</div>
              <div className="flex items-center gap-3">
                <span className="text-xl font-bold text-foreground">
                  {currentMode === 'hold' ? '按住说话' : currentMode === 'double_tap' ? '双击切换' : '组合键切换'}
                </span>
                <div className="h-6 w-px bg-border/50" />
                <kbd className="px-3 py-1 rounded-md bg-background/50 border border-border shadow-sm font-mono text-sm font-semibold">
                  {getKeyDisplayName(currentKey)}
                </kbd>
              </div>
            </div>
          </div>
          {/* 装饰背景 */}
          <div className="absolute right-0 top-0 -mt-4 -mr-4 h-32 w-32 bg-primary/5 rounded-full blur-3xl" />
        </div>
      </div>

      {/* Tab 导航 */}
      <div className="flex p-1 bg-muted/30 rounded-xl border border-border/50">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setShowCustomSelect(false);
            }}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition-all duration-200",
              activeTab === tab.id
                ? "bg-background text-foreground shadow-sm ring-1 ring-border/50"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 内容区 */}
      <div className="space-y-6">
        <div className="text-sm text-muted-foreground px-1">
          {description}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 推荐选项 1 & 2 */}
          {presets.map((preset) => {
            const isActive = currentKey === preset.hotkey && currentMode === preset.mode;
            return (
              <button
                key={preset.id}
                onClick={() => handlePresetSelect(preset)}
                className={cn(
                  "relative flex flex-col items-start p-4 rounded-xl border text-left transition-all duration-200 h-full",
                  isActive 
                    ? "border-primary bg-primary/5 ring-1 ring-primary/20" 
                    : "border-border hover:border-primary/50 hover:bg-muted/30"
                )}
              >
                {isActive && (
                  <div className="absolute top-3 right-3 text-primary">
                    <Check className="w-4 h-4" />
                  </div>
                )}
                {preset.recommended && (
                  <span className="mb-3 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                    推荐
                  </span>
                )}
                <div className={cn("font-semibold mb-1", !preset.recommended && "mt-7")}>
                  {preset.name}
                </div>
                <div className="text-xs text-muted-foreground mb-3 leading-relaxed flex-grow">
                  {preset.description}
                </div>
                <kbd className="px-2 py-1 rounded bg-muted text-xs font-mono border border-border/50">
                  {getKeyDisplayName(preset.hotkey)}
                </kbd>
              </button>
            );
          })}

          {/* 自定义选项 */}
          <div 
            className={cn(
              "relative flex flex-col p-4 rounded-xl border text-left transition-all duration-200 h-full",
              isCustomActive || showCustomSelect
                ? "border-primary bg-primary/5 ring-1 ring-primary/20" 
                : "border-dashed border-border hover:border-primary/50 hover:bg-muted/30"
            )}
            onClick={() => setShowCustomSelect(true)}
          >
             {isCustomActive && (
                <div className="absolute top-3 right-3 text-primary">
                  <Check className="w-4 h-4" />
                </div>
              )}
            <div className="mt-7 font-semibold mb-1 flex items-center gap-2">
              <Settings2 className="w-4 h-4" />
              自定义按键
            </div>
            <div className="text-xs text-muted-foreground mb-3 leading-relaxed flex-grow">
              选择其他适合你的按键配置
            </div>
            
            {(showCustomSelect || isCustomActive) ? (
              <div onClick={e => e.stopPropagation()}>
                <Select
                  value={isCustomActive ? currentKey : ''}
                  onValueChange={handleCustomSelect}
                  placeholder="选择按键..."
                  options={customOptions}
                />
              </div>
            ) : (
              <button 
                className="text-xs font-medium text-primary hover:underline text-left mt-auto"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowCustomSelect(true);
                }}
              >
                点击配置 &rarr;
              </button>
            )}
          </div>
        </div>

        {/* 底部高级设置区域 - 仅在对应模式下显示 */}
        <AnimatePresence mode="wait">
          {activeTab === 'hold' && currentMode === 'hold' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              <SettingsSection title="高级设置" icon={<Settings2 className="w-4 h-4" />}>
                <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-card">
                  <div>
                    <div className="font-medium">按住触发延迟</div>
                    <div className="text-sm text-muted-foreground">
                      按住多久后开始录音（0ms 表示立即开始）
                    </div>
                  </div>
                  <Select
                    value={String(settings.hotkeys.holdThresholdMs)}
                    onValueChange={(value) =>
                      updateSettings({
                        hotkeys: { ...settings.hotkeys, holdThresholdMs: Number(value) },
                      })
                    }
                    options={[
                      { value: '0', label: '立即 (0ms)' },
                      { value: '100', label: '100ms' },
                      { value: '200', label: '200ms' },
                      { value: '300', label: '300ms' },
                    ]}
                  />
                </div>
              </SettingsSection>
            </motion.div>
          )}

          {activeTab === 'double_tap' && currentMode === 'double_tap' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              <SettingsSection title="高级设置" icon={<Settings2 className="w-4 h-4" />}>
                <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-card">
                  <div>
                    <div className="font-medium">双击间隔灵敏度</div>
                    <div className="text-sm text-muted-foreground">
                      两次按键间隔小于该时间视为双击
                    </div>
                  </div>
                  <Select
                    value={String(settings.hotkeys.doubleTapIntervalMs ?? 500)}
                    onValueChange={(value) =>
                      updateSettings({
                        hotkeys: { ...settings.hotkeys, doubleTapIntervalMs: Number(value) },
                      })
                    }
                    options={[
                      { value: '200', label: '极快 (200ms)' },
                      { value: '300', label: '快 (300ms)' },
                      { value: '500', label: '标准 (500ms)' },
                      { value: '800', label: '慢 (800ms)' },
                      { value: '1000', label: '很慢 (1s)' },
                    ]}
                  />
                </div>
              </SettingsSection>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
