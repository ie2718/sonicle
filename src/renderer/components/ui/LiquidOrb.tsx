/**
 * 液态球体组件
 * 核心视觉元素，展示液态玻璃质感
 */
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';
import type { AppStatus } from '@shared/types';

interface LiquidOrbProps {
  status: AppStatus;
  audioLevel?: number;
  size?: number;
  className?: string;
}

export function LiquidOrb({ status, audioLevel = 0, size = 100, className }: LiquidOrbProps) {
  // 根据状态定义颜色
  const colors = {
    idle: {
      core: 'from-slate-400 via-slate-500 to-slate-600',
      glow: 'rgba(148, 163, 184, 0.3)',
      pulse: 'rgba(148, 163, 184, 0.2)',
    },
    listening: {
      core: 'from-violet-400 via-purple-500 to-indigo-600',
      glow: 'rgba(139, 92, 246, 0.5)',
      pulse: 'rgba(139, 92, 246, 0.3)',
    },
    processing: {
      core: 'from-blue-400 via-cyan-500 to-teal-500',
      glow: 'rgba(59, 130, 246, 0.5)',
      pulse: 'rgba(59, 130, 246, 0.3)',
    },
    success: {
      core: 'from-emerald-400 via-green-500 to-teal-500',
      glow: 'rgba(16, 185, 129, 0.5)',
      pulse: 'rgba(16, 185, 129, 0.3)',
    },
    error: {
      core: 'from-red-400 via-rose-500 to-pink-500',
      glow: 'rgba(239, 68, 68, 0.5)',
      pulse: 'rgba(239, 68, 68, 0.3)',
    },
  };

  const currentColors = colors[status];

  // 动画变体
  const orbVariants = {
    idle: {
      scale: [1, 1.02, 1],
      transition: {
        duration: 3,
        repeat: Infinity,
        ease: 'easeInOut',
      },
    },
    listening: {
      scale: [1, 1 + audioLevel * 0.15, 1],
      transition: {
        duration: 0.3,
        repeat: Infinity,
        ease: 'easeOut',
      },
    },
    processing: {
      scale: [1, 1.05, 1],
      rotate: [0, 360],
      transition: {
        scale: {
          duration: 1,
          repeat: Infinity,
          ease: 'easeInOut',
        },
        rotate: {
          duration: 2,
          repeat: Infinity,
          ease: 'linear',
        },
      },
    },
    success: {
      scale: [1, 1.1, 0.9, 1],
      transition: {
        duration: 0.5,
        ease: 'easeOut',
      },
    },
    error: {
      x: [-2, 2, -2, 2, 0],
      transition: {
        duration: 0.3,
      },
    },
  };

  return (
    <div 
      className={cn("relative", className)}
      style={{ width: size, height: size }}
    >
      {/* 外层脉冲光环 */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          background: `radial-gradient(circle, ${currentColors.pulse} 0%, transparent 70%)`,
        }}
        animate={{
          scale: status === 'listening' ? [1, 1.5, 1] : [1, 1.2, 1],
          opacity: status === 'listening' ? [0.5, 0, 0.5] : [0.3, 0, 0.3],
        }}
        transition={{
          duration: status === 'listening' ? 1 : 2,
          repeat: Infinity,
          ease: 'easeOut',
        }}
      />

      {/* 第二层脉冲 */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          background: `radial-gradient(circle, ${currentColors.glow} 0%, transparent 60%)`,
        }}
        animate={{
          scale: [1, 1.3, 1],
          opacity: [0.4, 0, 0.4],
        }}
        transition={{
          duration: 1.5,
          repeat: Infinity,
          ease: 'easeOut',
          delay: 0.5,
        }}
      />

      {/* 主体球体 */}
      <motion.div
        className={cn(
          "absolute inset-[10%] rounded-full",
          "bg-gradient-to-br",
          currentColors.core
        )}
        style={{
          boxShadow: `
            0 0 ${20 + audioLevel * 30}px ${currentColors.glow},
            0 0 ${40 + audioLevel * 60}px ${currentColors.pulse},
            inset 0 -10px 30px rgba(0, 0, 0, 0.3),
            inset 0 10px 30px rgba(255, 255, 255, 0.2)
          `,
        }}
        variants={orbVariants}
        animate={status}
      >
        {/* 高光 */}
        <div 
          className="absolute top-[15%] left-[20%] w-[30%] h-[20%] rounded-full"
          style={{
            background: 'linear-gradient(135deg, rgba(255,255,255,0.6) 0%, transparent 100%)',
            filter: 'blur(4px)',
          }}
        />

        {/* 次高光 */}
        <div 
          className="absolute top-[25%] left-[50%] w-[15%] h-[10%] rounded-full"
          style={{
            background: 'linear-gradient(135deg, rgba(255,255,255,0.3) 0%, transparent 100%)',
            filter: 'blur(2px)',
          }}
        />
      </motion.div>

      {/* 液态流动效果 */}
      {status === 'listening' && (
        <motion.div
          className="absolute inset-[15%] rounded-full opacity-50"
          style={{
            background: `conic-gradient(from 0deg, transparent, ${currentColors.glow}, transparent)`,
          }}
          animate={{
            rotate: 360,
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: 'linear',
          }}
        />
      )}

      {/* 处理中的旋转指示器 */}
      {status === 'processing' && (
        <motion.div
          className="absolute inset-[5%] rounded-full border-2 border-transparent"
          style={{
            borderTopColor: currentColors.glow,
            borderRightColor: currentColors.glow,
          }}
          animate={{
            rotate: 360,
          }}
          transition={{
            duration: 1,
            repeat: Infinity,
            ease: 'linear',
          }}
        />
      )}
    </div>
  );
}




