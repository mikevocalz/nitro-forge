const path = require('node:path');
const { createRequire } = require('node:module');
const HOST_NATIVE_MODULES = [
  'react', 'react-native', 'expo', 'expo-image', 'react-native-gesture-handler',
  'react-native-nitro-modules', 'react-native-skia', 'react-native-webgpu',
  'react-native-webview', 'react-native-reanimated', 'react-native-worklets', 'react-native-svg',
  'react-native-safe-area-context', 'react-native-screens', '@expo/ui',
  'uniwind', '@expo/html-elements', 'react-native-pulsar', 'expo-drag-drop-content-view',
];

/** Source-owned shared UI must use the native modules linked into its host app,
 * not whichever SDK happens to be installed beside an external UI checkout. */
function createHostNativeResolver(projectRoot, previous, resolvePackageRoot) {
  const hostRequire = createRequire(path.join(projectRoot, 'package.json'));
  const rootFor = resolvePackageRoot || (name => path.dirname(hostRequire.resolve(`${name}/package.json`)));
  return (context, moduleName, platform) => {
    const next = previous || context.resolveRequest;
    // Vite inlines pdfjs's worker via the `?worker` query. Metro has no worker
    // query, so resolve the plain worker module; pages.web.ts hands it to
    // pdfjs's main-thread fake worker instead.
    if (platform === 'web' && moduleName === 'pdfjs-dist/build/pdf.worker.min.mjs?worker&inline') {
      return next(context, 'pdfjs-dist/build/pdf.worker.min.mjs', platform);
    }
    // tslib 1.x's import wrapper expects a default export from its own UMD
    // build. Metro marks that build as ESM, so PDF tools fail on first open.
    // Request the package's direct ES module for web imports only.
    if (platform === 'web' && moduleName === 'tslib') {
      return next({ ...context, unstable_conditionNames: [...(context.unstable_conditionNames ?? []), 'module'] }, moduleName, platform);
    }
    const hostModule = platform && platform !== 'web'
      ? HOST_NATIVE_MODULES.find(name => moduleName === name || moduleName.startsWith(`${name}/`)) : undefined;
    if (!hostModule) return next(context, moduleName, platform);
    rootFor(hostModule); // Fail closed if the host does not declare/install it.
    // Keep the package name intact: RN0.88 uses export-only subpaths such as
    // react-native/setup-env. Absolute filesystem rewrites bypass those exports.
    return next({ ...context, originModulePath: path.join(projectRoot, 'package.json') }, moduleName, platform);
  };
}
module.exports = { createHostNativeResolver, HOST_NATIVE_MODULES };
