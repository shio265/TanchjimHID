import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configure } from '../../scripts/configure.js';
import { checkPublish } from '../../scripts/publish-check.js';

const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));

test('publish guard accepts matching release metadata and rejects unsafe targets', () => {
  const configured = {
    ...manifest,
    name: '@test-owner/tanchjim-hid',
    repository: { type: 'git', url: 'https://github.com/test-owner/TanchjimHID.git' }
  };

  assert.doesNotThrow(() => checkPublish(configured, {
    GITHUB_REPOSITORY: 'test-owner/TanchjimHID',
    RELEASE_TAG: `v${configured.version}`,
    npm_config_registry: 'https://npm.pkg.github.com/'
  }));
  assert.throws(() => checkPublish(configured, { RELEASE_TAG: 'v9.0.0' }), /must match package\.json version/);
  assert.throws(() => checkPublish(configured, { npm_config_registry: 'https://registry.npmjs.org/' }), /not npmjs\.org/);
  assert.throws(
    () => checkPublish(configured, { GITHUB_REPOSITORY: 'other-owner/TanchjimHID' }),
    /package must be linked to the repository running this workflow/
  );
});

test('configure updates package scope, repository and lock without discarding other npm config', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'tanchjim-hid-config-'));
  try {
    const root = pathToFileURL(temp + sep);
    const lockText = await readFile(new URL('../../bun.lock', import.meta.url), 'utf8');
    const originalLock = Bun.JSONC.parse(lockText);
    await writeFile(join(temp, 'package.json'), JSON.stringify(manifest));
    await writeFile(join(temp, 'bun.lock'), lockText);
    await writeFile(join(temp, '.npmrc'),
      '@other:registry=https://example.invalid\n' +
      '@shio265:registry=https://npm.pkg.github.com\n# keep this comment\n');

    assert.equal(await configure('Test-Owner/TanchjimHID', root), '@test-owner/tanchjim-hid');
    const updated = JSON.parse(await readFile(join(temp, 'package.json'), 'utf8'));
    const npmrc = await readFile(join(temp, '.npmrc'), 'utf8');
    const lock = Bun.JSONC.parse(await readFile(join(temp, 'bun.lock'), 'utf8'));
    assert.equal(updated.repository.url, 'https://github.com/Test-Owner/TanchjimHID.git');
    assert.equal(updated.publishConfig.registry, 'https://npm.pkg.github.com');
    assert.ok(npmrc.includes('@other:registry=https://example.invalid'));
    assert.ok(npmrc.includes('# keep this comment'));
    assert.ok(npmrc.includes('@test-owner:registry=https://npm.pkg.github.com'));
    assert.equal(lock.workspaces[''].name, updated.name);
    assert.deepEqual(lock.packages, originalLock.packages);
    await assert.rejects(configure('not a repository', root));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
