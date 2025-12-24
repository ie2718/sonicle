/**
 * Ollama 服务（本地 LLM）
 * - 检测是否可用
 * - 获取本地已安装模型列表
 * - 生成内容（用于“是否需要 AI + 回复”）
 */
import { SettingsService } from './SettingsService';

export interface OllamaModelInfo {
  name: string;
  size?: number;
  modifiedAt?: string;
  digest?: string;
  details?: {
    family?: string;
    parameter_size?: string;
    quantization_level?: string;
    format?: string;
  };
}

export interface OllamaCheckResult {
  available: boolean;
  version?: string;
  error?: string;
}

export interface OllamaDecisionResult {
  needAI: boolean;
  title?: string;
  content: string;
  model: string;
}

function normalizeBaseUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return 'http://127.0.0.1:11434';
  if (!/^https?:\/\//i.test(trimmed)) return `http://${trimmed}`;
  return trimmed.replace(/\/+$/, '');
}

async function fetchJson<T>(url: string, init: RequestInit, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(1000, timeoutMs));
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} ${res.statusText}${text ? ` - ${text.slice(0, 200)}` : ''}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

function extractFirstJsonObject(text: string): unknown | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  // 直接尝试
  try {
    return JSON.parse(trimmed);
  } catch {}
  // 提取首个 { ... }（贪婪度控制）
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {}
  }
  return null;
}

export class OllamaService {
  private static instance: OllamaService;
  private settingsService: SettingsService;

  private constructor() {
    this.settingsService = SettingsService.getInstance();
  }

  static getInstance(): OllamaService {
    if (!OllamaService.instance) {
      OllamaService.instance = new OllamaService();
    }
    return OllamaService.instance;
  }

  private getBaseUrl(): string {
    const { ai } = this.settingsService.getSettings();
    return normalizeBaseUrl(ai.ollama.baseUrl);
  }

  private getTimeoutMs(): number {
    const { ai } = this.settingsService.getSettings();
    const t = ai.ollama.timeoutMs;
    return Number.isFinite(t) && t >= 1000 && t <= 120000 ? t : 12000;
  }

  async check(): Promise<OllamaCheckResult> {
    const baseUrl = this.getBaseUrl();
    const timeoutMs = this.getTimeoutMs();
    try {
      const data = await fetchJson<{ version?: string }>(`${baseUrl}/api/version`, { method: 'GET' }, timeoutMs);
      return { available: true, version: data.version };
    } catch (error) {
      return { available: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  async listModels(): Promise<OllamaModelInfo[]> {
    const baseUrl = this.getBaseUrl();
    const timeoutMs = this.getTimeoutMs();
    const data = await fetchJson<{ models?: Array<any> }>(`${baseUrl}/api/tags`, { method: 'GET' }, timeoutMs);
    const models = Array.isArray(data.models) ? data.models : [];
    return models
      .map((m) => ({
        name: typeof m?.name === 'string' ? m.name : '',
        size: typeof m?.size === 'number' ? m.size : undefined,
        modifiedAt: typeof m?.modified_at === 'string' ? m.modified_at : undefined,
        digest: typeof m?.digest === 'string' ? m.digest : undefined,
        details: typeof m?.details === 'object' && m.details
          ? {
              family: typeof m.details.family === 'string' ? m.details.family : undefined,
              parameter_size: typeof m.details.parameter_size === 'string' ? m.details.parameter_size : undefined,
              quantization_level: typeof m.details.quantization_level === 'string' ? m.details.quantization_level : undefined,
              format: typeof m.details.format === 'string' ? m.details.format : undefined,
            }
          : undefined,
      }))
      .filter((m) => m.name);
  }

  /**
   * 一次调用：判断是否需要 AI（needAI）并在需要时给出回复内容。
   * 设计目标：
   * - needAI=false: 代表更像听写/随口短语，走“粘贴输入”
   * - needAI=true: 代表更像问答/总结/写作/推理，触发 HUD 弹窗
   */
  async decideAndAnswer(input: string): Promise<OllamaDecisionResult> {
    const settings = this.settingsService.getSettings();
    const baseUrl = normalizeBaseUrl(settings.ai.ollama.baseUrl);
    const timeoutMs = this.getTimeoutMs();
    const model = settings.ai.ollama.model.trim();
    if (!model) {
      return { needAI: false, content: '', model: '' };
    }

    const system = [
      '你是一个桌面语音助手的 AI 决策与回答引擎。',
      '任务：根据用户的语音转文字 input，判断是否需要使用 AI（needAI）。',
      '如果 needAI=true，则给出简洁、直接、对用户有用的回答 content（中文优先）。',
      '',
      '规则：',
      '- 如果 input 更像“听写/要粘贴到当前输入框”的内容（例如口述一句话、片段、很短的词组、没有问句/需求），needAI=false。',
      '- 如果 input 是提问、解释、总结、写作、翻译、方案建议、代码/技术问题等，needAI=true。',
      '- 只输出严格 JSON，不要任何多余文本。',
      '',
      '输出 JSON schema：',
      '{"needAI": boolean, "title": string, "content": string}',
    ].join('\n');

    const payload = {
      model,
      stream: false,
      system,
      prompt: `input: ${input}`,
      options: { temperature: 0.2 },
    };

    const resp = await fetchJson<{ response?: string }>(
      `${baseUrl}/api/generate`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      },
      timeoutMs
    );

    const raw = typeof resp.response === 'string' ? resp.response : '';
    const parsed = extractFirstJsonObject(raw);
    const obj = typeof parsed === 'object' && parsed ? (parsed as any) : null;

    const needAI = !!obj?.needAI;
    const title = typeof obj?.title === 'string' ? obj.title.trim() : undefined;
    const content = typeof obj?.content === 'string' ? obj.content.trim() : '';

    return {
      needAI,
      title: title || undefined,
      content,
      model,
    };
  }

  /**
   * 通用生成文本接口
   */
  async generate(prompt: string, customTimeoutMs?: number): Promise<string> {
    const settings = this.settingsService.getSettings();
    const baseUrl = normalizeBaseUrl(settings.ai.ollama.baseUrl);
    const timeoutMs = customTimeoutMs ?? this.getTimeoutMs();
    const model = settings.ai.ollama.model.trim();
    if (!model) {
      throw new Error('未配置 Ollama 模型');
    }

    const payload = {
      model,
      stream: false,
      prompt,
      options: { temperature: 0.7 },
    };

    const resp = await fetchJson<{ response?: string }>(
      `${baseUrl}/api/generate`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      },
      timeoutMs
    );

    return typeof resp.response === 'string' ? resp.response : '';
  }
}



