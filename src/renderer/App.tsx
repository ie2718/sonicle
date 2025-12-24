import { useEffect } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { HudPage } from './pages/HudPage';
import { SettingsPage } from './pages/SettingsPage';
import { EditorPage } from './pages/EditorPage';
import { useSettings } from './hooks/useSonicle';

/**
 * 应用根组件
 * 根据路由渲染不同的页面
 */
export default function App() {
  const { settings } = useSettings();
  const navigate = useNavigate();

  // 监听主进程导航事件
  useEffect(() => {
    const unsubscribe = window.sonicle.onNavigate((route: string) => {
      navigate(route);
    });
    return unsubscribe;
  }, [navigate]);

  // 主题切换逻辑
  useEffect(() => {
    const root = window.document.documentElement;
    const theme = settings?.general.theme || 'system';

    const applyTheme = (t: 'light' | 'dark') => {
      root.classList.remove('light', 'dark');
      root.classList.add(t);
    };

    if (theme === 'system') {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      applyTheme(media.matches ? 'dark' : 'light');

      const listener = (e: MediaQueryListEvent) => {
        applyTheme(e.matches ? 'dark' : 'light');
      };
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    } else {
      applyTheme(theme);
    }
  }, [settings?.general.theme]);

  return (
    <Routes>
      <Route path="/hud" element={<HudPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/editor" element={<EditorPage />} />
      <Route path="*" element={<SettingsPage />} />
    </Routes>
  );
}




