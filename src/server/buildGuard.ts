import fs from 'node:fs';
import path from 'node:path';

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.playwright-cli',
  '.aistudio',
  'dist',
  'dist.next',
  'dist.prev',
  'build',
  'coverage',
]);

function walkNewestMtimeMs(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let newest = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const childNewest = walkNewestMtimeMs(fullPath);
      if (childNewest > newest) newest = childNewest;
    } else if (entry.isFile()) {
      if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.test.tsx')) {
        continue;
      }
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs > newest) newest = stat.mtimeMs;
    }
  }
  return newest;
}

export function getNewestInputMtimeMs(rootDir: string): number {
  const inputFiles = ['index.html', 'vite.config.ts', 'package.json', 'tsconfig.json'];
  let newest = 0;

  for (const rel of inputFiles) {
    const filePath = path.join(rootDir, rel);
    if (fs.existsSync(filePath)) {
      const mtime = fs.statSync(filePath).mtimeMs;
      if (mtime > newest) newest = mtime;
    }
  }

  for (const dir of ['src', 'public']) {
    const dirNewest = walkNewestMtimeMs(path.join(rootDir, dir));
    if (dirNewest > newest) newest = dirNewest;
  }

  return newest;
}

export function extractReferencedBundleAssets(htmlContent: string): string[] {
  const refs: string[] = [];
  const regex = /(?:src|href)=["'](\/assets\/[^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(htmlContent)) !== null) {
    refs.push(match[1]);
  }
  return refs;
}

export function isDistStale(rootDir: string): boolean {
  const distDir = path.join(rootDir, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  if (!fs.existsSync(distIndex)) {
    return true;
  }

  let htmlContent = '';
  try {
    htmlContent = fs.readFileSync(distIndex, 'utf8');
  } catch {
    return true;
  }

  const assetRefs = extractReferencedBundleAssets(htmlContent);
  if (assetRefs.length === 0) {
    return true;
  }

  for (const assetUrl of assetRefs) {
    const relAsset = assetUrl.replace(/^\/+/, '');
    const fullAssetPath = path.join(distDir, relAsset);
    if (!fs.existsSync(fullAssetPath)) {
      return true;
    }
  }

  const distMtimeMs = fs.statSync(distIndex).mtimeMs;
  const newestSourceMtimeMs = getNewestInputMtimeMs(rootDir);
  return newestSourceMtimeMs > distMtimeMs;
}

export function swapDistAtomic(rootDir: string, stagingDirName = 'dist.next'): void {
  const distDir = path.join(rootDir, 'dist');
  const stagingDir = path.join(rootDir, stagingDirName);
  const backupDir = path.join(rootDir, 'dist.prev');

  if (!fs.existsSync(path.join(stagingDir, 'index.html'))) {
    throw new Error(`Staging build missing index.html at ${stagingDir}`);
  }

  if (fs.existsSync(backupDir)) {
    fs.rmSync(backupDir, { recursive: true, force: true });
  }

  const hadExistingDist = fs.existsSync(distDir);
  if (hadExistingDist) {
    fs.renameSync(distDir, backupDir);
  }

  try {
    fs.renameSync(stagingDir, distDir);
  } catch (err) {
    if (hadExistingDist && fs.existsSync(backupDir) && !fs.existsSync(distDir)) {
      fs.renameSync(backupDir, distDir);
    }
    throw err;
  }

  if (fs.existsSync(backupDir)) {
    fs.rmSync(backupDir, { recursive: true, force: true });
  }
}

export async function ensureFreshDist(
  rootDir: string,
  runBuild: () => Promise<void>
): Promise<{ rebuilt: boolean }> {
  if (!isDistStale(rootDir)) {
    return { rebuilt: false };
  }
  await runBuild();
  swapDistAtomic(rootDir, 'dist.next');
  return { rebuilt: true };
}
