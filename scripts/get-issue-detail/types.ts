/**
 * 类型定义模块
 */

// 自定义字段定义
export interface CustomFieldDefinition {
  id: string;
  name: string;
  description: string;
  type: string;
}

// 解析后的自定义字段
export interface ParsedCustomField {
  fieldId: string;
  fieldName: string;
  fieldType: string;
  value: string;
  rawValue: unknown;
}

// Jira Issue 结构
export interface JiraIssue {
  id: string;
  key: string;
  summary: string;
  description: string;
  issueType: string;
  status: string;
  priority: string;
  assignee: string | null;
  reporter: string | null;
  created: string;
  updated: string;
  url: string;
  // 原始 API 响应中的所有字段
  rawFields: Record<string, unknown>;
  // 解析后的自定义字段
  customFields: ParsedCustomField[];
  // 评论列表
  comments: JiraComment[];
}

// Jira 配置
export interface JiraConfig {
  baseUrl: string;
  username: string;
  password: string;
}

// Jira 评论
export interface JiraComment {
  id: string;
  author: {
    displayName: string;
    emailAddress: string;
    name: string;
  };
  body: string;
  created: string;
  updated: string;
}

// Jira 附件
export interface JiraAttachment {
  self: string;
  id: string;
  filename: string;
  author: {
    displayName: string;
    emailAddress: string;
  };
  created: string;
  size: number;
  mimeType: string;
  content: string;
  thumbnail?: string;
}

// Jira API Issue 响应
export interface JiraApiIssue {
  key: string;
  fields: Record<string, unknown> & {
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
    attachment?: JiraAttachment[];
  };
}

// CLI 参数
export interface CliArgs {
  issueKey: string;
  baseUrl?: string;
  verbose?: boolean;
}
