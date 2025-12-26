import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { searchIssues, extractBaseUrl } from '@/lib/jira';
import { createTaskDir, writeMetadata, readMetadata, getRepoDir, appendLog } from '@/lib/storage';
import { generateBranchName, cloneRepoForTask } from '@/lib/gitlab';
import type { FixTaskConfig, TaskMetadata, EvaluationResult } from '@/types';

const execAsync = promisify(exec);

// 调用 evaluate-issue.ts 脚本进行修复可行性评估
async function evaluateWithAgent(
  issueKey: string,
  summary: string,
  description: string,
  detail: string,
  repoDir: string
): Promise<EvaluationResult> {
  const now = new Date().toISOString();
  
  try {
    // 获取 API Key（从环境变量）
    const apiKey = process.env.CURSOR_API_KEY;
    if (!apiKey) {
      console.warn('CURSOR_API_KEY not set, skipping agent evaluation');
      return {
        actionable: false,
        confidence: 0,
        missingInfo: ['CURSOR_API_KEY not configured'],
        evaluationTime: now,
      };
    }
    
    // 构建调用 evaluate-issue.ts 脚本的命令
    // 使用 --api-key 参数传递 API key，避免环境变量问题
    const scriptPath = path.join(process.cwd(), 'scripts', 'evaluate-issue.ts');
    const tsconfigPath = path.join(process.cwd(), 'scripts', 'tsconfig.json');
    
    // 转义参数中的特殊字符
    const escapedSummary = summary.replace(/'/g, "'\"'\"'");
    const escapedDescription = description.replace(/'/g, "'\"'\"'");
    const escapedDetail = detail.replace(/'/g, "'\"'\"'");
    
    const command = [
      'npx', 'ts-node',
      '--project', tsconfigPath,
      scriptPath,
      '--issue-key', issueKey,
      '--summary', `'${escapedSummary}'`,
      '--description', `'${escapedDescription}'`,
      '--detail', `'${escapedDetail}'`,
      '--repo-dir', repoDir,
      '--api-key', apiKey,
      '--timeout', '300000', // 5分钟超时
      '--use-spawn', // 使用 spawn 模式更稳定
    ].join(' ');
    
    console.log(`[${issueKey}] Running evaluate-issue.ts script...`);
    
    const { stdout, stderr } = await execAsync(command, {
      timeout: 360000, // 6分钟总超时（比脚本超时多1分钟）
      maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      cwd: process.cwd(), // 在项目根目录执行
      killSignal: 'SIGTERM',
    });
    
    if (stderr) {
      console.warn(`[${issueKey}] Script stderr:`, stderr);
    }
    
    // 从脚本输出中解析评估结果
    // 脚本会输出 "Evaluation Result:" 后跟 JSON
    const resultMatch = stdout.match(/Evaluation Result:\s*=+\s*([\s\S]*?)$/m);
    
    if (resultMatch) {
      try {
        // 提取 JSON 部分
        const jsonStr = resultMatch[1].trim();
        const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          return {
            actionable: Boolean(parsed.actionable),
            confidence: Number(parsed.confidence) || 0,
            missingInfo: Array.isArray(parsed.missingInfo) ? parsed.missingInfo : [],
            evaluationTime: now,
          };
        }
      } catch (parseError) {
        console.error(`[${issueKey}] Failed to parse script output:`, parseError);
      }
    }
    
    // 如果无法解析输出，返回默认失败结果
    return {
      actionable: false,
      confidence: 0,
      missingInfo: ['Unable to parse evaluation script output'],
      evaluationTime: now,
    };
    
  } catch (error) {
    const errorObj = error as { code?: number; killed?: boolean; signal?: string; message?: string; stdout?: string; stderr?: string };
    console.error(`Error evaluating issue ${issueKey}:`, error);
    
    // 尝试从 stdout 中提取结果（即使命令失败也可能有输出）
    if (errorObj.stdout) {
      const resultMatch = errorObj.stdout.match(/Evaluation Result:\s*=+\s*([\s\S]*?)$/m);
      if (resultMatch) {
        try {
          const jsonStr = resultMatch[1].trim();
          const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            return {
              actionable: Boolean(parsed.actionable),
              confidence: Number(parsed.confidence) || 0,
              missingInfo: Array.isArray(parsed.missingInfo) ? parsed.missingInfo : [],
              evaluationTime: now,
            };
          }
        } catch {
          // 解析失败，继续使用错误处理
        }
      }
    }
    
    // 判断错误类型
    let errorMessage = 'Unknown error';
    if (errorObj.killed || errorObj.code === 143) {
      errorMessage = 'Evaluation process was terminated (timeout or killed)';
    } else if (errorObj.signal) {
      errorMessage = `Evaluation process terminated with signal: ${errorObj.signal}`;
    } else if (error instanceof Error) {
      errorMessage = error.message;
    } else {
      errorMessage = String(error);
    }
    
    return {
      actionable: false,
      confidence: 0,
      missingInfo: [`Agent evaluation error: ${errorMessage}`],
      evaluationTime: now,
    };
  }
}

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

// POST /api/scan - 扫描 Issues
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { configId } = body;

    if (!configId) {
      return NextResponse.json(
        { success: false, error: 'Missing configId' },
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

    // 从 Jira 获取 Issues
    const { issues, total } = await searchIssues(config.jiraFilterUrl);

    if (issues.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          scanned: 0,
          created: 0,
          skipped: 0,
          completed: 0,
          issues: [],
        },
      });
    }

    const jiraBaseUrl = extractBaseUrl(config.jiraFilterUrl);
    const results: TaskMetadata[] = [];
    let created = 0;
    let skipped = 0;
    let completed = 0;
    let processed = 0;
    const MAX_SCAN_ISSUES = 2; // 每次最多扫描2个issue（测试阶段）

    // 为每个 Issue 创建任务目录
    for (const issue of issues) {
      // 如果已经处理了5个未完成的任务，停止扫描
      if (processed >= MAX_SCAN_ISSUES) {
        break;
      }

      const existingMetadata = await readMetadata(issue.key);

      if (existingMetadata) {
        // 检查是否已完成（completed 或 fixed 状态）
        if (existingMetadata.status === 'completed' || existingMetadata.status === 'fixed') {
          completed++;
          continue; // 跳过已完成的任务，不计入processed
        }
        // 任务已存在但未完成，跳过但更新 issue 信息
        skipped++;
        results.push(existingMetadata);
        processed++;
        continue;
      }

      // 创建任务目录
      await createTaskDir(issue.key);

      // 创建任务元数据
      const now = new Date().toISOString();
      const metadata: TaskMetadata = {
        issueId: issue.key,
        issueKey: issue.key,
        issueSummary: issue.summary,
        issueDetail: issue.detail,
        issueDescription: issue.description,
        issueUrl: issue.url || `${jiraBaseUrl}/browse/${issue.key}`,
        configId: config.id,
        configName: config.name,
        gitlabRepoUrl: config.gitlabRepoUrl,
        branchName: generateBranchName(issue.key),
        status: 'pending',
        autoFix: config.autoFix,
        createdAt: now,
        updatedAt: now,
      };

      await writeMetadata(issue.key, metadata);
      
      // 先克隆仓库到 repo 目录
      const repoDir = getRepoDir(issue.key);
      const cloneResult = await cloneRepoForTask(issue.key, config.gitlabRepoUrl);
      
      if (!cloneResult.success) {
        console.error(`Failed to clone repo for ${issue.key}:`, cloneResult.error);
        // 更新 metadata 记录克隆失败
        metadata.status = 'failed';
        metadata.updatedAt = new Date().toISOString();
        await writeMetadata(issue.key, metadata);
        await appendLog(issue.key, `Failed to clone repo: ${cloneResult.error}`, 'error');
        results.push(metadata);
        continue;
      }
      
      await appendLog(issue.key, `Repository cloned successfully to ${repoDir}`, 'info');
      
      // 调用 agent 进行修复可行性评估（在 repo 目录下执行）
      const evaluation = await evaluateWithAgent(issue.key, issue.summary, issue.description || '', issue.detail || '', repoDir);
      
      // 更新 metadata 中的评估结果
      metadata.evaluation = evaluation;
      metadata.status = evaluation.actionable ? 'analyzing' : 'pending';
      metadata.updatedAt = new Date().toISOString();
      await writeMetadata(issue.key, metadata);
      
      created++;
      processed++;
      results.push(metadata);
    }

    return NextResponse.json({
      success: true,
      data: {
        scanned: processed,
        total,
        created,
        skipped,
        completed,
        issues: results,
      },
    });
  } catch (error) {
    console.error('Error scanning issues:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to scan issues' },
      { status: 500 }
    );
  }
}
