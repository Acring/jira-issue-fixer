/**
 * Markdown 生成模块
 */

import type { JiraIssue } from './types.js';
import { isImageFile } from './attachments.js';

/**
 * 生成 Issue 的 Markdown 内容
 */
export function generateIssueMarkdown(
  issue: JiraIssue,
  downloadedAttachments: string[],
  duration: number
): string {
  const lines: string[] = [];
  
  lines.push(`# ${issue.key}: ${issue.summary}`);
  lines.push('');
  lines.push('## 基本信息');
  lines.push('');
  lines.push(`| 属性 | 值 |`);
  lines.push(`|------|-----|`);
  lines.push(`| Key | ${issue.key} |`);
  lines.push(`| Type | ${issue.issueType} |`);
  lines.push(`| Status | ${issue.status} |`);
  lines.push(`| Priority | ${issue.priority} |`);
  lines.push(`| Assignee | ${issue.assignee || 'Unassigned'} |`);
  lines.push(`| Reporter | ${issue.reporter || 'Unknown'} |`);
  lines.push(`| Created | ${issue.created} |`);
  lines.push(`| Updated | ${issue.updated} |`);
  lines.push(`| URL | ${issue.url} |`);
  lines.push('');
  
  if (issue.description) {
    lines.push('## Description');
    lines.push('');
    lines.push(issue.description);
    lines.push('');
  }
  
  // 展示所有非空自定义字段
  if (issue.customFields.length > 0) {
    lines.push('## Custom Fields');
    lines.push('');
    
    for (const field of issue.customFields) {
      lines.push(`### ${field.fieldName}(${field.fieldId})`);
      lines.push('');
      lines.push(field.value);
      lines.push('');
    }
  }
  
  // 添加评论部分
  if (issue.comments.length > 0) {
    lines.push('## Comments');
    lines.push('');
    
    for (const comment of issue.comments) {
      const createdDate = comment.created ? new Date(comment.created).toLocaleString('zh-CN') : '';
      lines.push(`### ${comment.author.displayName} - ${createdDate}`);
      lines.push('');
      lines.push(comment.body);
      lines.push('');
    }
  }
  
  // 添加附件部分
  // if (downloadedAttachments.length > 0) {
  //   lines.push('## Attachments');
  //   lines.push('');
  //   for (const filename of downloadedAttachments) {
  //     if (isImageFile(filename)) {
  //       lines.push(`![${filename}](./${filename})`);
  //     } else {
  //       lines.push(`- [${filename}](./${filename})`);
  //     }
  //     lines.push('');
  //   }
  // }
  
  lines.push('---');
  lines.push('');
  lines.push(`*Total Custom Fields: ${issue.customFields.length}*`);
  lines.push('');
  lines.push(`*Fetched in ${duration}ms*`);
  
  return lines.join('\n');
}
