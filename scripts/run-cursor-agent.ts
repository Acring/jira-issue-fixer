#!/usr/bin/env npx ts-node

/**
 * 执行 cursor-agent 命令的脚本
 * 
 * 用法:
 *   npx ts-node scripts/run-cursor-agent.ts
 */

import { spawn } from 'child_process';
import * as path from 'path';

const CURSOR_API_KEY = process.env.CURSOR_API_KEY || 'key_a965889ffcbedc8a3fd839883d8d9091fb82f7ef8ae99f7c39ed9a75e53e419c';

const prompt = `回复 hello`;

async function main() {
  console.log('='.repeat(60));
  console.log('Cursor Agent 评估脚本');
  console.log('='.repeat(60));

  // 转义 prompt 中的单引号
  const escapedPrompt = prompt.replace(/'/g, "'\"'\"'");
  
  const command = `CURSOR_API_KEY=${CURSOR_API_KEY} cursor-agent -p --output-format json --model "composer-1" '${escapedPrompt}'`;

  console.log('\n执行命令:');
  console.log('-'.repeat(40));
  console.log(command.substring(0, 200) + '...');
  console.log('-'.repeat(40));

  const startTime = Date.now();

  console.log('\n开始执行 (使用 spawn)...');
  
  const args = [
    '-p',
    '--output-format', 'json',
    '--model', 'composer-1',
    prompt
  ];
  
  const child = spawn('cursor-agent', args, {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      CURSOR_API_KEY: CURSOR_API_KEY,
    },
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: true,
  });
  
  let stdout = '';
  let stderr = '';
  
  child.stdout.on('data', (data) => {
    const text = data.toString();
    stdout += text;
    process.stdout.write(text);
  });
  
  child.stderr.on('data', (data) => {
    const text = data.toString();
    stderr += text;
    process.stderr.write(text);
  });
  
  // 5分钟超时
  const timeout = 300000;
  const timeoutId = setTimeout(() => {
    console.log('\n[WARN] 超时，终止进程...');
    child.kill('SIGTERM');
    setTimeout(() => {
      if (!child.killed) {
        child.kill('SIGKILL');
      }
    }, 5000);
  }, timeout);
  
  child.on('close', (code, signal) => {
    clearTimeout(timeoutId);
    
    const duration = Date.now() - startTime;
    console.log(`\n\n执行完成，耗时 ${duration}ms (${(duration / 1000).toFixed(1)}s)`);
    console.log(`退出码: ${code}, 信号: ${signal}`);
    
    if (code === 0) {
      console.log('\n' + '='.repeat(60));
      console.log('执行成功!');
      console.log('='.repeat(60));
      
      // 尝试解析 JSON 结果
      try {
        const result = JSON.parse(stdout.trim());
        console.log('\n解析后的结果:');
        console.log(JSON.stringify(result, null, 2));
      } catch {
        console.log('\n注意: 输出不是有效的 JSON 格式');
      }
    } else {
      console.error('\n执行失败');
      if (stderr) {
        console.error('stderr:', stderr);
      }
      process.exit(1);
    }
  });
  
  child.on('error', (err) => {
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;
    console.error(`\n执行出错，耗时 ${duration}ms`);
    console.error('错误:', err.message);
    process.exit(1);
  });
}

main();
