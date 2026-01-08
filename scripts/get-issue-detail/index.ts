#!/usr/bin/env npx ts-node

/**
 * 获取单个 Jira Issue 详情的脚本
 * 
 * 用法:
 *   npx ts-node --project scripts/tsconfig.json scripts/get-issue-detail --issue-key SPRING-6489
 *   或者
 *   npx ts-node --project scripts/tsconfig.json scripts/get-issue-detail --issue-key SPRING-6489 --base-url https://jira.example.com
 */

import * as path from 'path';
import * as fs from 'fs';

import type { JiraAttachment } from './types.js';
import { getConfig } from './config.js';
import { getIssue } from './jira-api.js';
import { downloadAttachment } from './attachments.js';
import { parseArgs } from './cli.js';
import { generateIssueMarkdown } from './markdown.js';

// 主函数
async function main() {
  const args = parseArgs();
  
  console.log('='.repeat(60));
  console.log('Jira Issue Detail Fetcher');
  console.log('='.repeat(60));
  
  if (args.verbose) {
    console.log('\n[DEBUG] Arguments:');
    console.log('  - issueKey:', args.issueKey);
    console.log('  - baseUrl:', args.baseUrl || '(from env)');
  }
  
  console.log(`\nFetching issue: ${args.issueKey}...\n`);
  
  const startTime = Date.now();
  const issue = await getIssue(args.issueKey, args.baseUrl);
  const duration = Date.now() - startTime;
  
  if (!issue) {
    console.error('\nFailed to fetch issue.');
    process.exit(1);
  }
  
  // 写入文件 - 使用 issue key 作为文件夹名称
  const dataDir = path.join(import.meta.dirname, '..', 'tasks');
  const outputDir = path.join(dataDir, issue.key);
  const outputFile = path.join(outputDir, 'issue.md');
  
  // 确保目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  // 获取附件信息并下载
  const attachments = (issue.rawFields.attachment as JiraAttachment[]) || [];
  const downloadedAttachments: string[] = [];
  
  if (attachments.length > 0) {
    console.log(`\nDownloading ${attachments.length} attachment(s)...`);
    const config = getConfig();
    
    for (const attachment of attachments) {
      const filePath = await downloadAttachment(attachment, outputDir, config);
      if (filePath) {
        downloadedAttachments.push(attachment.filename);
      }
    }
  }
  
  // 生成 Markdown 内容
  const markdownContent = generateIssueMarkdown(issue, downloadedAttachments, duration);
  
  fs.writeFileSync(outputFile, markdownContent, 'utf-8');
  
  console.log(`\nIssue details saved to: ${outputFile}`);
  if (downloadedAttachments.length > 0) {
    console.log(`Downloaded ${downloadedAttachments.length} attachment(s) to: ${outputDir}`);
  }
  console.log(`Fetched in ${duration}ms`);
  
  // 同时输出 JSON 格式
  if (args.verbose) {
    console.log('\n[DEBUG] Full JSON response (without rawFields):');
    const { rawFields, ...issueWithoutRaw } = issue;
    console.log(JSON.stringify(issueWithoutRaw, null, 2));
  }
}

main();
