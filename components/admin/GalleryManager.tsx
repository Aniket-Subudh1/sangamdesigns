"use client";

import { ExternalLink, ImagePlus, Images, Trash2 } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import { useRef, useState } from "react";
import { addGalleryPhotos, deleteGalleryPhoto, editGalleryPhoto, orderGallery } from "@/app/admin/actions/website";
import { useSave } from "./AdminRoot";
import { ConfirmButton, Dialog, Spinner } from "./Dialog";
import { AreaTabs } from "./Filters";
import { TextField } from "./fields";
import { moveItem, useUploads } from "./photos";
import { WEBSITE_TABS } from "./tabs";
import { buttonClass, Card, cn, Empty, Notice, PageHead } from "./ui";

type Photo = { id: string; src: string; alt: string; tag: string };

/** "IMG_2034.jpg" says nothing, but "blue quilt.jpg" makes a fair first description. */
function describe(fileName: string) {
  const words = fileName.replace(/\.\w+$/, "").replace(/[_-]+/g, " ").trim();
  return /^(img|dsc|pxl|whatsapp|photo|image|screenshot|\d)/i.test(words) ? "" : words;
}

export function GalleryManager({ photos, tags }: { photos: Photo[]; tags: string[] }) {
  const [list, setList] = useState(photos);
  const [editing, setEditing] = useState<Photo | null>(null);
  const [adding, setAdding] = useState<{ src: string; alt: string; tag: string }[]>([]);
  const [dragged, setDragged] = useState<number | null>(null);
  const { upload, left } = useUploads();
  const { save, pending, errors } = useSave();
  const input = useRef<HTMLInputElement>(null);
  const changeNew = (i: number, change: Partial<Photo>) => setAdding((all) => all.map((p, j) => (j === i ? { ...p, ...change } : p)));
  const saveOrder = (next: Photo[]) => {
    setList(next);
    save(() => orderGallery(next.map((p) => p.id)), { success: "Order saved" });
  };

  return (
    <>
      <PageHead title="Website" detail={`${list.length} extra gallery photos. Product photos are added to the gallery by themselves.`}>
        <a href="/gallery" target="_blank" className={buttonClass("secondary")}>
          <ExternalLink size={15} /> View gallery
        </a>
        <button type="button" className={buttonClass()} disabled={left > 0} onClick={() => input.current?.click()}>
          {left ? <Spinner /> : <ImagePlus size={16} />} {left ? `Uploading ${left}…` : "Add photos"}
        </button>
      </PageHead>
      <AreaTabs tabs={WEBSITE_TABS} />
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void upload([...e.target.files].slice(0, 40), (src, file) => setAdding((all) => [...all, { src, alt: describe(file.name), tag: tags[0] ?? "Bedding" }]));
          e.target.value = "";
        }}
      />
      <Card className="p-4 sm:p-5">
        {list.length ? (
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {list.map((p, i) => (
              <li
                key={p.id}
                draggable
                onDragStart={() => setDragged(i)}
                onDragEnter={() => {
                  if (dragged === null || dragged === i) return;
                  setList(moveItem(list, dragged, i));
                  setDragged(i);
                }}
                onDragEnd={() => {
                  setDragged(null);
                  if (list.some((x, j) => x.id !== photos[j]?.id)) saveOrder(list);
                }}
                className={cn(dragged === i && "opacity-40")}
              >
                <button type="button" onClick={() => setEditing(p)} className="block w-full text-left">
                  <span className="relative block aspect-square overflow-hidden rounded-xl bg-band">
                    <Photo src={p.src} alt={p.alt} fill sizes="220px" loading={i < 6 ? "eager" : "lazy"} className="pointer-events-none object-cover" />
                  </span>
                  <span className="mt-1.5 line-clamp-1 text-xs text-ink">{p.alt}</span>
                  <span className="text-xs text-muted">{p.tag}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={Images} title="No extra photos" detail="Add photos of your studio, custom orders or happy customers." />
        )}
      </Card>

      <Dialog
        open={adding.length > 0 && left === 0}
        onClose={() => setAdding([])}
        title={`Describe ${adding.length === 1 ? "the photo" : `${adding.length} photos`}`}
        detail="Descriptions help people who can't see the photo, and Google"
        footer={
          <>
            <button type="button" className={buttonClass("secondary")} onClick={() => setAdding([])}>
              Cancel
            </button>
            <button type="button" className={buttonClass()} disabled={pending} onClick={() => save(() => addGalleryPhotos(adding), { success: "Added to the gallery", done: () => setAdding([]) })}>
              {pending ? <Spinner /> : null} Add to gallery
            </button>
          </>
        }
      >
        <div className="grid gap-5">
          {adding.map((p, i) => (
            <div key={p.src} className="flex gap-3">
              <span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-band">
                <Photo src={p.src} alt="" fill sizes="160px" className="object-cover" />
              </span>
              <div className="grid flex-1 gap-3">
                <TextField label="Description" value={p.alt} onChange={(alt) => changeNew(i, { alt })} error={errors[`photos.${i}.alt`]} placeholder="Blue patchwork quilt on a bed" />
                <TextField label="Group" value={p.tag} onChange={(tag) => changeNew(i, { tag })} error={errors[`photos.${i}.tag`]} list="gallery-tags" />
              </div>
            </div>
          ))}
        </div>
      </Dialog>
      <datalist id="gallery-tags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
      {editing ? <EditPhoto key={editing.id} photo={editing} at={list.findIndex((p) => p.id === editing.id)} count={list.length} onClose={() => setEditing(null)} onMove={(to) => { saveOrder(moveItem(list, list.findIndex((p) => p.id === editing.id), to)); setEditing(null); }} /> : null}
    </>
  );
}

function EditPhoto({ photo, at, count, onClose, onMove }: { photo: Photo; at: number; count: number; onClose: () => void; onMove: (to: number) => void }) {
  const [alt, setAlt] = useState(photo.alt);
  const [tag, setTag] = useState(photo.tag);
  const { save, pending, errors } = useSave();
  return (
    <Dialog
      open
      onClose={onClose}
      title="Gallery photo"
      width={460}
      footer={
        <>
          <span className="mr-auto">
            <ConfirmButton title="Remove this photo?" detail="It will no longer show in the gallery." confirmLabel="Remove photo" className={buttonClass("ghost")} pending={pending} onConfirm={(close) => save(() => deleteGalleryPhoto(photo.id), { success: "Photo removed", done: () => { close(); onClose(); }, failed: close })}>
              <Trash2 size={15} /> Remove
            </ConfirmButton>
          </span>
          <button type="button" className={buttonClass()} disabled={pending || (alt === photo.alt && tag === photo.tag)} onClick={() => save(() => editGalleryPhoto({ id: photo.id, alt, tag }), { success: "Photo saved", done: onClose })}>
            {pending ? <Spinner /> : null} Save
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <span className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-band">
          <Photo src={photo.src} alt="" fill sizes="420px" className="object-contain" />
        </span>
        <TextField label="Description" value={alt} onChange={setAlt} error={errors.alt} />
        <TextField label="Group" value={tag} onChange={setTag} error={errors.tag} list="gallery-tags" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={buttonClass("secondary", "sm")} disabled={at <= 0} onClick={() => onMove(0)}>
            Move to start
          </button>
          <button type="button" className={buttonClass("secondary", "sm")} disabled={at <= 0} onClick={() => onMove(at - 1)}>
            Earlier
          </button>
          <button type="button" className={buttonClass("secondary", "sm")} disabled={at >= count - 1} onClick={() => onMove(at + 1)}>
            Later
          </button>
        </div>
        <Notice>On a computer you can also drag photos to reorder them.</Notice>
      </div>
    </Dialog>
  );
}
