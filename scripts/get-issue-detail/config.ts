/**
 * 配置模块
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import type { JiraConfig, CustomFieldDefinition } from './types.js';

// 从项目根目录加载 .env 文件
dotenv.config({ path: path.resolve(import.meta.dirname, '..', '..', '.env') });

/**
 * 获取 Jira 配置
 */
export function getConfig(): JiraConfig {
  const baseUrl = process.env.JIRA_BASE_URL || '';
  const username = process.env.JIRA_USERNAME || '';
  const password = process.env.JIRA_PASSWORD || '';
  return { baseUrl, username, password };
}

/**
 * 创建认证头
 */
export function createAuthHeader(username: string, password: string): string {
  const credentials = Buffer.from(`${username}:${password}`).toString('base64');
  return `Basic ${credentials}`;
}

/**
 * 加载自定义字段映射
 */
export function loadCustomFieldsMapping(): Map<string, CustomFieldDefinition> {
  const customFieldsPath = path.resolve(import.meta.dirname, '..', '..', 'data', 'custom-fields.json');
  try {
    const data = fs.readFileSync(customFieldsPath, 'utf-8');
    const fields: CustomFieldDefinition[] = JSON.parse(data);
    const mapping = new Map<string, CustomFieldDefinition>();
    for (const field of fields) {
      mapping.set(field.id, field);
    }
    return mapping;
  } catch (error) {
    console.error('Warning: Could not load custom fields mapping:', error);
    return new Map();
  }
}
