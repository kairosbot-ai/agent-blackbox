import express, { Request, Response, NextFunction } from 'express';
import { createProxyMiddleware, RequestHandler } from 'http-proxy-middleware';
import { v4 as uuidv4 } from 'uuid';
import { LogStore, LogEntry } from './store';
import { createDashboardRouter } from './dashboard';

interface ProxyOptions {
  port: number;
  configPath?: string;
  dashboard?: boolean;
  dashboardPort?: number;
}

interface ProviderConfig {
  name: string;
  upstream: string;
  pathPrefix: string;
}

const PROVIDERS: ProviderConfig[] = [
  {
    name: 'anthropic',
    upstream: 'https://api.anthropic.com',
    pathPrefix: '/v1/messages',
  },
  {
    name: 'openai',
    upstream: 'https://api.openai.com',
    pathPrefix: '/v1/chat/completions',
  },
];

export async function startProxy(options: ProxyOptions): Promise<void> {
  const app = express();
  const store = new LogStore();

  // Middleware to capture request body
  app.use(express.json({ limit: '50mb' }));
  app.use(express.text({ limit: '50mb', type: '*/*' }));

  // Health check
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', version: '0.1.0' });
  });

  // Dashboard
  const dashboardRouter = createDashboardRouter(store);
  app.use('/dashboard', dashboardRouter);

  // Management API
  app.get('/logs', (req, res) => {
    const limit = parseInt(req.query.limit as string) || 50;
    const sessions = store.listSessions({ limit });
    res.json(sessions);
  });

  app.get('/logs/:sessionId', (req, res) => {
    const session = store.getSession(req.params.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json(session);
  });

  app.get('/stats', (req, res) => {
    const period = (req.query.period as string) || 'today';
    const stats = store.getStats(period);
    res.json(stats);
  });

  // Proxy middleware for each provider
  for (const provider of PROVIDERS) {
    const proxyMiddleware = createProxyMiddleware({
      target: provider.upstream,
      changeOrigin: true,
      selfHandleResponse: true,
      
      on: {
        proxyReq: (proxyReq, req: Request, res) => {
          // Generate request ID
          const requestId = uuidv4();
          (req as any).blackboxId = requestId;
          (req as any).blackboxStart = Date.now();
          (req as any).blackboxProvider = provider.name;

          // Log the request
          const entry: Partial<LogEntry> = {
            id: requestId,
            provider: provider.name,
            timestamp: new Date().toISOString(),
            request: {
              method: req.method,
              path: req.path,
              headers: sanitizeHeaders(req.headers as Record<string, string>),
              body: (req as any).body,
            },
          };
          
          store.logRequest(entry as LogEntry);
          
          // Re-stream the body to upstream
          if ((req as any).body) {
            const bodyData = typeof (req as any).body === 'string' 
              ? (req as any).body 
              : JSON.stringify((req as any).body);
            proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
            proxyReq.write(bodyData);
          }
        },

        proxyRes: (proxyRes, req: Request, res: Response) => {
          const requestId = (req as any).blackboxId;
          const startTime = (req as any).blackboxStart;
          
          let responseBody = '';
          
          // Collect response data
          proxyRes.on('data', (chunk: Buffer) => {
            responseBody += chunk.toString();
            res.write(chunk);
          });

          proxyRes.on('end', () => {
            const latencyMs = Date.now() - startTime;
            
            // Parse response for token counts
            let parsedResponse;
            try {
              parsedResponse = JSON.parse(responseBody);
            } catch (e) {
              parsedResponse = responseBody;
            }

            // Update the log with response
            store.logResponse(requestId, {
              statusCode: proxyRes.statusCode || 0,
              headers: sanitizeHeaders(proxyRes.headers as Record<string, string>),
              body: parsedResponse,
              latencyMs,
              usage: extractUsage(parsedResponse, (req as any).blackboxProvider),
            });

            res.end();
          });

          // Copy response headers
          res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
        },

        error: (err, req: Request, res: any) => {
          const requestId = (req as any).blackboxId;
          console.error(`Proxy error for ${requestId}:`, err.message);
          
          store.logError(requestId, {
            error: err.message,
            stack: err.stack,
          });

          if (res && typeof res.status === 'function' && !res.headersSent) {
            res.status(502).json({ error: 'Proxy error', message: err.message });
          }
        },
      },
    });

    app.use(provider.pathPrefix, proxyMiddleware as RequestHandler);
    console.log(`   ${provider.name}: ${provider.pathPrefix} → ${provider.upstream}`);
  }

  // Start server
  app.listen(options.port, () => {
    console.log(`\n✅ Proxy ready at http://localhost:${options.port}`);
    console.log(`📊 Dashboard at http://localhost:${options.port}/dashboard`);
    console.log('\nTo use with OpenClaw, set in your config:');
    console.log(`   anthropic.baseUrl: http://localhost:${options.port}`);
    console.log('\nManagement endpoints:');
    console.log(`   GET  /health     - Health check`);
    console.log(`   GET  /logs       - List sessions`);
    console.log(`   GET  /logs/:id   - Get session details`);
    console.log(`   GET  /stats      - Usage statistics`);
    console.log(`   GET  /dashboard  - Web UI`);
  });
}

function sanitizeHeaders(headers: Record<string, string | string[] | undefined>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    // Redact sensitive headers
    if (key.toLowerCase().includes('authorization') || key.toLowerCase().includes('api-key')) {
      result[key] = '[REDACTED]';
    } else if (value !== undefined) {
      result[key] = Array.isArray(value) ? value.join(', ') : value;
    }
  }
  return result;
}

function extractUsage(response: any, provider: string): { inputTokens?: number; outputTokens?: number; cost?: number } {
  if (!response || typeof response !== 'object') {
    return {};
  }

  if (provider === 'anthropic' && response.usage) {
    return {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  }

  if (provider === 'openai' && response.usage) {
    return {
      inputTokens: response.usage.prompt_tokens,
      outputTokens: response.usage.completion_tokens,
    };
  }

  return {};
}
