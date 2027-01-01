// React Native's stock-emulator default is 10.0.2.2. An owned Metro server
// started with --localhost only accepts loopback hosts; adb reverse exposes
// that server at the emulator's 127.0.0.1 instead. RN 0.89 reads metro.host
// before its emulator default (AndroidInfoHelpers.getMetroHostPropValue).
export function routeAndroidMetroToReverse(adb, serial, run) {
  if (!/^emulator-\d+$/.test(serial)) throw new Error("Metro loopback routing requires an emulator");
  const args = ["-s", serial, "shell"];
  const previous = run(adb, [...args, "getprop", "metro.host"]).trim();
  if (!/^[a-zA-Z0-9.:-]*$/.test(previous)) throw new Error("Unexpected existing metro.host");
  const set = (value, optional = false) =>
    run(adb, [...args, `setprop metro.host '${value}'`], { optional });
  try {
    set("127.0.0.1");
    if (run(adb, [...args, "getprop", "metro.host"]).trim() !== "127.0.0.1")
      throw new Error("Could not set the emulator's Metro host");
  } catch (error) {
    set(previous, true);
    throw error;
  }
  return () => set(previous, true);
}
