import { BrandFilm, type FilmPiece } from "@/components/home/BrandFilm";
import { CategoryExplore } from "@/components/home/CategoryExplore";
import { Favourites } from "@/components/home/Favourites";
import { Hero } from "@/components/home/Hero";
import { InstagramBand } from "@/components/home/InstagramBand";
import { Mission } from "@/components/home/Mission";
import { PatternRail } from "@/components/home/PatternRail";
import { ServiceStrip } from "@/components/home/ServiceStrip";
import { SplitFeatures } from "@/components/home/SplitFeatures";
import { StudioGallery, type StudioItem } from "@/components/home/StudioGallery";
import { WhySangam } from "@/components/home/WhySangam";
import { Marquee } from "@/components/motion/Marquee";
import { getCategoryTree, getFeaturedProducts, getHome, getPatterns, getProduct, getSearchIndex, getSite, toSummary, withPhotos } from "@/lib/data";

export default async function Home() {
  const [site, home, tree, featured, patterns, index, photos] = await Promise.all([
    getSite(),
    getHome(),
    getCategoryTree(),
    getFeaturedProducts(),
    getPatterns(),
    getSearchIndex(),
    withPhotos({ feature: "/products/qu10/1.webp", mission: ["/products/be9/2.webp", "/products/qu10/2.webp", "/products/be30/2.webp"] }),
  ]);

  /* Pieces that were hidden or removed since the page was set up are skipped. */
  const [studioProducts, filmProducts, heroProduct] = await Promise.all([
    Promise.all(home.studio.picks.map((s) => getProduct(s.slug))),
    Promise.all(home.film.pieces.map((f) => getProduct(f.slug))),
    getProduct(home.hero.featureSlug),
  ]);
  const studio: StudioItem[] = studioProducts.flatMap((p, i) =>
    p && p.images.length ? [{ src: p.images[1] ?? p.images[0], title: p.name, caption: [p.skus[0], home.studio.picks[i].caption].filter(Boolean).join(" · "), href: `/product/${p.slug}` }] : [],
  );
  const filmPieces: FilmPiece[] = filmProducts.flatMap((p, i) =>
    p && p.images.length ? [{ src: p.images[home.film.pieces[i].image] ?? p.images[0], title: p.name, href: `/product/${p.slug}` }] : [],
  );
  const feature = heroProduct?.images.length
    ? { href: `/product/${heroProduct.slug}`, image: heroProduct.images[0], name: heroProduct.name, label: home.hero.featureLabel }
    : { href: "/shop", image: photos.feature, name: "Shop quilts", label: home.hero.featureLabel };
  const show = home.sections;

  const featuredSummaries = featured.map(toSummary);
  const rootChips = tree
    .filter((n) => featuredSummaries.some((p) => p.rootCategory === n.slug))
    .map((n) => ({ label: n.name, value: n.slug, field: "rootCategory" as const }));

  return (
    <>
      <Hero content={home.hero} feature={feature} count={index.length} />

      {show.marquee && home.marquee.length ? <Marquee className="border-y border-line bg-white py-4 text-ink" items={home.marquee} /> : null}

      {show.film ? <BrandFilm video={home.film.video} still={home.film.still} pieces={filmPieces} /> : null}

      {show.favourites && featuredSummaries.length ? <Favourites content={home.favourites} products={featuredSummaries} chips={rootChips} count={index.length} /> : null}

      {show.why ? <WhySangam content={home.why} /> : null}
      {show.services ? <ServiceStrip /> : null}
      {show.categories ? <CategoryExplore tree={tree} /> : null}
      {show.patterns ? <PatternRail patterns={patterns} /> : null}
      {show.features ? <SplitFeatures cards={home.features} /> : null}
      {show.studio && studio.length ? <StudioGallery title={home.studio.title} items={studio} /> : null}
      {show.instagram ? <InstagramBand site={site} title={home.instagram.title} images={home.instagram.images} /> : null}
      {show.mission ? <Mission content={home.mission} photos={photos.mission} /> : null}
    </>
  );
}
