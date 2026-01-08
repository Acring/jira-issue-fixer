/**
 * Jira API 交互模块
 */

import type { JiraIssue, JiraApiIssue, CustomFieldDefinition, JiraComment } from './types.js';
import { getConfig, createAuthHeader, loadCustomFieldsMapping } from './config.js';
import { extractCustomFields, convertJiraImageReferences } from './custom-fields.js';

/**
 * 映射 Jira API Issue 到 JiraIssue
 */
/**
 * 解析评论数据
 */
function parseComments(commentData: unknown): JiraComment[] {
  if (!commentData || typeof commentData !== 'object') {
    return [];
  }
  
  const data = commentData as { comments?: Array<{
    id: string;
    author?: { displayName?: string; emailAddress?: string; name?: string };
    body?: string;
    created?: string;
    updated?: string;
  }> };
  
  if (!data.comments || !Array.isArray(data.comments)) {
    return [];
  }
  
  return data.comments.map(comment => ({
    id: comment.id,
    author: {
      displayName: comment.author?.displayName || 'Unknown',
      emailAddress: comment.author?.emailAddress || '',
      name: comment.author?.name || '',
    },
    body: convertJiraImageReferences(comment.body || ''),
    created: comment.created || '',
    updated: comment.updated || '',
  }));
}

export function mapJiraIssue(
  apiIssue: JiraApiIssue,
  baseUrl: string,
  customFieldsMapping: Map<string, CustomFieldDefinition>
): JiraIssue {
  const customFields = extractCustomFields(apiIssue.fields, customFieldsMapping);
  const rawDescription = (apiIssue.fields.description as string) || '';
  const comments = parseComments(apiIssue.fields.comment);
  
  return {
    id: apiIssue.key,
    key: apiIssue.key,
    summary: apiIssue.fields.summary,
    description: convertJiraImageReferences(rawDescription),
    issueType: apiIssue.fields.issuetype?.name || 'Unknown',
    status: apiIssue.fields.status?.name || 'Unknown',
    priority: apiIssue.fields.priority?.name || 'Unknown',
    assignee: apiIssue.fields.assignee?.displayName || null,
    reporter: apiIssue.fields.reporter?.displayName || null,
    created: apiIssue.fields.created,
    updated: apiIssue.fields.updated,
    url: `${baseUrl}/browse/${apiIssue.key}`,
    rawFields: apiIssue.fields,
    customFields,
    comments,
  };
}

/**
 * 获取单个 Issue
 */
export async function getIssue(
  issueKey: string,
  baseUrl?: string,
  customFieldsMapping?: Map<string, CustomFieldDefinition>
): Promise<JiraIssue | null> {
  const config = getConfig();
  const url = baseUrl || config.baseUrl;
  
  if (!url) {
    console.error('Missing Jira base URL');
    return null;
  }
  
  // 如果没有传入映射，则加载
  const mapping = customFieldsMapping || loadCustomFieldsMapping();
  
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
    return mapJiraIssue(data, url, mapping);
  } catch (error) {
    console.error('Error fetching issue:', error);
    return null;
  }
}
