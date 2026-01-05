import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import * as path from 'path';

const CURSOR_API_KEY = process.env.CURSOR_API_KEY || 'key_a965889ffcbedc8a3fd839883d8d9091fb82f7ef8ae99f7c39ed9a75e53e419c';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const prompt = body.prompt || '回复 hello';
    const timeout = body.timeout || 300000; // 默认 5 分钟超时

    console.log('调用 cursor-agent，prompt:', prompt);

    const result = await runCursorAgent(prompt, timeout);

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('cursor-agent 执行失败:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

async function runCursorAgent(prompt: string, timeout: number): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
  duration: number;
  parsed?: unknown;
}> {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();

    const args = [
      '-p',
      '--output-format', 'json',
      '--model', 'composer-1',
      prompt
    ];

    const child = spawn('cursor-agent', args, {
      cwd: path.resolve(process.cwd()),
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
      stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    const timeoutId = setTimeout(() => {
      child.kill('SIGTERM');
      setTimeout(() => {
        if (!child.killed) {
          child.kill('SIGKILL');
        }
      }, 5000);
      reject(new Error(`执行超时 (${timeout}ms)`));
    }, timeout);

    child.on('close', (code) => {
      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;

      let parsed: unknown;
      try {
        parsed = JSON.parse(stdout.trim());
      } catch {
        // 输出不是有效的 JSON
      }

      resolve({
        stdout,
        stderr,
        exitCode: code,
        duration,
        parsed,
      });
    });

    child.on('error', (err) => {
      clearTimeout(timeoutId);
      reject(err);
    });
  });
}

