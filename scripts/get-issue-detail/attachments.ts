/**
 * 附件处理模块
 */

import * as path from 'path';
import * as fs from 'fs';
import type { JiraAttachment, JiraConfig } from './types.js';
import { createAuthHeader } from './config.js';

/**
 * 下载附件
 */
export async function downloadAttachment(
  attachment: JiraAttachment,
  outputDir: string,
  config: JiraConfig
): Promise<string | null> {
  try {
    const response = await fetch(attachment.content, {
      headers: {
        'Authorization': createAuthHeader(config.username, config.password),
      },
    });

    if (!response.ok) {
      console.error(`Failed to download attachment ${attachment.filename}: ${response.status} ${response.statusText}`);
      return null;
    }

    const buffer = await response.arrayBuffer();
    const filePath = path.join(outputDir, attachment.filename);
    fs.writeFileSync(filePath, Buffer.from(buffer));
    console.log(`  Downloaded: ${attachment.filename} (${(attachment.size / 1024).toFixed(2)} KB)`);
    return filePath;
  } catch (error) {
    console.error(`Error downloading attachment ${attachment.filename}:`, error);
    return null;
  }
}

/**
 * 判断文件是否为图片
 */
export function isImageFile(filename: string): boolean {
  const ext = path.extname(filename).toLowerCase();
  return ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg'].includes(ext);
}
