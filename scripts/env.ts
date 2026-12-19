import nextEnv from '@next/env';
import { ConfigurationError } from '../src/lib/server/db-errors';

let environmentLoadFailed = false;
try {
  // Match Next.js precedence and variable expansion without logging secret values.
  nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production', {
    info() {},
    error() {
      environmentLoadFailed = true;
    },
  });
} catch {
  environmentLoadFailed = true;
}

export function assertScriptEnvironment(): void {
  if (environmentLoadFailed) throw new ConfigurationError('ENV_FILE_LOAD_FAILED');
}
