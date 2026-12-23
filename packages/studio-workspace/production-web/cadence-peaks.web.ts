import type { AudioClipWaveformProps } from '@nitro-forge/editor-controls/timeline/AudioClipWaveform';

// The canonical lane requests normalized clip intervals. Keep both channels'
// extrema, including the last sample of clips with uneven column boundaries.
export function decodedPeaks(audio: AudioBuffer): AudioClipWaveformProps['loadPeaks'] {
  return async (range, columns, signal) => {
    const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
    const first = range.start * audio.length;
    const stride = ((range.end - range.start) * audio.length) / columns;
    return Array.from({ length: columns }, (_, i) => {
      signal.throwIfAborted();
      const left = Math.floor(first + i * stride);
      const right = Math.min(audio.length, Math.ceil(first + (i + 1) * stride));
      let min = Infinity;
      let max = -Infinity;
      for (const samples of channels) {
        for (let j = left; j < right; j++) {
          const value = samples[j]!;
          min = Math.min(min, value);
          max = Math.max(max, value);
        }
      }
      return { min, max };
    });
  };
}
