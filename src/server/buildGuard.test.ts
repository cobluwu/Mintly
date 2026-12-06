import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ensureFreshDist,
  extractReferencedBundleAssets,
  isDistStale,
  swapDistAtomic,
} from './buildGuard';

function makeTempWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mintly-buildguard-'));
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  fs.writeFileSync(path.join(dir, 'src', 'App.tsx'), 'export default function App() { return null; }');
  return dir;
}

test('isDistStale returns true when dist/index.html is missing', () => {
  const dir = makeTempWorkspace();
  try {
    assert.equal(isDistStale(dir), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('isDistStale returns true when referenced bundle asset is missing from dist/assets', () => {
  const dir = makeTempWorkspace();
  try {
    fs.mkdirSync(path.join(dir, 'dist', 'assets'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'dist', 'index.html'),
      '<script type="module" src="/assets/index-missing.js"></script>'
    );
    assert.equal(isDistStale(dir), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('isDistStale returns false when dist/index.html and assets exist and are newer than src', () => {
  const dir = makeTempWorkspace();
  try {
    const past = new Date(Date.now() - 60_000);
    fs.utimesSync(path.join(dir, 'index.html'), past, past);
    fs.utimesSync(path.join(dir, 'src', 'App.tsx'), past, past);

    fs.mkdirSync(path.join(dir, 'dist', 'assets'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'dist', 'assets', 'index-123.js'), 'console.log(1);');
    fs.writeFileSync(
      path.join(dir, 'dist', 'index.html'),
      '<script type="module" src="/assets/index-123.js"></script>'
    );
    assert.equal(isDistStale(dir), false);

    // Touching a source file marks dist stale
    const future = new Date(Date.now() + 5_000);
    fs.utimesSync(path.join(dir, 'src', 'App.tsx'), future, future);
    assert.equal(isDistStale(dir), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('extractReferencedBundleAssets parses both script and stylesheet /assets/ URLs', () => {
  const refs = extractReferencedBundleAssets(
    `<script type="module" src="/assets/index-AAA.js"></script><link rel="stylesheet" href="/assets/index-BBB.css">`
  );
  assert.deepEqual(refs, ['/assets/index-AAA.js', '/assets/index-BBB.css']);
});

test('swapDistAtomic & ensureFreshDist build and swap staging dist cleanly', async () => {
  const dir = makeTempWorkspace();
  try {
    const res1 = await ensureFreshDist(dir, async () => {
      fs.mkdirSync(path.join(dir, 'dist.next', 'assets'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'dist.next', 'assets', 'index-v1.js'), 'v1');
      fs.writeFileSync(
        path.join(dir, 'dist.next', 'index.html'),
        '<script type="module" src="/assets/index-v1.js"></script>'
      );
    });
    assert.equal(res1.rebuilt, true);
    assert.equal(fs.existsSync(path.join(dir, 'dist', 'assets', 'index-v1.js')), true);
    assert.equal(fs.existsSync(path.join(dir, 'dist.next')), false);
    assert.equal(fs.existsSync(path.join(dir, 'dist.prev')), false);

    // Second run with up-to-date dist skips rebuild
    const future = new Date(Date.now() + 5_000);
    fs.utimesSync(path.join(dir, 'dist', 'index.html'), future, future);
    let called = false;
    const res2 = await ensureFreshDist(dir, async () => {
      called = true;
    });
    assert.equal(res2.rebuilt, false);
    assert.equal(called, false);

    // Atomic swap replaces old bundle cleanly
    fs.mkdirSync(path.join(dir, 'dist.next', 'assets'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'dist.next', 'assets', 'index-v2.js'), 'v2');
    fs.writeFileSync(
      path.join(dir, 'dist.next', 'index.html'),
      '<script type="module" src="/assets/index-v2.js"></script>'
    );
    swapDistAtomic(dir, 'dist.next');
    assert.equal(fs.existsSync(path.join(dir, 'dist', 'assets', 'index-v2.js')), true);
    assert.equal(fs.existsSync(path.join(dir, 'dist', 'assets', 'index-v1.js')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
