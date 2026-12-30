import {
  ArrowRight,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  Plus,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatCurrency,
  getStatusLabel,
  type AppRoute,
  type Product,
} from '../lib/types.ts';
import { ProductMedia } from './ProductMedia.tsx';

interface QuickViewModalProps {
  product: Product | null;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (productId: string) => void;
  onAddToCart: (product: Product, finish: string, quantity?: number) => void;
  onNavigate: (next: AppRoute) => void;
}

export function QuickViewModal({
  product,
  isSaved,
  onClose,
  onToggleSave,
  onAddToCart,
  onNavigate,
}: QuickViewModalProps) {
  const [angleIndex, setAngleIndex] = useState(0);
  const [selectedFinish, setSelectedFinish] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!product) return;
    setAngleIndex(0);
    setSelectedFinish(product.finishes[0] || 'Standard');
    setQuantity(1);
    setJustAdded(false);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const gallery =
    product.gallery && product.gallery.length > 0
      ? product.gallery
      : [{ url: product.imageUrl, label: 'Studio View' }];
  const activeAngle = gallery[angleIndex] || gallery[0];
  const outOfStock = product.stock <= 0;

  const stepAngle = (delta: number) => {
    setAngleIndex((prev) => (prev + delta + gallery.length) % gallery.length);
  };

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToCart(product, selectedFinish || product.finishes[0] || 'Standard', quantity);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/45 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view for ${product.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-surface border border-hairline shadow-atelier w-full max-w-4xl max-h-[92vh] overflow-y-auto grid grid-cols-1 md:grid-cols-12">
        {/* Left: Interactive multi-angle gallery */}
        <div className="md:col-span-6 p-5 sm:p-6 bg-canvas border-b md:border-b-0 md:border-r border-hairline flex flex-col gap-4">
          <div className="relative mat-frame bg-mineral aspect-[4/3] overflow-hidden">
            <ProductMedia
              src={activeAngle.url}
              alt={`${product.name} — ${activeAngle.label}`}
              modelType={product.modelType}
              className="w-full h-full"
            />

            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => stepAngle(-1)}
                  aria-label="Previous angle"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 bg-surface/90 border border-hairline text-ink hover:border-brass flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepAngle(1)}
                  aria-label="Next angle"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 bg-surface/90 border border-hairline text-ink hover:border-brass flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            <div className="absolute bottom-3 left-3 bg-surface/90 border border-hairline px-2.5 py-1 text-[11px] text-ink">
              {activeAngle.label}
            </div>
          </div>

          {gallery.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {gallery.map((angle, idx) => (
                <button
                  key={`${angle.label}-${idx}`}
                  type="button"
                  onClick={() => setAngleIndex(idx)}
                  aria-label={`Select angle: ${angle.label}`}
                  className={`w-16 h-12 shrink-0 border overflow-hidden bg-mineral cursor-pointer transition-colors ${
                    idx === angleIndex
                      ? 'border-brass'
                      : 'border-hairline opacity-70 hover:opacity-100'
                  }`}
                >
                  <ProductMedia
                    src={angle.url}
                    alt={angle.label}
                    modelType={product.modelType}
                    className="w-full h-full"
                  />
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate({ view: 'ar', productId: product.id });
            }}
            className="mt-auto w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-hairline bg-surface text-xs font-medium text-ink hover:border-brass transition-colors cursor-pointer"
          >
            <Box className="w-3.5 h-3.5 text-brass-text" aria-hidden="true" />
            <span>Preview True Scale in AR Studio</span>
          </button>
        </div>

        {/* Right: Finish, quantity, and quick purchase */}
        <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] tracking-[0.06em] text-brass-text">
                  {product.vendorName} &middot; {product.category}
                </p>
                <h2 className="font-display text-3xl font-medium text-ink leading-tight mt-1">
                  {product.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick view"
                className="p-1.5 text-ink-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 flex items-center gap-3 text-xs">
              <span className="font-mono text-lg font-medium text-ink tabular-nums">
                {formatCurrency(product.price)}
              </span>
              <span aria-hidden="true" className="text-hairline">|</span>
              <span className="inline-flex items-center gap-1 tabular-nums text-ink">
                <Star className="w-3 h-3 fill-brass text-brass" aria-hidden="true" />
                {product.rating.toFixed(1)} ({product.reviewCount})
              </span>
              <span
                className={`ml-auto font-medium ${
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

            <p className="mt-5 text-sm text-ink-muted leading-relaxed">
              {product.description}
            </p>

            {/* Finish Selector */}
            <div className="mt-6">
              <p className="text-[11px] font-medium tracking-[0.04em] text-ink-muted mb-2">
                Finish: <span className="text-ink">{selectedFinish}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.finishes.map((finish) => {
                  const active = finish === selectedFinish;
                  return (
                    <button
                      key={finish}
                      type="button"
                      onClick={() => setSelectedFinish(finish)}
                      className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                        active
                          ? 'border-accent bg-accent text-champagne'
                          : 'border-hairline bg-canvas text-ink-muted hover:text-ink hover:border-brass/60'
                      }`}
                    >
                      {finish}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dimensions */}
            <dl className="mt-6 pt-4 border-t border-hairline grid grid-cols-3 gap-3 text-xs">
              <div>
                <dt className="text-ink-muted">Dimensions</dt>
                <dd className="font-mono text-ink mt-0.5 tabular-nums">
                  {product.widthCm}&times;{product.depthCm}&times;{product.heightCm} cm
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Weight</dt>
                <dd className="font-mono text-ink mt-0.5 tabular-nums">
                  {product.weightKg} kg
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Available</dt>
                <dd className="font-mono text-ink mt-0.5 tabular-nums">
                  {product.stock} {product.stock === 1 ? 'unit' : 'units'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-8 space-y-3">
            <div className="flex items-center gap-3">
              {/* Quantity stepper */}
              <div className="inline-flex items-center border border-hairline bg-canvas">
                <button
                  type="button"
                  disabled={outOfStock || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-9 h-10 flex items-center justify-center text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center font-mono text-xs tabular-nums text-ink">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || quantity >= product.stock}
                  onClick={() =>
                    setQuantity((q) => Math.min(product.stock, q + 1))
                  }
                  aria-label="Increase quantity"
                  className="w-9 h-10 flex items-center justify-center text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAdd}
                className={`flex-1 h-10 inline-flex items-center justify-center gap-2 px-5 text-xs font-medium tracking-[0.04em] transition-colors cursor-pointer ${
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
                    <span>Added to Bag</span>
                  </>
                ) : outOfStock ? (
                  <span>Sold Out</span>
                ) : (
                  <span>
                    Add {quantity > 1 ? `${quantity} ` : ''}to Bag &middot;{' '}
                    {formatCurrency(product.price * quantity)}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(product.id)}
                aria-label={isSaved ? 'Remove from saved pieces' : 'Save piece'}
                className={`w-10 h-10 border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isSaved
                    ? 'border-brass bg-mineral text-brass-text'
                    : 'border-hairline bg-canvas text-ink-muted hover:text-ink hover:border-brass/60'
                }`}
              >
                <Heart
                  className={`w-4 h-4 ${isSaved ? 'fill-brass text-brass' : ''}`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate({ view: 'product', productId: product.id });
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-ink-muted hover:text-brass-text transition-colors cursor-pointer"
            >
              <span>View Full Edition Details &amp; Reviews</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
