import type { JiraIssue } from '@/types';

// Jira 配置
interface JiraConfig {
  baseUrl: string;
  username: string;
  password: string;
}

// 从环境变量获取配置
function getConfig(): JiraConfig {
 
  const baseUrl = process.env.JIRA_BASE_URL || '';
  const username = process.env.JIRA_USERNAME || '';
  const password = process.env.JIRA_PASSWORD || '';

  return { baseUrl, username, password };
}

// 创建认证头
function createAuthHeader(username: string, password: string): string {
  const credentials = Buffer.from(`${username}:${password}`).toString('base64');
  return `Basic ${credentials}`;
}

// 提取 Filter ID 从 URL
export function extractFilterId(filterUrl: string): string | null {
  // 支持格式:
  // https://issue.example.com/rest/api/2/filter/12345
  // https://issue.example.com/issues/?filter=12345
  // 12345 (直接传 ID)
  
  const restApiMatch = filterUrl.match(/\/filter\/(\d+)/);
  if (restApiMatch) {
    return restApiMatch[1];
  }
  
  const queryMatch = filterUrl.match(/filter=(\d+)/);
  if (queryMatch) {
    return queryMatch[1];
  }
  
  if (/^\d+$/.test(filterUrl)) {
    return filterUrl;
  }
  
  return null;
}

// 提取基础 URL
export function extractBaseUrl(filterUrl?: string): string {
  if (!filterUrl) {
    return '';
  }
  const match = filterUrl.match(/^(https?:\/\/[^/]+)/);
  return match ? match[1] : '';
}

/**
 * 获取过滤器信息
 */
export async function getFilter(filterUrl: string): Promise<{ jql: string; name: string } | null> {
  const config = getConfig();
  const filterId = extractFilterId(filterUrl);
  const baseUrl = extractBaseUrl(filterUrl) || config.baseUrl;
  
  if (!filterId || !baseUrl) {
    console.error('Invalid filter URL or missing base URL');
    return null;
  }
  
  try {
    const response = await fetch(`${baseUrl}/rest/api/2/filter/${filterId}`, {
      headers: {
        'Authorization': createAuthHeader(config.username, config.password),
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      console.error(`Failed to get filter: ${response.status} ${response.statusText}`);
      return null;
    }
    
    const data = await response.json();
    return {
      jql: data.jql || '',
      name: data.name || '',
    };
  } catch (error) {
    console.error('Error fetching filter:', error);
    return null;
  }
}

/**
 * 通过 JQL 搜索 Issues
 */
export async function searchIssues(
  filterUrl: string,
  options: { startAt?: number; maxResults?: number } = {}
): Promise<{ issues: JiraIssue[]; total: number }> {
  const config = getConfig();
  const baseUrl = extractBaseUrl(filterUrl) || config.baseUrl;
  
  if (!baseUrl) {
    console.error('Missing Jira base URL');
    return { issues: [], total: 0 };
  }
  
  // 首先获取过滤器的 JQL
  const filter = await getFilter(filterUrl);
  if (!filter) {
    console.error('Failed to get filter JQL');
    return { issues: [], total: 0 };
  }
  
  const { startAt = 0, maxResults = 100 } = options;
  
  try {
    const searchParams = new URLSearchParams({
      jql: filter.jql,
      startAt: String(startAt),
      maxResults: String(maxResults),
      fields: 'key,summary,description,issuetype,status,priority,assignee,reporter,created,updated,customfield_11103',
    });
    
    const response = await fetch(`${baseUrl}/rest/api/2/search?${searchParams}`, {
      headers: {
        'Authorization': createAuthHeader(config.username, config.password),
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      console.error(`Failed to search issues: ${response.status} ${response.statusText}`);
      return { issues: [], total: 0 };
    }
    
    const data = await response.json();
    const issues: JiraIssue[] = data.issues.map((issue: JiraApiIssue) => mapJiraIssue(issue, baseUrl));
    
    return {
      issues,
      total: data.total || 0,
    };
  } catch (error) {
    console.error('Error searching issues:', error);
    return { issues: [], total: 0 };
  }
}

// Jira API 响应类型
interface JiraApiIssue {
  key: string;
  fields: {
    summary: string;
    customfield_11103: string | null;
    description: string | null;
    issuetype?: { name: string };
    status?: { name: string };
    priority?: { name: string };
    assignee?: { displayName: string; emailAddress: string } | null;
    reporter?: { displayName: string; emailAddress: string } | null;
    created: string;
    updated: string;
  };
}

// 映射 Jira API 响应到内部类型
function mapJiraIssue(apiIssue: JiraApiIssue, baseUrl: string): JiraIssue {
  return {
    id: apiIssue.key,
    key: apiIssue.key,
    summary: apiIssue.fields.summary,
    detail: apiIssue.fields.customfield_11103 || '',
    description: apiIssue.fields.description || '',
    issueType: apiIssue.fields.issuetype?.name || 'Unknown',
    status: apiIssue.fields.status?.name || 'Unknown',
    priority: apiIssue.fields.priority?.name || 'Unknown',
    assignee: apiIssue.fields.assignee?.displayName || null,
    reporter: apiIssue.fields.reporter?.displayName || null,
    created: apiIssue.fields.created,
    updated: apiIssue.fields.updated,
    url: `${baseUrl}/browse/${apiIssue.key}`,
  };
}

/**
 * 获取单个 Issue 详情
 */
export async function getIssue(issueKey: string, baseUrl?: string): Promise<JiraIssue | null> {
  const config = getConfig();
  const url = baseUrl || config.baseUrl;
  
  if (!url) {
    console.error('Missing Jira base URL');
    return null;
  }
  
  try {
    const response = await fetch(`${url}/rest/api/2/issue/${issueKey}`, {
      headers: {
        'Authorization': createAuthHeader(config.username, config.password),
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      console.error(`Failed to get issue: ${response.status} ${response.statusText}`);
      return null;
    }
    
    const data = await response.json();
    return mapJiraIssue(data, url);
  } catch (error) {
    console.error('Error fetching issue:', error);
    return null;
  }
}

/**
 * 添加评论到 Issue
 */
export async function addComment(issueKey: string, comment: string, baseUrl?: string): Promise<boolean> {
  const config = getConfig();
  const url = baseUrl || config.baseUrl;
  
  if (!url) {
    console.error('Missing Jira base URL');
    return false;
  }
  
  try {
    const response = await fetch(`${url}/rest/api/2/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: {
        'Authorization': createAuthHeader(config.username, config.password),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ body: comment }),
    });
    
    return response.ok;
  } catch (error) {
    console.error('Error adding comment:', error);
    return false;
  }
}
