import { exec } from 'child_process';
import { promisify } from 'util';
import { getRepoDir } from './storage';

const execAsync = promisify(exec);

// GitLab 配置
interface GitLabConfig {
  token: string;
}

// 从环境变量获取配置
function getConfig(): GitLabConfig {
  const token = process.env.GITLAB_TOKEN || '';
  return { token };
}

// 提取项目路径从 URL
export function extractProjectPath(repoUrl: string): string | null {
  // 支持格式:
  // https://gitlab.com/org/repo.git
  // https://gitlab.com/org/repo
  // git@gitlab.com:org/repo.git
  // org/repo
  
  // HTTPS 格式
  let match = repoUrl.match(/https?:\/\/[^/]+\/(.+?)(?:\.git)?$/);
  if (match) {
    return match[1].replace(/\.git$/, '');
  }
  
  // SSH 格式
  match = repoUrl.match(/git@[^:]+:(.+?)(?:\.git)?$/);
  if (match) {
    return match[1].replace(/\.git$/, '');
  }
  
  // 直接路径格式
  if (repoUrl.includes('/') && !repoUrl.includes('://') && !repoUrl.includes('@')) {
    return repoUrl.replace(/\.git$/, '');
  }
  
  return null;
}

// 提取 GitLab 基础 URL
export function extractGitLabBaseUrl(repoUrl: string): string {
  const match = repoUrl.match(/^(https?:\/\/[^/]+)/);
  if (match) {
    return match[1];
  }
  
  // SSH 格式默认使用 gitlab.com
  const sshMatch = repoUrl.match(/git@([^:]+):/);
  if (sshMatch) {
    return `https://${sshMatch[1]}`;
  }
  
  return 'https://gitlab.com';
}

// 编码项目路径用于 API 请求
function encodeProjectPath(projectPath: string): string {
  return encodeURIComponent(projectPath);
}

/**
 * 克隆仓库
 */
export async function cloneRepo(
  repoUrl: string,
  targetDir: string,
  branch?: string
): Promise<{ success: boolean; error?: string }> {
  const config = getConfig();
  
  // 如果有 token，修改 URL 添加认证
  let authUrl = repoUrl;
  if (config.token && repoUrl.startsWith('https://')) {
    const url = new URL(repoUrl);
    url.username = 'oauth2';
    url.password = config.token;
    authUrl = url.toString();
  }
  
  try {
    const branchArg = branch ? `-b ${branch}` : '';
    const command = `git clone ${branchArg} --depth 1 "${authUrl}" "${targetDir}"`;
    
    await execAsync(command, { maxBuffer: 10 * 1024 * 1024 });
    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Clone error:', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * 为任务克隆仓库
 */
export async function cloneRepoForTask(
  issueId: string,
  repoUrl: string,
  branch?: string
): Promise<{ success: boolean; error?: string }> {
  const repoDir = getRepoDir(issueId);
  return cloneRepo(repoUrl, repoDir, branch);
}

/**
 * 创建分支
 */
export async function createBranch(
  issueId: string,
  branchName: string
): Promise<{ success: boolean; error?: string }> {
  const repoDir = getRepoDir(issueId);
  
  try {
    await execAsync(`git checkout -b "${branchName}"`, { cwd: repoDir });
    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Create branch error:', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * 推送分支到远程
 */
export async function pushBranch(
  issueId: string,
  branchName: string
): Promise<{ success: boolean; error?: string }> {
  const repoDir = getRepoDir(issueId);
  
  try {
    await execAsync(`git push -u origin "${branchName}"`, { cwd: repoDir });
    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Push branch error:', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * 提交更改
 */
export async function commitChanges(
  issueId: string,
  message: string
): Promise<{ success: boolean; error?: string }> {
  const repoDir = getRepoDir(issueId);
  
  try {
    await execAsync('git add -A', { cwd: repoDir });
    await execAsync(`git commit -m "${message.replace(/"/g, '\\"')}"`, { cwd: repoDir });
    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Commit error:', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * 获取项目默认分支
 */
export async function getDefaultBranch(repoUrl: string): Promise<string | null> {
  const config = getConfig();
  const baseUrl = extractGitLabBaseUrl(repoUrl);
  const projectPath = extractProjectPath(repoUrl);
  
  if (!projectPath) {
    console.error('Invalid repo URL');
    return null;
  }
  
  try {
    const response = await fetch(
      `${baseUrl}/api/v4/projects/${encodeProjectPath(projectPath)}`,
      {
        headers: {
          'Authorization': config.token,
        },
      }
    );
    
    if (!response.ok) {
      console.error(`Failed to get project: ${response.status}`);
      return null;
    }
    
    const data = await response.json();
    return data.default_branch || 'main';
  } catch (error) {
    console.error('Error fetching project:', error);
    return null;
  }
}

/**
 * 通过 API 创建分支
 */
export async function createBranchViaApi(
  repoUrl: string,
  branchName: string,
  ref: string
): Promise<{ success: boolean; error?: string }> {
  const config = getConfig();
  const baseUrl = extractGitLabBaseUrl(repoUrl);
  const projectPath = extractProjectPath(repoUrl);
  
  if (!projectPath) {
    return { success: false, error: 'Invalid repo URL' };
  }
  
  try {
    const response = await fetch(
      `${baseUrl}/api/v4/projects/${encodeProjectPath(projectPath)}/repository/branches`,
      {
        method: 'POST',
        headers: {
          'PRIVATE-TOKEN': config.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          branch: branchName,
          ref: ref,
        }),
      }
    );
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.message || `HTTP ${response.status}`;
      return { success: false, error: errorMessage };
    }
    
    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: errorMessage };
  }
}

/**
 * 检查分支是否存在
 */
export async function branchExists(repoUrl: string, branchName: string): Promise<boolean> {
  const config = getConfig();
  const baseUrl = extractGitLabBaseUrl(repoUrl);
  const projectPath = extractProjectPath(repoUrl);
  
  if (!projectPath) {
    return false;
  }
  
  try {
    const response = await fetch(
      `${baseUrl}/api/v4/projects/${encodeProjectPath(projectPath)}/repository/branches/${encodeURIComponent(branchName)}`,
      {
        headers: {
          'PRIVATE-TOKEN': config.token,
        },
      }
    );
    
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * 创建 Merge Request
 */
export async function createMergeRequest(
  repoUrl: string,
  options: {
    sourceBranch: string;
    targetBranch: string;
    title: string;
    description?: string;
  }
): Promise<{ success: boolean; url?: string; error?: string }> {
  const config = getConfig();
  const baseUrl = extractGitLabBaseUrl(repoUrl);
  const projectPath = extractProjectPath(repoUrl);
  
  if (!projectPath) {
    return { success: false, error: 'Invalid repo URL' };
  }
  
  try {
    const response = await fetch(
      `${baseUrl}/api/v4/projects/${encodeProjectPath(projectPath)}/merge_requests`,
      {
        method: 'POST',
        headers: {
          'PRIVATE-TOKEN': config.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          source_branch: options.sourceBranch,
          target_branch: options.targetBranch,
          title: options.title,
          description: options.description || '',
        }),
      }
    );
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.message || `HTTP ${response.status}`;
      return { success: false, error: errorMessage };
    }
    
    const data = await response.json();
    return { success: true, url: data.web_url };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: errorMessage };
  }
}

/**
 * 生成分支名称
 */
export function generateBranchName(issueKey: string): string {
  const sanitized = issueKey.replace(/[^a-zA-Z0-9-]/g, '-').toLowerCase();
  return `fix/${sanitized}`;
}
