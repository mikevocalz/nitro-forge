import { useEffect, useState, type ReactNode } from 'react';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { TabBar } from '@nitro-forge/studio-workspace/ui';
import { Icon, type IconName } from '../../quill/embedding/quill-chrome.web';

const art: Record<string, string> = {
  vector: 'M5 16 3 4l12 2 6 9-6 6zM3 4l7 7m0 2a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 19l6-6',
  pixel: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h4v4h-4zM20 20h1v1h-1z',
  layout: 'M3 4h18v16H3zM12 4v16M6 8h3m-3 4h3m6-4h3m-3 4h3m-3 4h3',
  move: 'M5 3l15 11-7 1-4 6z',
  node: 'M4 4l6 15 3-7 7-3zM3 3h4v4H3z',
  pen: 'M3 3l13 4 2 7-4 4-7-2zM3 3l7 7m0 2a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 19l6-6 2 2-6 6z',
  rect: 'M4 4h16v16H4z',
  ellipse: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0',
  line: 'M4 18 18 4M2 18h4v4H2zM18 2h4v4h-4z',
  star: 'M12 2l3 7 7 .6-5.3 5 1.5 7L12 18l-6.3 3.6 1.6-7L2 9.6 9 9z',
  polygon: 'M7 4h10l5 8-5 8H7l-5-8z',
  text: 'M4 8V4h16v4M12 4v16m-4 0h8',
  brush: 'M8 15 18 3q4-3 3 2L11 17M9 15c-5-2-3 4-7 5 7 2 11-1 7-5z',
  selection: 'M3 7V4h4m3 0h4m3 0h4v3m0 3v4m0 3v3h-4m-3 0h-4m-3 0H3v-3m0-3v-4',
  selectEllipse: 'M3 10.5q.5-2.6 2.4-4.3M8.5 4.2q3.4-1.6 7 0M18.6 6.2q1.9 1.7 2.4 4.3M21 13.5q-.5 2.6-2.4 4.3M15.5 19.8q-3.4 1.6-7 0M5.4 17.8q-1.9-1.7-2.4-4.3',
  lasso: 'M7 16C3 15 2 12 3 9c2-6 15-7 18-1 2 5-5 9-12 8M7 16a2 2 0 1 0 2 0c1 3-1 5-4 6',
  wand: 'M3 21 14 10M12.5 8.5l3 3M17 2v4m0 4v3m-5-6h3m4 0h3M13.5 3.5l1.5 1.5m4.5 4.5 1.5 1.5M20.5 3.5 19 5',
  selectBrush: 'M10 14 19 4q3-1 2 2l-9 10M10 14c-4-1-3 3-6 4 5 2 8 0 8-2M3 9V6m0-3h3m4 0h3M3 21h3m4 0h4m4 0h3v-3m0-3v-3',
  selectNew: 'M4 4h16v16H4z',
  magicFill: 'M4 20c-2-6 2-13 8-13s9 6 6 13zM8 15l3 2 5-6M19 2v4m-2-2h4M4 4v3M2.5 5.5h3',
  lassoFill: 'M6 17C1 14 3 5 11 4s13 8 6 13-9 1-11 0zM8 12h9M7 9h9M9 15h6',
  reference: 'M3 5h12v10H3zM3 12l4-3 4 4M9 18v2h12V9h-2',
  value: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 7h7M12 11h9M12 15h8M12 19h4',
  mask: 'M3 4h18v16H3zM7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M7 12h10M8 9.5h8M8 14.5h8',
  shape: 'M3 18c2-9 5 1 7-6s3-7 5-7M13 13h8v8h-8z',
  import: 'M12 3v12m-5-5 5 5 5-5M4 19h16',
  crop: 'M6 2v16h16M2 6h16v16M8 16 21 3',
  bucket: 'M3 11 12 2l8 8-9 9zM5 10h14M8 2l4 5m8 8q-4 5 0 6 4-1 0-6',
  dropper: 'M4 16 15 5l4 4L8 20l-5 1zM12 5l7 7m-4-7 3-3q5-1 4 4l-3 3',
  clone: 'M4 20h16m-17-4q0-4 6-4c3 0-1-4-1-6a4 4 0 1 1 8 0c0 2-4 6-1 6q6 0 6 4z',
  gradient: 'M3 5h18v14H3zM6 6v12M9 6v12m4-10v8m4-6v4',
  hand: 'M7 12V6a1.6 1.6 0 0 1 3.2 0v5-7.5a1.6 1.6 0 0 1 3.2 0V11 5a1.6 1.6 0 0 1 3.2 0v7-4a1.6 1.6 0 0 1 3.2 0v6q0 8-7 8c-5 0-6-4-10-9q-1-4 4-1z',
  zoom: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6M7 10h6m-3-3v6',
  layers: 'M2 8 12 3l10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  pages: 'M6 3h13v15H6zM3 7v14h12',
  master: 'M4 2h16v20H4zM8 16V8l4 5 4-5v8',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  unlock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0',
  hide: 'M3 3l18 18M9 6q7-2 13 6l-3 4M5 8l-3 4q6 8 14 6',
  trash: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  edit: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  bold: 'M7 4h6a4 4 0 0 1 0 8H7zm0 8h8a4 4 0 0 1 0 8H7z',
  italic: 'M11 4h8M5 20h8M15 4 9 20',
  underline: 'M6 4v7a6 6 0 0 0 12 0V4M4 21h16',
  left: 'M4 5h16M4 10h11M4 15h16M4 20h10',
  center: 'M4 5h16M7 10h10M4 15h16M7 20h10',
  right: 'M4 5h16M9 10h11M4 15h16M10 20h10',
  unlink: 'M3 3l18 18M8 12l-3 3a4 4 0 0 0 5 5l3-3M12 7l3-3a4 4 0 1 1 5 5l-3 3',
  menu: 'M3 5h18M3 12h18M3 19h18',
  grid: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  snap: 'M4 4v9a8 8 0 1 0 16 0V4h-5v9a3 3 0 1 1-6 0V4zM4 9h5m6 0h5',
  focus: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  swap: 'M3 8h17l-5-5m6 13H4l5 5',
  flipX: 'M12 2v20M8 6v12H2zM16 6v12h6z',
  flipY: 'M2 12h20M6 8h12V2zM6 16h12v6z',
  path: 'M4 17Q6 3 18 6M2 17h4v4H2zM18 4h4v4h-4z',
  image: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M14 8h1v1h-1z',
  alert: 'M12 3 2 20h20zM12 9v5m0 3v.2',
  adjust: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18M12 7l6 0M12 12h9M12 17h6',
  effects: 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M18 6l-2.5 2.5m-7 7L6 18M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  clip: 'M9 3h12v12H9zM5 8v11h11M2 16l3 3 3-3',
  add: 'M3 3h11v7h7v11H10v-7H3z',
  subtract: 'M3 3h11v7h-4v4H3zM17 10h4v4m0 3v4h-4m-3 0h-4v-4',
  intersect: 'M10 10h4v4h-4zM6 3H3v3m0 3v5h4M9 3h5v4m4 3h3v3m0 3v5h-5m-3 0h-3v-4',
  exclude: 'M3 3h11v7h-4v4H3zM14 10h7v11H10v-7h4z',
  ruler: 'M3 15 15 3l6 6L9 21zM7 11l3 3m0-6 2 2m1-5 3 3',
};
export function Glyph({ name }: { name: string }) {
  if (name === 'starred')
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d={art.star} />
      </svg>
    );
  if (!art[name]) return <Icon name={name as IconName} />;
  return (
    <svg
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
      aria-hidden="true"
    >
      <path d={art[name]} />
    </svg>
  );
}
export function Btn({
  label,
  icon,
  onClick,
  disabled,
  active,
  children,
  title,
  className = '',
}: {
  label: string;
  icon?: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children?: ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      style={{ borderRadius: forgeRadius.sm }}
      className={'ps-btn ' + className}
      title={title ?? label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      {icon && <Glyph name={icon} />}
      {children}
    </button>
  );
}
/** A plain slider with its reading. Every change counts, so use it only outside the document. */
export function Range({ label, min, max, step = 1, value, reading, disabled, set }: {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  reading: string;
  disabled?: boolean;
  set: (n: number) => void;
}) {
  const at = (100 * (value - min)) / (max - min);
  return (
    <label>
      {label}
      <input
        type="range"
        aria-label={label}
        aria-valuetext={reading}
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ backgroundImage: `linear-gradient(to right, var(--accent) ${at}%, var(--well) ${at}%)` }}
        onChange={(e) => set(e.currentTarget.valueAsNumber)}
      />
      <output>{reading}</output>
    </label>
  );
}
export function Field({
  label,
  value,
  onChange,
  step = 1,
  min = -100000,
  max = 100000,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  const display = String(Math.round(value * 100) / 100);
  const [draft, setDraft] = useState(display);
  useEffect(() => setDraft(display), [display]);
  return (
    <label className="ps-field rounded-sm">
      {label}
      <input
        type="number"
        aria-label={label}
        value={draft}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.currentTarget.value = display;
            setDraft(display);
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber;
          setDraft(display);
          if (Number.isFinite(n) && n !== Number(display)) onChange(Math.max(min, Math.min(max, n)));
        }}
      />
    </label>
  );
}
export function Menu({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <select
      className="rounded-sm"
      aria-label={label}
      title={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.currentTarget.value)}
    >
      {options.map(([k, s]) => (
        <option key={k} value={k}>
          {s}
        </option>
      ))}
    </select>
  );
}
export function Tabs<T extends string>({
  label,
  items,
  current,
  change,
  icons = false,
}: {
  label: string;
  items: readonly T[];
  current: T;
  change: (v: T) => void;
  icons?: boolean;
}) {
  return (
    <div className="ps-tabs">
      <TabBar
        className="rounded-md"
        density="compact"
        semantics="tabs"
        aria-label={label}
        tabs={items.map((key) => ({
          key,
          label: key[0]!.toUpperCase() + key.slice(1),
          active: current === key,
          icon: icons ? <Glyph name={key} /> : null,
          onPress: () => change(key),
        }))}
      />
    </div>
  );
}
