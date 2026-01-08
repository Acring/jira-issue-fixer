// 配置数据结构
export interface FixTaskConfig {
  id: string;
  name: string;
  jiraFilterUrl: string;
  gitlabRepoUrl: string;
  autoFix: boolean;
  createdAt: string;
  updatedAt: string;
}

// 任务状态
export type TaskStatus = 'pending' | 'processing' | 'scanning' | 'analyzing' | 'fixing' | 'reviewing' | 'fixed' | 'completed' | 'failed';

// 评估结果
export interface EvaluationResult {
  actionable: boolean;
  confidence: number;
  missingInfo: string[];
  evaluationTime: string;
}

// 修复结果
export interface FixResult {
  sessionId?: string;
  commitMessage?: string;
  modifiedFiles?: string[];
  fixTime: string;
}

// Review 结果
export interface ReviewResult {
  conclusion: 'approve' | 'needs_manual_check' | 'reject';
  reasons: string[];
  reviewTime: string;
}

// PR 信息
export interface PullRequest {
  prUrl: string;
  prNumber?: number;
}

// 任务元数据
export interface TaskMetadata {
  // issue id
  issueId: string;
  // issue key
  issueKey: string;
  // issue 标题
  issueSummary?: string;
  // issue 详情
  issueDetail?: string;
  // issue description
  issueDescription?: string;
  // issue url
  issueUrl: string;
  // config id
  configId?: string;
  // config name
  configName?: string;
  gitlabRepoUrl: string;
  gitlabBranch?: string;
  branchName?: string;
  status: TaskStatus;
  autoFix?: boolean;
  evaluation?: EvaluationResult;
  fixResult?: FixResult;
  reviewResult?: ReviewResult;
  pullRequest?: PullRequest;
  mrUrl?: string;
  error?: string | {
    message: string;
    stack?: string;
    timestamp: string;
  };
  createdAt: string;
  updatedAt: string;
}

// Issue 结果展示
export interface IssueResult {
  id: string;
  key: string;
  summary: string;
  status: TaskStatus;
  actionable: boolean | null;
  confidence: number | null;
  prUrl?: string;
  commitMessage?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

// Jira Issue 数据结构 (扁平化结构，由 lib/jira.ts 映射)
export interface JiraIssue {
  id: string;
  key: string;
  summary: string;
  detail: string;
  description: string;
  issueType: string;
  status: string;
  priority: string;
  assignee: string | null;
  reporter: string | null;
  created: string;
  updated: string;
  url: string;
}
