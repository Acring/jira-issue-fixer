import fs from 'fs/promises';
import path from 'path';
import type { TaskMetadata, TaskStatus } from '@/types';

// 任务基础目录
const TASKS_BASE_DIR = process.env.TASKS_BASE_DIR || path.join(process.cwd(), 'tasks');

// 日志条目
export interface LogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
}

/**
 * 确保目录存在
 */
async function ensureDir(dir: string): Promise<void> {
  try {
    await fs.access(dir);
  } catch {
    await fs.mkdir(dir, { recursive: true });
  }
}

/**
 * 获取任务目录路径
 */
export function getTaskDir(issueId: string): string {
  return path.join(TASKS_BASE_DIR, issueId);
}

/**
 * 获取仓库目录路径
 */
export function getRepoDir(issueId: string): string {
  return path.join(getTaskDir(issueId), 'repo');
}

/**
 * 获取日志目录路径
 */
export function getLogsDir(issueId: string): string {
  return path.join(getTaskDir(issueId), 'logs');
}

/**
 * 获取元数据文件路径
 */
export function getMetadataPath(issueId: string): string {
  return path.join(getTaskDir(issueId), 'metadata.json');
}

/**
 * 创建任务目录
 */
export async function createTaskDir(issueId: string): Promise<string> {
  const taskDir = getTaskDir(issueId);
  const repoDir = getRepoDir(issueId);
  const logsDir = getLogsDir(issueId);

  await ensureDir(taskDir);
  await ensureDir(repoDir);
  await ensureDir(logsDir);

  return taskDir;
}

/**
 * 读取任务元数据
 */
export async function readMetadata(issueId: string): Promise<TaskMetadata | null> {
  const metadataPath = getMetadataPath(issueId);
  
  try {
    const content = await fs.readFile(metadataPath, 'utf-8');
    return JSON.parse(content) as TaskMetadata;
  } catch {
    return null;
  }
}

/**
 * 写入任务元数据
 */
export async function writeMetadata(issueId: string, metadata: TaskMetadata): Promise<void> {
  const metadataPath = getMetadataPath(issueId);
  const taskDir = getTaskDir(issueId);
  
  await ensureDir(taskDir);
  await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8');
}

/**
 * 更新任务状态
 */
export async function updateStatus(issueId: string, status: TaskStatus): Promise<void> {
  const metadata = await readMetadata(issueId);
  if (metadata) {
    metadata.status = status;
    metadata.updatedAt = new Date().toISOString();
    await writeMetadata(issueId, metadata);
  }
}

/**
 * 更新元数据部分字段
 */
export async function updateMetadata(
  issueId: string, 
  updates: Partial<TaskMetadata>
): Promise<TaskMetadata | null> {
  const metadata = await readMetadata(issueId);
  if (metadata) {
    const updated = {
      ...metadata,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    await writeMetadata(issueId, updated);
    return updated;
  }
  return null;
}

/**
 * 追加日志
 */
export async function appendLog(
  issueId: string, 
  logOrMessage: LogEntry | string,
  level: LogEntry['level'] = 'info'
): Promise<void> {
  const logsDir = getLogsDir(issueId);
  const logFile = path.join(logsDir, 'task.log');
  
  await ensureDir(logsDir);
  
  let logLine: string;
  if (typeof logOrMessage === 'string') {
    const timestamp = new Date().toISOString();
    logLine = `[${timestamp}] [${level.toUpperCase()}] ${logOrMessage}\n`;
  } else {
    logLine = `[${logOrMessage.timestamp}] [${logOrMessage.level.toUpperCase()}] ${logOrMessage.message}\n`;
  }
  
  await fs.appendFile(logFile, logLine, 'utf-8');
}

/**
 * 读取日志
 */
export async function readLogs(issueId: string): Promise<LogEntry[]> {
  const logsDir = getLogsDir(issueId);
  const logFile = path.join(logsDir, 'task.log');
  
  try {
    const content = await fs.readFile(logFile, 'utf-8');
    const lines = content.split('\n').filter(Boolean);
    
    return lines.map((line) => {
      const match = line.match(/^\[(.+?)\] \[(.+?)\] (.+)$/);
      if (match) {
        return {
          timestamp: match[1],
          level: match[2].toLowerCase() as LogEntry['level'],
          message: match[3],
        };
      }
      return {
        timestamp: new Date().toISOString(),
        level: 'info' as const,
        message: line,
      };
    });
  } catch {
    return [];
  }
}

/**
 * 列出所有任务
 */
export async function listTasks(): Promise<string[]> {
  try {
    await ensureDir(TASKS_BASE_DIR);
    const entries = await fs.readdir(TASKS_BASE_DIR, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

/**
 * 获取所有任务元数据
 */
export async function getAllMetadata(): Promise<TaskMetadata[]> {
  const taskIds = await listTasks();
  const metadataList: TaskMetadata[] = [];
  
  for (const taskId of taskIds) {
    const metadata = await readMetadata(taskId);
    if (metadata) {
      metadataList.push(metadata);
    }
  }
  
  return metadataList;
}

/**
 * 检查任务是否存在
 */
export async function taskExists(issueId: string): Promise<boolean> {
  const metadata = await readMetadata(issueId);
  return metadata !== null;
}

/**
 * 删除任务目录
 */
export async function deleteTask(issueId: string): Promise<void> {
  const taskDir = getTaskDir(issueId);
  await fs.rm(taskDir, { recursive: true, force: true });
}
