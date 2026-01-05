"use client";

import * as React from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { ConfigManager } from "@/components/config/ConfigManager";
import { ResultsPanel } from "@/components/results/ResultsPanel";
import { configsApi, tasksApi, issuesApi, evaluateApi, type SimpleIssue } from "@/lib/api";
import type { FixTaskConfig, IssueResult, TaskMetadata } from "@/types";
import { IconDashboard, IconSettings, IconListDetails } from "@tabler/icons-react";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";

// 将 TaskMetadata 转换为 IssueResult 以适配现有组件
function taskToIssueResult(task: TaskMetadata): IssueResult {
  return {
    id: task.issueId,
    key: task.issueKey,
    summary: task.issueSummary || '',
    status: task.status,
    actionable: task.status === 'completed' || task.status === 'fixed',
    confidence: task.evaluation?.confidence ?? null,
    prUrl: task.mrUrl,
    commitMessage: task.fixResult?.commitMessage,
    errorMessage: typeof task.error === 'string' ? task.error : task.error?.message,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

// 将 Jira Issue 转换为 IssueResult (未开始评估的状态)
function jiraIssueToIssueResult(issue: SimpleIssue): IssueResult {
  return {
    id: issue.id,
    key: issue.key,
    summary: issue.summary,
    status: 'pending',
    actionable: false,
    confidence: null,
    prUrl: undefined,
    commitMessage: undefined,
    errorMessage: undefined,
    createdAt: issue.created,
    updatedAt: issue.updated,
  };
}

export default function Home() {
  const [configs, setConfigs] = React.useState<FixTaskConfig[]>([]);
  const [tasks, setTasks] = React.useState<TaskMetadata[]>([]);
  const [jiraIssues, setJiraIssues] = React.useState<SimpleIssue[]>([]);
  const [selectedConfigId, setSelectedConfigId] = React.useState<string | null>(null);
  const [evaluatingIssueKeys, setEvaluatingIssueKeys] = React.useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState("dashboard");

  // 加载配置
  const loadConfigs = React.useCallback(async () => {
    try {
      const data = await configsApi.getAll();
      setConfigs(data);
      if (data.length > 0 && !selectedConfigId) {
        setSelectedConfigId(data[0].id);
      }
    } catch (error) {
      console.error('Failed to load configs:', error);
      toast.error('加载配置失败', {
        description: error instanceof Error ? error.message : '未知错误',
      });
    }
  }, [selectedConfigId]);

  // 加载任务
  const loadTasks = React.useCallback(async () => {
    try {
      const { tasks: taskList } = await tasksApi.getAll();
      setTasks(taskList);
    } catch (error) {
      console.error('Failed to load tasks:', error);
      // 静默失败，可能是还没有任务
    }
  }, []);

  // 加载 Jira Issues (从 filter 获取)
  const loadJiraIssues = React.useCallback(async (configId: string) => {
    try {
      const { issues } = await issuesApi.getByConfig(configId);
      console.log('issues', issues);
      setJiraIssues(issues);
    } catch (error) {
      console.error('Failed to load Jira issues:', error);
      setJiraIssues([]);
    }
  }, []);

  // 初始加载
  React.useEffect(() => {
    loadConfigs();
    loadTasks();
  }, [loadConfigs, loadTasks]);

  // 当选中的配置变化时，加载对应的 Jira Issues
  React.useEffect(() => {
    if (selectedConfigId) {
      loadJiraIssues(selectedConfigId);
    } else {
      setJiraIssues([]);
    }
  }, [selectedConfigId, loadJiraIssues]);

  // 将 Jira Issues 和 Tasks 整合为 IssueResult 格式
  // 优先使用 Task 的状态信息，如果没有对应 Task 则显示为 pending
  const issues: IssueResult[] = React.useMemo(() => {
    // 创建 task 的 key -> task 映射
    const taskByKey = new Map<string, TaskMetadata>();
    tasks.forEach(task => {
      taskByKey.set(task.issueKey, task);
    });

    // 从 Jira issues 生成结果，整合 task 信息
    const issueResults: IssueResult[] = jiraIssues.map(jiraIssue => {
      const task = taskByKey.get(jiraIssue.key);
      if (task) {
        // 如果有对应的 task，使用 task 的状态
        return taskToIssueResult(task);
      } else {
        // 没有对应的 task，显示为 pending
        return jiraIssueToIssueResult(jiraIssue);
      }
    });

    // 如果没有 Jira issues（可能是还没选择配置或加载失败），则只显示 tasks
    if (jiraIssues.length === 0 && tasks.length > 0) {
      return tasks.map(taskToIssueResult);
    }

    return issueResults;
  }, [tasks, jiraIssues]);
  console.log('issues 2', issues);

  // 添加配置
  const handleAddConfig = async (config: Omit<FixTaskConfig, "id" | "createdAt" | "updatedAt">) => {
    try {
      const newConfig = await configsApi.create(config);
      setConfigs((prev) => [...prev, newConfig]);
      toast.success('配置创建成功');
    } catch (error) {
      console.error('Failed to create config:', error);
      toast.error('创建配置失败', {
        description: error instanceof Error ? error.message : '未知错误',
      });
    }
  };

  // 更新配置
  const handleUpdateConfig = async (id: string, updates: Partial<FixTaskConfig>) => {
    try {
      const updatedConfig = await configsApi.update(id, updates);
      setConfigs((prev) =>
        prev.map((config) => (config.id === id ? updatedConfig : config))
      );
      toast.success('配置更新成功');
    } catch (error) {
      console.error('Failed to update config:', error);
      toast.error('更新配置失败', {
        description: error instanceof Error ? error.message : '未知错误',
      });
    }
  };

  // 删除配置
  const handleDeleteConfig = async (id: string) => {
    try {
      await configsApi.delete(id);
      setConfigs((prev) => prev.filter((config) => config.id !== id));
      if (selectedConfigId === id) {
        setSelectedConfigId(configs.find((c) => c.id !== id)?.id ?? null);
      }
      toast.success('配置删除成功');
    } catch (error) {
      console.error('Failed to delete config:', error);
      toast.error('删除配置失败', {
        description: error instanceof Error ? error.message : '未知错误',
      });
    }
  };

  // 评估单个 Issue
  const handleEvaluateIssue = async (issueKey: string) => {
    if (!selectedConfigId) {
      toast.error('请先选择配置');
      return;
    }

    // 找到对应的 Jira Issue
    const jiraIssue = jiraIssues.find(i => i.key === issueKey);
    if (!jiraIssue) {
      toast.error('找不到对应的 Issue');
      return;
    }

    // 添加到正在评估的集合
    setEvaluatingIssueKeys(prev => new Set(prev).add(issueKey));

    try {
      const result = await evaluateApi.evaluate({
        configId: selectedConfigId,
        issueKey: jiraIssue.key,
        summary: jiraIssue.summary,
        description: jiraIssue.description,
        issueUrl: jiraIssue.url,
      });

      toast.success(`评估完成`, {
        description: result.evaluation?.actionable 
          ? `可修复，置信度 ${Math.round((result.evaluation.confidence ?? 0) * 100)}%`
          : '不可自动修复',
      });

      // 刷新任务列表
      await loadTasks();
    } catch (error) {
      console.error('Failed to evaluate:', error);
      toast.error('评估失败', {
        description: error instanceof Error ? error.message : '未知错误',
      });
    } finally {
      // 从正在评估的集合中移除
      setEvaluatingIssueKeys(prev => {
        const next = new Set(prev);
        next.delete(issueKey);
        return next;
      });
    }
  };

  // 刷新结果
  const handleRefresh = async () => {
    setIsLoading(true);
    try {
      await loadTasks();
      toast.success('刷新成功');
    } catch (error) {
      console.error('Failed to refresh:', error);
      toast.error('刷新失败');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4">
          <h1 className="text-2xl font-bold">Jira Issue 自动修复系统</h1>
          <p className="text-sm text-muted-foreground mt-1">
            自动扫描、评估、修复和审查 Jira Issue
          </p>
        </div>
      </header>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6">
            <TabsTrigger value="dashboard">
              <IconDashboard className="mr-2 h-4 w-4" />
              Dashboard
            </TabsTrigger>
            <TabsTrigger value="config">
              <IconSettings className="mr-2 h-4 w-4" />
              配置
            </TabsTrigger>
            <TabsTrigger value="results">
              <IconListDetails className="mr-2 h-4 w-4" />
              结果
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            <Dashboard
              configs={configs}
              selectedConfigId={selectedConfigId}
              onSelectConfig={setSelectedConfigId}
              onEvaluateIssue={handleEvaluateIssue}
              issues={issues}
              evaluatingIssueKeys={evaluatingIssueKeys}
            />
          </TabsContent>

          <TabsContent value="config">
            <ConfigManager
              configs={configs}
              onAddConfig={handleAddConfig}
              onUpdateConfig={handleUpdateConfig}
              onDeleteConfig={handleDeleteConfig}
            />
          </TabsContent>

          <TabsContent value="results">
            <ResultsPanel issues={issues} onRefresh={handleRefresh} isLoading={isLoading} />
          </TabsContent>
        </Tabs>
      </div>
      
      {/* Toast 通知 */}
      <Toaster position="top-right" />
    </main>
  );
}
