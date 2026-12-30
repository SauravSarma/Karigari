import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ARStudioView } from './components/ARStudioView.tsx';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { MakersView } from './components/MakersView.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { ShopView } from './components/ShopView.tsx';
import { STARTER_PRODUCTS, STARTER_VENDORS } from './data/catalog.ts';
import {
  auth,
  isAdminUser,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase.ts';
import {
  ensureUserProfile,
  fetchProducts,
  fetchVendors,
} from './lib/marketplaceService.ts';
import {
  computeProductStatus,
  type AppRoute,
  type CartItem,
  type OrderRecord,
  type Product,
  type Vendor,
} from './lib/types.ts';

const CART_STORAGE_KEY = 'loom_slate_bag_v1';
const SAVED_STORAGE_KEY = 'karigari_saved_v1';

function loadSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function loadInitialCart(): { productId: string; quantity: number; selectedFinish: string }[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i) =>
        typeof i?.productId === 'string' &&
        typeof i?.quantity === 'number' &&
        i.quantity > 0 &&
        typeof i?.selectedFinish === 'string',
    );
  } catch {
    return [];
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    window.location.hash === '#admin' ? { view: 'inventory' } : { view: 'shop' },
  );
  const [products, setProducts] = useState<Product[]>(STARTER_PRODUCTS);
  const [vendors, setVendors] = useState<Vendor[]>(STARTER_VENDORS);
  const [fromFirestore, setFromFirestore] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [rawCart, setRawCart] = useState(loadInitialCart);
  const [savedIds, setSavedIds] = useState<string[]>(loadSavedIds);
  const [localOrders, setLocalOrders] = useState<OrderRecord[]>([]);
  const [toast, setToast] = useState('');

  const isAdmin = isAdminUser(user);

  // Test Firestore connection once on boot
  useEffect(() => {
    testConnection().catch(() => {});
  }, []);

  // Support #admin hash navigation
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#admin') {
        setRoute({ view: 'inventory' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
      if (current) {
        ensureUserProfile(current).catch(() => {});
      }
    });
    return unsub;
  }, []);

  const refreshCatalog = useCallback(async () => {
    const [prodRes, vendorList] = await Promise.all([
      fetchProducts(),
      fetchVendors(),
    ]);
    setProducts(prodRes.products);
    setFromFirestore(prodRes.fromFirestore);
    setVendors(vendorList);
  }, []);

  useEffect(() => {
    refreshCatalog().catch(() => {});
  }, [refreshCatalog]);

  // Persist cart identifiers cleanly
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(rawCart));
    } catch {
      // Storage unavailable
    }
  }, [rawCart]);

  // Persist saved wishlist identifiers
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // Storage unavailable
    }
  }, [savedIds]);

  // Check Stripe Checkout redirect return query
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    if (checkoutState === 'success') {
      setRawCart([]);
      setToast('Payment confirmed via Stripe. Thank you for your order.');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (checkoutState === 'cancelled') {
      setToast('Stripe Checkout was cancelled. Your bag is saved.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const cartItems: CartItem[] = useMemo(() => {
    return rawCart
      .map((entry) => {
        const product = products.find((p) => p.id === entry.productId);
        if (!product) return null;
        return {
          product,
          quantity: Math.min(entry.quantity, Math.max(1, product.stock || entry.quantity)),
          selectedFinish: entry.selectedFinish,
        };
      })
      .filter((x): x is CartItem => x !== null);
  }, [rawCart, products]);

  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3000);
  }, []);

  const handleNavigate = (next: AppRoute) => {
    setRoute(next);
    if (next.view === 'inventory') {
      if (window.location.hash !== '#admin') {
        window.history.replaceState({}, '', '#admin');
      }
    } else if (window.location.hash === '#admin') {
      window.history.replaceState({}, '', window.location.pathname + window.location.search);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product, finish: string, quantity = 1) => {
    if (product.stock <= 0) return;
    const safeQty = Math.max(1, Math.floor(quantity));
    setRawCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === product.id && i.selectedFinish === finish,
      );
      if (idx >= 0) {
        const nextQty = Math.min(product.stock, prev[idx].quantity + safeQty);
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: nextQty } : item,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          quantity: Math.min(product.stock, safeQty),
          selectedFinish: finish,
        },
      ];
    });
    showToast(`Added ${safeQty > 1 ? `${safeQty}× ` : ''}${product.name} to bag`);
  };

  const handleToggleSave = (productId: string) => {
    const item = products.find((p) => p.id === productId);
    setSavedIds((prev) => {
      const exists = prev.includes(productId);
      if (item) {
        showToast(exists ? `Removed ${item.name} from saved` : `Saved ${item.name}`);
      }
      return exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
    });
  };

  const handleUpdateQty = (productId: string, finish: string, delta: number) => {
    const prod = products.find((p) => p.id === productId);
    const maxStock = prod?.stock ?? 99;
    setRawCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId && i.selectedFinish === finish
            ? { ...i, quantity: Math.min(maxStock, i.quantity + delta) }
            : i,
        )
        .filter((i) => i.quantity > 0),
    );
  };

  const handleRemoveItem = (productId: string, finish: string) => {
    setRawCart((prev) =>
      prev.filter(
        (i) => !(i.productId === productId && i.selectedFinish === finish),
      ),
    );
  };

  const handleOrderComplete = (order: OrderRecord, orderedItems: CartItem[]) => {
    setRawCart([]);
    setLocalOrders((prev) => [order, ...prev]);
    setProducts((prev) =>
      prev.map((p) => {
        const purchased = orderedItems
          .filter((item) => item.product.id === p.id)
          .reduce((acc, item) => acc + item.quantity, 0);
        if (purchased === 0) return p;
        const nextStock = Math.max(0, p.stock - purchased);
        return { ...p, stock: nextStock, status: computeProductStatus(nextStock) };
      }),
    );
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in with Google');
    } catch {
      showToast('Sign-in was cancelled.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    if (route.view === 'inventory') {
      handleNavigate({ view: 'shop' });
    }
    showToast('Signed out');
  };

  const activeProduct =
    route.view === 'product'
      ? products.find((p) => p.id === route.productId) || products[0]
      : undefined;

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-canvas text-ink">
        <Header
          route={route}
          cartCount={cartCount}
          user={user}
          isAdmin={isAdmin}
          onNavigate={handleNavigate}
          onOpenCart={() => setCartOpen(true)}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
        />

        <div className="flex-1">
          {route.view === 'shop' && (
            <ShopView
              products={products}
              vendors={vendors}
              savedIds={savedIds}
              onToggleSave={handleToggleSave}
              onNavigate={handleNavigate}
              onAddToCart={handleAddToCart}
            />
          )}

          {route.view === 'product' && activeProduct && (
            <ProductDetailView
              product={activeProduct}
              vendor={vendors.find((v) => v.id === activeProduct.vendorId)}
              user={user}
              onSignIn={handleSignIn}
              onNavigate={handleNavigate}
              onAddToCart={handleAddToCart}
            />
          )}

          {route.view === 'makers' && (
            <MakersView
              vendors={vendors}
              products={products}
              selectedVendorId={route.vendorId}
              user={user}
              fromFirestore={fromFirestore}
              onNavigate={handleNavigate}
              onUpdateVendor={(updated) =>
                setVendors((prev) =>
                  prev.map((v) => (v.id === updated.id ? updated : v)),
                )
              }
            />
          )}

          {route.view === 'ar' && (
            <ARStudioView
              products={products}
              initialProductId={route.productId}
              onNavigate={handleNavigate}
              onAddToCart={handleAddToCart}
            />
          )}

          {route.view === 'inventory' && (
            <AdminDashboardView
              products={products}
              vendors={vendors}
              localOrders={localOrders}
              user={user}
              authReady={authReady}
              fromFirestore={fromFirestore}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onRefreshCatalog={refreshCatalog}
              onProductsChange={setProducts}
              onAddVendor={(vendor) =>
                setVendors((prev) => [vendor, ...prev])
              }
              onOrderStatusChange={(orderId, status) =>
                setLocalOrders((prev) =>
                  prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
                )
              }
              onNavigate={handleNavigate}
            />
          )}
        </div>

        {route.view !== 'ar' && (
          <Footer
            user={user}
            isAdmin={isAdmin}
            onNavigate={handleNavigate}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
          />
        )}

        <CartCheckoutDrawer
          open={cartOpen}
          items={cartItems}
          user={user}
          fromFirestore={fromFirestore}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateQty}
          onRemove={handleRemoveItem}
          onOrderComplete={handleOrderComplete}
          onSignIn={handleSignIn}
        />

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 right-6 z-50 bg-ink text-white text-xs font-medium px-4 py-3 shadow-lg"
          >
            {toast}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
