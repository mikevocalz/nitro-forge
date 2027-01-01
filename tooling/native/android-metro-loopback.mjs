// React Native reads debug_http_host from the app's default preferences before
// falling back to the emulator's 10.0.2.2. An owned Metro started with
// --localhost is reachable through adb reverse at 127.0.0.1. The CI debug APK
// supports run-as; no privileged system property or emulator root is needed.
export function routeAndroidMetroToReverse(adb, serial, bundle, runId, run) {
  if (!/^emulator-\d+$/.test(serial)) throw new Error("Metro loopback routing requires an emulator");
  if (!/^[a-zA-Z][a-zA-Z0-9_.]+$/.test(bundle) || !/^[a-f0-9-]{36}$/.test(runId))
    throw new Error("Invalid CI app or run identity");
  const args = ["-s", serial, "shell"];
  const prefs = `shared_prefs/${bundle}_preferences.xml`;
  const backup = `${prefs}.forge-${runId}.bak`, absent = `${prefs}.forge-${runId}.absent`;
  const temp = `${prefs}.forge-${runId}.tmp`;
  const shell = (script, optional = false) =>
    run(adb, [...args, `run-as ${bundle} sh -c '${script}'`], { optional });
  // Never overwrite an earlier run's backup.
  shell(`set -e; mkdir -p shared_prefs; test ! -e ${backup}; test ! -e ${absent}; test ! -e ${temp}`);
  const restore = (optional = false) => shell(
    `set -e; if [ -f ${backup} ]; then mv ${backup} ${prefs}; elif [ -f ${absent} ]; then rm -f ${prefs} ${absent}; fi; rm -f ${temp}`, optional);
  const xml = '<?xml version="1.0" encoding="utf-8" standalone="yes" ?><map><string name="debug_http_host">127.0.0.1:8081</string></map>';
  const encoded = Buffer.from(xml).toString("base64");
  try {
    shell(`set -e; if [ -f ${prefs} ]; then cp ${prefs} ${backup}; else : > ${absent}; fi; printf %s ${encoded} | base64 -d > ${temp}; mv ${temp} ${prefs}`);
    const actual = shell(`cat ${prefs}`);
    if (actual !== xml) throw new Error("Could not set the app's Metro host");
  } catch (error) {
    restore(true);
    throw error;
  }
  return () => restore();
}
