// 前端 API 调用工具

import type { FixTaskConfig, TaskMetadata } from '@/types';

const API_BASE = '';

// 通用响应类型
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// 配置 API
export const configsApi = {
  // 获取所有配置
  async getAll(): Promise<FixTaskConfig[]> {
    const response = await fetch(`${API_BASE}/api/configs`);
    const result: ApiResponse<FixTaskConfig[]> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to fetch configs');
    }
    return result.data || [];
  },

  // 获取单个配置
  async getById(id: string): Promise<FixTaskConfig | null> {
    const response = await fetch(`${API_BASE}/api/configs/${id}`);
    const result: ApiResponse<FixTaskConfig> = await response.json();
    if (!result.success) {
      if (response.status === 404) return null;
      throw new Error(result.error || 'Failed to fetch config');
    }
    return result.data || null;
  },

  // 创建配置
  async create(config: Omit<FixTaskConfig, 'id' | 'createdAt' | 'updatedAt'>): Promise<FixTaskConfig> {
    const response = await fetch(`${API_BASE}/api/configs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    const result: ApiResponse<FixTaskConfig> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to create config');
    }
    return result.data!;
  },

  // 更新配置
  async update(id: string, updates: Partial<FixTaskConfig>): Promise<FixTaskConfig> {
    const response = await fetch(`${API_BASE}/api/configs/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const result: ApiResponse<FixTaskConfig> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to update config');
    }
    return result.data!;
  },

  // 删除配置
  async delete(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/api/configs/${id}`, {
      method: 'DELETE',
    });
    const result: ApiResponse<void> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to delete config');
    }
  },
};

// Issue API
export interface SimpleIssue {
  id: string;
  key: string;
  summary: string;
  description?: string;
  status: string;
  priority: string;
  assignee?: string;
  url: string;
  created: string;
  updated: string;
}

export const issuesApi = {
  // 获取配置的 Jira Issues
  async getByConfig(configId: string): Promise<{ issues: SimpleIssue[]; total: number }> {
    const response = await fetch(`${API_BASE}/api/issues?configId=${configId}`);
    const result: ApiResponse<{ issues: SimpleIssue[]; total: number }> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to fetch issues');
    }
    return result.data || { issues: [], total: 0 };
  },
};

// 任务 API
export interface TaskStats {
  total: number;
  pending: number;
  processing: number;
  completed: number;
  failed: number;
}

export const tasksApi = {
  // 获取所有任务
  async getAll(): Promise<{ tasks: TaskMetadata[]; stats: TaskStats }> {
    const response = await fetch(`${API_BASE}/api/tasks`);
    const result: ApiResponse<{ tasks: TaskMetadata[]; stats: TaskStats }> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to fetch tasks');
    }
    return result.data || { tasks: [], stats: { total: 0, pending: 0, processing: 0, completed: 0, failed: 0 } };
  },

  // 获取单个任务
  async getById(issueId: string): Promise<TaskMetadata & { logs: string[] }> {
    const response = await fetch(`${API_BASE}/api/tasks/${issueId}`);
    const result: ApiResponse<TaskMetadata & { logs: string[] }> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to fetch task');
    }
    return result.data!;
  },

  // 更新任务
  async update(issueId: string, updates: Partial<TaskMetadata>): Promise<TaskMetadata> {
    const response = await fetch(`${API_BASE}/api/tasks/${issueId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const result: ApiResponse<TaskMetadata> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to update task');
    }
    return result.data!;
  },

  // 创建分支
  async createBranch(issueId: string): Promise<{ branchName: string }> {
    const response = await fetch(`${API_BASE}/api/tasks/${issueId}/branch`, {
      method: 'POST',
    });
    const result: ApiResponse<{ branchName: string; task: TaskMetadata }> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to create branch');
    }
    return { branchName: result.data!.branchName };
  },
};

// 扫描 API
export const scanApi = {
  // 扫描并创建任务
  async scan(configId: string): Promise<{ created: number; skipped: number; tasks: TaskMetadata[] }> {
    const response = await fetch(`${API_BASE}/api/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ configId }),
    });
    const result: ApiResponse<{ created: number; skipped: number; tasks: TaskMetadata[] }> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to scan issues');
    }
    return result.data!;
  },
};

// 评估 API
export interface EvaluateRequest {
  configId: string;
  issueKey: string;
  summary: string;
  description?: string;
  detail?: string;
  issueUrl?: string;
}

export const evaluateApi = {
  // 评估单个 Issue
  async evaluate(params: EvaluateRequest): Promise<{ task: TaskMetadata; evaluation?: { actionable: boolean; confidence: number } }> {
    const response = await fetch(`${API_BASE}/api/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const result: ApiResponse<{ task: TaskMetadata; evaluation?: { actionable: boolean; confidence: number } }> = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to evaluate issue');
    }
    return result.data!;
  },
};
