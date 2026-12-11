import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const templatePath = resolve(
  projectRoot,
  'node_modules/@capacitor/cli/dist/util/template.js',
);

let source;
try {
  source = readFileSync(templatePath, 'utf8');
} catch (error) {
  throw new Error(
    'Could not locate Capacitor CLI template helper. The installed CLI layout may have changed.',
    { cause: error },
  );
}

const legacyImport = 'const tar_1 = __importDefault(require("tar"));';
const legacyCall = 'await tar_1.default.extract(';

if (source.includes(legacyImport) && source.includes(legacyCall)) {
  source = source
    .replace(legacyImport, 'const tar_1 = require("tar");')
    .replace(legacyCall, 'await tar_1.extract(');
  writeFileSync(templatePath, source);
  console.log('Patched Capacitor CLI tar import to use the named extract export.');
} else if (source.includes('tar_1.extract(')) {
  console.log('Capacitor CLI tar import is already compatible; no patch needed.');
} else {
  console.error('Unexpected Capacitor CLI template helper contents:\\n' + source);
  throw new Error(
    'Unexpected Capacitor CLI template helper contents; refusing to apply an unsafe patch.',
  );
}

const tar = await import('tar');
if (typeof tar.extract !== 'function') {
  throw new Error('The installed tar package does not expose the expected extract() API.');
}
