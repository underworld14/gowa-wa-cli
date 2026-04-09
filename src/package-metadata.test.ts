import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'fs';
import { join } from 'path';

const packageJson = JSON.parse(
  readFileSync(join(process.cwd(), 'package.json'), 'utf-8')
) as {
  name: string;
  bin: Record<string, string>;
  scripts: Record<string, string>;
};

describe('package metadata', () => {
  it('should expose the gowa-cli binary only', () => {
    assert.strictEqual(packageJson.name, 'gowa-cli');
    assert.deepStrictEqual(packageJson.bin, {
      'gowa-cli': 'src/index.ts'
    });
  });

  it('should compile a native bun executable as the build output', () => {
    assert.strictEqual(
      packageJson.scripts.build,
      'bun build --compile src/index.ts --outfile dist/gowa-cli'
    );
  });
});
