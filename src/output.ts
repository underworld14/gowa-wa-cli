export interface CommandResult<T = unknown> {
  ok: true;
  command: string;
  data: T;
  meta?: Record<string, unknown>;
  human?: string[];
}

export interface CommandErrorShape {
  ok: false;
  command: string;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class CliError extends Error {
  code: string;
  details?: unknown;
  exitCode: number;

  constructor(code: string, message: string, options?: { details?: unknown; exitCode?: number }) {
    super(message);
    this.code = code;
    this.details = options?.details;
    this.exitCode = options?.exitCode ?? 1;
  }
}

export function renderResult(result: CommandResult, asJson: boolean): void {
  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  for (const line of result.human || []) {
    console.log(line);
  }
}

export function renderError(command: string, error: unknown, asJson: boolean): void {
  const normalized = error instanceof CliError
    ? error
    : new CliError('UNEXPECTED_ERROR', error instanceof Error ? error.message : String(error));

  if (asJson) {
    const payload: CommandErrorShape = {
      ok: false,
      command,
      error: {
        code: normalized.code,
        message: normalized.message,
        details: normalized.details
      }
    };

    console.error(JSON.stringify(payload, null, 2));
    return;
  }

  console.error(`❌ ${normalized.message}`);
}
