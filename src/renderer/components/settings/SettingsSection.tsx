/**
 * 设置区块组件
 */
import type { ReactNode } from 'react';

export interface SettingsSectionProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  children: ReactNode;
}

export function SettingsSection({ title, description, icon, children }: SettingsSectionProps) {
  return (
    <section className="rounded-2xl border border-border bg-card/50 overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-4 border-b border-border bg-muted/30">
        {icon && <span className="text-muted-foreground">{icon}</span>}
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description && (
            <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
          )}
        </div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}




