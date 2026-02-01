#!/usr/bin/env node

import { Command } from 'commander';
import { startProxy } from './proxy';
import { LogStore } from './store';
import { formatLog, formatStats } from './formatter';

const program = new Command();

program
  .name('agent-blackbox')
  .description('LLM API proxy for agent observability')
  .version('0.1.0');

program
  .command('start')
  .description('Start the proxy server')
  .option('-p, --port <port>', 'Port to listen on', '8080')
  .option('-c, --config <path>', 'Path to config file')
  .option('--dashboard', 'Also start the dashboard')
  .action(async (options) => {
    console.log('🔍 Agent Black Box starting...');
    console.log(`   Proxy: http://localhost:${options.port}`);
    
    await startProxy({
      port: parseInt(options.port),
      configPath: options.config,
      dashboard: options.dashboard,
    });
  });

program
  .command('logs')
  .description('View logged sessions')
  .option('--today', 'Show only today\'s logs')
  .option('--session <id>', 'Show specific session')
  .option('--limit <n>', 'Limit number of results', '50')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    const store = new LogStore();
    
    if (options.session) {
      const session = store.getSession(options.session);
      if (!session) {
        console.error(`Session not found: ${options.session}`);
        process.exit(1);
      }
      console.log(options.json ? JSON.stringify(session, null, 2) : formatLog(session));
    } else {
      const sessions = store.listSessions({
        today: options.today,
        limit: parseInt(options.limit),
      });
      
      if (options.json) {
        console.log(JSON.stringify(sessions, null, 2));
      } else {
        for (const session of sessions) {
          console.log(formatLog(session));
          console.log('---');
        }
      }
    }
  });

program
  .command('stats')
  .description('Show usage statistics')
  .option('--period <period>', 'Time period (today, week, month, all)', 'today')
  .action(async (options) => {
    const store = new LogStore();
    const stats = store.getStats(options.period);
    console.log(formatStats(stats));
  });

program
  .command('export')
  .description('Export logs to file')
  .option('--session <id>', 'Export specific session')
  .option('--format <format>', 'Output format (json, csv)', 'json')
  .option('-o, --output <path>', 'Output file path')
  .action(async (options) => {
    const store = new LogStore();
    const data = options.session 
      ? store.getSession(options.session)
      : store.exportAll();
    
    const output = options.format === 'csv' 
      ? store.toCSV(data)
      : JSON.stringify(data, null, 2);
    
    if (options.output) {
      const fs = await import('fs');
      fs.writeFileSync(options.output, output);
      console.log(`Exported to ${options.output}`);
    } else {
      console.log(output);
    }
  });

program
  .command('dashboard')
  .description('Start the web dashboard')
  .option('-p, --port <port>', 'Dashboard port', '3000')
  .action(async (options) => {
    console.log(`📊 Dashboard starting at http://localhost:${options.port}`);
    // TODO: Implement dashboard
    console.log('Dashboard not yet implemented. Coming in Phase 2!');
  });

program.parse();
