/**
 * 指令设置组件
 */
import { useState } from 'react';
import { useSettings } from '../../hooks/useSonicle';
import { SettingsSection } from './SettingsSection';
import { Switch } from '../ui/Switch';
import { 
  Terminal, 
  Plus, 
  Trash2, 
  Edit2, 
  Monitor, 
  Zap,
  X
} from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Command, CommandType } from '@shared/types';

const commandTypeIcons: Record<CommandType, React.ReactNode> = {
  app_launch: <Monitor className="w-4 h-4" />,
  system_control: <Zap className="w-4 h-4" />,
  custom: <Terminal className="w-4 h-4" />,
};

const commandTypeLabels: Record<CommandType, string> = {
  app_launch: '启动应用',
  system_control: '系统控制',
  custom: '自定义',
};

export function CommandSettings() {
  const { settings, updateSettings } = useSettings();
  const [editingCommand, setEditingCommand] = useState<Command | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);

  if (!settings) return null;

  const toggleCommand = (id: string, enabled: boolean) => {
    const updatedCommands = settings.commands.map((cmd) =>
      cmd.id === id ? { ...cmd, enabled } : cmd
    );
    updateSettings({ commands: updatedCommands });
  };

  const deleteCommand = (id: string) => {
    const updatedCommands = settings.commands.filter((cmd) => cmd.id !== id);
    updateSettings({ commands: updatedCommands });
  };

  const saveCommand = (command: Command) => {
    let updatedCommands: Command[];
    
    if (isAddingNew) {
      updatedCommands = [...settings.commands, command];
    } else {
      updatedCommands = settings.commands.map((cmd) =>
        cmd.id === command.id ? command : cmd
      );
    }
    
    updateSettings({ commands: updatedCommands });
    setEditingCommand(null);
    setIsAddingNew(false);
  };

  return (
    <div className="space-y-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold mb-2">指令管理</h1>
      </div>

      {/* 添加新指令按钮 */}
      <button
        onClick={() => {
          setIsAddingNew(true);
          setEditingCommand({
            id: `cmd_${Date.now()}`,
            name: '',
            keywords: [],
            type: 'app_launch',
            action: '',
            enabled: true,
          });
        }}
        className="w-full p-4 rounded-xl border border-dashed border-border hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center gap-2 text-muted-foreground hover:text-primary"
      >
        <Plus className="w-5 h-5" />
        添加新指令
      </button>

      {/* 指令列表 */}
      <SettingsSection 
        title="已配置指令" 
        icon={<Terminal className="w-4 h-4" />}
      >
        <div className="space-y-3">
          {settings.commands.map((command) => (
            <div
              key={command.id}
              className={cn(
                "p-4 rounded-xl border transition-all",
                command.enabled 
                  ? "border-border bg-card" 
                  : "border-border/50 bg-muted/30 opacity-60"
              )}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div className={cn(
                    "w-10 h-10 rounded-lg flex items-center justify-center",
                    command.enabled ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  )}>
                    {commandTypeIcons[command.type]}
                  </div>
                  <div>
                    <div className="font-medium">{command.name}</div>
                    <div className="text-sm text-muted-foreground mb-2">
                      {commandTypeLabels[command.type]}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {command.keywords.map((keyword, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 text-xs rounded-full bg-muted text-muted-foreground"
                        >
                          {keyword}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setIsAddingNew(false);
                      setEditingCommand(command);
                    }}
                    className="p-2 rounded-lg hover:bg-muted transition-colors"
                  >
                    <Edit2 className="w-4 h-4 text-muted-foreground" />
                  </button>
                  <button
                    onClick={() => deleteCommand(command.id)}
                    className="p-2 rounded-lg hover:bg-destructive/10 hover:text-destructive transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <Switch
                    checked={command.enabled}
                    onCheckedChange={(checked) => toggleCommand(command.id, checked)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </SettingsSection>

      {/* 编辑对话框 */}
      {editingCommand && (
        <CommandEditor
          command={editingCommand}
          onSave={saveCommand}
          onCancel={() => {
            setEditingCommand(null);
            setIsAddingNew(false);
          }}
        />
      )}
    </div>
  );
}

interface CommandEditorProps {
  command: Command;
  onSave: (command: Command) => void;
  onCancel: () => void;
}

function CommandEditor({ command, onSave, onCancel }: CommandEditorProps) {
  const [editedCommand, setEditedCommand] = useState(command);
  const [keywordsInput, setKeywordsInput] = useState(command.keywords.join(', '));

  const handleSave = () => {
    const keywords = keywordsInput
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 0);
    
    onSave({ ...editedCommand, keywords });
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center">
      <div className="w-full max-w-md bg-card rounded-2xl shadow-2xl p-6 m-4">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold">
            {command.name ? '编辑指令' : '添加指令'}
          </h2>
          <button
            onClick={onCancel}
            className="p-2 rounded-lg hover:bg-muted transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* 指令名称 */}
          <div>
            <label className="block text-sm font-medium mb-1.5">指令名称</label>
            <input
              type="text"
              value={editedCommand.name}
              onChange={(e) => setEditedCommand({ ...editedCommand, name: e.target.value })}
              placeholder="例如：打开浏览器"
              className="w-full px-4 py-2.5 rounded-xl bg-muted border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
            />
          </div>

          {/* 触发关键词 */}
          <div>
            <label className="block text-sm font-medium mb-1.5">触发关键词</label>
            <input
              type="text"
              value={keywordsInput}
              onChange={(e) => setKeywordsInput(e.target.value)}
              placeholder="多个关键词用逗号分隔"
              className="w-full px-4 py-2.5 rounded-xl bg-muted border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
            />
            <p className="text-xs text-muted-foreground mt-1">
              例如：打开浏览器, 浏览器, browser
            </p>
          </div>

          {/* 指令类型 */}
          <div>
            <label className="block text-sm font-medium mb-1.5">指令类型</label>
            <div className="grid grid-cols-3 gap-2">
              {(['app_launch', 'system_control', 'custom'] as CommandType[]).map((type) => (
                <button
                  key={type}
                  onClick={() => setEditedCommand({ ...editedCommand, type })}
                  className={cn(
                    "p-3 rounded-xl border transition-all flex flex-col items-center gap-1",
                    editedCommand.type === type
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-muted-foreground"
                  )}
                >
                  {commandTypeIcons[type]}
                  <span className="text-xs">{commandTypeLabels[type]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 执行动作 */}
          <div>
            <label className="block text-sm font-medium mb-1.5">执行动作</label>
            <input
              type="text"
              value={editedCommand.action}
              onChange={(e) => setEditedCommand({ ...editedCommand, action: e.target.value })}
              placeholder={
                editedCommand.type === 'app_launch' 
                  ? "应用名称或路径" 
                  : editedCommand.type === 'system_control'
                  ? "系统操作（如 mute, screenshot）"
                  : "自定义命令"
              }
              className="w-full px-4 py-2.5 rounded-xl bg-muted border border-border focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
            />
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex gap-3 mt-6">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-xl border border-border hover:bg-muted transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            disabled={!editedCommand.name || !keywordsInput}
            className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}




