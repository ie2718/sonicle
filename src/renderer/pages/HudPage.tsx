/**
 * HUD 悬浮窗页面
 * 液态玻璃质感的语音识别反馈窗口
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStatus, useSettings } from '../hooks/useSonicle';
import { LiquidOrb } from '../components/ui/LiquidOrb';
import { cn } from '../lib/utils';

export function HudPage() {
  const { status, isRecording, isDictationMode, currentText } = useAppStatus();
  const { settings } = useSettings();
  const [audioLevel, setAudioLevel] = useState(0);
  const targetLevelRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const hudStyle = settings?.hud.style ?? 'orb';
  const effectScale = settings?.hud.effectScale ?? 1;

  const barCount = hudStyle === 'bars' ? 9 : 5;
  const bars = useMemo(() => Array.from({ length: barCount }, (_, i) => i), [barCount]);

  // 模拟音频电平变化（实际应从主进程获取）：做成更平滑的动画
  useEffect(() => {
    if (!isRecording) {
      setAudioLevel(0);
      targetLevelRef.current = 0;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      return;
    }

    const interval = setInterval(() => {
      targetLevelRef.current = Math.random() * 0.85 + 0.15;
    }, 120);

    const tick = () => {
      setAudioLevel((prev) => {
        const t = targetLevelRef.current;
        // lerp: 更丝滑
        return prev + (t - prev) * 0.18;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      clearInterval(interval);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [isRecording]);

  // 设置 body 为 HUD 模式
  useEffect(() => {
    document.body.classList.add('hud-mode');
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    return () => {
      document.body.classList.remove('hud-mode');
    };
  }, []);

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center select-none overflow-visible" style={{ background: 'transparent' }}>
      
      {/* 主容器 (Orb) */}
      <AnimatePresence>
        <motion.div
          key="orb-container"
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ 
            opacity: 1, 
            scale: 1, 
            y: 0 
          }}
          exit={{ opacity: 0, scale: 0.8, y: -20, transition: { duration: 0.2 } }}
          transition={{ type: 'spring', damping: 20, stiffness: 300 }}
          className="flex flex-col items-center justify-center gap-4 overflow-visible"
        >
          {/* 动效主体 */}
          <div className="overflow-visible" style={{ transform: `scale(${effectScale})` }}>
            {hudStyle === 'orb' && (
              <LiquidOrb status={status} audioLevel={audioLevel} size={120} />
            )}

            {hudStyle === 'rings' && (
              <div className="relative w-[140px] h-[140px] overflow-visible">
                <motion.div
                  className="absolute inset-0 rounded-full border border-violet-400/40"
                  animate={{
                    scale: isRecording ? 1 + audioLevel * 0.25 : 1,
                    opacity: isRecording ? 0.25 + audioLevel * 0.35 : 0.15,
                  }}
                  transition={{ duration: 0.12 }}
                />
                <motion.div
                  className="absolute inset-4 rounded-full border border-indigo-300/40"
                  animate={{
                    scale: isRecording ? 1 + audioLevel * 0.18 : 1,
                    opacity: isRecording ? 0.25 + audioLevel * 0.35 : 0.15,
                  }}
                  transition={{ duration: 0.12 }}
                />
                <div className="absolute inset-[38px]">
                  <LiquidOrb status={status} audioLevel={audioLevel} size={64} />
                </div>
              </div>
            )}

            {hudStyle === 'minimal' && (
              <motion.div
                className="w-5 h-5 rounded-full bg-violet-400/80"
                animate={{
                  scale: isRecording ? 1 + audioLevel * 0.6 : 1,
                  opacity: isRecording ? 0.6 + audioLevel * 0.4 : 0.35,
                }}
                transition={{ duration: 0.12 }}
              />
            )}
          </div>

          {/* 状态文字 */}
          <AnimatePresence mode="wait">
            <motion.div
              key={status}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="text-center"
            >
              {/* 状态标签 */}
              <div className={cn(
                "text-xs font-medium tracking-wider uppercase mb-2",
                status === 'listening' && "text-violet-400",
                status === 'processing' && "text-blue-400",
                status === 'success' && "text-emerald-400",
                status === 'error' && "text-red-400",
                status === 'idle' && "text-gray-400"
              )}>
                {status === 'listening' && (isDictationMode ? '听写模式' : '正在聆听...')}
                {status === 'processing' && ''}
                {status === 'success' && ''}
                {status === 'error' && '出错了'}
                {status === 'idle' && ''}
              </div>

              {/* 识别文字 */}
              {currentText && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-white/90 text-sm max-w-[280px] line-clamp-3"
                >
                  {currentText}
                </motion.p>
              )}
            </motion.div>
          </AnimatePresence>

          {/* 音频波形指示器 */}
          {(isRecording || hudStyle === 'bars') && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className={cn(hudStyle === 'bars' ? "audio-wave scale-125" : "audio-wave", "overflow-visible")}
            >
              {bars.map((i) => {
                const mid = (barCount - 1) / 2;
                const weight = 1 - Math.abs(i - mid) / (mid || 1);
                const height = 6 + audioLevel * (hudStyle === 'bars' ? 26 : 18) * (0.35 + 0.65 * weight);
                return (
                  <motion.span
                    key={i}
                    animate={{ height }}
                    transition={{ duration: 0.12 }}
                  />
                );
              })}
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

