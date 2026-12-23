import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { Shot } from './splice-project';

const skies = [
  ['#312346', '#da6260', '#ffcf82', '#311435'],
  ['#12303d', '#529a9d', '#e7eaaf', '#0a2134'],
  ['#0e1331', '#6554a8', '#ff92aa', '#140e32'],
] as const;

// Parallax landscape generator. Every frame depends only on source time.
export function landscape(c: CanvasRenderingContext2D, id: number, t: number) {
  const [top, middle, base, shadow] = skies[id] ?? skies[0];
  const sky = c.createLinearGradient(0, 0, 0, 510);
  sky.addColorStop(0, top);
  sky.addColorStop(0.6, middle);
  sky.addColorStop(1, base);
  c.fillStyle = sky;
  c.fillRect(0, 0, 1280, 720);
  c.fillStyle = '#fff7cf';
  for (let i = 0; i < 90; i++) c.fillRect((i * 163) % 1280, (i * i * 47 + i * 71) % 235, 1.3, 1.3);
  c.beginPath();
  c.arc(890 - 245 * id + 7 * t, 290 + 7 * t, 110 - id * 23, 0, 2 * Math.PI);
  c.shadowColor = base;
  c.shadowBlur = 65;
  c.fill();
  c.shadowBlur = 0;
  for (let i = 0; i < 8; i++) {
    c.fillStyle = shadow;
    c.globalAlpha = 0.16 + i * 0.105;
    c.beginPath();
    c.moveTo(0, 720);
    for (let x = 0; x <= 1280; x += 2) {
      const p = x + (i + 1) * 7 * t + id * 325 + i * 974;
      const y =
        393 +
        44 * i +
        72 * Math.sin(p / 244) +
        38 * Math.cos(p / 96) +
        14 * Math.sin(p / 24) +
        6 * Math.sin(p / 9) +
        3 * Math.cos(p / 3) +
        1.5 * Math.sin(p);
      c.lineTo(x, y);
    }
    c.lineTo(1280, 720);
    c.fill();
  }
  c.globalAlpha = 1;
}

export function Monitor({ item, time, full = false, style }: { item: Shot; time: number; full?: boolean; style?: CSSProperties | undefined }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c || typeof item.source !== 'number') return;
    c.save();
    c.scale(c.canvas.width / 1280, c.canvas.height / 720);
    landscape(c, item.source, time);
    c.restore();
  }, [item.source, time]);
  return <canvas ref={ref} width={full ? 1280 : 256} height={full ? 720 : 144} style={style} />;
}
