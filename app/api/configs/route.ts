import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import type { FixTaskConfig } from '@/types';

// 配置存储文件路径
const CONFIG_FILE = path.join(process.cwd(), 'data', 'configs.json');

// 确保数据目录存在
async function ensureDataDir(): Promise<void> {
  const dataDir = path.dirname(CONFIG_FILE);
  try {
    await fs.access(dataDir);
  } catch {
    await fs.mkdir(dataDir, { recursive: true });
  }
}

// 读取配置列表
async function readConfigs(): Promise<FixTaskConfig[]> {
  try {
    await ensureDataDir();
    const content = await fs.readFile(CONFIG_FILE, 'utf-8');
    return JSON.parse(content);
  } catch {
    return [];
  }
}

// 写入配置列表
async function writeConfigs(configs: FixTaskConfig[]): Promise<void> {
  await ensureDataDir();
  await fs.writeFile(CONFIG_FILE, JSON.stringify(configs, null, 2), 'utf-8');
}

// 生成唯一 ID
function generateId(): string {
  return `config-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// GET /api/configs - 获取所有配置
export async function GET() {
  try {
    const configs = await readConfigs();
    return NextResponse.json({ success: true, data: configs });
  } catch (error) {
    console.error('Error reading configs:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to read configs' },
      { status: 500 }
    );
  }
}

// POST /api/configs - 创建新配置
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, jiraFilterUrl, gitlabRepoUrl, autoFix = false } = body;

    // 验证必填字段
    if (!name || !jiraFilterUrl || !gitlabRepoUrl) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: name, jiraFilterUrl, gitlabRepoUrl' },
        { status: 400 }
      );
    }

    const configs = await readConfigs();
    const now = new Date().toISOString();

    const newConfig: FixTaskConfig = {
      id: generateId(),
      name,
      jiraFilterUrl,
      gitlabRepoUrl,
      autoFix,
      createdAt: now,
      updatedAt: now,
    };

    configs.push(newConfig);
    await writeConfigs(configs);

    return NextResponse.json({ success: true, data: newConfig }, { status: 201 });
  } catch (error) {
    console.error('Error creating config:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create config' },
      { status: 500 }
    );
  }
}
