# Expo file-map: SDK 59 hardening patch (was the Expo 58 / Metro 0.87.2 port)

## Expo SDK 59 (2026-12-22)

Expo SDK 59 ships Metro 0.88.2 through `@expo/metro` 58.1.1, and
`@expo/metro-file-map@59.0.0` implements `getRoots()` and `addRoot()` itself
(Metro 0.88's `DependencyGraph` calls `addRoot` for the Metro runtime roots).
The Metro 0.87.2 port below is therefore gone. `pnpm-workspace.yaml` pins the
14-package Metro family to Expo's own 0.88.2, and
`patches/@expo__metro-file-map@59.0.0.patch` keeps only the behaviour the
regression tests in `apps/example/tooling/metro-*.test.cjs` require and
upstream 59.0.0 lacks:

- `Watcher` started each backend inside an `async` Promise executor. A backend
  whose `startWatching()` throws left an unhandled rejection and kept `watch()`
  pending until the 240 s `MAX_WAIT_TIME`, with the siblings that did start
  still running. The patch awaits the start, races it with the same timeout,
  stops the failed backend and every started sibling, and rejects.
- `close()` during startup now rejects the pending `watch()` with an
  `AbortError`, stops the backends that finish starting afterwards, drops
  their late events, and makes a later `watchRoot()` reject.
- `watchRoot()` shares one start per root, so concurrent and repeated calls
  create one backend; a failed start can be retried.
- `FileMap.addRoot()` throws once `end()` has aborted the map, throws for a
  missing root (`ENOENT`) or a file, and resolves symlinks anywhere on the
  path (upstream resolves only symlinks the file map holds), so an alias of an
  existing root adds nothing.

Without the patch the eight tests fail five times and the suite takes about
240 s (the leaked startup timer); with it they pass in about 1 s. The
`additionalFiles` option became a required `Watcher` option in 59.0.0, so the
lifecycle test fixture passes an empty list, as `FileMap` does.

Sources: [Expo SDK 59 beta](https://expo.dev/changelog/sdk-59-beta),
[Metro 0.88.2](https://github.com/react/metro/releases/tag/v0.88.2) and the
published `@expo/metro-file-map@59.0.0` package source.

## Expo 58 / Metro 0.87.2 port (superseded, kept for the record)

This was a local, version-pinned compatibility patch, not an Expo-endorsed pairing.
It targeted `@expo/metro-file-map@58.0.6`; upstream Metro packages stayed at 0.87.2.
The port was written against 58.0.5. Expo 58.0.24 pulls 58.0.6, whose only
source change is in `build/lib/RootPathUtils.js` (ancestor-root escape
patterns), a file this patch does not touch. The same patch applies to 58.0.6
with `git apply --check` and was renamed on 2026-11-11 without content changes.
Expo's CLI still uses and verifies its own branded FileMap. There is no CLI
assertion bypass, no runtime monkeypatch, and no no-op API shim. Expo's scoped,
on-demand fallback TreeFS remains unchanged.

### Provenance and behavior

The dynamic-root registry and serialized crawl/change queue are ported from
`metro-file-map@0.87.2/src/index.js`. Watcher.js and the watcher backend subsystem
are ported together from that same published version, with lifecycle hardening.
Source release: https://github.com/react/metro/releases/tag/v0.87.2
Published Metro gitHead: `90ef3971c2bf6e6786ab99b79b7f0358f1261d38`.

Both packages are MIT-licensed. The package LICENSE is retained and copied files
retain/add Meta copyright and license attribution. Npm archive SHA-512 integrity
was verified during reconstruction; the exact digests are recorded below.

- Metro 0.87.2: `sha512-zXB6o7Oj/xVGOhHQ+dz8BIAjZqjv1S1v/sJIqqRus8XiZISNspO3DmnKWssW0Gh2XO+Sq4TAjkIuYQnBJ+lnjA==`
- Expo 58.0.5: `sha512-Y2w8qKklLffZie28In4WF6f6e8nIJOhU0mZ5UaQdCiITVQm2a5teNdIDudEPkBsh8ItlvyHZt9n42PN2onRbkQ==`

Adaptations:

- Real filesystem symlinks are canonicalized, including roots outside the lazy
  tree. Missing or non-directory roots fail explicitly.
- Concurrent duplicate roots share readiness; nested roots reuse parent readiness.
  Failed registrations are removed and retryable.
- Watchers start before Node crawls. Watchman receives initial crawl clocks.
  Dynamic roots are watched before crawling, with crawls and changes serialized.
- Startup failures/timeouts clean partial watchers. Close during startup cancels
  readiness and cleans late resources. Roots are deduplicated after failed
  recrawls, and events after end are ignored.
- Dynamic content is recrawled on new process registration; Expo's static-root
  snapshot filter stays unchanged.
- Startup health cookies work with periodic health checks disabled.

The example also needs explicit watchFolders for its own workspace and the linked
canonical UI workspace (derived from STUDIO_UI_ROOT at packages/ui). This makes
pnpm symlink targets and assets visible without watching the common parent. The
additional workspace costs a crawl; native singleton resolution must stay intact.
This patch does not itself change host configuration.

### Verification and reconstruction status

Run after the normal package manager applies the pinned patch:

    node --test apps/example/tooling/metro-dynamic-roots.test.cjs apps/example/tooling/metro-watcher-lifecycle.test.cjs
    node apps/example/tooling/verify-metro-stack.cjs

Eight tests cover real directory/symlink roots, both on-demand modes, crawling,
create/change/delete events, concurrent additions, failed crawl rollback/retry,
startup failure cleanup, close/start races and stopped event delivery.

Before the execution environment was replaced, all eight tests passed and actual
iOS/Android Expo JS exports passed, including Uniwind-integrated reruns. Those
reruns emitted six Uniwind mixed-unit calc diagnostics. Expo web got past startup
but failed at Solito's next/image dependency. These are historical results, not
fresh verification of reconstructed files.

The files were reconstructed from the verified npm archives and retained code
history on November 4, 2026. After legitimate normal and frozen installs, all eight runtime tests passed
again. Fresh iOS4525-module, Android4504-module and web3828-module exports pass;
the canonical KeyValueList fix removes the mixed-unit diagnostics, and the host
now declares the Next peer. Real native-style transforms report zero errors.
Watchman service, macOS native watching, native compilation and devices were not
validated. JS export does not establish native readiness.

### Installation (SDK 58)

Register patches/@expo__metro-file-map@58.0.6.patch under patchedDependencies and
let pnpm generate the lockfile normally. Do not invent patch hashes. Reading
pristine source archives for this port was not an installation or execution of
fresh dependencies.
