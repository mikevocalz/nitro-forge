/**
 * Reduce Motion for floating chrome. One store per JS runtime follows the
 * system setting (iOS and Android Reduce Motion, `prefers-reduced-motion` on
 * web through React Native Web), so every group and panel reads the same value.
 */
import {useEffect,useRef} from "react";
import {AccessibilityInfo,Animated,Platform} from "react-native";
import {createStore,type StoreApi} from "zustand/vanilla";
import {useStore} from "zustand";
import {chromeMotion} from "./chrome-model.ts";

type ReduceMotionState={reduceMotion:boolean};
let store:StoreApi<ReduceMotionState>|undefined;

function reduceMotionStore():StoreApi<ReduceMotionState>{
 if(store)return store;
 const created=createStore<ReduceMotionState>(()=>({reduceMotion:false}));
 store=created;
 // Unknown until the platform answers; chrome draws at rest meanwhile.
 AccessibilityInfo.isReduceMotionEnabled?.().then(
  value=>created.setState({reduceMotion:value}),
  ()=>{/* A platform without the query keeps full motion. */},
 );
 AccessibilityInfo.addEventListener?.("reduceMotionChanged",value=>created.setState({reduceMotion:value}));
 return created;
}

/** True while the system asks for reduced motion. */
export function useReduceMotion():boolean{
 return useStore(reduceMotionStore(),state=>state.reduceMotion);
}

/**
 * Entrance animation for a piece of chrome that has just been shown: fades in
 * and slides `travel` points from `from`. Returns styles for an `Animated.View`.
 * With Reduce Motion the chrome is shown in its final place at once.
 */
export function useChromeEntrance(kind:"panel"|"group",visible:boolean,from:"top"|"bottom"|"left"|"right"="bottom"){
 const reduceMotion=useReduceMotion();
 const progress=useRef(new Animated.Value(visible?1:0)).current;
 const {durationMs,travel}=chromeMotion(kind,reduceMotion);
 useEffect(()=>{
  if(!visible){progress.setValue(0);return;}
  if(durationMs===0){progress.setValue(1);return;}
  progress.setValue(0);
  const animation=Animated.timing(progress,{toValue:1,duration:durationMs,useNativeDriver:Platform.OS!=="web"});
  animation.start();
  return ()=>animation.stop();
 },[visible,durationMs,progress]);
 const sign=from==="top"||from==="left"?-1:1;
 const offset=progress.interpolate({inputRange:[0,1],outputRange:[sign*travel,0]});
 const axis=from==="left"||from==="right"?"translateX":"translateY";
 return {opacity:progress,transform:[axis==="translateX"?{translateX:offset}:{translateY:offset}]};
}
