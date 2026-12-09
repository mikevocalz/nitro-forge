// Install the prepared WordCraft release as native resources outside Metro's JS bundle.
const { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');

module.exports = function withWordCraft(config, { assets = './vendor/quill-kit/offline', prepareAssets } = {}) {
  const projectRoot = config._internal?.projectRoot ?? process.cwd();
  const { IOSConfig, withXcodeProject, withDangerousMod } = require(
    require.resolve('expo/config-plugins', { paths: [projectRoot] }),
  );
  const source = resolve(projectRoot, assets);
  if (!prepareAssets && !existsSync(join(source, 'index.html'))) {
    throw new Error(`Missing WordCraft offline page in ${source}. Prepare the WordCraft kit assets before prebuild.`);
  }
  config.extra = { ...config.extra, wordcraftBundled: true };
  const install = destination => installWordCraftResources(source, destination, prepareAssets);
  config = withDangerousMod(config, ['android', async mod => {
    await install(join(mod.modRequest.platformProjectRoot, 'app/src/main/assets/ForgeWordCraft'));
    return mod;
  }]);
  return withXcodeProject(config, async mod => {
    const name = IOSConfig.XcodeUtils.getProjectName(mod.modRequest.projectRoot);
    const bundle = 'ForgeWordCraft.bundle';
    await install(join(mod.modRequest.platformProjectRoot, name, bundle));
    IOSConfig.XcodeUtils.addResourceFileToGroup({
      filepath: bundle, groupName: name, isBuildFile: true, project: mod.modResults,
    });
    return mod;
  });
};

function copyPage(source, destination) {
  if (source === destination) return;
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, destination, { recursive: true });
}

// Source builds generate the offline page while applying native mods. Expo
// can read the public app config many times without a download or extraction.
async function installWordCraftResources(source, destination, prepareAssets) {
  if (!prepareAssets) return copyPage(source, destination);
  const staging = mkdtempSync(join(tmpdir(), 'forge-quill-native-'));
  try {
    const prepared = join(staging, 'offline');
    await prepareAssets(prepared);
    if (!existsSync(join(prepared, 'index.html'))) throw new Error('Missing generated WordCraft page.');
    copyPage(prepared, destination);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
module.exports.installWordCraftResources = installWordCraftResources;
