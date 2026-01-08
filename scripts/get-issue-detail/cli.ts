/**
 * 命令行参数解析模块
 */

import type { CliArgs } from './types.js';

/**
 * 打印帮助信息
 */
export function printHelp(): void {
  console.log(`
Usage: npx ts-node --project scripts/tsconfig.json scripts/get-issue-detail [options]

Options:
  --issue-key <key>      Jira issue key (required, e.g., SPRING-6489)
  --base-url <url>       Jira base URL (optional, overrides JIRA_BASE_URL env)
  --verbose, -v          Enable verbose output
  --help, -h             Show this help message

Environment Variables:
  JIRA_BASE_URL          Jira server base URL
  JIRA_USERNAME          Jira username
  JIRA_PASSWORD          Jira password

Examples:
  npx ts-node --project scripts/tsconfig.json scripts/get-issue-detail --issue-key SPRING-6489
  npx ts-node --project scripts/tsconfig.json scripts/get-issue-detail --issue-key SPRING-6489 --base-url https://jira.example.com
`);
}

/**
 * 解析命令行参数
 */
export function parseArgs(): CliArgs {
  const args = process.argv.slice(2);
  const result: Partial<CliArgs> = {};
  
  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--issue-key':
        result.issueKey = args[++i];
        break;
      case '--base-url':
        result.baseUrl = args[++i];
        break;
      case '--verbose':
      case '-v':
        result.verbose = true;
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
    }
  }
  
  if (!result.issueKey) {
    console.error('Error: --issue-key is required');
    printHelp();
    process.exit(1);
  }
  
  return result as CliArgs;
}
