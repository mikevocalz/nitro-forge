// A single browser timeline owns both editing and animation. Native hosts and
// the developer NFD routes still load the original Motion document engine.
export const videoTask = {
  category: 'Video & motion',
  task: 'Cut footage and animate titles',
  detail: 'Edit shots, keyframe motion and mix a soundtrack in one timeline.',
};

export const motionHash = '#/apps/splice?workspace=motion';

export function videoHash(hash: string) {
  const [path, query] = hash.split('?');
  if (path === '#/apps/motion') {
    if (new URLSearchParams(query).get('mode') === 'nfd') return '#/apps/motion/nfd';
    return motionHash;
  }
  return hash;
}

export function openMotionInSplice(platform: string, engine: string | undefined, studio: string, mode?: string) {
  return platform === 'web' && !engine && studio === 'motion' && mode !== 'nfd';
}
