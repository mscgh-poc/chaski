import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export function versionPolicy(base, revision, newMajor = false) {
  const parse = spec => {
    if (!/^\d+\.\d+\.\d+$/.test(spec?.info?.version ?? '')) throw new Error('VERSION_INVALID');
    return spec.info.version.split('.').map(Number);
  };
  const before = parse(base);
  const after = parse(revision);
  for (let i = 0; i < 3; i++) {
    if (after[i] < before[i]) throw new Error('VERSION_REGRESSION');
    if (after[i] > before[i]) break;
  }
  if (after[0] !== before[0]) {
    const paths = Object.keys(revision.paths ?? {});
    if (!newMajor || paths.length === 0 || paths.some(p => !p.startsWith(`/v${after[0]}/`))) {
      throw new Error('NEW_MAJOR_REQUIRES_EXPLICIT_VERSIONED_PATHS');
    }
    return 'NEW_MAJOR_REQUIRES_REVIEW';
  }
  if (newMajor) throw new Error('NEW_MAJOR_FLAG_WITHOUT_MAJOR_CHANGE');
  return 'COMPARE_REQUIRED';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = versionPolicy(
      JSON.parse(fs.readFileSync(process.argv[2], 'utf8')),
      JSON.parse(fs.readFileSync(process.argv[3], 'utf8')),
      process.argv.includes('--new-major'),
    );
    console.log(result);
    process.exitCode = result === 'COMPARE_REQUIRED' ? 0 : 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
