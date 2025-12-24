import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Sparkles, 
  Download, 
  CheckCircle, 
  ArrowRight, 
  Mic, 
  Keyboard, 
  Zap,
  Cpu,
  Loader2,
  XCircle
} from 'lucide-react';
import { useSettings } from '../hooks/useSonicle';
import { cn } from '../lib/utils';

// 定义引导步骤
type Step = 'welcome' | 'model' | 'ai' | 'complete';

export function SetupGuide({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState<Step>('welcome');
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatus, setDownloadStatus] = useState<'idle' | 'downloading' | 'extracting' | 'completed' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  
  const { settings, updateSettings } = useSettings();

  // 监听下载状态
  useEffect(() => {
    if (step === 'model') {
      const unsub = window.modelAPI.onStateChanged(({ modelId, state }) => {
        // 假设我们只关心默认模型 (sensevoice-onnx)
        if (modelId === 'sensevoice-onnx') {
          if (state.status === 'downloading') {
            setDownloadStatus('downloading');
            setDownloadProgress(state.progress?.percent || 0);
          } else if (state.status === 'extracting') {
            setDownloadStatus('extracting');
            setDownloadProgress(state.progress?.percent || 0);
          } else if (state.status === 'downloaded') {
            setDownloadStatus('completed');
            // 自动进入下一步
            setTimeout(() => setStep('ai'), 1000);
          } else if (state.status === 'error') {
            setDownloadStatus('error');
            setErrorMessage(state.error || '下载失败');
          }
        }
      });
      return unsub;
    }
  }, [step]);

  const handleDownloadModel = async () => {
    setDownloadStatus('downloading');
    setErrorMessage('');
    try {
      // 默认下载 SenseVoice ONNX
      const modelId = 'sensevoice-onnx';
      await updateSettings({
        recognition: { ...settings?.recognition!, modelId, engine: 'sensevoice' }
      });
      const result = await window.modelAPI.downloadModel(modelId);
      if (!result.success) {
        setDownloadStatus('error');
        setErrorMessage(result.error || '下载启动失败');
      }
    } catch (error) {
      setDownloadStatus('error');
      setErrorMessage(String(error));
    }
  };

  const handleSkipAI = () => {
    setStep('complete');
  };

  const handleFinish = () => {
    onComplete();
  };

  const renderContent = () => {
    switch (step) {
      case 'welcome':
        return (
          <div className="text-center space-y-6 max-w-md">
            <div className="w-20 h-20 bg-primary/10 rounded-3xl flex items-center justify-center mx-auto mb-6">
              <Sparkles className="w-10 h-10 text-primary" />
            </div>
            <h1 className="text-3xl font-bold text-gradient">欢迎使用 Sonicle</h1>
            <p className="text-muted-foreground text-lg leading-relaxed">
              下一代桌面语音交互终端。
              <br />
              本地识别、隐私安全、极速响应。
            </p>
            
            <div className="grid grid-cols-3 gap-4 text-sm mt-8">
              <div className="p-4 rounded-xl bg-card border border-border">
                <Mic className="w-6 h-6 text-blue-500 mx-auto mb-2" />
                <div className="font-medium">语音识别</div>
              </div>
              <div className="p-4 rounded-xl bg-card border border-border">
                <Keyboard className="w-6 h-6 text-purple-500 mx-auto mb-2" />
                <div className="font-medium">语音输入</div>
              </div>
              <div className="p-4 rounded-xl bg-card border border-border">
                <Zap className="w-6 h-6 text-amber-500 mx-auto mb-2" />
                <div className="font-medium">快捷指令</div>
              </div>
            </div>

            <button
              onClick={() => setStep('model')}
              className="mt-8 w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-lg hover:bg-primary/90 transition-all flex items-center justify-center gap-2"
            >
              开始配置 <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        );

      case 'model':
        return (
          <div className="text-center space-y-6 max-w-md">
            <div className="w-16 h-16 bg-blue-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Download className="w-8 h-8 text-blue-500" />
            </div>
            <h2 className="text-2xl font-bold">下载语音模型</h2>
            <p className="text-muted-foreground">
              Sonicle 需要下载本地模型以实现离线语音识别。
              <br />
              推荐使用 <strong>SenseVoice</strong> 模型 (约 450MB)。
            </p>

            <div className="p-6 rounded-xl bg-card border border-border mt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-purple-500/10">
                    <Sparkles className="w-5 h-5 text-purple-600" />
                  </div>
                  <div className="text-left">
                    <div className="font-semibold">SenseVoice ONNX</div>
                    <div className="text-xs text-muted-foreground">阿里达摩院 · 高精度 · 多语言</div>
                  </div>
                </div>
                {downloadStatus === 'idle' && (
                  <button
                    onClick={handleDownloadModel}
                    className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
                  >
                    下载
                  </button>
                )}
              </div>

              {downloadStatus !== 'idle' && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className={cn(
                      downloadStatus === 'error' ? 'text-destructive' : 'text-blue-500'
                    )}>
                      {downloadStatus === 'downloading' && '正在下载...'}
                      {downloadStatus === 'extracting' && '正在解压...'}
                      {downloadStatus === 'completed' && '下载完成'}
                      {downloadStatus === 'error' && '下载失败'}
                    </span>
                    <span className="text-muted-foreground">{downloadProgress}%</span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <motion.div
                      className={cn(
                        "h-full rounded-full",
                        downloadStatus === 'error' ? 'bg-destructive' : 'bg-blue-500'
                      )}
                      initial={{ width: 0 }}
                      animate={{ width: `${downloadProgress}%` }}
                    />
                  </div>
                  {errorMessage && (
                    <p className="text-xs text-destructive text-left mt-1">{errorMessage}</p>
                  )}
                </div>
              )}
            </div>
            
            {downloadStatus === 'error' && (
               <button
                 onClick={handleDownloadModel}
                 className="text-sm text-primary hover:underline"
               >
                 重试下载
               </button>
            )}
          </div>
        );

      case 'ai':
        return (
          <div className="text-center space-y-6 max-w-md">
            <div className="w-16 h-16 bg-purple-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Cpu className="w-8 h-8 text-purple-500" />
            </div>
            <h2 className="text-2xl font-bold">配置 AI 助手 (可选)</h2>
            <p className="text-muted-foreground">
              接入 LLM 以获得更强大的文本处理能力（润色、摘要、翻译）。
            </p>

            <div className="grid grid-cols-1 gap-3 mt-4">
              <button 
                className="p-4 rounded-xl border border-border bg-card hover:border-primary/50 hover:bg-muted/50 transition-all text-left flex items-center gap-3"
                onClick={() => {
                   // 简单引导至设置页
                   setStep('complete');
                }}
              >
                <div className="p-2 rounded-lg bg-orange-500/10">
                  <Zap className="w-5 h-5 text-orange-500" />
                </div>
                <div>
                  <div className="font-medium">配置 Ollama / OpenAI / Claude</div>
                  <div className="text-xs text-muted-foreground">稍后在设置中详细配置</div>
                </div>
                <ArrowRight className="w-4 h-4 ml-auto text-muted-foreground" />
              </button>
            </div>

            <button
              onClick={handleSkipAI}
              className="text-sm text-muted-foreground hover:text-foreground mt-4"
            >
              暂时跳过，直接进入
            </button>
          </div>
        );

      case 'complete':
        return (
          <div className="text-center space-y-6 max-w-md">
            <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-10 h-10 text-emerald-500" />
            </div>
            <h2 className="text-3xl font-bold">准备就绪!</h2>
            <p className="text-muted-foreground text-lg">
              您现在可以开始使用 Sonicle 了。
            </p>
            
            <div className="bg-muted/50 rounded-xl p-6 text-left space-y-3">
              <div className="font-medium text-foreground">快速上手:</div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="w-6 h-6 rounded-md bg-background border flex items-center justify-center font-mono text-xs">⌥</span>
                <span>按住 <strong>Option/Alt</strong> 键说话</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="w-6 h-6 rounded-md bg-background border flex items-center justify-center font-mono text-xs">␣</span>
                <span>松开按键，自动识别并输入</span>
              </div>
            </div>

            <button
              onClick={handleFinish}
              className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-lg hover:bg-primary/90 transition-all"
            >
              进入应用
            </button>
          </div>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 backdrop-blur-sm">
      <motion.div
        key={step}
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -20 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-2xl bg-card border border-border shadow-2xl rounded-3xl p-12 flex flex-col items-center"
      >
        {renderContent()}
        
        {/* 步骤指示器 */}
        <div className="flex gap-2 mt-8">
          {['welcome', 'model', 'ai', 'complete'].map((s, i) => (
            <div
              key={s}
              className={cn(
                "w-2 h-2 rounded-full transition-all duration-300",
                s === step ? "w-8 bg-primary" : "bg-muted"
              )}
            />
          ))}
        </div>
      </motion.div>
    </div>
  );
}

