"use client";

import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useId, useRef, useState } from "react";
import type { ProductChoice } from "@/app/admin/api/pick-products/route";
import { saveHome } from "@/app/admin/actions/website";
import type { FeatureCard, HomeContent, HomeSection } from "@/lib/types";
import { useSave } from "./AdminRoot";
import { Spinner } from "./Dialog";
import { AreaField, SelectField, TagsField, TextField, useUnsavedWarning } from "./fields";
import { AreaTabs } from "./Filters";
import { moveItem, PhotoInput, PhotoList, useUploads } from "./photos";
import { ProductPicker } from "./ProductPicker";
import { buttonClass, Card, cn, inputClass, labelClass, Notice, Page, PageHead, Pill, Thumb } from "./ui";
import { WEBSITE_TABS } from "./tabs";

export type PickInfo = { name: string; sku: string; image: string | null; photos: number; hidden: boolean };
const toInfo = (p: ProductChoice): PickInfo => ({ name: p.name, sku: p.sku, image: p.image, photos: p.photos, hidden: p.hidden });

/** The home page in the same order as on the site. Each part opens to edit, and most can be switched off. */
export function HomeEditor({ initial, picks: known }: { initial: HomeContent; picks: Record<string, PickInfo> }) {
  const [v, setV] = useState(initial);
  const [picks, setPicks] = useState(known);
  const { save, pending, errors } = useSave();
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  useUnsavedWarning(dirty && !pending);

  const set = <K extends keyof HomeContent>(key: K, change: Partial<HomeContent[K]>) => setV((now) => ({ ...now, [key]: { ...now[key], ...change } }));
  const setFeature = (i: number, change: Partial<FeatureCard>) => setV((now) => ({ ...now, features: now.features.map((f, j) => (j === i ? { ...f, ...change } : f)) }));
  const remember = (p: ProductChoice) => setPicks((all) => ({ ...all, [p.slug]: toInfo(p) }));
  const bad = (prefix: string) => Object.keys(errors).some((key) => key.startsWith(prefix));
  const part = (key: HomeSection, title: string, detail: string, children?: ReactNode) => (
    <Part key={key} title={title} detail={detail} on={v.sections[key]} onToggle={(on) => set("sections", { [key]: on })} wrong={bad(key)}>
      {children}
    </Part>
  );
  const h = v.hero;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(() => saveHome(v), { success: "Home page updated" });
      }}
    >
      <Page>
        <PageHead title="Website" detail="Changes show on the shop as soon as you save">
          <a href="/" target="_blank" className={buttonClass("secondary")}>
            <ExternalLink size={15} /> View site
          </a>
          <button type="submit" className={buttonClass()} disabled={pending || !dirty}>
            {pending ? <Spinner /> : null} Save changes
          </button>
        </PageHead>
        <AreaTabs tabs={WEBSITE_TABS} />
        {Object.keys(errors).length ? (
          <div role="alert">
            <Notice tone="danger">Some parts need fixing before they can be saved. They&apos;re marked below.</Notice>
          </div>
        ) : null}
        <div className="grid gap-3">
          <Part title="Top of the page" detail="Main photo, headline and button" wrong={bad("hero")} startOpen>
            <div className="grid gap-5 md:grid-cols-[18rem_minmax(0,1fr)]">
              <PhotoInput label="Main photo" value={h.image} onChange={(image) => image && set("hero", { image })} error={errors["hero.image"]} />
              <div className="grid content-start gap-4">
                <TextField label="Headline" value={h.headline} onChange={(headline) => set("hero", { headline })} error={errors["hero.headline"]} />
                <AreaField label="Text under it" value={h.description} onChange={(description) => set("hero", { description })} error={errors["hero.description"]} />
                <TextField label="Button" value={h.buttonLabel} onChange={(buttonLabel) => set("hero", { buttonLabel })} error={errors["hero.buttonLabel"]} />
              </div>
            </div>
            <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
              <TextField label="Handwritten line on the photo" value={h.scriptLine} onChange={(scriptLine) => set("hero", { scriptLine })} error={errors["hero.scriptLine"]} />
              <TextField label="Title on the photo" value={h.imageTitle} onChange={(imageTitle) => set("hero", { imageTitle })} error={errors["hero.imageTitle"]} />
              <TextField label="Photo link text" value={h.imageLinkLabel} onChange={(imageLinkLabel) => set("hero", { imageLinkLabel })} error={errors["hero.imageLinkLabel"]} hint="Leave empty for no link" />
              <TextField label="Photo link goes to" value={h.imageLink} onChange={(imageLink) => set("hero", { imageLink })} error={errors["hero.imageLink"]} placeholder="/product/…" />
            </div>
            <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
              <PickList label="Highlighted product" max={1} min={1} value={[{ slug: h.featureSlug }]} picks={picks} onPick={remember} onChange={(list) => list[0] && set("hero", { featureSlug: list[0].slug })} />
              <TextField label="Label on it" value={h.featureLabel} onChange={(featureLabel) => set("hero", { featureLabel })} error={errors["hero.featureLabel"]} />
            </div>
          </Part>
          {part("marquee", "Moving words", "The strip of craft names", <TagsField label="Words" value={v.marquee} onChange={(marquee) => setV((now) => ({ ...now, marquee }))} />)}
          {part("film", "Logo film", "The looping video with two pieces on each side", <Film value={v.film} onChange={(change) => set("film", change)} picks={picks} onPick={remember} />)}
          {part(
            "favourites",
            "Favourite pieces",
            "Products marked as favourites",
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Small line above" value={v.favourites.kicker} onChange={(kicker) => set("favourites", { kicker })} />
                <TextField label="Title" value={v.favourites.title} onChange={(title) => set("favourites", { title })} error={errors["favourites.title"]} />
              </div>
              <Notice>
                To choose which pieces show here, turn on “Favourite piece” on a product.{" "}
                <Link href="/admin/products?view=featured" className="font-medium underline">
                  See the current ones
                </Link>
              </Notice>
            </>,
          )}
          {part(
            "why",
            "Why Sangam",
            "Your story with a large photo",
            <div className="grid gap-5 md:grid-cols-[18rem_minmax(0,1fr)]">
              <PhotoInput label="Photo" value={v.why.image} onChange={(image) => image && set("why", { image })} error={errors["why.image"]} />
              <div className="grid content-start gap-4">
                <TextField label="Title" value={v.why.title} onChange={(title) => set("why", { title })} error={errors["why.title"]} />
                <AreaField label="Text" value={v.why.body} onChange={(body) => set("why", { body })} error={errors["why.body"]} rows={4} />
                <TextField label="Photo caption" value={v.why.caption} onChange={(caption) => set("why", { caption })} error={errors["why.caption"]} />
              </div>
            </div>,
          )}
          {part("services", "Service strip", "Handmade, custom sizes, shipping")}
          {part("categories", "Shop by category", "Follows your categories")}
          {part("patterns", "Shop by pattern", "Follows the patterns on your products")}
          {part(
            "features",
            "Two feature cards",
            "Side by side, each with a photo and link",
            <div className="grid gap-6 lg:grid-cols-2">
              {v.features.map((f, i) => (
                <div key={i} className="grid content-start gap-4">
                  <PhotoInput label={`Photo ${i + 1}`} value={f.image} onChange={(image) => image && setFeature(i, { image })} error={errors[`features.${i}.image`]} />
                  <TextField label="Title" value={f.title} onChange={(title) => setFeature(i, { title })} error={errors[`features.${i}.title`]} />
                  <AreaField label="Text" value={f.body} onChange={(body) => setFeature(i, { body })} error={errors[`features.${i}.body`]} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label="Link text" value={f.linkLabel} onChange={(linkLabel) => setFeature(i, { linkLabel })} error={errors[`features.${i}.linkLabel`]} />
                    <TextField label="Link goes to" value={f.href} onChange={(href) => setFeature(i, { href })} error={errors[`features.${i}.href`]} placeholder="/shop/quilts" />
                  </div>
                </div>
              ))}
            </div>,
          )}
          {part(
            "studio",
            "Studio stories",
            "The sideways scrolling photos",
            <>
              <TextField label="Title" value={v.studio.title} onChange={(title) => set("studio", { title })} error={errors["studio.title"]} />
              <PickList label="Pieces" max={16} value={v.studio.picks} picks={picks} onPick={remember} onChange={(list) => set("studio", { picks: list.map((p) => ({ slug: p.slug, caption: p.caption ?? "" })) })} withCaption />
            </>,
          )}
          {part(
            "instagram",
            "Instagram",
            "Your bio with six photos",
            <>
              <TextField label="Title" value={v.instagram.title} onChange={(title) => set("instagram", { title })} error={errors["instagram.title"]} />
              <PhotoList label="Photos" hint="The first six show" max={12} value={v.instagram.images} onChange={(update) => setV((now) => ({ ...now, instagram: { ...now.instagram, images: update(now.instagram.images) } }))} />
            </>,
          )}
          {part(
            "mission",
            "Our mission",
            "The last part before the footer",
            <>
              <TextField label="Title" value={v.mission.title} onChange={(title) => set("mission", { title })} error={errors["mission.title"]} />
              <AreaField label="Text" value={v.mission.body} onChange={(body) => set("mission", { body })} error={errors["mission.body"]} />
              <TextField label="Closing line" value={v.mission.closing} onChange={(closing) => set("mission", { closing })} error={errors["mission.closing"]} />
            </>,
          )}
        </div>
      </Page>
    </form>
  );
}

function Part({ title, detail, on, onToggle, wrong, startOpen = false, children }: { title: string; detail: string; on?: boolean; onToggle?: (on: boolean) => void; wrong?: boolean; startOpen?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  const id = useId();
  const heading = (
    <span className="min-w-0 flex-1 text-left">
      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
        {title} {wrong ? <Pill tone="danger">Needs fixing</Pill> : on === false ? <Pill>Off</Pill> : null}
      </span>
      <span className="block text-xs text-muted">{detail}</span>
    </span>
  );
  return (
    <Card>
      <div className="flex items-center gap-3 px-4 sm:px-5">
        {children ? (
          <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-3.5" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            <ChevronDown size={16} className={cn("shrink-0 text-muted transition-transform", !open && "-rotate-90")} />
            {heading}
          </button>
        ) : (
          <span className="flex min-w-0 flex-1 py-3.5 pl-7">{heading}</span>
        )}
        {onToggle ? (
          <label className="relative inline-flex h-6 w-10 shrink-0 cursor-pointer">
            <input type="checkbox" role="switch" aria-label={`Show ${title}`} className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0" checked={on} onChange={(e) => onToggle(e.target.checked)} />
            <span className="absolute inset-0 rounded-full bg-muted/40 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
            <span className="absolute top-1 left-1 size-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
          </label>
        ) : null}
      </div>
      {children && open ? (
        <div id={id} className={cn("grid gap-4 border-t border-line px-4 py-5 sm:px-5", on === false && "opacity-60")}>
          {children}
        </div>
      ) : null}
    </Card>
  );
}

type Pick = { slug: string; caption?: string; image?: number };

/** Chosen products in order, with optional captions or a choice of which photo to use. */
function PickList({ label, value, onChange, picks, onPick, max, min = 0, withCaption, withPhoto }: { label: string; value: Pick[]; onChange: (value: Pick[]) => void; picks: Record<string, PickInfo>; onPick: (p: ProductChoice) => void; max: number; min?: number; withCaption?: boolean; withPhoto?: boolean }) {
  const [adding, setAdding] = useState(false);
  const single = max === 1;
  const edit = (i: number, change: Partial<Pick>) => onChange(value.map((p, j) => (j === i ? { ...p, ...change } : p)));
  return (
    <div className="grid content-start gap-1.5">
      <span className={labelClass}>{label}</span>
      {value.length ? (
        <ul className="m-0 list-none divide-y divide-line rounded-xl border border-line p-0">
          {value.map((p, i) => {
            const info = picks[p.slug];
            return (
              <li key={p.slug} className="flex flex-wrap items-center gap-2.5 p-2">
                <Thumb src={info?.image} size={40} />
                <span className="min-w-32 flex-1">
                  <span className="block truncate text-[13px] text-ink">{info?.name ?? "This product was deleted"}</span>
                  <span className="text-xs text-muted">{info ? (info.hidden ? "Hidden, so it won't show" : info.photos ? info.sku : "No photo, so it won't show") : "It won't show on the site"}</span>
                </span>
                {withCaption ? <input aria-label={`Caption for ${info?.name ?? "piece"}`} placeholder="Caption" value={p.caption ?? ""} maxLength={40} onChange={(e) => edit(i, { caption: e.target.value })} className={cn(inputClass, "h-9! w-32!")} /> : null}
                {withPhoto && info && info.photos > 1 ? <SelectField label="" aria-label={`Photo of ${info.name}`} value={String(Math.min(p.image ?? 0, info.photos - 1))} onChange={(n) => edit(i, { image: Number(n) })} options={Array.from({ length: info.photos }, (_, n) => ({ key: String(n), label: `Photo ${n + 1}` }))} className="w-28 [&>span]:hidden" /> : null}
                {single ? null : (
                  <span className="flex">
                    <button type="button" className={buttonClass("ghost", "icon")} disabled={i === 0} aria-label="Move up" onClick={() => onChange(moveItem(value, i, i - 1))}>
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" className={buttonClass("ghost", "icon")} disabled={i === value.length - 1} aria-label="Move down" onClick={() => onChange(moveItem(value, i, i + 1))}>
                      <ArrowDown size={14} />
                    </button>
                    <button type="button" className={buttonClass("ghost", "icon")} disabled={value.length <= min} aria-label="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                      <Trash2 size={14} />
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {single || value.length < max ? (
        <button type="button" className={cn(buttonClass("secondary", "sm"), "w-fit")} onClick={() => setAdding(true)}>
          {single ? null : <Plus size={14} />} {single ? "Change product" : "Add a piece"}
        </button>
      ) : null}
      <ProductPicker
        open={adding}
        onClose={() => setAdding(false)}
        title="Choose a product"
        soldOutAllowed
        onPick={(p) => {
          onPick(p);
          setAdding(false);
          if (single) onChange([{ slug: p.slug }]);
          else if (!value.some((x) => x.slug === p.slug)) onChange([...value, { slug: p.slug, caption: "", image: 0 }]);
        }}
      />
    </div>
  );
}

function Film({ value, onChange, picks, onPick }: { value: HomeContent["film"]; onChange: (change: Partial<HomeContent["film"]>) => void; picks: Record<string, PickInfo>; onPick: (p: ProductChoice) => void }) {
  const { upload, left } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid content-start gap-1.5">
          <span className={labelClass}>Video</span>
          <video key={value.video} src={value.video} poster={value.still} muted loop playsInline controls preload="none" className="aspect-video w-full max-w-72 rounded-xl border border-line bg-band object-cover" />
          <button type="button" className={cn(buttonClass("secondary", "sm"), "w-fit")} disabled={left > 0} onClick={() => input.current?.click()}>
            {left ? <Spinner size={14} /> : <Upload size={14} />} {left ? "Uploading…" : "Upload a new video"}
          </button>
          <span className="text-xs text-muted">MP4 or WebM, up to 4 MB. It loops without sound. Upload a matching still photo too.</span>
          <input
            ref={input}
            type="file"
            accept="video/mp4,video/webm"
            hidden
            onChange={(e) => {
              if (e.target.files?.[0]) void upload([e.target.files[0]], (video) => onChange({ video }), "video");
              e.target.value = "";
            }}
          />
        </div>
        <PhotoInput label="Still photo" value={value.still} onChange={(still) => still && onChange({ still })} shape="aspect-video" hint="Shows while the video loads" />
      </div>
      <PickList label="Pieces beside it (first two on the left, last two on the right)" max={4} withPhoto value={value.pieces} picks={picks} onPick={onPick} onChange={(list) => onChange({ pieces: list.map((p) => ({ slug: p.slug, image: p.image ?? 0 })) })} />
    </>
  );
}
