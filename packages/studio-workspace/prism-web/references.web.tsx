import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { decodeImage, sampleColor } from '../../prism/embedding/pixel.web';
import { uid, type Point, type Project } from '../../prism/embedding/model';
import { surface } from '../../prism/embedding/render.web';
import { Btn } from './controls.web';
import { clamp, type Desk } from './desk.web';
import { Panel } from './panel.web';

type Picture = { id: string; name: string; blob: Blob };
/** Found again by any page the project still has. Page ids travel inside the .prism file; the pictures do not. */
type Board = { id: string; pages: string[]; pictures: Picture[] };
const largest = 2048;

function store<T>(mode: IDBTransactionMode, work: (boards: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('nitro-prism.references', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('boards', { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('boards', mode);
      const request = work(tx.objectStore('boards'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    };
  });
}
const pagesOf = (doc: Project) => [...doc.pages, ...doc.masters].map((p) => p.id);
async function load(doc: Project): Promise<Board> {
  const pages = new Set(pagesOf(doc));
  const boards = (await store('readonly', (s) => s.getAll())) as Board[];
  return boards.find((b) => b.pages.some((id) => pages.has(id))) ?? { id: uid(), pages: [], pictures: [] };
}

export function References({ d }: { d: Desk }) {
  const [board, setBoard] = useState<Board>();
  const [shown, setShown] = useState<string>();
  const [art, setArt] = useState<HTMLCanvasElement>();
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [thumbs, setThumbs] = useState(new Map<string, string>());
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const fingers = useRef(new Map<number, Point>());
  const press = useRef<{ at: Point; moved: boolean }>(undefined);
  const first = d.doc.pages[0]!.id;
  useEffect(() => {
    let active = true;
    load(d.doc)
      .then((next) => {
        if (!active) return;
        setBoard(next);
        setShown(next.pictures[0]?.id);
      })
      .catch(d.warn);
    return () => {
      active = false;
    };
  }, [first]);
  const picture = board?.pictures.find((p) => p.id === shown);
  useEffect(() => {
    const urls = new Map((board?.pictures ?? []).map((p) => [p.id, URL.createObjectURL(p.blob)]));
    setThumbs(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [board]);
  useEffect(() => {
    setArt(undefined);
    setView({ x: 0, y: 0, zoom: 1 });
    if (!picture) return;
    let active = true;
    decodeImage(picture.blob)
      .then((c) => {
        if (active) setArt(c);
      })
      .catch(d.warn);
    return () => {
      active = false;
    };
  }, [picture?.id]);
  useEffect(() => {
    if (!art || !canvas.current) return;
    canvas.current.width = art.width;
    canvas.current.height = art.height;
    canvas.current.getContext('2d')!.drawImage(art, 0, 0);
  }, [art]);

  const change = (pictures: Picture[]) => {
    const next = { id: board?.id ?? uid(), pages: pagesOf(d.doc), pictures };
    setBoard(next);
    store('readwrite', (s) => (pictures.length ? s.put(next) : s.delete(next.id)) as IDBRequest<unknown>).catch(() =>
      d.warn('Browser storage is full or blocked. These references last until you close this panel.')
    );
  };
  const add = (files: Iterable<File>) =>
    void d.task('Importing references', async () => {
      const added: Picture[] = [];
      for (const f of files) {
        if (!f.type.startsWith('image/')) continue;
        const full = await decodeImage(f);
        const k = largest / Math.max(full.width, full.height);
        // Kept as it came, so a picked color is exact. Only a very large picture is made smaller.
        let blob: Blob | null = f;
        if (k < 1) {
          const small = surface(Math.max(1, full.width * k), Math.max(1, full.height * k));
          small.getContext('2d')!.drawImage(full, 0, 0, small.width, small.height);
          blob = await new Promise<Blob | null>((done) => small.toBlob(done));
        }
        added.push({ id: uid(), name: f.name.replace(/\.[^.]+$/, ''), blob: blob ?? f });
      }
      if (!added.length) throw new Error('Choose PNG, JPEG or WebP images.');
      change([...(board?.pictures ?? []), ...added]);
      setShown(added[0]!.id);
    });

  const zoomAt = (by: number, at: Point = { x: 0, y: 0 }) =>
    setView((v) => {
      const zoom = clamp(v.zoom * by, 0.5, 24);
      const k = zoom / v.zoom;
      return { zoom, x: at.x + (v.x - at.x) * k, y: at.y + (v.y - at.y) * k };
    });
  /** From the middle of the frame, which is where the picture sits before it is moved. */
  const spot = (e: { clientX: number; clientY: number }) => {
    const r = frame.current!.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(Math.exp(clamp(-e.deltaY * 0.0025, -0.4, 0.4)), spot(e));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [!!board]);
  const pick = (e: PE) => {
    const r = canvas.current?.getBoundingClientRect();
    if (!art || !r) return;
    const [x, y] = [((e.clientX - r.left) / r.width) * art.width, ((e.clientY - r.top) / r.height) * art.height];
    if (x < 0 || y < 0 || x >= art.width || y >= art.height) return;
    const color = sampleColor(art, { x, y });
    if (color) {
      d.setFill(color);
      d.tell('Picked ' + color.toUpperCase());
    }
  };
  const move = (e: PE) => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const now = spot(e);
    const others = [...fingers.current.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    fingers.current.set(e.pointerId, now);
    if (press.current && Math.hypot(now.x - press.current.at.x, now.y - press.current.at.y) > 4) press.current.moved = true;
    if (others[0]) {
      const gap = (p: Point) => Math.max(1, Math.hypot(p.x - others[0]!.x, p.y - others[0]!.y));
      zoomAt(gap(now) / gap(before), others[0]);
    } else if (press.current?.moved) setView((v) => ({ ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y }));
  };
  return (
    <Panel
      d={d}
      title="References"
      actions={
        <>
          <Btn label="Import references" icon="import" onClick={() => file.current!.click()} />
          <input
            ref={file}
            hidden
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const files = [...(e.currentTarget.files ?? [])];
              e.currentTarget.value = '';
              if (files.length) add(files);
            }}
          />
        </>
      }
    >
      <div
        className="ps-references"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          // Kept from the canvas, which would place the picture on the page.
          e.preventDefault();
          e.stopPropagation();
          add([...e.dataTransfer.files]);
        }}
      >
        <div
          ref={frame}
          className="ps-reference"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const at = spot(e);
            fingers.current.set(e.pointerId, at);
            press.current = { at, moved: fingers.current.size > 1 };
          }}
          onPointerMove={move}
          onPointerUp={(e) => {
            fingers.current.delete(e.pointerId);
            if (press.current && !press.current.moved) pick(e);
            if (!fingers.current.size) press.current = undefined;
          }}
          onPointerCancel={(e) => {
            fingers.current.delete(e.pointerId);
            press.current = undefined;
          }}
        >
          {picture ? (
            <canvas ref={canvas} aria-label={picture.name} style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.zoom})` }} />
          ) : (
            board && <p className="ps-empty">Drop pictures here to look at while you draw. They stay in this browser and are never exported.</p>
          )}
        </div>
        <div className="ps-row">
          <Btn label="Zoom reference out" icon="minus" disabled={!picture} onClick={() => zoomAt(0.75)} />
          <Btn label="Zoom reference in" icon="plus" disabled={!picture} onClick={() => zoomAt(1.33)} />
          <Btn label="Fit reference" disabled={!picture} onClick={() => setView({ x: 0, y: 0, zoom: 1 })}>
            Fit
          </Btn>
          <Btn
            label="Delete reference"
            icon="trash"
            disabled={!picture}
            onClick={() => {
              const left = board!.pictures.filter((p) => p.id !== shown);
              change(left);
              setShown(left[0]?.id);
            }}
          />
        </div>
        {!!board && board.pictures.length > 1 && (
          <div className="ps-reference-list" role="group" aria-label="All references">
            {board.pictures.map((p) => (
              <button type="button" key={p.id} className="rounded-sm" aria-label={'Show ' + p.name} aria-pressed={p.id === shown} onClick={() => setShown(p.id)}>
                <img alt="" src={thumbs.get(p.id)} />
              </button>
            ))}
          </div>
        )}
        {picture && <p className="ps-empty">Tap the picture to pick a color. Drag to move it, scroll or pinch to zoom.</p>}
      </div>
    </Panel>
  );
}
