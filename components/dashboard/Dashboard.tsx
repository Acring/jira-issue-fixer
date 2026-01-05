"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import type { FixTaskConfig, IssueResult } from "@/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { IconPlayerPlay, IconRefresh, IconBug, IconCheck, IconX, IconClock, IconLoader2, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { extractBaseUrl } from "@/lib/jira";

interface DashboardProps {
  configs: FixTaskConfig[];
  selectedConfigId: string | null;
  onSelectConfig: (configId: string) => void;
  onEvaluateIssue: (issueKey: string) => void;
  issues: IssueResult[];
  evaluatingIssueKeys: Set<string>;
}

export function Dashboard({
  configs,
  selectedConfigId,
  onSelectConfig,
  onEvaluateIssue,
  issues,
  evaluatingIssueKeys,
}: DashboardProps) {
  const selectedConfig = configs.find((c) => c.id === selectedConfigId);

  // 统计数据
  const stats = React.useMemo(() => {
    const total = issues.length;
    const pending = issues.filter((i) => i.status === "pending").length;
    const analyzing = issues.filter((i) => i.status === "analyzing" || i.status === "scanning").length;
    const fixing = issues.filter((i) => i.status === "fixing" || i.status === "reviewing").length;
    const completed = issues.filter((i) => i.status === "completed").length;
    const failed = issues.filter((i) => i.status === "failed").length;
    const actionable = issues.filter((i) => i.actionable === true).length;

    return { total, pending, analyzing, fixing, completed, failed, actionable };
  }, [issues]);

  return (
    <div className="space-y-6">
      {/* 配置选择 */}
      <Card>
        <CardHeader>
          <CardTitle>Issue 修复任务</CardTitle>
          <CardDescription>选择一个配置来查看状态或开始修复任务</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <Select value={selectedConfigId ?? ""} onValueChange={(value) => value && onSelectConfig(value)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {configs.map((config) => (
                    <SelectItem key={config.id} value={config.id}>
                      <div className="flex items-center gap-2">
                        <span>{config.name}</span>
                        {config.autoFix && (
                          <Badge variant="secondary" className="text-xs">
                            自动修复
                          </Badge>
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 配置详情 */}
      {selectedConfig && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">配置详情</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-medium text-muted-foreground">任务名称</dt>
                <dd className="mt-1 text-sm">{selectedConfig.name}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-muted-foreground">自动修复</dt>
                <dd className="mt-1">
                  <Badge variant={selectedConfig.autoFix ? "default" : "secondary"}>
                    {selectedConfig.autoFix ? "已开启" : "已关闭"}
                  </Badge>
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">Jira Filter URL</dt>
                <dd className="mt-1 text-sm font-mono text-xs break-all">
                  {selectedConfig.jiraFilterUrl}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">GitLab 仓库 URL</dt>
                <dd className="mt-1 text-sm font-mono text-xs break-all">
                  {selectedConfig.gitlabRepoUrl}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}

      {/* 统计卡片 */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">总 Issues</CardTitle>
            <IconBug className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-xs text-muted-foreground">
              {stats.actionable} 个可自动修复
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">处理中</CardTitle>
            <IconClock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.analyzing + stats.fixing}</div>
            <p className="text-xs text-muted-foreground">
              {stats.analyzing} 分析中, {stats.fixing} 修复中
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">已完成</CardTitle>
            <IconCheck className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.completed}</div>
            <p className="text-xs text-muted-foreground">
              {stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0}% 完成率
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">失败</CardTitle>
            <IconX className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{stats.failed}</div>
            <p className="text-xs text-muted-foreground">
              {stats.pending} 个等待处理
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Issues 列表 */}
      {issues.length > 0 && (
        <IssuesTable 
          selectedConfig={selectedConfig}
          issues={issues} 
          onEvaluateIssue={onEvaluateIssue}
          evaluatingIssueKeys={evaluatingIssueKeys}
        />
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: IssueResult["status"] }) {
  const variants: Record<IssueResult["status"], { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    pending: { label: "等待中", variant: "secondary" },
    processing: { label: "处理中", variant: "outline" },
    scanning: { label: "扫描中", variant: "outline" },
    analyzing: { label: "分析中", variant: "outline" },
    fixing: { label: "修复中", variant: "default" },
    reviewing: { label: "审查中", variant: "default" },
    fixed: { label: "已修复", variant: "default" },
    completed: { label: "已完成", variant: "default" },
    failed: { label: "失败", variant: "destructive" },
  };

  const config = variants[status];
  return <Badge variant={config.variant}>{config.label}</Badge>;
}

interface IssuesTableProps {
  selectedConfig?: FixTaskConfig;
  issues: IssueResult[];
  onEvaluateIssue: (issueKey: string) => void;
  evaluatingIssueKeys: Set<string>;
}

function IssuesTable({ selectedConfig, issues, onEvaluateIssue, evaluatingIssueKeys }: IssuesTableProps) {
  const [currentPage, setCurrentPage] = React.useState(1);
  const pageSize = 10;

  // 按更新时间降序排序
  const sortedIssues = React.useMemo(() => {
    return issues.slice()
  }, [issues]);

  const totalPages = Math.ceil(sortedIssues.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentIssues = sortedIssues.slice(startIndex, endIndex);

  const goToPage = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };
  const jiraBaseUrl = extractBaseUrl(selectedConfig?.jiraFilterUrl);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Issues 列表</CardTitle>
        <CardDescription>
          共 {issues.length} 个 Issues，当前显示第 {startIndex + 1}-{Math.min(endIndex, sortedIssues.length)} 个
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[120px]">Issue Key</TableHead>
              <TableHead>摘要</TableHead>
              <TableHead className="w-[100px]">可修复</TableHead>
              <TableHead className="w-[80px]">置信度</TableHead>
              <TableHead className="w-[100px]">状态</TableHead>
              <TableHead className="w-[160px]">更新时间</TableHead>
              <TableHead className="w-[100px]">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {currentIssues.map((issue) => (
              <TableRow key={issue.id}>
                <TableCell className="font-medium">{issue.key}</TableCell>
                <TableCell className="max-w-[300px] truncate" title={issue.summary}>
                  <a href={`${jiraBaseUrl}/browse/${issue.key}`} target="_blank" rel="noopener noreferrer">
                    {issue.summary}
                  </a>
                </TableCell>
                <TableCell>
                  {issue.actionable === true ? (
                    <Badge variant="default">可修复</Badge>
                  ) : issue.actionable === false ? (
                    <Badge variant="secondary">不可修复</Badge>
                  ) : (
                    <Badge variant="outline">未评估</Badge>
                  )}
                </TableCell>
                <TableCell>
                  {issue.confidence !== null ? (
                    <span className={issue.confidence >= 0.8 ? "text-green-600" : issue.confidence >= 0.5 ? "text-yellow-600" : "text-red-600"}>
                      {Math.round(issue.confidence)}%
                    </span>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  <StatusBadge status={issue.status} />
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {new Date(issue.updatedAt).toLocaleString("zh-CN", {
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </TableCell>
                <TableCell>
                  {(() => {
                    const isEvaluating = evaluatingIssueKeys.has(issue.key);
                    const isEvaluated = issue.confidence !== null;
                    const isProcessing = ['analyzing', 'processing', 'fixing', 'reviewing'].includes(issue.status);
                    
                    if (isEvaluating || isProcessing) {
                      return (
                        <Button variant="outline" size="sm" disabled>
                          <IconLoader2 className="h-4 w-4 animate-spin" />
                        </Button>
                      );
                    }
                    
                    if (isEvaluated) {
                      return (
                        <Button 
                          variant="outline"
                          size="sm"
                          onClick={() => onEvaluateIssue(issue.key)}
                          title="重新评估"
                        >
                          重新评估
                        </Button>
                      );
                    }
                    
                    return (
                      <Button 
                        size="sm"
                        onClick={() => onEvaluateIssue(issue.key)}
                      >
                        评估
                      </Button>
                    );
                  })()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {/* 分页控件 */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t">
            <div className="text-sm text-muted-foreground">
              第 {currentPage} 页，共 {totalPages} 页
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
              >
                <IconChevronLeft className="h-4 w-4" />
                上一页
              </Button>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum: number;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      className="w-8 h-8 p-0"
                      onClick={() => goToPage(pageNum)}
                    >
                      {pageNum}
                    </Button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
              >
                下一页
                <IconChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default Dashboard;
