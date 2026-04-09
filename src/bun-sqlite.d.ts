declare module 'bun:sqlite' {
  export class Database {
    constructor(filename?: string, options?: unknown);
    exec(sql: string): void;
    query<T = unknown>(sql: string): {
      all(...params: unknown[]): T[];
      get(...params: unknown[]): T | null;
      run(...params: unknown[]): { changes: number; lastInsertRowid: number | bigint };
      values(...params: unknown[]): unknown[][];
    };
    close(): void;
  }
}
