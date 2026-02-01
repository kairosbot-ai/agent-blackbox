import { LogEntry, SessionSummary, Stats } from './store';

function isLogEntry(entry: LogEntry | SessionSummary): entry is LogEntry {
  return 'request' in entry;
}

export function formatLog(entry: LogEntry | SessionSummary): string {
  const lines: string[] = [];
  
  // Header
  let status: string | number;
  if (isLogEntry(entry)) {
    status = entry.response?.statusCode || 'pending';
  } else {
    status = entry.status;
  }
  
  const statusEmoji = status === 'success' || (typeof status === 'number' && status < 300) 
    ? '✅' 
    : status === 'error' 
      ? '❌' 
      : '⏳';
  
  lines.push(`${statusEmoji} ${entry.id.slice(0, 8)}... [${entry.provider}] ${entry.timestamp}`);
  
  // Metrics
  const latency = isLogEntry(entry) ? entry.response?.latencyMs : entry.latencyMs;
  const inputTokens = isLogEntry(entry) ? entry.response?.usage?.inputTokens : entry.inputTokens;
  const outputTokens = isLogEntry(entry) ? entry.response?.usage?.outputTokens : entry.outputTokens;
  
  const metrics: string[] = [];
  if (latency) metrics.push(`${latency}ms`);
  if (inputTokens) metrics.push(`↑${inputTokens}`);
  if (outputTokens) metrics.push(`↓${outputTokens}`);
  
  if (metrics.length > 0) {
    lines.push(`   ${metrics.join(' | ')}`);
  }
  
  // Tool calls (summary only)
  if ('toolCalls' in entry && entry.toolCalls && entry.toolCalls.length > 0) {
    lines.push(`   Tools: ${entry.toolCalls.join(', ')}`);
  }
  
  // Full entry details
  if ('request' in entry) {
    lines.push(`   ${entry.request.method} ${entry.request.path}`);
    
    // Show first message content (truncated)
    if (entry.request.body?.messages) {
      const lastMessage = entry.request.body.messages[entry.request.body.messages.length - 1];
      if (lastMessage?.content) {
        const content = typeof lastMessage.content === 'string' 
          ? lastMessage.content 
          : JSON.stringify(lastMessage.content);
        const truncated = content.length > 100 ? content.slice(0, 100) + '...' : content;
        lines.push(`   Message: "${truncated}"`);
      }
    }
    
    // Show error if present
    if (entry.error) {
      lines.push(`   ❌ Error: ${entry.error.error}`);
    }
  }
  
  return lines.join('\n');
}

export function formatStats(stats: Stats): string {
  const lines: string[] = [];
  
  lines.push(`📊 Agent Black Box Stats (${stats.period})`);
  lines.push(`${'─'.repeat(40)}`);
  lines.push(`Total Requests:  ${stats.totalRequests}`);
  lines.push(`  ✅ Success:    ${stats.successCount}`);
  lines.push(`  ❌ Errors:     ${stats.errorCount}`);
  lines.push('');
  lines.push(`Tokens:`);
  lines.push(`  ↑ Input:       ${stats.totalInputTokens.toLocaleString()}`);
  lines.push(`  ↓ Output:      ${stats.totalOutputTokens.toLocaleString()}`);
  lines.push(`  Total:         ${(stats.totalInputTokens + stats.totalOutputTokens).toLocaleString()}`);
  lines.push('');
  lines.push(`Avg Latency:     ${stats.avgLatencyMs}ms`);
  lines.push('');
  
  if (Object.keys(stats.providers).length > 0) {
    lines.push(`By Provider:`);
    for (const [provider, count] of Object.entries(stats.providers)) {
      lines.push(`  ${provider}: ${count} requests`);
    }
  }
  
  return lines.join('\n');
}

export function formatJSON(data: any): string {
  return JSON.stringify(data, null, 2);
}
