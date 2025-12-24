/**
 * 数据库服务
 * 使用 Better-SQLite3 存储历史记录
 */
import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { DATABASE_NAME } from '../../shared/constants';
import type { HistoryRecord, HistoryQuery, ActionType } from '../../shared/types';

export class DatabaseService {
  private static instance: DatabaseService;
  private db: Database.Database | null = null;
  private status: 'uninitialized' | 'initializing' | 'ready' | 'error' = 'uninitialized';
  private error: Error | null = null;

  private constructor() {}

  /**
   * 获取单例实例
   */
  static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  /**
   * 初始化数据库
   */
  async initialize(): Promise<void> {
    if (this.status === 'ready' || this.status === 'initializing') return;
    
    this.status = 'initializing';
    try {
      const dbPath = path.join(app.getPath('userData'), DATABASE_NAME);
      console.log('[DatabaseService] Initializing database at:', dbPath);
      
      this.db = new Database(dbPath);
      this.db.pragma('journal_mode = WAL'); // 提升性能
      
      // 创建历史记录表
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS history (
          id TEXT PRIMARY KEY,
          text TEXT NOT NULL,
          action_type TEXT NOT NULL,
          command_name TEXT,
          timestamp INTEGER NOT NULL,
          duration INTEGER NOT NULL,
          audio_path TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        
        CREATE INDEX IF NOT EXISTS idx_history_timestamp ON history(timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_history_action_type ON history(action_type);
      `);
      
      this.status = 'ready';
      console.log('[DatabaseService] Database initialized successfully');
    } catch (error) {
      this.status = 'error';
      this.error = error as Error;
      console.error('[DatabaseService] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * 添加历史记录
   */
  addRecord(record: Omit<HistoryRecord, 'id'>): HistoryRecord {
    if (!this.db) {
      console.warn(`[DatabaseService] Database not initialized (status: ${this.status}), skipping record addition`);
      if (this.error) {
        console.error('[DatabaseService] Last error:', this.error);
      }
      return { id: uuidv4(), ...record };
    }
    
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO history (id, text, action_type, command_name, timestamp, duration, audio_path)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      record.text,
      record.actionType,
      record.commandName || null,
      record.timestamp,
      record.duration,
      record.audioPath || null
    );

    return { id, ...record };
  }

  /**
   * 查询历史记录
   */
  queryRecords(query: HistoryQuery = {}): HistoryRecord[] {
    if (!this.db) {
      console.warn('[DatabaseService] Database not initialized, returning empty array');
      return [];
    }

    const { limit = 50, offset = 0, search, startDate, endDate, actionType } = query;
    
    let sql = 'SELECT * FROM history WHERE 1=1';
    const params: (string | number)[] = [];

    if (search) {
      sql += ' AND text LIKE ?';
      params.push(`%${search}%`);
    }

    if (startDate) {
      sql += ' AND timestamp >= ?';
      params.push(startDate);
    }

    if (endDate) {
      sql += ' AND timestamp <= ?';
      params.push(endDate);
    }

    if (actionType) {
      sql += ' AND action_type = ?';
      params.push(actionType);
    }

    sql += ' ORDER BY timestamp DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...params) as Array<{
      id: string;
      text: string;
      action_type: string;
      command_name: string | null;
      timestamp: number;
      duration: number;
      audio_path: string | null;
    }>;

    return rows.map((row) => ({
      id: row.id,
      text: row.text,
      actionType: row.action_type as ActionType,
      commandName: row.command_name || undefined,
      timestamp: row.timestamp,
      duration: row.duration,
      audioPath: row.audio_path || undefined,
    }));
  }

  /**
   * 删除单条记录
   */
  deleteRecord(id: string): boolean {
    if (!this.db) {
      console.warn('[DatabaseService] Database not initialized, skipping delete');
      return false;
    }

    const stmt = this.db.prepare('DELETE FROM history WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  /**
   * 清空所有记录
   */
  clearRecords(): boolean {
    if (!this.db) {
      console.warn('[DatabaseService] Database not initialized, skipping clear');
      return false;
    }

    const stmt = this.db.prepare('DELETE FROM history');
    stmt.run();
    return true;
  }

  /**
   * 清理过期记录
   */
  cleanupOldRecords(retentionDays: number): number {
    if (!this.db) {
      console.warn('[DatabaseService] Database not initialized, skipping cleanup');
      return 0;
    }

    const cutoffTime = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const stmt = this.db.prepare('DELETE FROM history WHERE timestamp < ?');
    const result = stmt.run(cutoffTime);
    return result.changes;
  }

  /**
   * 获取记录总数
   */
  getRecordCount(): number {
    if (!this.db) {
      console.warn('[DatabaseService] Database not initialized, returning 0');
      return 0;
    }

    const stmt = this.db.prepare('SELECT COUNT(*) as count FROM history');
    const result = stmt.get() as { count: number };
    return result.count;
  }

  /**
   * 关闭数据库连接
   */
  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}




