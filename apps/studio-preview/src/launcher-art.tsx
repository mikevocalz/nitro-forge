import type { CSSProperties, ReactNode } from 'react';

/**
 * Launcher artwork: a crop of the work each app makes, drawn at 320 x 200.
 * `hue` is the app's own colour; everything else is graphite or paper.
 */
const paper = '#F4F1EA';
const ink = '#23252B';
const rule = '#C9C5BB';
const steel = '#4A4D56';

const lines = (x: number, y: number, widths: readonly number[], gap = 11, fill = rule) =>
  widths.map((w, i) => <rect key={i} x={x} y={y + i * gap} width={w} height={4} fill={fill} />);

/** Closed loop of offset ellipses: Prism's ribbon form. */
const ribbon = Array.from({ length: 64 }, (_, i) => {
  const t = (i / 64) * Math.PI * 2;
  return { x: 160 + 92 * Math.cos(t), y: 100 + 46 * Math.sin(t) + 20 * Math.sin(2 * t), r: 27 + 12 * Math.sin(t + 0.7), hue: 262 + 68 * (0.5 + 0.5 * Math.sin(t - 0.5)), order: Math.sin(t) };
}).sort((a, b) => a.order - b.order);

const wave = (seed: number, n: number) => Array.from({ length: n }, (_, i) =>
  5 + 22 * Math.abs(Math.sin(i * 0.83 + seed) * Math.cos(i * 0.21 + seed * 2)) * (1 - (i % 9) / 13));

const art: Record<string, (hue: string) => ReactNode> = {
  prism: () => <>
    {ribbon.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={`hsl(${p.hue} 78% ${46 + p.order * 14}%)`} stroke={`hsl(${p.hue + 24} 90% 74%)`} strokeWidth={0.8} />)}
    <path d="M44 150C92 34 236 18 284 92" fill="none" stroke="#fff" strokeWidth={1.4} />
    {[[44, 150], [284, 92]].map(([x, y]) => <rect key={x} x={x! - 4} y={y! - 4} width={8} height={8} fill="#fff" />)}
    <path d="M284 92L300 134" stroke="#fff" strokeWidth={1} /><circle cx={300} cy={134} r={3.5} fill="#fff" />
  </>,
  quill: hue => <>
    <rect x={70} y={26} width={180} height={190} fill={paper} />
    <text x={90} y={68} fontFamily="Georgia, serif" fontSize={27} letterSpacing={-0.8} fill={ink}>On making</text>
    <rect x={90} y={82} width={34} height={3} fill={hue} />
    {lines(90, 100, [140, 134, 140, 96])}
    <rect x={88} y={143} width={104} height={12} fill={hue} opacity={0.28} />
    {lines(90, 147, [100, 138, 122, 140, 90])}
    <rect x={191} y={140} width={2} height={18} fill={hue} />
  </>,
  tally: hue => <>
    {Array.from({ length: 7 }, (_, r) => Array.from({ length: 5 }, (_, c) => <g key={r + '-' + c}>
      <rect x={20 + c * 57} y={26 + r * 25} width={56} height={24} fill={r ? '#24262B' : '#32353C'} />
      <rect x={c ? 46 + c * 57 - ((r * 7 + c * 5) % 12) : 28} y={36 + r * 25} width={c ? 22 + ((r * 7 + c * 5) % 12) : 32} height={4} fill={r ? '#767A85' : '#B9BCC6'} />
    </g>))}
    {[0.42, 0.6, 0.5, 0.78, 0.92].map((v, i) => <rect key={i} x={146 + i * 31} y={176 - v * 96} width={22} height={v * 96} fill={hue} opacity={0.5 + i * 0.12} />)}
    <rect x={134} y={76} width={171} height={100} fill="none" stroke={hue} strokeWidth={2} />
    <rect x={301} y={172} width={8} height={8} fill={hue} stroke="#1B1C20" />
  </>,
  pitch: hue => <>
    <rect x={58} y={46} width={230} height={129} fill="#35373E" />
    <rect x={46} y={34} width={230} height={129} fill={hue} />
    <path d="M276 34V163H150C150 92 206 34 276 34Z" fill="#fff" opacity={0.2} />
    <path d="M276 92V163H205C205 124 237 92 276 92Z" fill={ink} opacity={0.82} />
    <text x={62} y={84} fontFamily="Inter, system-ui, sans-serif" fontSize={29} fontWeight={750} letterSpacing={-1.4} fill={ink}>Make it</text>
    <text x={62} y={113} fontFamily="Inter, system-ui, sans-serif" fontSize={29} fontWeight={750} letterSpacing={-1.4} fill={ink}>obvious.</text>
    <rect x={62} y={142} width={48} height={4} fill={ink} />
  </>,
  folio: hue => <>
    <rect x={150} y={30} width={118} height={186} fill="#D8D3C7" transform="rotate(5 209 120)" />
    <rect x={82} y={24} width={126} height={190} fill={paper} />
    <rect x={94} y={62} width={102} height={92} fill="#F6C48F" />
    <circle cx={164} cy={90} r={15} fill="#FFF6DC" />
    <path d="M94 124l22-20 18 14 24-10 38 26v20H94z" fill={hue} /><path d="M94 142l30-14 26 12 46-16v30H94z" fill={ink} />
    {lines(94, 36, [58, 36], 10, ink)}{lines(94, 166, [102, 92, 100])}
    <rect x={92} y={163} width={90} height={10} fill="#FFD54A" opacity={0.6} />
    <path d="M150 186c10-16 16 10 24-4s12 6 22-6" fill="none" stroke={hue} strokeWidth={2.6} strokeLinecap="round" />
  </>,
  splice: hue => <>
    <rect x={0} y={0} width={320} height={92} fill="#14151A" />
    <rect x={86} y={10} width={148} height={74} fill="#53305B" /><circle cx={188} cy={40} r={13} fill="#FFE9B0" />
    <path d="M86 62l30-16 32 14 34-18 52 24v18H86z" fill="#D9795E" /><path d="M86 74l44-14 40 12 64-14v26H86z" fill="#2A1836" />
    {Array.from({ length: 17 }, (_, i) => <rect key={i} x={14 + i * 18} y={100} width={1} height={i % 4 ? 5 : 9} fill="#7A7E89" />)}
    <rect x={14} y={114} width={112} height={32} fill={hue} /><rect x={128} y={114} width={74} height={32} fill="#8E7436" /><rect x={204} y={114} width={116} height={32} fill="#6B5A30" />
    <rect x={44} y={150} width={196} height={24} fill="#2C5F55" />
    {wave(1, 38).map((h, i) => <rect key={i} x={48 + i * 5} y={162 - h / 3} width={2.4} height={h / 1.5} fill="#7FD6BE" />)}
    <path d="M152 98v90" stroke="#fff" strokeWidth={2} /><path d="M145 96h14l-7 9z" fill="#fff" />
  </>,
  cadence: hue => <>
    {[[14, 188, hue], [70, 250, '#8E83F0'], [36, 140, '#E58AA6'], [120, 200, '#E3B66B']].map(([x, w, c], r) => <g key={r}>
      <rect x={0} y={20 + r * 44} width={320} height={43} fill="#222429" />
      <rect x={x as number} y={22 + r * 44} width={w as number} height={39} fill={c as string} opacity={0.24} />
      {wave(r * 1.7 + 0.4, Math.floor((w as number) / 5)).map((h, i) => <rect key={i} x={(x as number) + 3 + i * 5} y={41.5 + r * 44 - h / 1.7} width={2.6} height={h * 1.18} fill={c as string} />)}
    </g>)}
    <path d="M196 12v188" stroke="#fff" strokeWidth={2} /><path d="M189 10h14l-7 9z" fill="#fff" />
  </>,
  photo: hue => <>
    {[['#E8A46B', '#5B2B3A'], ['#7FB7C9', '#1E3D4C'], ['#D9C7A2', '#58624A'], ['#B8A0D8', '#33285A'], ['#F0D08A', '#7A4A2A'], ['#8FC0A4', '#1F3B34']].map(([sky, land], i) => {
      const x = 16 + (i % 3) * 98, y = 18 + Math.floor(i / 3) * 86;
      return <g key={i}><rect x={x} y={y} width={92} height={80} fill={sky} /><circle cx={x + 24 + i * 9} cy={y + 24} r={8} fill="#fff" opacity={0.8} />
        <path d={`M${x} ${y + 58}l24-${14 + i * 2} 26 16 22-${10 + i} 20 12V${y + 80}H${x}z`} fill={land} /></g>;
    })}
    <rect x={114} y={18} width={92} height={80} fill="none" stroke={hue} strokeWidth={3} />
  </>,
  design: hue => <>
    <rect x={42} y={30} width={84} height={186} fill={paper} /><rect x={52} y={42} width={64} height={52} fill={hue} />{lines(52, 104, [56, 40])}
    <rect x={52} y={132} width={64} height={16} fill={ink} />
    <rect x={146} y={30} width={136} height={92} fill={paper} /><rect x={156} y={42} width={34} height={68} fill={rule} /><rect x={198} y={42} width={74} height={30} fill={hue} opacity={0.4} />{lines(198, 82, [70, 52, 62], 10)}
    <rect x={146} y={138} width={136} height={78} fill={paper} />{lines(158, 152, [92, 70])}
    <rect x={145} y={29} width={138} height={94} fill="none" stroke={hue} strokeWidth={2} />
    {[[145, 29], [283, 29], [145, 123], [283, 123]].map(([x, y], i) => <rect key={i} x={x! - 4} y={y! - 4} width={8} height={8} fill="#fff" stroke={hue} strokeWidth={1.6} />)}
  </>,
  draft: hue => <>
    {Array.from({ length: 16 }, (_, i) => <path key={'v' + i} d={`M${i * 21.4} 0v200`} stroke="#ffffff0d" />)}{Array.from({ length: 10 }, (_, i) => <path key={'h' + i} d={`M0 ${i * 21.4}h320`} stroke="#ffffff0d" />)}
    <path d="M70 48H250V152H172V128H138V152H70Z" fill="none" stroke={paper} strokeWidth={3} />
    <circle cx={112} cy={90} r={20} fill="none" stroke={hue} strokeWidth={2} /><path d="M84 90h56M112 62v56" stroke={hue} strokeDasharray="8 3 2 3" />
    <path d="M194 72h32v32" fill="none" stroke={hue} strokeWidth={2} /><path d="M70 172H250M70 165v14M250 165v14" stroke={steel} strokeWidth={1.5} />
    <rect x={138} y={164} width={44} height={16} fill="#1B1C20" /><text x={160} y={176} textAnchor="middle" fontSize={12} fontFamily="ui-monospace, monospace" fill="#B9BCC6">180.0</text>
  </>,
};

export function LauncherArt({ id, hue }: { id: string; hue: string }) {
  return <svg className="launch-art" style={{ '--hue': hue } as CSSProperties} viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden focusable="false">
    <rect width={320} height={200} fill="#25272C" />{art[id]?.(hue)}
  </svg>;
}
