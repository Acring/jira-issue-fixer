#!/usr/bin/env npx ts-node

/**
 * 独立的评估脚本，用于测试和调试 cursor-agent 的评估功能
 * 
 * 用法:
 *   npx ts-node scripts/evaluate-issue.ts --issue-key SPRING-6489 --repo-dir /path/to/repo
 *   或者
 *   npx ts-node scripts/evaluate-issue.ts --summary "问题标题" --description "问题描述" --detail "详细信息" --repo-dir /path/to/repo
 */

// 加载环境变量
import * as dotenv from 'dotenv';
import * as path from 'path';

// 从项目根目录加载 .env 文件
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';

const execAsync = promisify(exec);

// Agent 评估响应类型
interface AgentResponse {
  type: string;
  subtype?: string;
  is_error: boolean;
  duration_ms: number;
  duration_api_ms: number;
  result: string;
  session_id: string;
  request_id?: string;
}

// 评估结果
interface EvaluationResult {
  actionable: boolean;
  confidence: number;
  missingInfo: string[];
  evaluationTime: string;
  reason?: string;
}

// 命令行参数解析
interface CliArgs {
  issueKey?: string;
  summary?: string;
  description?: string;
  detail?: string;
  repoDir: string;
  timeout?: number;
  verbose?: boolean;
  useSpawn?: boolean;
  apiKey?: string; // 支持通过参数传入 API Key
}

function parseArgs(): CliArgs {
  const args = process.argv.slice(2);
  const result: Partial<CliArgs> = {};
  
  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--issue-key':
        result.issueKey = args[++i];
        break;
      case '--summary':
        result.summary = args[++i];
        break;
      case '--description':
        result.description = args[++i];
        break;
      case '--detail':
        result.detail = args[++i];
        break;
      case '--repo-dir':
        result.repoDir = args[++i];
        break;
      case '--timeout':
        result.timeout = parseInt(args[++i], 10);
        break;
      case '--verbose':
      case '-v':
        result.verbose = true;
        break;
      case '--use-spawn':
        result.useSpawn = true;
        break;
      case '--api-key':
        result.apiKey = args[++i];
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
    }
  }
  
  if (!result.repoDir) {
    console.error('Error: --repo-dir is required');
    printHelp();
    process.exit(1);
  }
  
  return result as CliArgs;
}

function printHelp() {
  console.log(`
Usage: npx ts-node scripts/evaluate-issue.ts [options]

Options:
  --issue-key <key>      Jira issue key (e.g., SPRING-6489)
  --summary <text>       Issue summary/title
  --description <text>   Issue description
  --detail <text>        Issue detail information
  --repo-dir <path>      Repository directory (required)
  --timeout <ms>         Timeout in milliseconds (default: 180000)
  --verbose, -v          Enable verbose output
  --use-spawn            Use spawn instead of exec
  --api-key <key>        Cursor API key (overrides CURSOR_API_KEY env)
  --help, -h             Show this help message

Examples:
  npx ts-node scripts/evaluate-issue.ts --summary "Bug fix" --description "Need to fix" --repo-dir ./repo
  npx ts-node scripts/evaluate-issue.ts --issue-key SPRING-6489 --repo-dir ./repo
`);
}

// 使用 exec 方式执行
async function evaluateWithExec(
  prompt: string,
  repoDir: string,
  timeout: number,
  verbose: boolean,
  providedApiKey?: string
): Promise<string> {
  const apiKey = providedApiKey || process.env.CURSOR_API_KEY;
  if (!apiKey) {
    throw new Error('CURSOR_API_KEY environment variable is not set and no --api-key provided');
  }
  
  // 使用单引号包裹 prompt，避免 shell 转义问题
  const escapedPrompt = prompt.replace(/'/g, "'\"'\"'");
  const command = `CURSOR_API_KEY=${apiKey} cursor-agent -p --output-format json --model "composer-1" '${escapedPrompt}'`;
  
  if (verbose) {
    console.log('\n[DEBUG] Command:', command.substring(0, 200) + '...');
    console.log('[DEBUG] Working directory:', repoDir);
    console.log('[DEBUG] Timeout:', timeout, 'ms');
  }
  
  console.log('[DEBUG] Executing command:', command);
  const { stdout, stderr } = await execAsync(command, {
    timeout,
    maxBuffer: 10 * 1024 * 1024, // 10MB buffer
    cwd: repoDir,
    killSignal: 'SIGTERM',
  });
  
  if (verbose && stderr) {
    console.log('[DEBUG] stderr:', stderr);
  }
  
  return stdout;
}

// 使用 spawn 方式执行（更好的进程控制）
async function evaluateWithSpawn(
  prompt: string,
  repoDir: string,
  timeout: number,
  verbose: boolean,
  providedApiKey?: string
): Promise<string> {
  const apiKey = providedApiKey || process.env.CURSOR_API_KEY;
  if (!apiKey) {
    throw new Error('CURSOR_API_KEY environment variable is not set and no --api-key provided');
  }
  
  return new Promise((resolve, reject) => {
    const args = [
      '-p',
      '--output-format', 'json',
      '--model', 'composer-1',
      prompt
    ];
    
    if (verbose) {
      console.log('\n[DEBUG] Spawning cursor-agent with args:', args.slice(0, 4));
      console.log('[DEBUG] Working directory:', repoDir);
      console.log('[DEBUG] Timeout:', timeout, 'ms');
    }
    
    const child = spawn('cursor-agent', args, {
      cwd: repoDir,
      env: {
        ...process.env,
        CURSOR_API_KEY: apiKey,
      },
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: true,
    });
    
    let stdout = '';
    let stderr = '';
    
    child.stdout.on('data', (data) => {
      stdout += data.toString();
      if (verbose) {
        process.stdout.write(data);
      }
    });
    
    child.stderr.on('data', (data) => {
      stderr += data.toString();
      if (verbose) {
        process.stderr.write(data);
      }
    });
    
    const timeoutId = setTimeout(() => {
      console.log('\n[WARN] Timeout reached, killing process...');
      child.kill('SIGTERM');
      setTimeout(() => {
        if (!child.killed) {
          child.kill('SIGKILL');
        }
      }, 5000);
    }, timeout);
    
    child.on('close', (code, signal) => {
      clearTimeout(timeoutId);
      
      if (verbose) {
        console.log(`\n[DEBUG] Process exited with code: ${code}, signal: ${signal}`);
      }
      
      if (code === 0) {
        resolve(stdout);
      } else if (signal) {
        reject(new Error(`Process was killed by signal: ${signal}`));
      } else {
        reject(new Error(`Process exited with code: ${code}\nstderr: ${stderr}`));
      }
    });
    
    child.on('error', (err) => {
      clearTimeout(timeoutId);
      reject(err);
    });
  });
}

// 解析 agent 响应
function parseAgentResponse(stdout: string, verbose: boolean): EvaluationResult {
  const now = new Date().toISOString();
  
  if (verbose) {
    console.log('\n[DEBUG] Raw response length:', stdout.length);
    console.log('[DEBUG] Raw response preview:', stdout.substring(0, 500));
  }
  
  // 解析 agent 响应
  let agentResponse: AgentResponse;
  try {
    agentResponse = JSON.parse(stdout.trim());
  } catch (e) {
    console.error('Failed to parse agent response as JSON');
    console.error('Raw output:', stdout);
    return {
      actionable: false,
      confidence: 0,
      missingInfo: ['Failed to parse agent response'],
      evaluationTime: now,
    };
  }
  
  if (verbose) {
    console.log('\n[DEBUG] Agent response:');
    console.log('  - type:', agentResponse.type);
    console.log('  - is_error:', agentResponse.is_error);
    console.log('  - duration_ms:', agentResponse.duration_ms);
    console.log('  - session_id:', agentResponse.session_id);
  }
  
  if (agentResponse.is_error) {
    console.error('Agent returned error:', agentResponse.result);
    return {
      actionable: false,
      confidence: 0,
      missingInfo: ['Agent evaluation failed: ' + agentResponse.result],
      evaluationTime: now,
    };
  }
  
  // 尝试从 agent 响应中解析 JSON 结果
  const resultText = agentResponse.result;
  
  if (verbose) {
    console.log('\n[DEBUG] Result text:');
    console.log(resultText);
  }
  
  // 尝试匹配 JSON（支持多行）
  const jsonMatch = resultText.match(/\{[\s\S]*?\}/g);
  
  if (jsonMatch) {
    // 尝试解析每个匹配的 JSON
    for (const match of jsonMatch) {
      try {
        const parsed = JSON.parse(match);
        if ('actionable' in parsed) {
          return {
            actionable: Boolean(parsed.actionable),
            confidence: Number(parsed.confidence) || 0,
            missingInfo: Array.isArray(parsed.missingInfo) ? parsed.missingInfo : [],
            evaluationTime: now,
            reason: parsed.reason,
          };
        }
      } catch {
        // 继续尝试下一个匹配
      }
    }
  }
  
  // 如果无法解析 JSON，根据文本内容进行简单判断
  const isActionable = resultText.toLowerCase().includes('可以') || 
                       resultText.toLowerCase().includes('能够') ||
                       resultText.toLowerCase().includes('actionable');
  
  return {
    actionable: isActionable,
    confidence: isActionable ? 50 : 20,
    missingInfo: isActionable ? [] : ['Unable to parse agent response'],
    evaluationTime: now,
    reason: resultText.substring(0, 500),
  };
}

// 主函数
async function main() {
  const args = parseArgs();
  
  console.log('='.repeat(60));
  console.log('Jira Issue Evaluation Script');
  console.log('='.repeat(60));
  
  // 检查 repo 目录是否存在
  if (!fs.existsSync(args.repoDir)) {
    console.error(`Error: Repository directory does not exist: ${args.repoDir}`);
    process.exit(1);
  }
  
  // 构造评估提示词
  const summary = args.summary || args.issueKey || 'Unknown Issue';
  const description = args.description || '';
  const detail = args.detail || '';
  
  const prompt = `jira 的 issue 如下:
标题: ${summary}

描述: ${description}

详细信息: ${detail}
---
先不要编写代码，根据上面信息，分析这个问题是否能够被定位和修复。

请以 JSON 格式回答，格式如下：
{
  "actionable": true/false,  // 是否可以进行修复
  "confidence": 0-100,       // 修复信心度（0-100）
  "missingInfo": [],         // 缺少的信息列表
  "reason": ""               // 分析原因
}`;
  
  console.log('\nPrompt:');
  console.log('-'.repeat(40));
  console.log(prompt);
  console.log('-'.repeat(40));
  
  const timeout = args.timeout || 180000; // 默认 3 分钟
  
  console.log('\nStarting evaluation...');
  console.log(`Timeout: ${timeout}ms (${timeout / 1000}s)`);
  console.log(`Method: ${args.useSpawn ? 'spawn' : 'exec'}`);
  
  const startTime = Date.now();
  
  try {
    let stdout: string;
    
    if (args.useSpawn) {
      stdout = await evaluateWithSpawn(prompt, args.repoDir, timeout, args.verbose || false, args.apiKey);
    } else {
      stdout = await evaluateWithExec(prompt, args.repoDir, timeout, args.verbose || false, args.apiKey);
      return
    }
    
    const duration = Date.now() - startTime;
    console.log(`\nEvaluation completed in ${duration}ms (${(duration / 1000).toFixed(1)}s)`);
    
    const result = parseAgentResponse(stdout, args.verbose || false);
    
    console.log('\n' + '='.repeat(60));
    console.log('Evaluation Result:');
    console.log('='.repeat(60));
    console.log(JSON.stringify(result, null, 2));
    
    // 返回退出码
    process.exit(result.actionable ? 0 : 1);
    
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`\nEvaluation failed after ${duration}ms (${(duration / 1000).toFixed(1)}s)`);
    
    const errorObj = error as { code?: number; killed?: boolean; signal?: string; message?: string };
    
    console.error('\nError details:');
    console.error('  - code:', errorObj.code);
    console.error('  - killed:', errorObj.killed);
    console.error('  - signal:', errorObj.signal);
    console.error('  - message:', errorObj.message);
    
    if (errorObj.killed || errorObj.code === 143) {
      console.error('\n[ANALYSIS] Process was terminated (likely timeout or manually killed)');
      console.error('Consider:');
      console.error('  1. Increasing timeout with --timeout <ms>');
      console.error('  2. Using spawn mode with --use-spawn for better process control');
      console.error('  3. Checking if cursor-agent is working properly');
    }
    
    process.exit(2);
  }
}

main();
