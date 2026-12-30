import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

// Check the installed Nitro v1 MMKV port: the vendored tarball, the nightly
// regeneration patch, one Nitro runtime and a C++ compile against the host
// headers; then exercise the actual MMKV core in two subprocesses. Running the
// generated bindings inside an app is the separate native runtime job.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const app = join(repo, "examples/native-cadence");
const core = resolve(process.argv[2] ?? "");
if (!process.argv[2]) throw new Error("Usage: node tooling/native/verify-mmkv-port.mjs /path/to/Tencent-MMKV-v2.4.0");
const requireApp = createRequire(join(app, "package.json"));
const requireHost = createRequire(requireApp.resolve("react-native-nitro-modules/package.json"));
const requireIgnition = createRequire(requireApp.resolve("@nitro-forge/ignition/package.json"));
const packageRoot = name => dirname((name === "nitro-core" ? requireHost : requireApp).resolve(`${name}/package.json`));
const pkg = name => JSON.parse(readFileSync(join(packageRoot(name), "package.json"), "utf8"));
const pin = JSON.parse(readFileSync(join(repo, "tooling/release/nitro-v1-baseline.json"), "utf8")).version;
const tarball = join(repo, "tooling/react-native-mmkv-v1/react-native-mmkv-4.3.2-nitro-v1.tgz");
// npm pack of mikevocalz/react-native-mmkv-nitro-v1 packages/react-native-mmkv
// at ecb01694709e9305cc53c9b882bb9f9474fe77b8; see tooling/react-native-mmkv-v1/README.md.
const tarballSha256 = "b060b7531aa1cfc901da6408de38de232e161d1eeb0e1c32454fe2ba0cc70735";
const upstream = "23d652c17e8c2023bb50f1c92e862a2304eaa2a2";
function run(file, args, options = {}) {
  const result = spawnSync(file, args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024, ...options });
  if (result.error || result.status !== 0) throw new Error(`${file} failed: ${result.error?.message ?? result.stderr ?? result.stdout}`);
  return result.stdout;
}
const files = directory => readdirSync(directory, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => relative(directory, join(entry.parentPath, entry.name)))
  .sort();

if (createHash("sha256").update(readFileSync(tarball)).digest("hex") !== tarballSha256)
  throw new Error("Vendored MMKV port tarball does not match the reviewed npm pack");
if (pkg("react-native-mmkv").version !== "4.3.2-nitro-v1" || pkg("react-native-nitro-modules").version !== pin || pkg("nitro-core").version !== pin)
  throw new Error("MMKV and both native runtime packages must use the reviewed versions");
if (run("git", ["-C", core, "rev-parse", "HEAD"]).trim() !== upstream)
  throw new Error("MMKV core source must match the reviewed v2.4.0 commit");
const mmkv = packageRoot("react-native-mmkv"), nitro = packageRoot("nitro-core"), rn = packageRoot("react-native");
const requireMMKV = createRequire(join(mmkv, "package.json"));
if (requireMMKV.resolve("nitro-core/package.json") !== requireHost.resolve("nitro-core/package.json"))
  throw new Error("MMKV resolved a second Nitro core runtime");

// The installed generated sources must be exactly what nitrogen at the pinned
// nightly produces from the installed specs, so the patch cannot drift.
const nitrogen = dirname(requireIgnition.resolve("nitrogen/package.json"));
if (JSON.parse(readFileSync(join(nitrogen, "package.json"), "utf8")).version !== pin)
  throw new Error("nitrogen must match the pinned Nitro v1 nightly");
const regenerated = mkdtempSync(join(tmpdir(), "forge-mmkv-nitrogen-"));
try {
  const copy = join(regenerated, "package");
  cpSync(mmkv, copy, { recursive: true, dereference: true, filter: source => !relative(mmkv, source).split(/[\\/]/).includes("node_modules") });
  rmSync(join(copy, "nitrogen/generated"), { recursive: true, force: true });
  mkdirSync(join(copy, "node_modules"));
  for (const [name, path] of [["nitro-core", nitro], ["react-native-nitro-modules", packageRoot("react-native-nitro-modules")]])
    symlinkSync(path, join(copy, "node_modules", name), "dir");
  run(process.execPath, [join(nitrogen, "bin/nitrogen.js")], { cwd: copy });
  const installed = join(mmkv, "nitrogen/generated"), fresh = join(copy, "nitrogen/generated");
  const installedFiles = files(installed), freshFiles = files(fresh);
  if (JSON.stringify(installedFiles) !== JSON.stringify(freshFiles))
    throw new Error("Installed MMKV Nitrogen file list differs from a fresh nightly regeneration");
  const stale = installedFiles.filter(file => !readFileSync(join(installed, file)).equals(readFileSync(join(fresh, file))));
  if (stale.length) throw new Error(`Installed MMKV Nitrogen output is stale: ${stale.join(", ")}`);
} finally { rmSync(regenerated, { recursive: true, force: true }); }

const shared = join(mmkv, "nitrogen/generated/shared/c++");
const cpp = directory => readdirSync(directory).filter(name => name.endsWith(".cpp")).map(name => join(directory, name));
const cxx = process.env.CXX ?? "g++";
run(cxx, ["-std=c++20", "-Wall", "-Wextra", "-Werror", "-Wno-unused-parameter", "-Wno-attributes", "-fsyntax-only",
  "-I" + join(mmkv, "cpp"), "-I" + join(shared, "include"), "-I" + join(core, "Core/fakeinclude"),
  "-isystem", join(nitro, "native/cpp/include"), "-isystem", join(rn, "ReactCommon/jsi"), "-isystem", join(rn, "ReactCommon"),
  ...cpp(join(mmkv, "cpp")), ...cpp(shared),
  join(mmkv, "nitrogen/generated/android/c++/HybridMMKVSpecClass.cpp"),
  join(mmkv, "nitrogen/generated/android/c++/HybridMMKVFactorySpecClass.cpp"),
]);
const directory = mkdtempSync(join(tmpdir(), "forge-mmkv-core-"));
try {
  const binary = join(directory, "mmkv-core-smoke");
  const source = join(core, "Core");
  run(cxx, ["-std=c++20", "-O2", "-pthread", "-I" + source,
    ...cpp(source), ...cpp(join(source, "aes")), ...cpp(join(source, "aes/openssl")), ...cpp(join(source, "crc32")),
    join(source, "crc32/zlib/crc32.cpp"), join(repo, "tooling/native/mmkv-core-smoke.cpp"), "-lz", "-o", binary]);
  const write = run(binary, [join(directory, "store"), "write"]).trim();
  const reopen = run(binary, [join(directory, "store"), "read"]).trim();
  if (write !== "MMKV_CORE_2_4_0_WRITE_PASS" || reopen !== "MMKV_CORE_2_4_0_REOPEN_PASS") throw new Error("Core subprocess evidence is incomplete");
  const report = { schema: 2, binding: "react-native-mmkv@4.3.2-nitro-v1 regenerated with Nitrogen " + pin, nitro: pin,
    tarball: { path: relative(repo, tarball), sha256: tarballSha256 },
    core: { repository: "Tencent/MMKV", revision: upstream, version: "2.4.0" }, platform: process.platform,
    checks: ["vendored-tarball-identity", "nitrogen-output-matches-pinned-generator", "one-nitro-runtime",
      "installed-package-cpp-compatibility", "core-binary-input-output-ownership", "core-subprocess-reopen"],
    limits: "Host-compiler C++ and core checks only; the iOS/Android generated bindings compile and run in the consumer jobs. No power-loss guarantee." };
  if (process.env.FORGE_MMKV_PORT_OUTPUT) {
    const output = resolve(process.env.FORGE_MMKV_PORT_OUTPUT); mkdirSync(output, { recursive: true });
    writeFileSync(join(output, "mmkv-port.json"), JSON.stringify(report, null, 2) + "\n");
  }
  console.info(JSON.stringify(report));
} finally { rmSync(directory, { recursive: true, force: true }); }
