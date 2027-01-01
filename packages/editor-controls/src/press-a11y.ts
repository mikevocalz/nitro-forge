import {Platform} from "react-native";

/**
 * `accessibilityState.disabled` for a control that stays pressable while it
 * cannot run, so a press can say why. Such a control's accessible name ends
 * in ", unavailable" on every platform.
 *
 * iOS and Android read the disabled state. On the web the name carries it, and
 * the element keeps no aria-disabled: React Native Web 0.22 writes
 * `accessibilityState.disabled` as aria-disabled="true" whatever the role
 * (0.21 let Pressable's own unset `disabled` prop win). A screen reader would
 * then hear "unavailable" twice, and tools that honour the ARIA state treat the
 * control as inert, which hides the press that explains the reason.
 */
export function unavailableState(unavailable:boolean):{disabled?:boolean}{
  return Platform.OS==="web"?{}:{disabled:unavailable};
}

/**
 * True when a web press came from Enter or Space. React Native Web fires
 * `onPress` on the key's release; a control whose own onKeyDown already acted
 * on that key ignores the press so one key press runs once. React Native Web
 * 0.22 presses checkbox, radio, switch and tab roles on Space as well as Enter.
 */
export function isKeyboardPress(event:unknown):boolean{
  if(Platform.OS!=="web")return false;
  const e=event as {type?:unknown;nativeEvent?:{type?:unknown}}|null|undefined;
  return String(e?.nativeEvent?.type??e?.type??"").startsWith("key");
}
