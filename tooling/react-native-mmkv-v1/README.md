# Nitro v1 MMKV port: reproduction

`react-native-mmkv-4.3.2-nitro-v1.tgz` is the unmodified `npm pack` of
`packages/react-native-mmkv` from
[mikevocalz/react-native-mmkv-nitro-v1](https://github.com/mikevocalz/react-native-mmkv-nitro-v1)
at commit `ecb01694709e9305cc53c9b882bb9f9474fe77b8` (branch `nitro-v1`), with
`lib/` built by `tsc`. SHA-256:
`b060b7531aa1cfc901da6408de38de232e161d1eeb0e1c32454fe2ba0cc70735`.

The port commits its Nitrogen output (nightly 100) but not `lib/`, which is
why the repository vendors a packed tarball instead of a git dependency. The
nightly-145 regeneration lives in
`examples/native-cadence/patches/react-native-mmkv@4.3.2-nitro-v1.patch`, not
in the tarball. See `docs/native/MMKV_V1_PORT.md`.

Rebuild in a scratch directory:

```sh
git clone --branch nitro-v1 https://github.com/mikevocalz/react-native-mmkv-nitro-v1.git mmkv
git -C mmkv checkout ecb01694709e9305cc53c9b882bb9f9474fe77b8
PROBE=$(mktemp -d)
printf '{"private":true}\n' > "$PROBE/package.json"
V=1.0.0-alpha.nightly.100.g107f6fc66597
npm install --prefix "$PROBE" --ignore-scripts \
  "nitrogen@$V" "react-native-nitro-modules@$V" "nitro-core@$V" \
  react-native@0.88.0 react@19.3.0 @types/react@19.3.0 typescript@6.0.3 \
  @types/node @types/jest @testing-library/react-native@13.3.3
ln -s "$PROBE/node_modules" mmkv/node_modules
cd mmkv/packages/react-native-mmkv
../../node_modules/.bin/nitrogen   # must leave nitrogen/generated unchanged
git status --porcelain nitrogen     # expect no output
../../node_modules/.bin/tsc --noEmit false -p tsconfig.json
npm pack --ignore-scripts
```

Checked on 2026-12-23: Nitrogen at nightly 100 reproduced the committed output
with no changes, `tsc` exited 0, and the pack held 171 files with the SHA-256
above (npm 12.2.1). A second pack has not been compared byte for byte; a
different npm or tsc version can change the archive bytes without changing
its contents.
