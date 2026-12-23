// Build each studio as a self-contained package another React web app can install.
//
//   node tooling/studios/build.mjs [studio ...]     output: artifacts/studios/
//
// A package holds one ES module, one stylesheet scoped to `.forge-studio`,
// type declarations and, where the studio needs engine files, a setup command.
// React is the only peer. Run after `pnpm install`.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scopeCss } from './scope-css.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const app = join(root, 'apps/studio-preview');
const require = createRequire(join(app, 'package.json'));
const { build, esmExternalRequirePlugin, loadConfigFromFile } = await import(pathToFileURL(require.resolve('vite')).href);
const studios = JSON.parse(readFileSync(join(here, 'studios.json'), 'utf8'));
const version = JSON.parse(readFileSync(join(root, 'packages/quill/package.json'), 'utf8')).version;
const wanted = process.argv.slice(2);
for (const id of wanted) assert.ok(studios[id], 'Unknown studio ' + id);
const output = join(root, 'artifacts/studios');
mkdirSync(output, { recursive: true });

const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' }, join(app, 'vite.config.ts'));
const skip = new Set(['forge-office-browser-releases', 'loopback-rust-engines']);
const react = [/^react(\/|$)/, /^react-dom(\/|$)/];
// CommonJS dependencies call require('react'); browsers have no require, so it becomes an import.
const plugins = [esmExternalRequirePlugin({ external: react }), ...config.plugins.flat(Infinity).filter(p => p && !skip.has(p.name))];

function setup(id, dir) {
  const target = join(dir, 'setup');
  if (!studios[id].engine) return false;
  mkdirSync(target, { recursive: true });
  cpSync(join(here, 'setup.cjs'), join(target, 'setup.cjs'));
  writeFileSync(join(target, 'studio.json'), JSON.stringify({ studio: id }) + '\n');
  if (id === 'prism') require(join(root, 'tooling/upstream/prism-web.cjs')).preparePrism(join(target, 'files/engines/prism'));
  else if (id === 'folio') require(join(root, 'packages/studio-workspace/production-web/assets.cjs'))(join(target, 'files'));
  else if (id === 'quill') for (const f of ['wordcraft-web-assets.cjs', 'wordcraft-build.json']) cpSync(join(root, 'packages/quill/embedding', f), join(target, 'quill', f));
  else {
    for (const f of ['office-web.cjs', 'office-releases.json']) cpSync(join(root, 'tooling/upstream', f), join(target, 'upstream', f));
    cpSync(join(root, 'tooling/licenses/office-web-fonts.txt'), join(target, 'licenses/office-web-fonts.txt'));
  }
  return true;
}

const types = (id, component) => `import type { CSSProperties, ReactElement, ReactNode } from 'react';

export interface StudioBrand {
  /** Shown beside the icon and in opening messages. */
  readonly name?: string;
  /** Any CSS colour. Keep 4.5:1 against #28292d. */
  readonly accent?: string;
  /** Replaces the app icon. Drawn at 28 px. */
  readonly mark?: ReactNode;
}
export interface StudioProps {
  /** Folder holding the studio's files, on the page's own origin. Default: \`/forge/\`. */
  readonly assets?: string;
  readonly brand?: StudioBrand;
  /** Called by the back button. */
  readonly onExit?: () => void;
  /** Accessible name of the back button. Default: \`Back\`. */
  readonly exitLabel?: string;
  readonly className?: string;
  readonly style?: CSSProperties;${id === 'quill' ? "\n  /** Default: `dark`. */\n  readonly theme?: 'dark' | 'light';" : ''}
}
export function ${component}(props: StudioProps): ReactElement;
`;

function readme(id, { component, about, engine }, name) {
  const step = engine ? `\nPut its files where your app serves static files (${engine}):\n\n\`\`\`sh\nnpx forge-${id}-setup public/forge\n\`\`\`\n` : '';
  return `# ${name}

${about}. One React component for web apps, with its styles kept inside it.

\`\`\`sh
npm install ./${name.replace('@', '').replace('/', '-')}-${version}.tgz
\`\`\`
${step}
\`\`\`tsx
import { ${component} } from '${name}';
import '${name}/style.css';

export function Editor() {
  return (
    <div style={{ height: '100dvh' }}>
      <${component}
        ${engine ? 'assets="/forge/"\n        ' : ''}brand={{ name: 'My Editor', accent: '#7dd3fc' }}
        onExit={() => history.back()}
      />
    </div>
  );
}
\`\`\`

The studio fills its parent, so give the parent a height. \`brand\` takes a \`name\`, an \`accent\` and a \`mark\` (any React node). Leave it out to keep Forge's own.

It needs a browser. In a server-rendered app, load it on the client only (in Next.js, \`dynamic(() => import('${name}').then(m => m.${component}), { ssr: false })\` from a client component).

It runs in browsers, including Expo web. It is not a native iOS or Android view.

MIT. Bundled software is listed in \`THIRD_PARTY_LICENSES.md\`${['quill', 'tally', 'pitch'].includes(id) ? '; the engine\'s own licences are placed beside it by the setup command' : ''}.
`;
}

for (const [id, info] of Object.entries(studios)) {
  if (wanted.length && !wanted.includes(id)) continue;
  const name = `@nitro-forge/${id}-studio`;
  const dir = join(output, id);
  rmSync(dir, { recursive: true, force: true });
  await build({
    ...config, configFile: false, root: app, publicDir: false, plugins, logLevel: 'warn',
    define: { ...config.define, 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false' },
    build: {
      outDir: join(dir, 'dist'), emptyOutDir: true, cssCodeSplit: false, target: 'es2022', license: { fileName: 'licenses.md' },
      lib: { entry: join(here, 'entries', id + '.tsx'), formats: ['es'], fileName: 'index', cssFileName: 'style' },
      rolldownOptions: { output: { banner: "'use client';" },
        onwarn(warning, warn) { if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') warn(warning); } },
    },
  });
  const css = join(dir, 'dist/style.css');
  writeFileSync(css, scopeCss(readFileSync(css, 'utf8')));
  writeFileSync(join(dir, 'dist/index.d.ts'), types(id, info.component));
  const licenses = join(dir, 'dist/licenses.md');
  assert.ok(existsSync(licenses), 'Vite wrote no licence list');
  cpSync(licenses, join(dir, 'THIRD_PARTY_LICENSES.md'));
  rmSync(licenses);
  for (const extra of ['packages/quill/THIRD_PARTY_NOTICES.md', 'packages/prism/THIRD_PARTY_NOTICES.md', 'packages/editor-controls/THIRD_PARTY_NOTICES.md']) {
    const owner = extra.split('/')[1];
    if (owner === id || owner === 'editor-controls') cpSync(join(root, extra), join(dir, `NOTICES-${owner}.md`));
  }
  const cli = setup(id, dir);
  cpSync(join(root, 'LICENSE'), join(dir, 'LICENSE'));
  writeFileSync(join(dir, 'README.md'), readme(id, info, name));
  const entry = readdirSync(join(dir, 'dist')).find(f => /^index\.m?js$/.test(f));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({
    name, version, license: 'MIT', type: 'module', description: info.about + ', as a React component for web apps.',
    repository: { type: 'git', url: 'git+https://github.com/mikevocalz/nitro-forge.git', directory: 'tooling/studios' },
    exports: { '.': { types: './dist/index.d.ts', default: './dist/' + entry }, './style.css': './dist/style.css', './package.json': './package.json' },
    types: './dist/index.d.ts', sideEffects: ['*.css'],
    ...(cli ? { bin: { [`forge-${id}-setup`]: './setup/setup.cjs' } } : {}),
    peerDependencies: { react: '>=19', 'react-dom': '>=19' },
  }, null, 2) + '\n');
  execFileSync('npm', ['pack', '--silent', '--pack-destination', output], { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'] });
  console.log('packed', name, version);
}
