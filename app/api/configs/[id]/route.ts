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

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/configs/[id] - 获取单个配置
export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params;
    const configs = await readConfigs();
    const config = configs.find((c) => c.id === id);

    if (!config) {
      return NextResponse.json(
        { success: false, error: 'Config not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: config });
  } catch (error) {
    console.error('Error reading config:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to read config' },
      { status: 500 }
    );
  }
}

// PUT /api/configs/[id] - 更新配置
export async function PUT(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const configs = await readConfigs();
    const index = configs.findIndex((c) => c.id === id);

    if (index === -1) {
      return NextResponse.json(
        { success: false, error: 'Config not found' },
        { status: 404 }
      );
    }

    const updatedConfig: FixTaskConfig = {
      ...configs[index],
      ...body,
      id: configs[index].id, // 保持 ID 不变
      createdAt: configs[index].createdAt, // 保持创建时间不变
      updatedAt: new Date().toISOString(),
    };

    configs[index] = updatedConfig;
    await writeConfigs(configs);

    return NextResponse.json({ success: true, data: updatedConfig });
  } catch (error) {
    console.error('Error updating config:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update config' },
      { status: 500 }
    );
  }
}

// DELETE /api/configs/[id] - 删除配置
export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params;
    const configs = await readConfigs();
    const index = configs.findIndex((c) => c.id === id);

    if (index === -1) {
      return NextResponse.json(
        { success: false, error: 'Config not found' },
        { status: 404 }
      );
    }

    configs.splice(index, 1);
    await writeConfigs(configs);

    return NextResponse.json({ success: true, message: 'Config deleted' });
  } catch (error) {
    console.error('Error deleting config:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete config' },
      { status: 500 }
    );
  }
}
