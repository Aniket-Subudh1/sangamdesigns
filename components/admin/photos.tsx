"use client";

import { ChevronLeft, ChevronRight, ImagePlus, Images, Trash2, Upload } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import { type DragEvent, useEffect, useRef, useState } from "react";
import type { PhotoChoice } from "@/app/admin/api/photos/route";
import { useAdmin } from "./AdminRoot";
import { Dialog, Spinner } from "./Dialog";
import { SearchBox } from "./fields";
import { buttonClass, cn, labelClass } from "./ui";
import { uploadFile } from "./upload";

/** Uploads files one after another and reports any that fail. */
export function useUploads() {
  const { notify } = useAdmin();
  const [left, setLeft] = useState(0);
  const upload = async (files: Iterable<File>, onEach: (url: string, file: File) => void, kind: "image" | "video" = "image") => {
    const list = [...files];
    setLeft((n) => n + list.length);
    for (const file of list) {
      try {
        onEach(await uploadFile(file, kind), file);
      } catch (error) {
        notify(error instanceof Error ? error.message : "The upload didn't work.", "error");
      }
      setLeft((n) => n - 1);
    }
  };
  return { upload, left };
}

/** Moves one item in a list. Used for dragging and for the arrow buttons. */
export function moveItem<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** All photos of one product. The first is the main photo; drag or use the arrows to reorder. */
export function PhotoList({ label, hint, value, onChange, max = 20 }: { label: string; hint?: string; value: string[]; onChange: (update: (photos: string[]) => string[]) => void; max?: number }) {
  const { upload, left } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const add = (files: Iterable<File>) => void upload([...files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name)).slice(0, max - value.length), (url) => onChange((all) => (all.includes(url) ? all : [...all, url])));

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) add(e.dataTransfer.files);
  };
  const tool = "grid size-8 place-items-center rounded-lg bg-black/60 text-white hover:bg-black/80 disabled:opacity-40 pointer-coarse:size-10";

  return (
    <div className="grid gap-1.5">
      <span className={labelClass}>{label}</span>
      <div
        className={cn("grid grid-cols-2 gap-2 rounded-2xl min-[26rem]:grid-cols-3 sm:grid-cols-4", over && "outline-2 outline-offset-4 outline-accent outline-dashed")}
        onDragOver={(e) => {
          e.preventDefault();
          if (dragged === null) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        {value.map((src, i) => (
          <div
            key={`${src}-${value.indexOf(src) === i ? "" : i}`}
            draggable
            onDragStart={() => setDragged(i)}
            onDragEnd={() => setDragged(null)}
            onDragEnter={() => {
              if (dragged === null || dragged === i) return;
              onChange((all) => moveItem(all, dragged, i));
              setDragged(i);
            }}
            className={cn("group relative aspect-square cursor-grab overflow-hidden rounded-xl bg-band", dragged === i && "opacity-40")}
          >
            <Photo src={src} alt={`Photo ${i + 1}`} fill sizes="200px" loading={i < 4 ? "eager" : "lazy"} className="pointer-events-none object-cover" />
            {i === 0 ? <span className="absolute top-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white">Main</span> : null}
            <span className="absolute inset-x-0.5 bottom-0.5 flex justify-between opacity-100 transition-opacity pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100">
              <span className="flex gap-1 pointer-coarse:gap-0">
                <button type="button" className={tool} disabled={i === 0} aria-label={`Move photo ${i + 1} earlier`} onClick={() => onChange((all) => moveItem(all, i, i - 1))}>
                  <ChevronLeft size={15} />
                </button>
                <button type="button" className={tool} disabled={i === value.length - 1} aria-label={`Move photo ${i + 1} later`} onClick={() => onChange((all) => moveItem(all, i, i + 1))}>
                  <ChevronRight size={15} />
                </button>
              </span>
              <button type="button" className={tool} aria-label={`Remove photo ${i + 1}`} onClick={() => onChange((all) => all.filter((_, at) => at !== i))}>
                <Trash2 size={14} />
              </button>
            </span>
          </div>
        ))}
        {Array.from({ length: left }, (_, i) => (
          <div key={i} className="admin-skeleton grid aspect-square place-items-center text-muted" role="status" aria-label="Uploading">
            <Spinner size={18} />
          </div>
        ))}
        {value.length + left < max ? (
          <button type="button" onClick={() => input.current?.click()} className="grid aspect-square place-content-center justify-items-center gap-1.5 rounded-xl border border-dashed border-muted/50 text-xs text-muted transition-colors hover:border-accent hover:text-accent">
            <ImagePlus size={20} strokeWidth={1.6} /> Add photos
          </button>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) add(e.target.files);
          e.target.value = "";
        }}
      />
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </div>
  );
}

function ExistingPhotos({ onPick }: { onPick: (src: string) => void }) {
  const [q, setQ] = useState("");
  const [photos, setPhotos] = useState<PhotoChoice[] | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/admin/api/photos?q=${encodeURIComponent(q.trim())}`, { signal: stop.signal });
        if (response.ok) setPhotos(((await response.json()) as { photos: PhotoChoice[] }).photos);
      } catch {
        /* Replaced by a newer search. */
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [q]);
  return (
    <div className="grid gap-3">
      <SearchBox value={q} onChange={setQ} placeholder="Search by product name or code" />
      {photos === null ? (
        <div className="grid h-40 place-items-center text-muted">
          <Spinner />
        </div>
      ) : photos.length ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((p) => (
            <button key={p.src} type="button" title={p.label} onClick={() => onPick(p.src)} className="relative aspect-square overflow-hidden rounded-xl bg-band ring-accent hover:ring-2">
              <Photo src={p.src} alt={p.label} fill sizes="140px" className="object-cover" />
            </button>
          ))}
        </div>
      ) : (
        <p className="m-0 py-10 text-center text-sm text-muted">No photos match.</p>
      )}
    </div>
  );
}

/** One photo: upload a new one or pick one that's already on the site. */
export function PhotoInput({ label, hint, value, onChange, error, clearable, shape = "aspect-[4/3]" }: { label: string; hint?: string; value: string | null; onChange: (src: string | null) => void; error?: string; clearable?: boolean; shape?: string }) {
  const { upload, left } = useUploads();
  const [picking, setPicking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="grid content-start gap-1.5">
      <span className={labelClass}>{label}</span>
      <div className={cn("relative w-full max-w-72 overflow-hidden rounded-xl border bg-band", error ? "border-danger" : "border-line", shape)}>
        {value ? <Photo src={value} alt="" fill sizes="300px" loading="eager" className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-xs text-muted">No photo</span>}
        {left ? (
          <span className="absolute inset-0 grid place-items-center bg-card/70">
            <Spinner size={20} />
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={buttonClass("secondary", "sm")} onClick={() => input.current?.click()} disabled={left > 0}>
          <Upload size={14} /> Upload
        </button>
        <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setPicking(true)}>
          <Images size={14} /> Choose
        </button>
        {clearable && value ? (
          <button type="button" className={buttonClass("ghost", "sm")} onClick={() => onChange(null)}>
            Remove
          </button>
        ) : null}
      </div>
      {error ? <span className="text-xs text-danger">{error}</span> : hint ? <span className="text-xs text-muted">{hint}</span> : null}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0]) void upload([e.target.files[0]], onChange);
          e.target.value = "";
        }}
      />
      <Dialog open={picking} onClose={() => setPicking(false)} title="Choose a photo" width={720}>
        <ExistingPhotos
          onPick={(src) => {
            onChange(src);
            setPicking(false);
          }}
        />
      </Dialog>
    </div>
  );
}
