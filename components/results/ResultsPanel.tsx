"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import type { IssueResult, TaskStatus } from "@/types";
import {
  IconSearch,
  IconExternalLink,
  IconCheck,
  IconX,
  IconClock,
  IconLoader2,
  IconAlertTriangle,
  IconFilter,
  IconGitPullRequest,
} from "@tabler/icons-react";

interface ResultsPanelProps {
  issues: IssueResult[];
  onRefresh: () => void;
  isLoading: boolean;
}

type StatusFilter = TaskStatus | "all";

export function ResultsPanel({ issues, onRefresh, isLoading }: ResultsPanelProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");

  // 过滤后的 issues
  const filteredIssues = React.useMemo(() => {
    return issues.filter((issue) => {
      // 搜索过滤
      const matchesSearch =
        searchQuery === "" ||
        issue.key.toLowerCase().includes(searchQuery.toLowerCase()) ||
        issue.summary.toLowerCase().includes(searchQuery.toLowerCase());

      // 状态过滤
      const matchesStatus = statusFilter === "all" || issue.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [issues, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      {/* 过滤器 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">结果筛选</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="搜索 Issue Key 或摘要..."
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="w-full sm:w-48">
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
                <SelectTrigger>
                  <IconFilter className="mr-2 h-4 w-4" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="pending">等待中</SelectItem>
                  <SelectItem value="scanning">扫描中</SelectItem>
                  <SelectItem value="analyzing">分析中</SelectItem>
                  <SelectItem value="fixing">修复中</SelectItem>
                  <SelectItem value="reviewing">审查中</SelectItem>
                  <SelectItem value="completed">已完成</SelectItem>
                  <SelectItem value="failed">失败</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" onClick={onRefresh} disabled={isLoading}>
              {isLoading ? (
                <IconLoader2 className="h-4 w-4 animate-spin" />
              ) : (
                "刷新"
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 结果统计 */}
      <div className="text-sm text-muted-foreground">
        显示 {filteredIssues.length} / {issues.length} 个结果
      </div>

      {/* 结果列表 */}
      <div className="space-y-4">
        {filteredIssues.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-10">
              <IconAlertTriangle className="h-10 w-10 text-muted-foreground mb-4" />
              <p className="text-muted-foreground">暂无匹配的结果</p>
              <p className="text-sm text-muted-foreground">尝试调整筛选条件</p>
            </CardContent>
          </Card>
        ) : (
          filteredIssues.map((issue) => <IssueResultCard key={issue.id} issue={issue} />)
        )}
      </div>
    </div>
  );
}

function IssueResultCard({ issue }: { issue: IssueResult }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="text-base">{issue.key}</CardTitle>
              <StatusBadge status={issue.status} />
              {issue.actionable !== null && (
                <Badge variant={issue.actionable ? "default" : "secondary"}>
                  {issue.actionable ? "可修复" : "不可修复"}
                </Badge>
              )}
              {issue.confidence !== null && (
                <Badge variant="outline" className="text-xs">
                  置信度: {Math.round(issue.confidence * 100)}%
                </Badge>
              )}
            </div>
            <CardDescription className="mt-1 line-clamp-2">{issue.summary}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {/* 时间信息 */}
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span>创建: {formatDate(issue.createdAt)}</span>
            <span>更新: {formatDate(issue.updatedAt)}</span>
          </div>

          {/* PR 信息 */}
          {issue.prUrl && (
            <div className="flex items-center gap-2">
              <IconGitPullRequest className="h-4 w-4 text-green-500" />
              <a
                href={issue.prUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary hover:underline flex items-center gap-1"
              >
                查看 Pull Request
                <IconExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {/* Commit 信息 */}
          {issue.commitMessage && (
            <div className="bg-muted rounded-md p-3">
              <p className="text-xs text-muted-foreground mb-1">Commit 信息</p>
              <p className="text-sm font-mono whitespace-pre-wrap">{issue.commitMessage}</p>
            </div>
          )}

          {/* 错误信息 */}
          {issue.errorMessage && (
            <div className="bg-destructive/10 text-destructive rounded-md p-3">
              <p className="text-xs font-medium mb-1">错误信息</p>
              <p className="text-sm font-mono whitespace-pre-wrap">{issue.errorMessage}</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: TaskStatus }) {
  const config: Record<TaskStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ReactNode }> = {
    pending: { label: "等待中", variant: "secondary", icon: <IconClock className="h-3 w-3" /> },
    processing: { label: "处理中", variant: "outline", icon: <IconLoader2 className="h-3 w-3 animate-spin" /> },
    scanning: { label: "扫描中", variant: "outline", icon: <IconLoader2 className="h-3 w-3 animate-spin" /> },
    analyzing: { label: "分析中", variant: "outline", icon: <IconLoader2 className="h-3 w-3 animate-spin" /> },
    fixing: { label: "修复中", variant: "default", icon: <IconLoader2 className="h-3 w-3 animate-spin" /> },
    reviewing: { label: "审查中", variant: "default", icon: <IconLoader2 className="h-3 w-3 animate-spin" /> },
    fixed: { label: "已修复", variant: "default", icon: <IconCheck className="h-3 w-3" /> },
    completed: { label: "已完成", variant: "default", icon: <IconCheck className="h-3 w-3" /> },
    failed: { label: "失败", variant: "destructive", icon: <IconX className="h-3 w-3" /> },
  };

  const { label, variant, icon } = config[status];

  return (
    <Badge variant={variant} className="flex items-center gap-1">
      {icon}
      {label}
    </Badge>
  );
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default ResultsPanel;
