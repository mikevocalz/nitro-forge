// Install the prepared WordCraft release as native resources outside Metro's JS bundle.
const { cpSync, existsSync, mkdirSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');

module.exports = function withWordCraft(config, { assets = './vendor/quill-kit/offline' } = {}) {
  const projectRoot = config._internal?.projectRoot ?? process.cwd();
  const { IOSConfig, withXcodeProject, withDangerousMod } = require(
    require.resolve('expo/config-plugins', { paths: [projectRoot] }),
  );
  const source = resolve(projectRoot, assets);
  if (!existsSync(join(source, 'index.html'))) {
    throw new Error(`Missing WordCraft offline page in ${source}. Prepare the WordCraft kit assets before prebuild.`);
  }
  config.extra = { ...config.extra, wordcraftBundled: true };
  config = withDangerousMod(config, ['android', mod => {
    copyPage(source, join(mod.modRequest.platformProjectRoot, 'app/src/main/assets/ForgeWordCraft'));
    return mod;
  }]);
  return withXcodeProject(config, mod => {
    const name = IOSConfig.XcodeUtils.getProjectName(mod.modRequest.projectRoot);
    const bundle = 'ForgeWordCraft.bundle';
    copyPage(source, join(mod.modRequest.platformProjectRoot, name, bundle));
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
