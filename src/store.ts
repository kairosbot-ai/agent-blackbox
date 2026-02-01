import Database from 'better-sqlite3';
import { homedir } from 'os';
import { mkdirSync, existsSync } from 'fs';
import { join } from 'path';

export interface LogEntry {
  id: string;
  provider: string;
  timestamp: string;
  request: {
    method: string;
    path: string;
    headers: Record<string, string>;
    body: any;
  };
  response?: {
    statusCode: number;
    headers: Record<string, string>;
    body: any;
    latencyMs: number;
    usage?: {
      inputTokens?: number;
      outputTokens?: number;
      cost?: number;
    };
  };
  error?: {
    error: string;
    stack?: string;
  };
}

export interface SessionSummary {
  id: string;
  provider: string;
  timestamp: string;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  status: 'pending' | 'success' | 'error';
  toolCalls?: string[];
}

export interface Stats {
  period: string;
  totalRequests: number;
  successCount: number;
  errorCount: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  avgLatencyMs: number;
  providers: Record<string, number>;
}

export class LogStore {
  private db: Database.Database;
  private dbPath: string;

  constructor(dbPath?: string) {
    const dataDir = join(homedir(), '.agent-blackbox');
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }

    this.dbPath = dbPath || join(dataDir, 'logs.db');
    this.db = new Database(this.dbPath);
    this.init();
  }

  private init(): void {
    // Create tables
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS logs (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        request_method TEXT,
        request_path TEXT,
        request_headers TEXT,
        request_body TEXT,
        response_status INTEGER,
        response_headers TEXT,
        response_body TEXT,
        response_latency_ms INTEGER,
        input_tokens INTEGER,
        output_tokens INTEGER,
        error TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs(timestamp);
      CREATE INDEX IF NOT EXISTS idx_logs_provider ON logs(provider);
    `);
  }

  logRequest(entry: LogEntry): void {
    const stmt = this.db.prepare(`
      INSERT INTO logs (
        id, provider, timestamp,
        request_method, request_path, request_headers, request_body
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      entry.id,
      entry.provider,
      entry.timestamp,
      entry.request.method,
      entry.request.path,
      JSON.stringify(entry.request.headers),
      JSON.stringify(entry.request.body)
    );
  }

  logResponse(id: string, response: LogEntry['response']): void {
    if (!response) return;

    const stmt = this.db.prepare(`
      UPDATE logs SET
        response_status = ?,
        response_headers = ?,
        response_body = ?,
        response_latency_ms = ?,
        input_tokens = ?,
        output_tokens = ?
      WHERE id = ?
    `);

    stmt.run(
      response.statusCode,
      JSON.stringify(response.headers),
      JSON.stringify(response.body),
      response.latencyMs,
      response.usage?.inputTokens || null,
      response.usage?.outputTokens || null,
      id
    );
  }

  logError(id: string, error: LogEntry['error']): void {
    if (!error) return;

    const stmt = this.db.prepare(`
      UPDATE logs SET error = ? WHERE id = ?
    `);

    stmt.run(JSON.stringify(error), id);
  }

  getSession(id: string): LogEntry | null {
    const stmt = this.db.prepare('SELECT * FROM logs WHERE id = ?');
    const row = stmt.get(id) as any;
    
    if (!row) return null;
    return this.rowToEntry(row);
  }

  listSessions(options: { today?: boolean; limit?: number } = {}): SessionSummary[] {
    let query = 'SELECT * FROM logs';
    const params: any[] = [];

    if (options.today) {
      query += " WHERE DATE(timestamp) = DATE('now')";
    }

    query += ' ORDER BY timestamp DESC';
    
    if (options.limit) {
      query += ' LIMIT ?';
      params.push(options.limit);
    }

    const stmt = this.db.prepare(query);
    const rows = (params.length ? stmt.all(...params) : stmt.all()) as any[];

    return rows.map(row => this.rowToSummary(row));
  }

  getStats(period: string): Stats {
    let whereClause = '';
    
    switch (period) {
      case 'today':
        whereClause = "WHERE DATE(timestamp) = DATE('now')";
        break;
      case 'week':
        whereClause = "WHERE timestamp >= DATE('now', '-7 days')";
        break;
      case 'month':
        whereClause = "WHERE timestamp >= DATE('now', '-30 days')";
        break;
      default:
        whereClause = '';
    }

    const stmt = this.db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN response_status >= 200 AND response_status < 300 THEN 1 ELSE 0 END) as success,
        SUM(CASE WHEN error IS NOT NULL THEN 1 ELSE 0 END) as errors,
        SUM(COALESCE(input_tokens, 0)) as input_tokens,
        SUM(COALESCE(output_tokens, 0)) as output_tokens,
        AVG(COALESCE(response_latency_ms, 0)) as avg_latency,
        provider
      FROM logs
      ${whereClause}
      GROUP BY provider
    `);

    const rows = stmt.all() as any[];
    
    const providers: Record<string, number> = {};
    let totalRequests = 0;
    let successCount = 0;
    let errorCount = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalLatency = 0;

    for (const row of rows) {
      providers[row.provider] = row.total;
      totalRequests += row.total;
      successCount += row.success || 0;
      errorCount += row.errors || 0;
      totalInputTokens += row.input_tokens || 0;
      totalOutputTokens += row.output_tokens || 0;
      totalLatency += row.avg_latency || 0;
    }

    return {
      period,
      totalRequests,
      successCount,
      errorCount,
      totalInputTokens,
      totalOutputTokens,
      avgLatencyMs: rows.length > 0 ? Math.round(totalLatency / rows.length) : 0,
      providers,
    };
  }

  exportAll(): LogEntry[] {
    const stmt = this.db.prepare('SELECT * FROM logs ORDER BY timestamp');
    const rows = stmt.all() as any[];
    return rows.map(row => this.rowToEntry(row));
  }

  toCSV(data: LogEntry | LogEntry[]): string {
    const entries = Array.isArray(data) ? data : [data];
    const headers = ['id', 'provider', 'timestamp', 'status', 'latency_ms', 'input_tokens', 'output_tokens'];
    const rows = entries.map(entry => [
      entry.id,
      entry.provider,
      entry.timestamp,
      entry.response?.statusCode || (entry.error ? 'error' : 'pending'),
      entry.response?.latencyMs || '',
      entry.response?.usage?.inputTokens || '',
      entry.response?.usage?.outputTokens || '',
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  private rowToEntry(row: any): LogEntry {
    return {
      id: row.id,
      provider: row.provider,
      timestamp: row.timestamp,
      request: {
        method: row.request_method,
        path: row.request_path,
        headers: JSON.parse(row.request_headers || '{}'),
        body: JSON.parse(row.request_body || 'null'),
      },
      response: row.response_status ? {
        statusCode: row.response_status,
        headers: JSON.parse(row.response_headers || '{}'),
        body: JSON.parse(row.response_body || 'null'),
        latencyMs: row.response_latency_ms,
        usage: {
          inputTokens: row.input_tokens,
          outputTokens: row.output_tokens,
        },
      } : undefined,
      error: row.error ? JSON.parse(row.error) : undefined,
    };
  }

  private rowToSummary(row: any): SessionSummary {
    let toolCalls: string[] = [];
    
    // Extract tool calls from request body
    try {
      const body = JSON.parse(row.request_body || '{}');
      if (body.tools) {
        toolCalls = body.tools.map((t: any) => t.name);
      }
    } catch (e) {
      // Ignore parse errors
    }

    return {
      id: row.id,
      provider: row.provider,
      timestamp: row.timestamp,
      latencyMs: row.response_latency_ms,
      inputTokens: row.input_tokens,
      outputTokens: row.output_tokens,
      status: row.error ? 'error' : (row.response_status ? 'success' : 'pending'),
      toolCalls,
    };
  }
}
