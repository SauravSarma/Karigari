import {
  ArrowRight,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  MapPin,
  Search,
  Star,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { HERO_IMAGE_URL, KARKHANA_HERITAGE } from '../data/catalog.ts';
import {
  formatCurrency,
  getStatusLabel,
  type AppRoute,
  type CraftCategory,
  type Product,
  type Vendor,
} from '../lib/types.ts';
import { ProductMedia } from './ProductMedia.tsx';
import { QuickViewModal } from './QuickViewModal.tsx';

interface ShopViewProps {
  products: Product[];
  vendors: Vendor[];
  savedIds: string[];
  onToggleSave: (productId: string) => void;
  onNavigate: (next: AppRoute) => void;
  onAddToCart: (product: Product, finish: string, quantity?: number) => void;
}

type SortOption = 'featured' | 'price_asc' | 'price_desc' | 'rating';

const CATEGORIES: ('All' | CraftCategory)[] = [
  'All',
  'Ceramics',
  'Lighting',
  'Textiles',
  'Glassware',
  'Woodwork',
  'Sculpture',
];

function HeritageRule() {
  return (
    <div
      className="flex items-center justify-center gap-4 my-2"
      aria-hidden="true"
    >
      <div className="h-px flex-1 bg-hairline" />
      <svg
        viewBox="0 0 28 12"
        className="w-7 h-3 text-brass shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M14 1L20 6L14 11L8 6L14 1Z"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="14" cy="6" r="1.4" fill="currentColor" />
      </svg>
      <div className="h-px flex-1 bg-hairline" />
    </div>
  );
}

export function ShopView({
  products,
  vendors,
  savedIds,
  onToggleSave,
  onNavigate,
  onAddToCart,
}: ShopViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | 'Saved' | CraftCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [cardAngles, setCardAngles] = useState<Record<string, number>>({});
  const [cardFinishes, setCardFinishes] = useState<Record<string, string>>({});
  const [addedFlashId, setAddedFlashId] = useState<string | null>(null);
  const [activeRegion, setActiveRegion] = useState<string>('All');
  const [focusedVendorId, setFocusedVendorId] = useState<string | null>(null);

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = products.filter((item) => {
      if (item.status === 'archived') return false;
      const matchesCat =
        selectedCategory === 'All'
          ? true
          : selectedCategory === 'Saved'
            ? savedIds.includes(item.id)
            : item.category === selectedCategory;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.vendorName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.materials.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });

    if (sortBy === 'price_asc') {
      return [...filtered].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price_desc') {
      return [...filtered].sort((a, b) => b.price - a.price);
    }
    if (sortBy === 'rating') {
      return [...filtered].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    }
    return filtered;
  }, [products, selectedCategory, savedIds, searchQuery, sortBy]);

  const karkhanaRegions = useMemo(() => {
    const list = vendors
      .map((v) => KARKHANA_HERITAGE[v.id]?.region)
      .filter((r): r is string => Boolean(r));
    return ['All', ...Array.from(new Set(list))];
  }, [vendors]);

  const filteredVendors = useMemo(() => {
    if (activeRegion === 'All') return vendors.slice(0, 5);
    return vendors.filter(
      (v) => KARKHANA_HERITAGE[v.id]?.region === activeRegion,
    );
  }, [vendors, activeRegion]);

  const highlightedVendor = useMemo(() => {
    if (focusedVendorId) {
      return filteredVendors.find((v) => v.id === focusedVendorId) || filteredVendors[0];
    }
    if (activeRegion === 'All') {
      return (
        filteredVendors.find((v) => v.id === 'sualkuchi-silk-guild') ||
        filteredVendors[0]
      );
    }
    return filteredVendors[0];
  }, [filteredVendors, focusedVendorId, activeRegion]);

  const scrollToCollection = (nextSort?: SortOption) => {
    if (nextSort) setSortBy(nextSort);
    document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToKarkhanas = () => {
    document.getElementById('karkhanas')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCardAdd = (product: Product) => {
    if (product.stock <= 0) return;
    const chosenFinish = cardFinishes[product.id] || product.finishes[0] || 'Standard';
    onAddToCart(product, chosenFinish, 1);
    setAddedFlashId(product.id);
    window.setTimeout(() => {
      setAddedFlashId((prev) => (prev === product.id ? null : prev));
    }, 1400);
  };

  const cycleCardAngle = (product: Product, delta: number) => {
    const total = product.gallery?.length || 1;
    if (total <= 1) return;
    setCardAngles((prev) => ({
      ...prev,
      [product.id]: ((prev[product.id] ?? 0) + delta + total) % total,
    }));
  };

  const activeProductsCount = products.filter((p) => p.status !== 'archived').length;

  return (
    <main>
      {/* Section 1: Heritage Luxury Storefront Hero */}
      <section className="max-w-7xl mx-auto px-6 pt-12 pb-18 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-2">
            <div>
              <div className="flex items-center gap-4 mb-8 pb-5 border-b border-hairline/90">
                <span
                  lang="hi"
                  className="inline-flex items-center justify-center px-3 py-1.5 border border-brass/45 bg-mineral/70 text-[15px] font-medium tracking-[0.06em] text-brass-text leading-none shrink-0"
                >
                  कारीगरी
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium tracking-[0.04em] text-ink">
                    <span>Heirloom Editions</span>
                    <span
                      aria-hidden="true"
                      className="w-1 h-1 rotate-45 bg-brass shrink-0"
                    />
                    <span className="text-brass-text">India</span>
                  </div>
                  <p className="text-xs text-ink-muted tracking-[0.02em] leading-snug">
                    Direct from Master Karkhanas &middot; Rajasthan, Gujarat, Assam &amp; U.P.
                  </p>
                </div>
              </div>

              <h1
                className="font-display text-ink font-medium leading-[1.03] tracking-tight"
                style={{ fontSize: 'clamp(2.75rem, 4.5vw, 4.25rem)' }}
              >
                Quiet objects{' '}
                <em className="italic font-normal text-brass-text">
                  shaped by hand,
                </em>{' '}
                built for serene rooms.
              </h1>

              <p className="mt-7 text-[15px] text-ink-muted leading-[1.75] max-w-md">
                A curated house of wheel-thrown stoneware, fumed hardwood
                lighting, fluted smoked glass, and golden Muga silk. Preview
                true scale in your own room before commissioning a piece.
              </p>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => scrollToCollection()}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-accent text-champagne border border-accent text-xs font-medium tracking-[0.05em] hover:bg-accent-hover hover:border-brass transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[46px]"
              >
                <span>Explore Collection</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'ar', productId: 'ash-amphora-vase' })}
                className="inline-flex items-center gap-2 px-6 py-3.5 border border-hairline bg-surface text-ink text-xs font-medium tracking-[0.04em] hover:border-brass transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[46px]"
              >
                <Box className="w-4 h-4 text-brass-text" aria-hidden="true" />
                <span>Open AR Studio</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="mat-frame shadow-atelier w-full h-full group overflow-hidden">
              <div className="w-full h-full min-h-[320px] lg:min-h-[460px] overflow-hidden bg-mineral">
                <img
                  src={HERO_IMAGE_URL}
                  alt="Handcrafted speckled stoneware vase, turned oak table lamp, and slate-indigo woven wool throw arranged on a travertine plinth"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Interactive museum proof strip */}
        <div className="mt-14 pt-9 pb-2 border-t border-hairline grid grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-0 lg:divide-x lg:divide-hairline">
          <button
            type="button"
            onClick={scrollToKarkhanas}
            className="lg:pr-8 text-left group cursor-pointer"
          >
            <p className="font-display text-3xl text-ink tabular-nums font-medium group-hover:text-brass-text transition-colors">
              {vendors.length}
            </p>
            <p className="text-xs text-ink-muted tracking-wide mt-1 group-hover:text-ink transition-colors">
              Partner master workshops &rarr;
            </p>
          </button>
          <button
            type="button"
            onClick={() => scrollToCollection('featured')}
            className="lg:px-8 text-left group cursor-pointer"
          >
            <p className="font-display text-3xl text-ink tabular-nums font-medium group-hover:text-brass-text transition-colors">
              {activeProductsCount}
            </p>
            <p className="text-xs text-ink-muted tracking-wide mt-1 group-hover:text-ink transition-colors">
              Numbered heirloom editions &rarr;
            </p>
          </button>
          <button
            type="button"
            onClick={() => scrollToCollection('rating')}
            className="lg:px-8 text-left group cursor-pointer"
          >
            <p className="font-display text-3xl text-ink tabular-nums font-medium group-hover:text-brass-text transition-colors">
              4.9 / 5
            </p>
            <p className="text-xs text-ink-muted tracking-wide mt-1 group-hover:text-ink transition-colors">
              Verified collector rating &rarr;
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'ar', productId: 'ash-amphora-vase' })}
            className="lg:pl-8 text-left group cursor-pointer"
          >
            <p className="font-display text-3xl text-ink tabular-nums font-medium group-hover:text-brass-text transition-colors">
              &#8377;25,000
            </p>
            <p className="text-xs text-ink-muted tracking-wide mt-1 group-hover:text-ink transition-colors">
              Complimentary white-glove delivery
            </p>
          </button>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6">
        <HeritageRule />
      </div>

      {/* Section 2: Interactive Curated Collection Grid */}
      <section id="collection" className="max-w-7xl mx-auto px-6 py-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs tracking-[0.04em] text-brass-text mb-2">
              Curated Archive
            </p>
            <h2 className="font-display text-4xl lg:text-5xl font-medium text-ink leading-tight">
              The Collection
            </h2>
            <p className="text-sm text-ink-muted mt-2.5">
              {visibleProducts.length} handmade{' '}
              {visibleProducts.length === 1 ? 'piece' : 'pieces'}
              {selectedCategory === 'Saved' ? ' saved to your shortlist' : ' available to ship or preview in your room'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pieces, makers, materials"
                aria-label="Search handmade products"
                className="w-full pl-10 pr-4 py-2.5 bg-surface border border-hairline text-sm text-ink placeholder:text-ink-subtle focus:border-brass focus:outline-none min-h-[42px]"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort collection"
              className="px-3.5 py-2.5 bg-surface border border-hairline text-xs font-medium text-ink focus:border-brass focus:outline-none min-h-[42px] cursor-pointer"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
            </select>
          </div>
        </div>

        {/* Interactive Category + Saved Wishlist Filter Bar */}
        <div
          role="tablist"
          aria-label="Filter by craft category"
          className="flex items-center gap-2 overflow-x-auto pb-2 mb-12"
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 text-xs font-medium tracking-[0.03em] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] border ${
                  active
                    ? 'bg-accent text-champagne border-accent'
                    : 'bg-surface text-ink-muted border-hairline hover:text-ink hover:border-brass/60'
                }`}
              >
                {cat}
              </button>
            );
          })}

          <button
            role="tab"
            type="button"
            aria-selected={selectedCategory === 'Saved'}
            onClick={() => setSelectedCategory('Saved')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium tracking-[0.03em] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] border ml-auto ${
              selectedCategory === 'Saved'
                ? 'bg-accent text-champagne border-accent'
                : 'bg-surface text-ink-muted border-hairline hover:text-ink hover:border-brass/60'
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${
                selectedCategory === 'Saved'
                  ? 'fill-champagne text-champagne'
                  : savedIds.length > 0
                    ? 'fill-brass text-brass'
                    : ''
              }`}
              aria-hidden="true"
            />
            <span>Saved ({savedIds.length})</span>
          </button>
        </div>

        {visibleProducts.length === 0 ? (
          <div className="py-20 text-center bg-surface border border-hairline">
            <p className="font-display text-3xl text-ink mb-2">
              {selectedCategory === 'Saved'
                ? 'No saved editions yet'
                : 'No pieces match your selection'}
            </p>
            <p className="text-sm text-ink-muted mb-6">
              {selectedCategory === 'Saved'
                ? 'Tap the heart icon on any piece to curate your personal shortlist.'
                : 'Try clearing your search or returning to the full collection.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
                setSortBy('featured');
              }}
              className="px-6 py-2.5 bg-accent text-champagne text-xs font-medium tracking-wide hover:bg-accent-hover transition-colors cursor-pointer"
            >
              View All Editions
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-9 gap-y-14">
            {visibleProducts.map((product) => {
              const outOfStock = product.stock <= 0;
              const isSaved = savedIds.includes(product.id);
              const gallery =
                product.gallery && product.gallery.length > 0
                  ? product.gallery
                  : [{ url: product.imageUrl, label: 'Studio View' }];
              const angleIdx = cardAngles[product.id] ?? 0;
              const activeAngle = gallery[angleIdx] || gallery[0];
              const chosenFinish = cardFinishes[product.id] || product.finishes[0] || 'Standard';
              const justAdded = addedFlashId === product.id;

              return (
                <article
                  key={product.id}
                  className="group flex flex-col h-full transition-transform duration-200 ease-out hover:-translate-y-0.5"
                >
                  <div className="mat-frame shadow-atelier transition-colors duration-200 group-hover:border-brass/60">
                    <div className="relative bg-mineral aspect-[4/3] overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ view: 'product', productId: product.id })
                        }
                        aria-label={`View ${product.name}`}
                        className="w-full h-full block cursor-pointer text-left"
                      >
                        <ProductMedia
                          src={activeAngle.url}
                          alt={`${product.name} — ${activeAngle.label}`}
                          modelType={product.modelType}
                          className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      </button>

                      {/* Floating Save + Quick View controls */}
                      <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleSave(product.id)}
                          aria-label={isSaved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
                          className={`w-8 h-8 border flex items-center justify-center transition-colors cursor-pointer ${
                            isSaved
                              ? 'bg-surface border-brass text-brass-text'
                              : 'bg-surface/90 border-hairline text-ink-muted hover:text-ink hover:border-brass'
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${isSaved ? 'fill-brass text-brass' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickViewProduct(product)}
                          aria-label={`Quick view ${product.name}`}
                          className="w-8 h-8 border border-hairline bg-surface/90 text-ink-muted hover:text-ink hover:border-brass flex items-center justify-center transition-all cursor-pointer opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Inline multi-angle carousel switcher */}
                      {gallery.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => cycleCardAngle(product, -1)}
                            aria-label={`Previous angle for ${product.name}`}
                            className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 bg-surface/90 border border-hairline text-ink hover:border-brass flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => cycleCardAngle(product, 1)}
                            aria-label={`Next angle for ${product.name}`}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 bg-surface/90 border border-hairline text-ink hover:border-brass flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>

                          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-surface/85 px-2 py-1 border border-hairline/70">
                            {gallery.map((g, idx) => (
                              <button
                                key={`${product.id}-ang-${idx}`}
                                type="button"
                                onClick={() =>
                                  setCardAngles((prev) => ({
                                    ...prev,
                                    [product.id]: idx,
                                  }))
                                }
                                aria-label={`Angle ${idx + 1}: ${g.label}`}
                                className={`h-1.5 transition-all cursor-pointer ${
                                  idx === angleIdx
                                    ? 'w-4 bg-brass'
                                    : 'w-1.5 bg-ink/30 hover:bg-ink/60'
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Editorial metadata + interactive finish selector */}
                  <div className="pt-5 flex flex-col flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                      <span className="truncate">
                        {product.vendorName} &middot; {product.category}
                      </span>
                      <span
                        className={`shrink-0 ${
                          outOfStock
                            ? 'text-danger'
                            : product.stock <= 3
                              ? 'text-amber-text'
                              : 'text-forest'
                        }`}
                      >
                        {getStatusLabel(product.status)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({ view: 'product', productId: product.id })
                      }
                      className="mt-1.5 text-left font-display text-[22px] leading-snug font-medium text-ink hover:text-brass-text transition-colors cursor-pointer"
                    >
                      {product.name}
                    </button>

                    <div className="mt-1.5 flex items-center gap-2 text-xs text-ink-muted">
                      <span className="inline-flex items-center gap-1 tabular-nums text-ink">
                        <Star
                          className="w-3 h-3 fill-brass text-brass"
                          aria-hidden="true"
                        />
                        {product.rating.toFixed(1)}
                      </span>
                      <span aria-hidden="true">&middot;</span>
                      <span className="tabular-nums">
                        {product.reviewCount} reviews
                      </span>
                      <span aria-hidden="true">&middot;</span>
                      <span className="font-mono">
                        {product.widthCm}&times;{product.heightCm} cm
                      </span>
                    </div>

                    {/* Interactive finish chips */}
                    {product.finishes.length > 1 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {product.finishes.slice(0, 3).map((finish) => {
                          const active = finish === chosenFinish;
                          return (
                            <button
                              key={finish}
                              type="button"
                              onClick={() =>
                                setCardFinishes((prev) => ({
                                  ...prev,
                                  [product.id]: finish,
                                }))
                              }
                              className={`px-2 py-0.5 text-[11px] border transition-colors cursor-pointer ${
                                active
                                  ? 'border-brass bg-mineral text-ink font-medium'
                                  : 'border-hairline text-ink-muted hover:text-ink hover:border-brass/50'
                              }`}
                            >
                              {finish}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-auto pt-4 flex items-center justify-between gap-3 border-b border-hairline pb-4">
                      <span className="font-mono text-[15px] font-medium text-ink tabular-nums">
                        {formatCurrency(product.price)}
                      </span>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setQuickViewProduct(product)}
                          className="text-xs font-medium text-ink-muted hover:text-brass-text underline underline-offset-4 cursor-pointer whitespace-nowrap"
                        >
                          Quick view
                        </button>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => handleCardAdd(product)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            outOfStock
                              ? 'bg-mineral text-ink-subtle cursor-not-allowed'
                              : justAdded
                                ? 'bg-forest text-white'
                                : 'bg-accent text-champagne hover:bg-accent-hover'
                          }`}
                        >
                          {justAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Added</span>
                            </>
                          ) : outOfStock ? (
                            'Sold Out'
                          ) : (
                            'Add to Bag'
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="max-w-7xl mx-auto px-6">
        <HeritageRule />
      </div>

      {/* Section 3: Interactive Master Karkhanas Spotlight */}
      <section id="karkhanas" className="max-w-7xl mx-auto px-6 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs tracking-[0.04em] text-brass-text mb-2">
              Provenance &amp; Craft
            </p>
            <h2 className="font-display text-4xl lg:text-5xl font-medium text-ink">
              The Master Karkhanas
            </h2>
            <p className="text-sm text-ink-muted mt-2.5 max-w-xl">
              Hover or filter by Indian craft region to explore the workshops
              behind each heirloom edition.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'makers' })}
            className="inline-flex items-center gap-2 text-sm font-medium text-ink hover:text-brass-text transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Explore all karkhanas</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Interactive regional selector bar */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {karkhanaRegions.map((region) => {
            const active = activeRegion === region;
            return (
              <button
                key={region}
                type="button"
                onClick={() => {
                  setActiveRegion(region);
                  setFocusedVendorId(null);
                }}
                className={`px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-accent text-champagne border-accent'
                    : 'bg-surface text-ink-muted border-hairline hover:text-ink hover:border-brass/60'
                }`}
              >
                {region === 'All' ? 'All Craft States' : region}
              </button>
            );
          })}
        </div>

        {/* Live highlighted karkhana provenance ribbon */}
        {highlightedVendor && (
          <div className="mb-8 bg-surface border border-hairline px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {KARKHANA_HERITAGE[highlightedVendor.id]?.hindiName && (
                <span
                  lang={KARKHANA_HERITAGE[highlightedVendor.id]?.region === 'Assam' ? 'as' : 'hi'}
                  className="text-sm font-medium text-brass-text"
                >
                  {KARKHANA_HERITAGE[highlightedVendor.id].hindiName}
                </span>
              )}
              <span className="font-display text-xl text-ink font-medium">
                {highlightedVendor.name}
              </span>
              <span className="inline-flex items-center gap-1 text-ink-muted">
                <MapPin className="w-3 h-3 text-brass-text" aria-hidden="true" />
                {highlightedVendor.location}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-hairline">
                |
              </span>
              <span className="text-ink-muted">
                {KARKHANA_HERITAGE[highlightedVendor.id]?.materialNote ||
                  highlightedVendor.craft}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate({ view: 'makers', vendorId: highlightedVendor.id })
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-brass-text hover:text-ink transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Visit Karkhana</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
          {filteredVendors.map((vendor) => {
            const heritage = KARKHANA_HERITAGE[vendor.id];
            const isHighlighted = highlightedVendor?.id === vendor.id;
            return (
              <button
                key={vendor.id}
                type="button"
                onMouseEnter={() => setFocusedVendorId(vendor.id)}
                onFocus={() => setFocusedVendorId(vendor.id)}
                onClick={() => onNavigate({ view: 'makers', vendorId: vendor.id })}
                className={`text-left flex flex-col bg-surface border transition-all cursor-pointer group overflow-hidden ${
                  isHighlighted
                    ? 'border-brass shadow-atelier -translate-y-0.5'
                    : 'border-hairline hover:border-brass'
                }`}
              >
                {heritage?.imageUrl ? (
                  <div className="aspect-[4/3] w-full overflow-hidden bg-mineral border-b border-hairline">
                    <img
                      src={heritage.imageUrl}
                      alt={`${vendor.name} in ${vendor.location}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                  </div>
                ) : (
                  <div className="aspect-[4/3] w-full bg-mineral border-b border-hairline flex items-center justify-center font-display text-3xl font-semibold text-accent">
                    {vendor.monogram}
                  </div>
                )}

                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-center justify-between gap-2 mb-2 text-[11px]">
                    {heritage?.hindiName ? (
                      <span
                        lang={heritage.region === 'Assam' ? 'as' : 'hi'}
                        className="text-brass-text font-medium"
                      >
                        {heritage.hindiName}
                      </span>
                    ) : (
                      <span className="text-brass-text font-medium">Karkhana</span>
                    )}
                    <span className="text-ink-muted font-mono tabular-nums">
                      Est. {vendor.foundedYear}
                    </span>
                  </div>

                  <h3 className="font-display text-xl font-medium text-ink group-hover:text-brass-text transition-colors leading-snug">
                    {vendor.name}
                  </h3>
                  <p className="text-xs text-ink-muted mt-1">
                    {vendor.location}
                  </p>
                  <p className="text-xs text-ink-muted mt-3 leading-relaxed line-clamp-3">
                    {vendor.bio}
                  </p>
                  <div className="mt-auto pt-4 flex items-center justify-between text-[11px] text-ink-muted border-t border-hairline">
                    <span className="tabular-nums text-ink">
                      {vendor.rating.toFixed(1)} rating
                    </span>
                    <span>{vendor.leadTime}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <QuickViewModal
        product={quickViewProduct}
        isSaved={quickViewProduct ? savedIds.includes(quickViewProduct.id) : false}
        onClose={() => setQuickViewProduct(null)}
        onToggleSave={onToggleSave}
        onAddToCart={onAddToCart}
        onNavigate={onNavigate}
      />
    </main>
  );
}
