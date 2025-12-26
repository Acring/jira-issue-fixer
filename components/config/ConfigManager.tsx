"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { FixTaskConfig } from "@/types";
import { IconPlus, IconPencil, IconTrash, IconDeviceFloppy, IconX } from "@tabler/icons-react";

interface ConfigManagerProps {
  configs: FixTaskConfig[];
  onAddConfig: (config: Omit<FixTaskConfig, "id" | "createdAt" | "updatedAt">) => void;
  onUpdateConfig: (id: string, config: Partial<FixTaskConfig>) => void;
  onDeleteConfig: (id: string) => void;
}

interface ConfigFormData {
  name: string;
  jiraFilterUrl: string;
  gitlabRepoUrl: string;
  autoFix: boolean;
}

const emptyFormData: ConfigFormData = {
  name: "",
  jiraFilterUrl: "",
  gitlabRepoUrl: "",
  autoFix: false,
};

export function ConfigManager({
  configs,
  onAddConfig,
  onUpdateConfig,
  onDeleteConfig,
}: ConfigManagerProps) {
  const [isAdding, setIsAdding] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [formData, setFormData] = React.useState<ConfigFormData>(emptyFormData);

  const handleAdd = () => {
    setIsAdding(true);
    setEditingId(null);
    setFormData(emptyFormData);
  };

  const handleEdit = (config: FixTaskConfig) => {
    setIsAdding(false);
    setEditingId(config.id);
    setFormData({
      name: config.name,
      jiraFilterUrl: config.jiraFilterUrl,
      gitlabRepoUrl: config.gitlabRepoUrl,
      autoFix: config.autoFix,
    });
  };

  const handleCancel = () => {
    setIsAdding(false);
    setEditingId(null);
    setFormData(emptyFormData);
  };

  const handleSave = () => {
    if (!formData.name || !formData.jiraFilterUrl || !formData.gitlabRepoUrl) {
      return;
    }

    if (isAdding) {
      onAddConfig(formData);
    } else if (editingId) {
      onUpdateConfig(editingId, formData);
    }

    handleCancel();
  };

  const handleInputChange = (field: keyof ConfigFormData, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="space-y-6">
      {/* 头部操作 */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">配置管理</h2>
          <p className="text-sm text-muted-foreground">管理 Issue 修复任务配置</p>
        </div>
        <Button onClick={handleAdd} disabled={isAdding || !!editingId}>
          <IconPlus className="mr-2 h-4 w-4" />
          添加新配置
        </Button>
      </div>

      {/* 添加/编辑表单 */}
      {(isAdding || editingId) && (
        <Card>
          <CardHeader>
            <CardTitle>{isAdding ? "添加新配置" : "编辑配置"}</CardTitle>
            <CardDescription>
              {isAdding ? "创建新的 Issue 修复任务配置" : "修改现有配置"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">任务名称 *</Label>
                <Input
                  id="name"
                  placeholder="例如：Spring 前端修复"
                  value={formData.name}
                  onChange={(e) => handleInputChange("name", e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="jiraFilterUrl">Jira Filter URL *</Label>
                <Input
                  id="jiraFilterUrl"
                  placeholder="https://issue.example.com/rest/api/2/filter/12345"
                  value={formData.jiraFilterUrl}
                  onChange={(e) => handleInputChange("jiraFilterUrl", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Jira 过滤器的 REST API URL
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="gitlabRepoUrl">GitLab 仓库 URL *</Label>
                <Input
                  id="gitlabRepoUrl"
                  placeholder="https://gitlab.com/org/repo.git"
                  value={formData.gitlabRepoUrl}
                  onChange={(e) => handleInputChange("gitlabRepoUrl", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  目标代码仓库的 Git 地址
                </p>
              </div>

              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <Label htmlFor="autoFix">自动修复</Label>
                  <p className="text-xs text-muted-foreground">
                    开启后，评估为可自动修复时会自动执行修复
                  </p>
                </div>
                <Switch
                  id="autoFix"
                  checked={formData.autoFix}
                  onCheckedChange={(checked: boolean) => handleInputChange("autoFix", checked)}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={handleCancel}>
                  <IconX className="mr-2 h-4 w-4" />
                  取消
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={!formData.name || !formData.jiraFilterUrl || !formData.gitlabRepoUrl}
                >
                  <IconDeviceFloppy className="mr-2 h-4 w-4" />
                  保存
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 配置列表 */}
      <div className="space-y-4">
        {configs.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-10">
              <p className="text-muted-foreground">暂无配置</p>
              <p className="text-sm text-muted-foreground">点击上方按钮添加新配置</p>
            </CardContent>
          </Card>
        ) : (
          configs.map((config) => (
            <Card key={config.id} className={editingId === config.id ? "ring-2 ring-primary" : ""}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      {config.name}
                      {config.autoFix && (
                        <Badge variant="secondary" className="text-xs">
                          自动修复
                        </Badge>
                      )}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      创建于 {new Date(config.createdAt).toLocaleDateString("zh-CN")}
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleEdit(config)}
                      disabled={isAdding || !!editingId}
                    >
                      <IconPencil className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger
                        variant="outline"
                        size="sm"
                        disabled={isAdding || !!editingId}
                      >
                        <IconTrash className="h-4 w-4 text-destructive" />
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认删除</AlertDialogTitle>
                          <AlertDialogDescription>
                            确定要删除配置 "{config.name}" 吗？此操作无法撤销。
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction onClick={() => onDeleteConfig(config.id)}>
                            删除
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Jira Filter URL</dt>
                    <dd className="font-mono text-xs break-all">{config.jiraFilterUrl}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">GitLab 仓库 URL</dt>
                    <dd className="font-mono text-xs break-all">{config.gitlabRepoUrl}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

export default ConfigManager;
