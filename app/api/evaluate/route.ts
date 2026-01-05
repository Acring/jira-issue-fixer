import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { spawn } from 'child_process';
import { createTaskDir, writeMetadata, readMetadata, getRepoDir, appendLog } from '@/lib/storage';
import { generateBranchName, cloneRepoForTask } from '@/lib/gitlab';
import type { FixTaskConfig, TaskMetadata, EvaluationResult } from '@/types';

const CURSOR_API_KEY = process.env.CURSOR_API_KEY || '';

// 配置存储文件路径
const CONFIG_FILE = path.join(process.cwd(), 'data', 'configs.json');

// 读取配置列表
async function readConfigs(): Promise<FixTaskConfig[]> {
  try {
    const content = await fs.readFile(CONFIG_FILE, 'utf-8');
    return JSON.parse(content);
  } catch {
    return [];
  }
}

// Agent 响应类型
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

// 直接调用 cursor-agent 命令行进行修复可行性评估
async function evaluateWithAgent(
  issueKey: string,
  summary: string,
  description: string,
  detail: string,
  repoDir: string
): Promise<EvaluationResult> {
  const now = new Date().toISOString();
  const timeout = 300000; // 5 分钟超时
  
  // 检查 API Key
  if (!CURSOR_API_KEY) {
    console.warn('CURSOR_API_KEY not set, skipping agent evaluation');
    return {
      actionable: false,
      confidence: 0,
      missingInfo: ['CURSOR_API_KEY not configured'],
      evaluationTime: now,
    };
  }
  
  // 构造评估提示词
  const prompt = `jira 的 issue 如下:
标题: ${summary}

描述: ${description}

详细信息: ${detail}
---
先不要编写代码，根据上面信息，分析这个问题是否能够被定位和修复。

请以 JSON 格式回答，格式如下：
{
  "actionable": true/false,  // 是否可以进行修复，如果缺少信息，则返回 false
  "confidence": 0-100,       // 修复信心度（0-100）
  "missingInfo": [],         // 缺少的信息列表
  "reason": ""               // 分析原因
}`;
  
  console.log(`[${issueKey}] 调用 cursor-agent 进行评估...`);
  
  return new Promise((resolve) => {
    const startTime = Date.now();
    
    const args = [
      '-p',
      '--output-format', 'json',
      '--model', 'composer-1',
      prompt
    ];
    
    const child = spawn('cursor-agent', args, {
      cwd: repoDir,
      env: {
        ...process.env,
        CURSOR_API_KEY: CURSOR_API_KEY,
      },
      stdio: ['inherit', 'pipe', 'pipe'],
    });
    
    let stdout = '';
    let stderr = '';
    
    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });
    
    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });
    
    const timeoutId = setTimeout(() => {
      console.log(`[${issueKey}] 评估超时，终止进程...`);
      child.kill('SIGTERM');
      setTimeout(() => {
        if (!child.killed) {
          child.kill('SIGKILL');
        }
      }, 5000);
    }, timeout);
    
    child.on('close', (code, signal) => {
      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;
      
      console.log(`[${issueKey}] cursor-agent 执行完成，耗时 ${duration}ms，退出码: ${code}`);
      
      if (stderr) {
        console.warn(`[${issueKey}] stderr:`, stderr);
      }
      
      // 解析结果
      const result = parseAgentResponse(issueKey, stdout, code, signal, now);
      resolve(result);
    });
    
    child.on('error', (err) => {
      clearTimeout(timeoutId);
      console.error(`[${issueKey}] cursor-agent 执行错误:`, err);
      resolve({
        actionable: false,
        confidence: 0,
        missingInfo: [`Agent execution error: ${err.message}`],
        evaluationTime: now,
      });
    });
  });
}

// 解析 agent 响应
function parseAgentResponse(
  issueKey: string,
  stdout: string,
  exitCode: number | null,
  signal: NodeJS.Signals | null,
  evaluationTime: string
): EvaluationResult {
  // 如果进程被信号终止
  if (signal) {
    return {
      actionable: false,
      confidence: 0,
      missingInfo: [`Process terminated by signal: ${signal}`],
      evaluationTime,
    };
  }
  
  // 尝试解析 JSON 响应
  let agentResponse: AgentResponse;
  try {
    agentResponse = JSON.parse(stdout.trim());
  } catch {
    console.error(`[${issueKey}] 无法解析 agent 响应为 JSON`);
    console.error(`[${issueKey}] Raw output:`, stdout.substring(0, 500));
    return {
      actionable: false,
      confidence: 0,
      missingInfo: ['Failed to parse agent response as JSON'],
      evaluationTime,
    };
  }
  
  // 检查 agent 是否返回错误
  if (agentResponse.is_error) {
    console.error(`[${issueKey}] Agent 返回错误:`, agentResponse.result);
    return {
      actionable: false,
      confidence: 0,
      missingInfo: ['Agent evaluation failed: ' + agentResponse.result],
      evaluationTime,
    };
  }
  
  // 从 agent 响应中解析评估结果
  const resultText = agentResponse.result;
  
  // 尝试匹配 JSON（支持多行）
  const jsonMatch = resultText.match(/\{[\s\S]*?\}/g);
  
  if (jsonMatch) {
    for (const match of jsonMatch) {
      try {
        const parsed = JSON.parse(match);
        if ('actionable' in parsed) {
          return {
            actionable: Boolean(parsed.actionable),
            confidence: Number(parsed.confidence) || 0,
            missingInfo: Array.isArray(parsed.missingInfo) ? parsed.missingInfo : [],
            evaluationTime,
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
    missingInfo: isActionable ? [] : ['Unable to parse structured response from agent'],
    evaluationTime,
  };
}

// POST /api/evaluate - 评估单个 Issue
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { configId, issueKey, summary, description, detail, issueUrl } = body;

    if (!configId || !issueKey || !summary) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: configId, issueKey, summary' },
        { status: 400 }
      );
    }

    // 获取配置
    const configs = await readConfigs();
    const config = configs.find((c) => c.id === configId);

    if (!config) {
      return NextResponse.json(
        { success: false, error: 'Config not found' },
        { status: 404 }
      );
    }

    // 检查是否已有任务
    const existingMetadata = await readMetadata(issueKey);
    
    if (existingMetadata) {
      // 如果任务已完成，返回已有结果
      if (existingMetadata.status === 'completed' || existingMetadata.status === 'fixed') {
        return NextResponse.json({
          success: true,
          data: {
            task: existingMetadata,
            message: 'Task already completed',
          },
        });
      }
      
      // 如果正在评估中，返回进行中状态
      if (existingMetadata.status === 'analyzing' || existingMetadata.status === 'processing') {
        return NextResponse.json({
          success: true,
          data: {
            task: existingMetadata,
            message: 'Evaluation in progress',
          },
        });
      }
    }

    // 创建或更新任务目录
    await createTaskDir(issueKey);

    // 创建任务元数据
    const now = new Date().toISOString();
    const metadata: TaskMetadata = {
      issueId: issueKey,
      issueKey: issueKey,
      issueSummary: summary,
      issueDetail: detail || '',
      issueDescription: description || '',
      issueUrl: issueUrl || '',
      configId: config.id,
      configName: config.name,
      gitlabRepoUrl: config.gitlabRepoUrl,
      branchName: generateBranchName(issueKey),
      status: 'analyzing',
      autoFix: config.autoFix,
      createdAt: existingMetadata?.createdAt || now,
      updatedAt: now,
    };

    await writeMetadata(issueKey, metadata);

    // 克隆仓库（如果尚未存在）
    const repoDir = getRepoDir(issueKey);
    const gitDir = path.join(repoDir, '.git');
    let repoExists = false;
    
    try {
      await fs.access(gitDir);
      repoExists = true;
      await appendLog(issueKey, `Repository already exists at ${repoDir}, skipping clone`, 'info');
    } catch {
      // 仓库不存在，需要 clone
    }

    if (!repoExists) {
      const cloneResult = await cloneRepoForTask(issueKey, config.gitlabRepoUrl);

      if (!cloneResult.success) {
        console.error(`Failed to clone repo for ${issueKey}:`, cloneResult.error);
        metadata.status = 'failed';
        metadata.error = { message: `Failed to clone repo: ${cloneResult.error}`, timestamp: new Date().toISOString() };
        metadata.updatedAt = new Date().toISOString();
        await writeMetadata(issueKey, metadata);
        await appendLog(issueKey, `Failed to clone repo: ${cloneResult.error}`, 'error');
        
        return NextResponse.json({
          success: false,
          error: `Failed to clone repository: ${cloneResult.error}`,
          data: { task: metadata },
        }, { status: 500 });
      }

      await appendLog(issueKey, `Repository cloned successfully to ${repoDir}`, 'info');
    }

    // 进行评估
    const evaluation = await evaluateWithAgent(
      issueKey,
      summary,
      description || '',
      detail || '',
      repoDir
    );

    // 更新 metadata 中的评估结果
    metadata.evaluation = evaluation;
    metadata.status =  'pending';
    metadata.updatedAt = new Date().toISOString();
    await writeMetadata(issueKey, metadata);

    await appendLog(issueKey, `Evaluation completed: actionable=${evaluation.actionable}, confidence=${evaluation.confidence}`, 'info');

    return NextResponse.json({
      success: true,
      data: {
        task: metadata,
        evaluation,
      },
    });
  } catch (error) {
    console.error('Error evaluating issue:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to evaluate issue' },
      { status: 500 }
    );
  }
}

