import express, { Router } from 'express';
import { LogStore } from './store';
import { join } from 'path';

export function createDashboardRouter(store: LogStore): Router {
  const router = Router();

  // Serve static dashboard
  router.get('/', (req, res) => {
    res.send(getDashboardHTML());
  });

  // API endpoints for dashboard
  router.get('/api/sessions', (req, res) => {
    const limit = parseInt(req.query.limit as string) || 100;
    const provider = req.query.provider as string;
    const date = req.query.date as string;
    
    let sessions = store.listSessions({ limit: limit * 2 }); // Get extra for filtering
    
    if (provider && provider !== 'all') {
      sessions = sessions.filter(s => s.provider === provider);
    }
    
    if (date) {
      sessions = sessions.filter(s => s.timestamp.startsWith(date));
    }
    
    res.json(sessions.slice(0, limit));
  });

  router.get('/api/sessions/:id', (req, res) => {
    const session = store.getSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json(session);
  });

  router.get('/api/stats', (req, res) => {
    const period = (req.query.period as string) || 'today';
    const stats = store.getStats(period);
    res.json(stats);
  });

  return router;
}

function getDashboardHTML(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Agent Black Box</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
      background: #0d1117;
      color: #c9d1d9;
      min-height: 100vh;
    }
    
    .container {
      max-width: 1400px;
      margin: 0 auto;
      padding: 20px;
    }
    
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 20px 0;
      border-bottom: 1px solid #30363d;
      margin-bottom: 20px;
    }
    
    h1 {
      font-size: 24px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    
    h1 .icon {
      font-size: 28px;
    }
    
    .stats-bar {
      display: flex;
      gap: 30px;
      font-size: 14px;
    }
    
    .stat {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    
    .stat-value {
      font-size: 24px;
      font-weight: 600;
      color: #58a6ff;
    }
    
    .stat-label {
      color: #8b949e;
      font-size: 12px;
    }
    
    .filters {
      display: flex;
      gap: 15px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }
    
    .filter-group {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .filter-group label {
      font-size: 13px;
      color: #8b949e;
    }
    
    select, input[type="date"] {
      background: #21262d;
      border: 1px solid #30363d;
      color: #c9d1d9;
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 14px;
    }
    
    select:focus, input:focus {
      outline: none;
      border-color: #58a6ff;
    }
    
    .sessions-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    
    .session {
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 8px;
      overflow: hidden;
    }
    
    .session-header {
      display: flex;
      align-items: center;
      padding: 12px 16px;
      cursor: pointer;
      gap: 12px;
      transition: background 0.15s;
    }
    
    .session-header:hover {
      background: #1f2428;
    }
    
    .session-expand {
      color: #8b949e;
      transition: transform 0.2s;
      font-size: 12px;
    }
    
    .session.expanded .session-expand {
      transform: rotate(90deg);
    }
    
    .session-status {
      font-size: 16px;
    }
    
    .session-id {
      font-family: monospace;
      font-size: 13px;
      color: #8b949e;
      min-width: 80px;
    }
    
    .session-provider {
      background: #21262d;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      color: #58a6ff;
    }
    
    .session-time {
      color: #8b949e;
      font-size: 13px;
      min-width: 180px;
    }
    
    .session-metrics {
      display: flex;
      gap: 16px;
      margin-left: auto;
      font-size: 13px;
    }
    
    .metric {
      display: flex;
      align-items: center;
      gap: 4px;
      color: #8b949e;
    }
    
    .metric-value {
      color: #c9d1d9;
    }
    
    .session-preview {
      flex: 1;
      min-width: 200px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      color: #8b949e;
      font-size: 13px;
    }
    
    .session-details {
      display: none;
      border-top: 1px solid #30363d;
      padding: 16px;
      background: #0d1117;
    }
    
    .session.expanded .session-details {
      display: block;
    }
    
    .detail-section {
      margin-bottom: 16px;
    }
    
    .detail-section:last-child {
      margin-bottom: 0;
    }
    
    .detail-header {
      font-size: 12px;
      font-weight: 600;
      color: #8b949e;
      text-transform: uppercase;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .detail-content {
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 12px;
      font-family: monospace;
      font-size: 13px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 400px;
      overflow-y: auto;
    }
    
    .detail-content.collapsed {
      max-height: 150px;
      overflow: hidden;
      position: relative;
    }
    
    .detail-content.collapsed::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 50px;
      background: linear-gradient(transparent, #161b22);
    }
    
    .expand-btn {
      background: #21262d;
      border: 1px solid #30363d;
      color: #58a6ff;
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 12px;
      cursor: pointer;
      margin-top: 8px;
    }
    
    .expand-btn:hover {
      background: #30363d;
    }
    
    .messages-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    
    .message {
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 12px;
    }
    
    .message-role {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      margin-bottom: 6px;
      padding: 2px 6px;
      border-radius: 3px;
      display: inline-block;
    }
    
    .message-role.system {
      background: #3fb9504d;
      color: #3fb950;
    }
    
    .message-role.user {
      background: #58a6ff4d;
      color: #58a6ff;
    }
    
    .message-role.assistant {
      background: #a371f74d;
      color: #a371f7;
    }
    
    .message-content {
      font-family: monospace;
      font-size: 13px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
    }
    
    .tool-calls {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    
    .tool-call {
      background: #f0883e4d;
      color: #f0883e;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-family: monospace;
    }
    
    .error-box {
      background: #f851494d;
      border: 1px solid #f85149;
      border-radius: 6px;
      padding: 12px;
      color: #f85149;
    }
    
    .loading {
      text-align: center;
      padding: 40px;
      color: #8b949e;
    }
    
    .empty {
      text-align: center;
      padding: 60px;
      color: #8b949e;
    }
    
    .empty-icon {
      font-size: 48px;
      margin-bottom: 16px;
    }
    
    @media (max-width: 768px) {
      .session-header {
        flex-wrap: wrap;
      }
      .session-metrics {
        width: 100%;
        margin-top: 8px;
      }
      .session-preview {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1><span class="icon">🔍</span> Agent Black Box</h1>
      <div class="stats-bar" id="stats-bar">
        <div class="stat">
          <span class="stat-value" id="stat-total">-</span>
          <span class="stat-label">Requests</span>
        </div>
        <div class="stat">
          <span class="stat-value" id="stat-tokens">-</span>
          <span class="stat-label">Tokens</span>
        </div>
        <div class="stat">
          <span class="stat-value" id="stat-latency">-</span>
          <span class="stat-label">Avg Latency</span>
        </div>
      </div>
    </header>
    
    <div class="filters">
      <div class="filter-group">
        <label>Provider:</label>
        <select id="filter-provider">
          <option value="all">All</option>
          <option value="anthropic">Anthropic</option>
          <option value="openai">OpenAI</option>
        </select>
      </div>
      <div class="filter-group">
        <label>Date:</label>
        <input type="date" id="filter-date">
      </div>
      <div class="filter-group">
        <label>Period:</label>
        <select id="filter-period">
          <option value="today">Today</option>
          <option value="week">This Week</option>
          <option value="month">This Month</option>
          <option value="all">All Time</option>
        </select>
      </div>
    </div>
    
    <div class="sessions-list" id="sessions-list">
      <div class="loading">Loading sessions...</div>
    </div>
  </div>
  
  <script>
    // State
    let sessions = [];
    let expandedSessions = new Set();
    let sessionDetails = {};
    
    // Initialize
    document.addEventListener('DOMContentLoaded', () => {
      loadStats();
      loadSessions();
      
      // Set default date to today
      document.getElementById('filter-date').value = new Date().toISOString().split('T')[0];
      
      // Event listeners
      document.getElementById('filter-provider').addEventListener('change', loadSessions);
      document.getElementById('filter-date').addEventListener('change', loadSessions);
      document.getElementById('filter-period').addEventListener('change', loadStats);
    });
    
    async function loadStats() {
      const period = document.getElementById('filter-period').value;
      try {
        const res = await fetch(\`/dashboard/api/stats?period=\${period}\`);
        const stats = await res.json();
        
        document.getElementById('stat-total').textContent = stats.totalRequests.toLocaleString();
        document.getElementById('stat-tokens').textContent = 
          ((stats.totalInputTokens + stats.totalOutputTokens) / 1000).toFixed(1) + 'K';
        document.getElementById('stat-latency').textContent = stats.avgLatencyMs + 'ms';
      } catch (e) {
        console.error('Failed to load stats:', e);
      }
    }
    
    async function loadSessions() {
      const provider = document.getElementById('filter-provider').value;
      const date = document.getElementById('filter-date').value;
      
      const list = document.getElementById('sessions-list');
      list.innerHTML = '<div class="loading">Loading sessions...</div>';
      
      try {
        let url = '/dashboard/api/sessions?limit=100';
        if (provider !== 'all') url += \`&provider=\${provider}\`;
        if (date) url += \`&date=\${date}\`;
        
        const res = await fetch(url);
        sessions = await res.json();
        
        renderSessions();
      } catch (e) {
        console.error('Failed to load sessions:', e);
        list.innerHTML = '<div class="empty"><div class="empty-icon">⚠️</div>Failed to load sessions</div>';
      }
    }
    
    function renderSessions() {
      const list = document.getElementById('sessions-list');
      
      if (sessions.length === 0) {
        list.innerHTML = '<div class="empty"><div class="empty-icon">📭</div>No sessions found</div>';
        return;
      }
      
      list.innerHTML = sessions.map(session => \`
        <div class="session \${expandedSessions.has(session.id) ? 'expanded' : ''}" data-id="\${session.id}">
          <div class="session-header" onclick="toggleSession('\${session.id}')">
            <span class="session-expand">▶</span>
            <span class="session-status">\${getStatusEmoji(session.status)}</span>
            <span class="session-id">\${session.id.slice(0, 8)}...</span>
            <span class="session-provider">\${session.provider}</span>
            <span class="session-time">\${formatTime(session.timestamp)}</span>
            <span class="session-preview" id="preview-\${session.id}">\${session.toolCalls?.join(', ') || ''}</span>
            <div class="session-metrics">
              \${session.latencyMs ? \`<span class="metric">⏱️ <span class="metric-value">\${session.latencyMs}ms</span></span>\` : ''}
              \${session.inputTokens ? \`<span class="metric">↑ <span class="metric-value">\${session.inputTokens}</span></span>\` : ''}
              \${session.outputTokens ? \`<span class="metric">↓ <span class="metric-value">\${session.outputTokens}</span></span>\` : ''}
            </div>
          </div>
          <div class="session-details" id="details-\${session.id}">
            <div class="loading">Loading details...</div>
          </div>
        </div>
      \`).join('');
    }
    
    async function toggleSession(id) {
      const sessionEl = document.querySelector(\`.session[data-id="\${id}"]\`);
      const detailsEl = document.getElementById(\`details-\${id}\`);
      
      if (expandedSessions.has(id)) {
        expandedSessions.delete(id);
        sessionEl.classList.remove('expanded');
      } else {
        expandedSessions.add(id);
        sessionEl.classList.add('expanded');
        
        // Load details if not cached
        if (!sessionDetails[id]) {
          try {
            const res = await fetch(\`/dashboard/api/sessions/\${id}\`);
            sessionDetails[id] = await res.json();
          } catch (e) {
            detailsEl.innerHTML = '<div class="error-box">Failed to load details</div>';
            return;
          }
        }
        
        renderSessionDetails(id);
      }
    }
    
    function renderSessionDetails(id) {
      const details = sessionDetails[id];
      const detailsEl = document.getElementById(\`details-\${id}\`);
      
      if (!details) {
        detailsEl.innerHTML = '<div class="error-box">No details available</div>';
        return;
      }
      
      let html = '';
      
      // Request messages
      if (details.request?.body?.messages) {
        html += \`
          <div class="detail-section">
            <div class="detail-header">📝 Messages (\${details.request.body.messages.length})</div>
            <div class="messages-list">
              \${details.request.body.messages.map(msg => renderMessage(msg)).join('')}
            </div>
          </div>
        \`;
      }
      
      // Response
      if (details.response?.body) {
        const response = details.response.body;
        
        // Assistant response content
        if (response.content) {
          html += \`
            <div class="detail-section">
              <div class="detail-header">🤖 Response</div>
              <div class="detail-content collapsed" id="response-content-\${id}">
\${formatResponseContent(response.content)}</div>
              <button class="expand-btn" onclick="toggleContent('response-content-\${id}', this)">Show more</button>
            </div>
          \`;
        }
        
        // Tool use
        if (response.content?.some?.(c => c.type === 'tool_use')) {
          const toolUses = response.content.filter(c => c.type === 'tool_use');
          html += \`
            <div class="detail-section">
              <div class="detail-header">🔧 Tool Calls (\${toolUses.length})</div>
              <div class="tool-calls">
                \${toolUses.map(t => \`<span class="tool-call">\${t.name}</span>\`).join('')}
              </div>
              <div class="detail-content collapsed" id="tools-content-\${id}" style="margin-top: 12px;">
\${JSON.stringify(toolUses, null, 2)}</div>
              <button class="expand-btn" onclick="toggleContent('tools-content-\${id}', this)">Show details</button>
            </div>
          \`;
        }
      }
      
      // Error
      if (details.error) {
        html += \`
          <div class="detail-section">
            <div class="detail-header">❌ Error</div>
            <div class="error-box">\${details.error.error}\${details.error.stack ? '\\n\\n' + details.error.stack : ''}</div>
          </div>
        \`;
      }
      
      // Raw request/response (collapsible)
      html += \`
        <div class="detail-section">
          <div class="detail-header">📦 Raw Request</div>
          <div class="detail-content collapsed" id="raw-request-\${id}">
\${JSON.stringify(details.request, null, 2)}</div>
          <button class="expand-btn" onclick="toggleContent('raw-request-\${id}', this)">Show full request</button>
        </div>
      \`;
      
      if (details.response) {
        html += \`
          <div class="detail-section">
            <div class="detail-header">📦 Raw Response</div>
            <div class="detail-content collapsed" id="raw-response-\${id}">
\${JSON.stringify(details.response, null, 2)}</div>
            <button class="expand-btn" onclick="toggleContent('raw-response-\${id}', this)">Show full response</button>
          </div>
        \`;
      }
      
      detailsEl.innerHTML = html;
    }
    
    function renderMessage(msg) {
      let content = '';
      if (typeof msg.content === 'string') {
        content = escapeHtml(msg.content);
      } else if (Array.isArray(msg.content)) {
        content = msg.content.map(c => {
          if (c.type === 'text') return escapeHtml(c.text);
          if (c.type === 'tool_result') return \`[Tool Result: \${c.tool_use_id}]\\n\${escapeHtml(typeof c.content === 'string' ? c.content : JSON.stringify(c.content))}\`;
          return JSON.stringify(c);
        }).join('\\n');
      } else {
        content = JSON.stringify(msg.content, null, 2);
      }
      
      // Truncate long content
      const maxLen = 500;
      const truncated = content.length > maxLen;
      const displayContent = truncated ? content.slice(0, maxLen) + '...' : content;
      
      const msgId = 'msg-' + Math.random().toString(36).slice(2, 10);
      
      return \`
        <div class="message">
          <span class="message-role \${msg.role}">\${msg.role}</span>
          <div class="message-content" id="\${msgId}">\${displayContent}</div>
          \${truncated ? \`<button class="expand-btn" data-full="\${encodeURIComponent(content)}" onclick="expandMessage(this, '\${msgId}')">Show full message</button>\` : ''}
        </div>
      \`;
    }
    
    function expandMessage(btn, msgId) {
      const el = document.getElementById(msgId);
      const full = decodeURIComponent(btn.dataset.full);
      el.textContent = full;
      btn.remove();
    }
    
    function formatResponseContent(content) {
      if (typeof content === 'string') return escapeHtml(content);
      if (Array.isArray(content)) {
        return content.map(c => {
          if (c.type === 'text') return escapeHtml(c.text);
          if (c.type === 'tool_use') return \`[Tool: \${c.name}]\`;
          return JSON.stringify(c, null, 2);
        }).join('\\n\\n');
      }
      return JSON.stringify(content, null, 2);
    }
    
    function toggleContent(id, btn) {
      const el = document.getElementById(id);
      if (el.classList.contains('collapsed')) {
        el.classList.remove('collapsed');
        btn.textContent = 'Show less';
      } else {
        el.classList.add('collapsed');
        btn.textContent = btn.textContent.includes('request') ? 'Show full request' : 
                          btn.textContent.includes('response') ? 'Show full response' : 'Show more';
      }
    }
    
    function getStatusEmoji(status) {
      if (status === 'success') return '✅';
      if (status === 'error') return '❌';
      return '⏳';
    }
    
    function formatTime(timestamp) {
      const date = new Date(timestamp);
      return date.toLocaleString();
    }
    
    function escapeHtml(str) {
      if (typeof str !== 'string') return str;
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }
  </script>
</body>
</html>`;
}
