import {
  ArrowLeft,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  fetchProductReviews,
  submitReviewToFirestore,
} from '../lib/marketplaceService.ts';
import {
  formatCurrency,
  getStatusLabel,
  type AppRoute,
  type Product,
  type ProductAngle,
  type Review,
  type Vendor,
} from '../lib/types.ts';
import { ProductMedia } from './ProductMedia.tsx';

interface ProductDetailViewProps {
  product: Product;
  vendor?: Vendor;
  user: User | null;
  onSignIn: () => Promise<void>;
  onNavigate: (next: AppRoute) => void;
  onAddToCart: (product: Product, finish: string) => void;
}

export function ProductDetailView({
  product,
  vendor,
  user,
  onSignIn,
  onNavigate,
  onAddToCart,
}: ProductDetailViewProps) {
  const angles: ProductAngle[] = useMemo(() => {
    if (product.gallery && product.gallery.length > 0) {
      return product.gallery;
    }
    return [{ url: product.imageUrl, label: 'Front View' }];
  }, [product]);

  const [activeAngleIdx, setActiveAngleIdx] = useState(0);
  const [selectedFinish, setSelectedFinish] = useState(
    product.finishes[0] || 'Standard',
  );
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewNotice, setReviewNotice] = useState('');
  const [addedFeedback, setAddedFeedback] = useState(false);

  useEffect(() => {
    setSelectedFinish(product.finishes[0] || 'Standard');
    setActiveAngleIdx(0);
  }, [product.id, product.finishes]);

  useEffect(() => {
    let active = true;
    setLoadingReviews(true);
    fetchProductReviews(product.id)
      .then((list) => {
        if (active) setReviews(list);
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [product.id]);

  const avgRating = useMemoRating(reviews, product.rating);
  const outOfStock = product.stock <= 0;
  const activeAngle = angles[activeAngleIdx] || angles[0];

  const prevAngle = () =>
    setActiveAngleIdx((idx) => (idx - 1 + angles.length) % angles.length);
  const nextAngle = () =>
    setActiveAngleIdx((idx) => (idx + 1) % angles.length);

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToCart(product, selectedFinish);
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1800);
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setReviewNotice('');
    if (!user) {
      setReviewNotice('Sign in with Google to publish a verified review.');
      return;
    }
    if (reviewTitle.trim().length < 2 || reviewComment.trim().length < 5) {
      setReviewNotice('Please add a short headline and at least a sentence of feedback.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await submitReviewToFirestore(
        user,
        product.id,
        rating,
        reviewTitle,
        reviewComment,
      );
      setReviews((prev) => [saved, ...prev]);
      setReviewTitle('');
      setReviewComment('');
      setRating(5);
      setReviewNotice('Your review has been published.');
    } catch {
      setReviews((prev) => [
        {
          id: `local-${Date.now()}`,
          productId: product.id,
          authorId: user.uid,
          authorName: user.displayName || user.email?.split('@')[0] || 'Customer',
          rating,
          title: reviewTitle.trim(),
          comment: reviewComment.trim(),
          verifiedPurchase: true,
          displayDate: 'Just now',
        },
        ...prev,
      ]);
      setReviewTitle('');
      setReviewComment('');
      setReviewNotice('Review added to this session. Sync catalog in Inventory to persist in Firestore.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-6 py-10 lg:py-14">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'shop' })}
        className="inline-flex items-center gap-2 text-sm text-ink-muted hover:text-ink transition-colors mb-8 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Collection</span>
      </button>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left: Multi-Angle Gallery & Specs */}
        <div className="lg:col-span-7 space-y-5">
          <div className="mat-frame shadow-atelier">
            <div className="relative bg-mineral aspect-[4/3] overflow-hidden">
              <ProductMedia
                src={activeAngle.url}
                alt={`${product.name} — ${activeAngle.label}`}
                modelType={product.modelType}
                className="w-full h-full"
              />

              {angles.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={prevAngle}
                    aria-label="Previous product angle"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-surface/90 border border-hairline text-ink hover:border-brass flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextAngle}
                    aria-label="Next product angle"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-surface/90 border border-hairline text-ink hover:border-brass flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Caption line */}
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>{activeAngle.label}</span>
            <span className="font-mono tabular-nums">
              {activeAngleIdx + 1} / {angles.length}
            </span>
          </div>

          {/* Multi-Angle Thumbnail Strip + 360° AR Jump */}
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
            {angles.map((angle, idx) => {
              const isSelected = idx === activeAngleIdx;
              return (
                <button
                  key={`${angle.label}-${idx}`}
                  type="button"
                  onClick={() => setActiveAngleIdx(idx)}
                  aria-label={`View angle: ${angle.label}`}
                  className={`p-1 bg-surface border transition-colors cursor-pointer text-left ${
                    isSelected
                      ? 'border-brass'
                      : 'border-hairline hover:border-ink/40'
                  }`}
                >
                  <div className="aspect-[4/3] bg-mineral overflow-hidden">
                    <ProductMedia
                      src={angle.url}
                      alt={angle.label}
                      modelType={product.modelType}
                      className="w-full h-full"
                    />
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => onNavigate({ view: 'ar', productId: product.id })}
              className="p-1 bg-surface border border-hairline hover:border-brass transition-colors cursor-pointer flex flex-col items-center justify-center text-center gap-1 min-h-[64px]"
            >
              <Box className="w-4 h-4 text-brass-text" aria-hidden="true" />
              <span className="text-[11px] font-medium text-ink leading-tight">
                360&deg; AR View
              </span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-5 border-t border-hairline">
            <div>
              <p className="text-xs text-ink-muted">Width</p>
              <p className="font-mono text-sm text-ink tabular-nums mt-1">
                {product.widthCm} cm
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Depth</p>
              <p className="font-mono text-sm text-ink tabular-nums mt-1">
                {product.depthCm} cm
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Height</p>
              <p className="font-mono text-sm text-ink tabular-nums mt-1">
                {product.heightCm} cm
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Weight</p>
              <p className="font-mono text-sm text-ink tabular-nums mt-1">
                {product.weightKg.toFixed(1)} kg
              </p>
            </div>
          </div>
        </div>

        {/* Right: Sticky Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-surface border border-hairline p-8">
          <div className="flex items-center justify-between gap-3 text-xs text-ink-muted mb-3">
            <button
              type="button"
              onClick={() =>
                onNavigate({ view: 'makers', vendorId: product.vendorId })
              }
              className="hover:text-ink underline underline-offset-4 cursor-pointer"
            >
              {product.vendorName}
            </button>
            <span className="font-mono">{product.sku}</span>
          </div>

          <h1 className="font-display text-3xl lg:text-4xl font-medium text-ink leading-tight">
            {product.name}
          </h1>

          <div className="mt-4 flex items-center justify-between gap-4 pb-6 border-b border-hairline">
            <span className="font-mono text-2xl font-medium text-ink tabular-nums">
              {formatCurrency(product.price)}
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 tabular-nums text-ink font-medium">
                <Star className="w-3.5 h-3.5 fill-brass text-brass" aria-hidden="true" />
                {avgRating.toFixed(1)}
              </span>
              <span className="text-ink-muted">({reviews.length || product.reviewCount})</span>
            </div>
          </div>

          <p className="mt-6 text-sm text-ink-muted leading-relaxed">
            {product.description}
          </p>

          {/* Finish / Glaze Variant Selector */}
          <div className="mt-7">
            <div className="flex items-center justify-between text-xs mb-3">
              <span className="text-ink font-medium">Finish</span>
              <span className="text-ink-muted">{selectedFinish}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.finishes.map((finish) => {
                const active = selectedFinish === finish;
                return (
                  <button
                    key={finish}
                    type="button"
                    onClick={() => setSelectedFinish(finish)}
                    className={`px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-accent bg-accent text-champagne'
                        : 'border-hairline bg-canvas text-ink hover:border-brass/60'
                    }`}
                  >
                    {finish}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Availability */}
          <div className="mt-6 flex items-center justify-between text-xs">
            <span
              className={`font-medium ${
                outOfStock
                  ? 'text-danger'
                  : product.stock <= 3
                    ? 'text-amber-text'
                    : 'text-forest'
              }`}
            >
              {getStatusLabel(product.status)}
              {!outOfStock ? ` · ${product.stock} ready in workshop` : ''}
            </span>
            {vendor && (
              <span className="text-ink-muted">Ships in {vendor.leadTime}</span>
            )}
          </div>

          {/* Primary Actions */}
          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleAdd}
              className={`w-full py-3.5 px-6 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[48px] ${
                outOfStock
                  ? 'bg-mineral text-ink-subtle cursor-not-allowed'
                  : 'bg-accent text-champagne hover:bg-accent-hover'
              }`}
            >
              {addedFeedback ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Added to Bag</span>
                </>
              ) : (
                <span>{outOfStock ? 'Currently Sold Out' : 'Add to Bag'}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ view: 'ar', productId: product.id })}
              className="w-full py-3 px-6 border border-hairline bg-canvas text-ink text-sm font-medium inline-flex items-center justify-center gap-2 hover:border-brass transition-colors cursor-pointer min-h-[44px]"
            >
              <Box className="w-4 h-4 text-brass-text" aria-hidden="true" />
              <span>Visualize in Your Room (AR / 3D)</span>
            </button>
          </div>

          {/* Materials & Assurance */}
          <div className="mt-7 pt-6 border-t border-hairline space-y-3 text-xs text-ink-muted">
            <p>
              <span className="text-ink font-medium">Materials: </span>
              {product.materials}
            </p>
            <p className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-forest shrink-0" aria-hidden="true" />
              <span>Stripe-secured checkout &middot; Insured crating &amp; 30-day returns</span>
            </p>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section className="mt-20 pt-14 border-t border-hairline grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-4">
          <h2 className="font-display text-3xl font-medium text-ink">
            Customer Reviews
          </h2>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="font-mono text-4xl text-ink tabular-nums">
              {avgRating.toFixed(1)}
            </span>
            <span className="text-sm text-ink-muted">
              out of 5 &middot; {reviews.length || product.reviewCount} reviews
            </span>
          </div>

          <form
            onSubmit={handleReviewSubmit}
            className="mt-8 bg-surface border border-hairline p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold text-ink">Write a review</h3>

            {!user && (
              <div className="text-xs text-ink-muted bg-canvas border border-hairline p-3 flex items-center justify-between gap-3">
                <span>Sign in to post under your account.</span>
                <button
                  type="button"
                  onClick={() => {
                    onSignIn().catch(() => {});
                  }}
                  className="text-accent font-medium underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  Sign In
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs text-ink-muted mb-2">Rating</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`Rate ${value} out of 5 stars`}
                    onClick={() => setRating(value)}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        value <= rating
                          ? 'fill-brass text-brass'
                          : 'text-hairline'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="review-title"
                className="block text-xs text-ink-muted mb-1.5"
              >
                Headline
              </label>
              <input
                id="review-title"
                type="text"
                maxLength={100}
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Summarize your impression"
                className="w-full px-3 py-2 border border-hairline bg-canvas text-sm text-ink focus:border-brass focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="review-comment"
                className="block text-xs text-ink-muted mb-1.5"
              >
                Notes on craft, finish, and scale
              </label>
              <textarea
                id="review-comment"
                rows={4}
                maxLength={1000}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="How does this piece look and feel in your room?"
                className="w-full px-3 py-2 border border-hairline bg-canvas text-sm text-ink focus:border-brass focus:outline-none resize-none"
              />
            </div>

            {reviewNotice && (
              <p className="text-xs text-ink-muted">{reviewNotice}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-accent text-champagne text-xs font-medium hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Publishing...' : 'Publish Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-8">
          {loadingReviews ? (
            <p className="text-sm text-ink-muted">Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <div className="py-14 px-6 bg-surface border border-hairline text-center">
              <p className="font-display text-2xl text-ink mb-2">
                No reviews yet
              </p>
              <p className="text-sm text-ink-muted">
                Be the first collector to share notes on this piece.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-hairline border-t border-b border-hairline">
              {reviews.map((review) => (
                <article key={review.id} className="py-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink">
                        {review.authorName}
                      </span>
                      {review.verifiedPurchase && (
                        <>
                          <span aria-hidden="true">&middot;</span>
                          <span className="text-forest">Verified Collector</span>
                        </>
                      )}
                    </div>
                    <span>{review.displayDate || 'Recently'}</span>
                  </div>

                  <div className="flex items-center gap-1 mt-2.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= review.rating
                            ? 'fill-brass text-brass'
                            : 'text-hairline'
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>

                  <h3 className="text-base font-semibold text-ink mt-3">
                    {review.title}
                  </h3>
                  <p className="text-sm text-ink-muted leading-relaxed mt-2 max-w-2xl">
                    {review.comment}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function useMemoRating(reviews: Review[], fallback: number): number {
  if (reviews.length === 0) return fallback;
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return sum / reviews.length;
}
