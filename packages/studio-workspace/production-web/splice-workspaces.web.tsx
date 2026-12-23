import { SegmentedControl, TabBar } from '@nitro-forge/studio-workspace/ui';
import { ChromeButton as Button, Icon, type IconName } from '../../quill/embedding/quill-chrome.web';
import type { Shot } from './splice-project';
import { movieFormat } from './splice-export.web';

const modes = ['Edit', 'Motion', 'Color', 'Audio', 'Deliver'] as const;
export type Mode = typeof modes[number];

export const initialMode = (): Mode => {
  if (typeof location === 'undefined') return 'Edit';
  const params = new URLSearchParams(location.hash.split('?')[1] || location.search);
  return params.get('workspace') === 'motion' || /\/editor\/motion\/?$/.test(location.pathname) ? 'Motion' : 'Edit';
};
const icons: Record<Mode, IconName> = { Edit: 'cut', Motion: 'track', Color: 'design', Audio: 'options', Deliver: 'export' };

export function Workspaces({ mode, select, tablet = false }: { mode: Mode; select: (mode: Mode) => void; tablet?: boolean }) {
  return <div className="nf-group nf-modes sp-modes">
    <TabBar semantics="tabs" density="compact" aria-label="Splice workspace"
      tabs={modes.map(key => ({ key, label:key, icon: tablet ? <Icon name={icons[key]} /> : null, active:key === mode, onPress:() => select(key) }))} />
  </div>;
}

const looks = [
  ['Original', 1, 1, 1, 0],
  ['Mono', 1, 0, 1.2, 0],
  ['Cinema', 0.94, 0.84, 1.22, -9],
  ['Vivid', 1.03, 1.38, 1.08, 0],
] as const;
export function ColorPanel({item, patch}: {item: Shot; patch: (s: Partial<Shot>) => void}) {
  const settings = [
    ['exposure', 'Brightness', 0, 2], ['contrast', 'Contrast', 0, 2],
    ['saturation', 'Saturation', 0, 2], ['hue', 'Hue', -180, 180],
  ] as const;
  const values = [item.exposure, item.saturation, item.contrast ?? 1, item.hue ?? 0];
  return <>
    <h3>Color · {item.name}</h3>
    <div className="sp-looks">{looks.map(([name, exposure, saturation, contrast, hue]) =>
      <Button key={name} label={name} pressed={[exposure,saturation,contrast,hue].every((v,i) => values[i] === v)}
        onPress={() => patch({exposure, saturation, contrast, hue})}>{name}</Button>)}</div>
    {settings.map(([key,label,min,max]) => {
      const angle = key === 'hue';
      const v = item[key] ?? (angle ? 0 : 1);
      return <label key={key}>{label}<output>{angle ? v + '°' : Math.round(v * 100) + '%'}</output>
        <input type="range" aria-label={label} min={min} max={max} step={angle ? 1 : 0.01} value={v}
          onChange={e => patch({[key]: e.currentTarget.valueAsNumber})} />
      </label>;
    })}
  </>;
}

export function DeliverPanel({height, change, frame, movie, offline, disabled, count, duration}: {
  height: 720 | 1080; change: (size: 720 | 1080) => void; frame: () => void; movie: () => void; offline: () => void;
  disabled: boolean; count: number; duration: string;
}) {
  const format = movieFormat();
  return <>
    <h3>Deliver · {duration}</h3>
    <p>{count} {count === 1 ? 'shot' : 'shots'} · 16∶9 · 30 fps target</p>
    <div className="nf-group nf-modes sp-modes">
      <SegmentedControl aria-label="Output resolution" options={[{value:'720',label:'720p'},{value:'1080',label:'1080p'}]}
        value={String(height)} onChange={v => change(v === '1080' ? 1080 : 720)} />
    </div>
    <p>{height === 720 ? '1280 × 720' : '1920 × 1080'} · {format?.startsWith('video/mp4') ? 'MP4' : 'WebM'}</p>
    <Button label="Download still" disabled={disabled} onPress={frame}>Download PNG</Button>
    {typeof VideoEncoder !== 'undefined' && <>
      <Button label="Render offline" disabled={disabled} className="sp-add" onPress={offline}>Render offline</Button>
      <p>WebM · fixed 30 fps · up to 5 minutes</p>
    </>}
    {format ? <>
      <Button label="Render sequence" disabled={disabled} className="sp-add" onPress={movie}>Render sequence</Button>
      <p>Keep this tab visible during real-time capture.</p>
    </> : <p>Movie capture is unavailable in this browser.</p>}
  </>;
}
