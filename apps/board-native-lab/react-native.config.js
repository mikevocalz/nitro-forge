// The lab imports only the radius tokens from @nitro-forge/studio-workspace/theme.
// studio-workspace depends on @nitro-forge/ignition, whose Android library needs
// the prebuilt Rust engine archive. The lab runs no engine, so ignition's native
// code is not linked here.
module.exports = {
  dependencies: {
    "@nitro-forge/ignition": { platforms: { android: null, ios: null } },
  },
};
