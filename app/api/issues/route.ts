import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { searchIssues, extractBaseUrl } from '@/lib/jira';
import type { FixTaskConfig } from '@/types';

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

// Issue 简化结构
export interface SimpleIssue {
  id: string;
  key: string;
  summary: string;
  description?: string;
  status: string;
  priority: string;
  assignee: string | null;
  url: string;
  created: string;
  updated: string;
}

// GET /api/issues?configId=xxx - 获取指定配置的 Jira Issues
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const configId = searchParams.get('configId');

    if (!configId) {
      return NextResponse.json(
        { success: false, error: 'Missing configId parameter' },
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
    const baseUrl = extractBaseUrl(config.jiraFilterUrl);

    // 转换为简化结构
    const simpleIssues: SimpleIssue[] = issues.map((issue) => ({
      id: issue.id,
      key: issue.key,
      summary: issue.summary,
      detail: issue.detail,
      description: issue.description,
      status: issue.status,
      priority: issue.priority,
      assignee: issue.assignee,
      url: issue.url || `${baseUrl}/browse/${issue.key}`,
      created: issue.created,
      updated: issue.updated,
    }));

    return NextResponse.json({
      success: true,
      data: {
        issues: simpleIssues,
        total,
        config: {
          id: config.id,
          name: config.name,
          jiraFilterUrl: config.jiraFilterUrl,
          gitlabRepoUrl: config.gitlabRepoUrl,
        },
      },
    });
  } catch (error) {
    console.error('Error fetching issues:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Failed to fetch issues: ${errorMessage}` },
      { status: 500 }
    );
  }
}
