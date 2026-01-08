/**
 * 自定义字段处理模块
 */

import type { CustomFieldDefinition, ParsedCustomField } from './types.js';

/**
 * 将 Jira 图片引用格式转换为 Markdown 格式
 * Jira 格式: !filename.png!
 * Markdown 格式: ![filename.png](./filename.png)
 */
export function convertJiraImageReferences(text: string): string {
  // 匹配 !filename.ext! 格式，其中 ext 是图片扩展名
  const imagePattern = /!([^!|]+\.(png|jpg|jpeg|gif|bmp|webp|svg))(\|[^!]*)?!/gi;
  return text.replace(imagePattern, (match, filename) => {
    return `![${filename}](./${filename})`;
  });
}

/**
 * 解析自定义字段值
 */
export function parseFieldValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  
  if (typeof value === 'string') {
    // 转换 Jira 图片引用格式
    return convertJiraImageReferences(value);
  }
  
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  
  if (Array.isArray(value)) {
    // 数组类型，可能是多选字段
    const items = value.map(item => parseFieldValue(item)).filter(v => v !== '');
    return items.join(', ');
  }
  
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    
    // 用户类型字段
    if ('displayName' in obj) {
      const email = obj.emailAddress ? ` <${obj.emailAddress}>` : '';
      return `${obj.displayName}${email}`;
    }
    
    // 选项类型字段 (如下拉选择)
    if ('value' in obj && typeof obj.value === 'string') {
      return obj.value;
    }
    
    // 名称类型字段
    if ('name' in obj && typeof obj.name === 'string') {
      return obj.name;
    }
    
    // 带 key 的对象
    if ('key' in obj && typeof obj.key === 'string') {
      return obj.key;
    }
    
    // 其他对象，尝试 JSON 序列化
    try {
      return JSON.stringify(obj);
    } catch {
      return '[Complex Object]';
    }
  }
  
  return String(value);
}

/**
 * 判断值是否为空
 */
export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return true;
  }
  if (Array.isArray(value) && value.length === 0) {
    return true;
  }
  return false;
}

/**
 * 提取自定义字段
 */
export function extractCustomFields(
  fields: Record<string, unknown>,
  customFieldsMapping: Map<string, CustomFieldDefinition>
): ParsedCustomField[] {
  const result: ParsedCustomField[] = [];
  
  for (const [fieldId, value] of Object.entries(fields)) {
    // 只处理自定义字段
    if (!fieldId.startsWith('customfield_')) {
      continue;
    }
    
    // 跳过空值
    if (isEmptyValue(value)) {
      continue;
    }
    
    const fieldDef = customFieldsMapping.get(fieldId);
    
    // 跳过不在 custom-fields.json 中定义的字段
    if (!fieldDef) {
      continue;
    }
    
    const fieldName = fieldDef.name;
    const fieldType = fieldDef.type;
    const parsedValue = parseFieldValue(value);
    
    // 再次检查解析后的值是否为空
    if (parsedValue.trim() === '') {
      continue;
    }
    
    result.push({
      fieldId,
      fieldName,
      fieldType,
      value: parsedValue,
      rawValue: value,
    });
  }
  
  // 按字段名称排序
  result.sort((a, b) => a.fieldName.localeCompare(b.fieldName));
  
  return result;
}
