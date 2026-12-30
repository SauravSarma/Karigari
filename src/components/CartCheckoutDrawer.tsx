import {
  CheckCircle2,
  CreditCard,
  Lock,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_COST,
} from '../data/catalog.ts';
import { persistOrderAndDecrementStock } from '../lib/marketplaceService.ts';
import {
  formatCurrency,
  type CartItem,
  type OrderRecord,
} from '../lib/types.ts';
import { ProductMedia } from './ProductMedia.tsx';

interface CartCheckoutDrawerProps {
  open: boolean;
  items: CartItem[];
  user: User | null;
  fromFirestore: boolean;
  onClose: () => void;
  onUpdateQty: (productId: string, finish: string, delta: number) => void;
  onRemove: (productId: string, finish: string) => void;
  onOrderComplete: (order: OrderRecord, orderedItems: CartItem[]) => void;
  onSignIn: () => Promise<void>;
}

interface StripeConfigStatus {
  liveMode: boolean;
  publishableKeyPresent: boolean;
  webhookConfigured: boolean;
}

export function CartCheckoutDrawer({
  open,
  items,
  user,
  fromFirestore,
  onClose,
  onUpdateQty,
  onRemove,
  onOrderComplete,
  onSignIn,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [stripeConfig, setStripeConfig] = useState<StripeConfigStatus | null>(null);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('India');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch('/api/stripe/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setStripeConfig(data);
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (user) {
      if (!buyerName && user.displayName) setBuyerName(user.displayName);
      if (!buyerEmail && user.email) setBuyerEmail(user.email);
    }
  }, [user, buyerName, buyerEmail]);

  useEffect(() => {
    if (open && items.length === 0 && step === 'checkout') {
      setStep('bag');
    }
  }, [open, items.length, step]);

  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );
  const shipping =
    items.length === 0
      ? 0
      : subtotal >= FREE_SHIPPING_THRESHOLD
        ? 0
        : STANDARD_SHIPPING_COST;
  const total = subtotal + shipping;
  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  const handleResetAndClose = () => {
    if (step === 'confirmed') setStep('bag');
    setError('');
    onClose();
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const response = await fetch('/api/create-payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            selectedFinish: item.selectedFinish,
            fallbackName: item.product.name,
            fallbackPrice: item.product.price,
          })),
          customerName: buyerName.trim(),
          customerEmail: buyerEmail.trim(),
          shippingAddress: shippingAddress.trim(),
          city: city.trim(),
          postalCode: postalCode.trim(),
          country: country.trim(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not process checkout request.');
      }

      const orderedSnapshot = [...items];
      let savedOrder: OrderRecord = {
        id: `local-${Date.now()}`,
        orderNumber: data.orderNumber,
        buyerId: user?.uid || 'guest',
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        postalCode: postalCode.trim(),
        country: country.trim(),
        itemCount: orderedSnapshot.reduce((acc, i) => acc + i.quantity, 0),
        summaryText: orderedSnapshot
          .map((i) => `${i.quantity}x ${i.product.name} (${i.selectedFinish})`)
          .join(', '),
        subtotal: data.subtotal,
        shipping: data.shipping,
        total: data.total,
        currency: 'INR',
        paymentProvider: data.mode,
        paymentIntentId: data.paymentIntentId,
        status: 'confirmed',
        displayDate: new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
      };

      if (user) {
        try {
          savedOrder = await persistOrderAndDecrementStock(
            user,
            {
              orderNumber: data.orderNumber,
              buyerName: buyerName.trim(),
              buyerEmail: buyerEmail.trim(),
              shippingAddress: shippingAddress.trim(),
              city: city.trim(),
              postalCode: postalCode.trim(),
              country: country.trim(),
              items: orderedSnapshot,
              subtotal: data.subtotal,
              shipping: data.shipping,
              total: data.total,
              paymentProvider: data.mode,
              paymentIntentId: data.paymentIntentId,
            },
            fromFirestore,
          );
        } catch (persistErr) {
          console.warn('Order recorded locally after payment step:', persistErr);
        }
      }

      setReceipt(savedOrder);
      onOrderComplete(savedOrder, orderedSnapshot);
      setStep('confirmed');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to complete checkout right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleHostedStripeCheckout = async () => {
    setError('');
    setSubmitting(true);
    try {
      const response = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            selectedFinish: item.selectedFinish,
          })),
          customerName: buyerName.trim() || 'Collector',
          customerEmail: buyerEmail.trim() || 'collector@example.com',
          shippingAddress: shippingAddress.trim() || 'Pending confirmation',
          city: city.trim() || 'New Delhi',
          postalCode: postalCode.trim() || '110003',
          country: country.trim() || 'India',
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.url) {
        throw new Error(data.error || 'Stripe Checkout session unavailable.');
      }
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to redirect to Stripe.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/40"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
    >
      <div className="flex-1" onClick={handleResetAndClose} />
      <aside className="w-full max-w-md bg-surface h-full flex flex-col border-l border-hairline shadow-xl">
        {/* Drawer Header */}
        <div className="px-6 h-16 border-b border-hairline flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-ink" aria-hidden="true" />
            <h2 className="font-display text-2xl font-medium text-ink">
              {step === 'bag'
                ? 'Your Bag'
                : step === 'checkout'
                  ? 'Secure Checkout'
                  : 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close shopping bag"
            className="p-2 text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {step === 'bag' && (
            <>
              {items.length === 0 ? (
                <div className="py-20 text-center">
                  <p className="font-display text-2xl text-ink mb-2">
                    Your bag is empty
                  </p>
                  <p className="text-sm text-ink-muted mb-6">
                    Add a handmade piece to prepare your shipment.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="px-5 py-2.5 bg-accent text-white text-xs font-medium hover:bg-accent-hover cursor-pointer"
                  >
                    Continue Browsing
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Complimentary shipping threshold bar */}
                  <div className="bg-canvas border border-hairline p-4">
                    <p className="text-xs text-ink-muted mb-2">
                      {remainingForFree === 0
                        ? 'Complimentary insured courier shipping unlocked.'
                        : `Add ${formatCurrency(remainingForFree)} more for complimentary insured shipping.`}
                    </p>
                    <div className="h-1 bg-hairline w-full overflow-hidden">
                      <div
                        className="h-full bg-brass transition-all duration-300"
                        style={{
                          width: `${Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Line items */}
                  <div className="divide-y divide-hairline">
                    {items.map((item) => {
                      const key = `${item.product.id}:${item.selectedFinish}`;
                      return (
                        <div key={key} className="py-5 flex gap-4">
                          <div className="w-20 h-20 bg-mineral shrink-0 overflow-hidden">
                            <ProductMedia
                              src={item.product.imageUrl}
                              alt={item.product.name}
                              modelType={item.product.modelType}
                              className="w-full h-full"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-medium text-ink truncate">
                                {item.product.name}
                              </h3>
                              <button
                                type="button"
                                onClick={() =>
                                  onRemove(item.product.id, item.selectedFinish)
                                }
                                aria-label={`Remove ${item.product.name}`}
                                className="text-ink-subtle hover:text-danger p-0.5 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-xs text-ink-muted mt-0.5">
                              {item.selectedFinish} &middot; {item.product.vendorName}
                            </p>
                            <div className="mt-3 flex items-center justify-between">
                              <div className="inline-flex items-center border border-hairline">
                                <button
                                  type="button"
                                  aria-label="Decrease quantity"
                                  onClick={() =>
                                    onUpdateQty(item.product.id, item.selectedFinish, -1)
                                  }
                                  className="px-2 py-1 text-ink-muted hover:text-ink cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="px-2.5 text-xs font-mono tabular-nums text-ink">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Increase quantity"
                                  onClick={() =>
                                    onUpdateQty(item.product.id, item.selectedFinish, 1)
                                  }
                                  className="px-2 py-1 text-ink-muted hover:text-ink cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <span className="font-mono text-sm tabular-nums text-ink">
                                {formatCurrency(item.product.price * item.quantity)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form
              id="checkout-form"
              onSubmit={handleCheckoutSubmit}
              className="space-y-5"
            >
              {/* Stripe connection note */}
              <div className="bg-canvas border border-hairline p-4 text-xs text-ink-muted space-y-1.5">
                <div className="flex items-center gap-2 text-ink font-medium">
                  <Lock className="w-3.5 h-3.5 text-forest" aria-hidden="true" />
                  <span>
                    {stripeConfig?.liveMode
                      ? 'Stripe Live PaymentIntent Connected'
                      : 'Stripe Server Preview Mode'}
                  </span>
                </div>
                <p>
                  {stripeConfig?.liveMode
                    ? 'Totals are verified server-side and processed through Stripe.'
                    : 'Order totals are calculated and verified on the server. Add STRIPE_SECRET_KEY in Secrets to enable live card charges.'}
                </p>
              </div>

              {!user && (
                <div className="bg-canvas border border-hairline p-3.5 flex items-center justify-between gap-3 text-xs">
                  <span className="text-ink-muted">
                    Sign in to save this receipt to your account orders.
                  </span>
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
                <label className="block text-xs text-ink-muted mb-1">Full Name</label>
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full px-3 py-2.5 border border-hairline bg-canvas text-sm text-ink focus:border-brass focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-ink-muted mb-1">Email for Receipt</label>
                <input
                  type="email"
                  required
                  maxLength={150}
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="collector@domain.in"
                  className="w-full px-3 py-2.5 border border-hairline bg-canvas text-sm text-ink focus:border-brass focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-ink-muted mb-1">Street Address</label>
                <input
                  required
                  minLength={4}
                  maxLength={200}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="14 Lodhi Colony Market"
                  className="w-full px-3 py-2.5 border border-hairline bg-canvas text-sm text-ink focus:border-brass focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-ink-muted mb-1">City</label>
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="New Delhi"
                    className="w-full px-3 py-2.5 border border-hairline bg-canvas text-sm text-ink focus:border-brass focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-muted mb-1">PIN Code</label>
                  <input
                    required
                    minLength={2}
                    maxLength={24}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="110003"
                    className="w-full px-3 py-2.5 border border-hairline bg-canvas text-sm text-ink focus:border-brass focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-ink-muted mb-1">Country</label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2.5 border border-hairline bg-canvas text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>

              {error && (
                <p className="text-xs text-danger bg-canvas border border-danger/30 p-3">
                  {error}
                </p>
              )}

              {stripeConfig?.liveMode && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    handleHostedStripeCheckout().catch(() => {});
                  }}
                  className="w-full py-2.5 px-4 border border-accent text-accent text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-mineral cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                  <span>Pay with Hosted Stripe Checkout</span>
                </button>
              )}
            </form>
          )}

          {step === 'confirmed' && receipt && (
            <div className="py-6 space-y-6">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="w-6 h-6 text-forest shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="font-display text-2xl text-ink">
                    Order {receipt.orderNumber} Confirmed
                  </h3>
                  <p className="text-xs text-ink-muted mt-1">
                    Preparing shipment from studio workshop &middot;{' '}
                    {receipt.paymentProvider === 'stripe_live'
                      ? 'Stripe PaymentIntent recorded'
                      : 'Stripe preview receipt recorded'}
                  </p>
                </div>
              </div>

              <div className="bg-canvas border border-hairline p-5 space-y-3 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-ink-muted">Reference</span>
                  <span className="font-mono text-ink truncate">
                    {receipt.paymentIntentId}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-ink-muted">Recipient</span>
                  <span className="text-ink">{receipt.buyerName}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-ink-muted">Destination</span>
                  <span className="text-ink text-right">
                    {receipt.shippingAddress}, {receipt.city} {receipt.postalCode}
                  </span>
                </div>
                <div className="pt-3 border-t border-hairline">
                  <p className="text-ink-muted mb-1">Items</p>
                  <p className="text-ink leading-relaxed">{receipt.summaryText}</p>
                </div>
                <div className="pt-3 border-t border-hairline flex justify-between text-sm font-medium text-ink">
                  <span>Total Paid</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(receipt.total)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleResetAndClose}
                className="w-full py-3 bg-accent text-white text-sm font-medium hover:bg-accent-hover cursor-pointer"
              >
                Return to Storefront
              </button>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {step !== 'confirmed' && items.length > 0 && (
          <div className="border-t border-hairline px-6 py-5 bg-canvas space-y-3 shrink-0">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-ink-muted">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-ink">
                  {formatCurrency(subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Insured Shipping</span>
                <span className="font-mono tabular-nums text-ink">
                  {shipping === 0 ? 'Free' : formatCurrency(shipping)}
                </span>
              </div>
              <div className="pt-2 border-t border-hairline flex justify-between text-sm font-semibold text-ink">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(total)}
                </span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3 bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors cursor-pointer min-h-[44px]"
              >
                Proceed to Checkout
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep('bag');
                  }}
                  className="px-4 py-3 border border-hairline bg-surface text-xs font-medium text-ink hover:border-ink cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="flex-1 py-3 bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? 'Confirming...'
                      : stripeConfig?.liveMode
                        ? `Pay ${formatCurrency(total)}`
                        : `Place Order (${formatCurrency(total)})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
