module.exports = {
  dependency: {
    platforms: {
      ios: {},
      android: {
        packageImportPath: 'import com.margelo.nitro.nitroforge.persona.NitroForgePersonaPackage;',
        packageInstance: 'new NitroForgePersonaPackage()',
      },
    },
  },
};
