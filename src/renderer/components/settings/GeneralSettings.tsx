/**
 * 通用设置组件
 */
import { useSettings } from '../../hooks/useSonicle';
import { Switch } from '../ui/Switch';
import { Select } from '../ui/Select';
import { SettingsSection } from './SettingsSection';
import { Monitor, Globe, Bell, Palette } from 'lucide-react';

export function GeneralSettings() {
  const { settings, updateSettings } = useSettings();

  if (!settings) return null;

  return (
    <div className="space-y-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold mb-2">通用设置</h1>
      </div>

      <SettingsSection 
        title="启动" 
        icon={<Monitor className="w-4 h-4" />}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">开机自启动</div>
              <div className="text-sm text-muted-foreground">登录系统时自动启动 Sonicle</div>
            </div>
            <Switch
              checked={settings.general.launchAtStartup}
              onCheckedChange={(checked) => 
                updateSettings({ general: { ...settings.general, launchAtStartup: checked } })
              }
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">最小化到托盘</div>
              <div className="text-sm text-muted-foreground">关闭窗口时保持后台运行</div>
            </div>
            <Switch
              checked={settings.general.minimizeToTray}
              onCheckedChange={(checked) => 
                updateSettings({ general: { ...settings.general, minimizeToTray: checked } })
              }
            />
          </div>

        </div>
      </SettingsSection>

      <SettingsSection 
        title="语言" 
        icon={<Globe className="w-4 h-4" />}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="font-medium">界面语言</div>
            <div className="text-sm text-muted-foreground">选择应用界面的显示语言</div>
          </div>
          <Select
            value={settings.general.language}
            onValueChange={(value) =>
              updateSettings({ general: { ...settings.general, language: value as 'zh-CN' | 'en-US' } })
            }
            options={[
              { value: 'zh-CN', label: '简体中文' },
              { value: 'en-US', label: 'English' },
            ]}
          />
        </div>
      </SettingsSection>

      <SettingsSection 
        title="HUD 设置" 
        icon={<Palette className="w-4 h-4" />}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">动效样式</div>
              <div className="text-sm text-muted-foreground">选择录音时 HUD 的动态效果</div>
            </div>
            <Select
              value={settings.hud.style}
              onValueChange={(value) =>
                updateSettings({ hud: { ...settings.hud, style: value as any } })
              }
              options={[
                { value: 'orb', label: '液态球' },
                { value: 'rings', label: '脉冲环' },
                { value: 'bars', label: '均衡器' },
                { value: 'minimal', label: '极简点' },
              ]}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">动效大小</div>
              <div className="text-sm text-muted-foreground">调整 HUD 动效的缩放比例</div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-xs text-muted-foreground w-12 text-right">
                {Math.round((settings.hud.effectScale ?? 1) * 100)}%
              </div>
              <input
                type="range"
                min={70}
                max={140}
                step={5}
                value={Math.round((settings.hud.effectScale ?? 1) * 100)}
                onChange={(e) => {
                  const scale = Number(e.target.value) / 100;
                  updateSettings({ hud: { ...settings.hud, effectScale: scale } });
                }}
                className="w-40"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">HUD 位置</div>
              <div className="text-sm text-muted-foreground">语音反馈窗口的显示位置（选择"自定义"后可拖拽调整）</div>
            </div>
            <Select
              value={settings.hud.position}
              onValueChange={(value) =>
                updateSettings({ hud: { ...settings.hud, position: value as any } })
              }
              options={[
                { value: 'cursor', label: '跟随鼠标' },
                { value: 'center', label: '屏幕中央' },
                { value: 'top', label: '顶部居中' },
                { value: 'bottom', label: '底部居中' },
                { value: 'top-right', label: '右上角' },
                { value: 'bottom-right', label: '右下角' },
                { value: 'top-left', label: '左上角' },
                { value: 'bottom-left', label: '左下角' },
                { value: 'custom', label: '自定义位置' },
              ]}
            />
          </div>

          {settings.hud.position === 'custom' && (
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">自定义位置</div>
                <div className="text-sm text-muted-foreground">
                  {settings.hud.customX !== undefined && settings.hud.customY !== undefined
                    ? `已保存位置: (${settings.hud.customX}, ${settings.hud.customY})`
                    : '启动录音后拖拽 HUD 窗口到期望位置'}
                </div>
              </div>
              <button
                onClick={() => updateSettings({ hud: { ...settings.hud, customX: undefined, customY: undefined } })}
                className="px-3 py-1.5 text-xs rounded-lg bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
              >
                重置位置
              </button>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">显示识别文字</div>
              <div className="text-sm text-muted-foreground">在 HUD 中显示实时识别的文字</div>
            </div>
            <Switch
              checked={settings.hud.showText}
              onCheckedChange={(checked) => 
                updateSettings({ hud: { ...settings.hud, showText: checked } })
              }
            />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection 
        title="历史记录" 
        icon={<Bell className="w-4 h-4" />}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">保存历史记录</div>
              <div className="text-sm text-muted-foreground">记录所有语音识别结果</div>
            </div>
            <Switch
              checked={settings.history.enabled}
              onCheckedChange={(checked) => 
                updateSettings({ history: { ...settings.history, enabled: checked } })
              }
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">保存音频文件</div>
              <div className="text-sm text-muted-foreground">同时保存原始录音（占用更多空间）</div>
            </div>
            <Switch
              checked={settings.history.saveAudio}
              onCheckedChange={(checked) => 
                updateSettings({ history: { ...settings.history, saveAudio: checked } })
              }
              disabled={!settings.history.enabled}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">保留天数</div>
              <div className="text-sm text-muted-foreground">自动清理超过指定天数的记录</div>
            </div>
            <Select
              value={String(settings.history.retentionDays)}
              onValueChange={(value) => 
                updateSettings({ history: { ...settings.history, retentionDays: Number(value) } })
              }
              options={[
                { value: '3', label: '3 天' },
                { value: '7', label: '7 天' },
                { value: '14', label: '14 天' },
                { value: '30', label: '30 天' },
                { value: '90', label: '90 天' },
              ]}
              disabled={!settings.history.enabled}
            />
          </div>
        </div>
      </SettingsSection>
    </div>
  );
}

