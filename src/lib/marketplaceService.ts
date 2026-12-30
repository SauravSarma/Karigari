import type { User } from 'firebase/auth';
import {
  STARTER_PRODUCTS,
  STARTER_REVIEWS,
  STARTER_VENDORS,
} from '../data/catalog.ts';
import { authFetch, isAdminUser } from './firebase.ts';
import {
  computeProductStatus,
  type CartItem,
  type OrderRecord,
  type Product,
  type Review,
  type Vendor,
} from './types.ts';

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (typeof data?.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return fallback;
}

export async function fetchVendors(): Promise<Vendor[]> {
  try {
    const res = await fetch('/api/db/vendors');
    if (!res.ok) return STARTER_VENDORS;
    const data = (await res.json()) as { vendors?: Vendor[] };
    if (!Array.isArray(data.vendors) || data.vendors.length === 0) {
      return STARTER_VENDORS;
    }
    return data.vendors;
  } catch {
    return STARTER_VENDORS;
  }
}

export async function fetchProducts(): Promise<{
  products: Product[];
  fromFirestore: boolean;
}> {
  try {
    const res = await fetch('/api/db/products');
    if (!res.ok) {
      return { products: STARTER_PRODUCTS, fromFirestore: false };
    }
    const data = (await res.json()) as { products?: Product[] };
    if (!Array.isArray(data.products) || data.products.length === 0) {
      return { products: STARTER_PRODUCTS, fromFirestore: false };
    }
    return { products: data.products, fromFirestore: true };
  } catch {
    return { products: STARTER_PRODUCTS, fromFirestore: false };
  }
}

export async function fetchProductReviews(productId: string): Promise<Review[]> {
  const starterForProduct = STARTER_REVIEWS.filter(
    (r) => r.productId === productId,
  );
  try {
    const res = await fetch(`/api/db/products/${encodeURIComponent(productId)}/reviews`);
    if (!res.ok) return starterForProduct;
    const data = (await res.json()) as { reviews?: Review[] };
    if (!Array.isArray(data.reviews) || data.reviews.length === 0) {
      return starterForProduct;
    }
    return [...data.reviews, ...starterForProduct];
  } catch {
    return starterForProduct;
  }
}

export async function seedStarterCatalog(user: User): Promise<void> {
  if (!isAdminUser(user)) {
    throw new Error('Only the marketplace administrator can sync the starter catalog.');
  }
  const res = await authFetch('/api/db/seed', { method: 'POST' });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to sync starter catalog.'));
  }
}

export async function createProductInFirestore(
  user: User,
  input: Omit<Product, 'id' | 'ownerId' | 'rating' | 'reviewCount' | 'status'>,
): Promise<Product> {
  if (!isAdminUser(user)) {
    throw new Error('Only the marketplace administrator can add products.');
  }
  const res = await authFetch('/api/db/products', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to create product.'));
  }
  const data = (await res.json()) as { product: Product };
  return data.product;
}

export async function updateProductStockInFirestore(
  productId: string,
  newStock: number,
): Promise<void> {
  const safeStock = Math.max(0, Math.min(10000, Math.floor(newStock)));
  const res = await authFetch(`/api/db/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      stock: safeStock,
      status: computeProductStatus(safeStock),
    }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to update stock.'));
  }
}

export async function updateProductInFirestore(
  product: Product,
  updates: Partial<Product>,
): Promise<Product> {
  const res = await authFetch(`/api/db/products/${encodeURIComponent(product.id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to update product.'));
  }
  const data = (await res.json()) as { product: Product };
  return data.product;
}

export async function deleteProductInFirestore(productId: string): Promise<void> {
  const res = await authFetch(`/api/db/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to delete product.'));
  }
}

export async function submitReviewToFirestore(
  _user: User,
  productId: string,
  rating: number,
  title: string,
  comment: string,
): Promise<Review> {
  const res = await authFetch(`/api/db/products/${encodeURIComponent(productId)}/reviews`, {
    method: 'POST',
    body: JSON.stringify({
      rating: Math.max(1, Math.min(5, Math.floor(rating))),
      title: title.trim().slice(0, 100),
      comment: comment.trim().slice(0, 1000),
    }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to submit review.'));
  }
  const data = (await res.json()) as { review: Review };
  return data.review;
}

export async function persistOrderAndDecrementStock(
  _user: User,
  order: {
    orderNumber: string;
    buyerName: string;
    buyerEmail: string;
    shippingAddress: string;
    city: string;
    postalCode: string;
    country: string;
    items: CartItem[];
    subtotal: number;
    shipping: number;
    total: number;
    paymentProvider: 'stripe_live' | 'stripe_preview';
    paymentIntentId: string;
  },
  _isFirestoreCatalog: boolean,
): Promise<OrderRecord> {
  const res = await authFetch('/api/db/orders', {
    method: 'POST',
    body: JSON.stringify({
      orderNumber: order.orderNumber,
      buyerName: order.buyerName,
      buyerEmail: order.buyerEmail,
      shippingAddress: order.shippingAddress,
      city: order.city,
      postalCode: order.postalCode,
      country: order.country,
      items: order.items.map((i) => ({
        productId: i.product.id,
        quantity: i.quantity,
        selectedFinish: i.selectedFinish,
      })),
      paymentProvider: order.paymentProvider,
      paymentIntentId: order.paymentIntentId,
    }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to record order.'));
  }
  const data = (await res.json()) as { order: OrderRecord };
  return data.order;
}

export async function fetchUserOrders(_user: User): Promise<OrderRecord[]> {
  const res = await authFetch('/api/db/orders');
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to load orders.'));
  }
  const data = (await res.json()) as { orders?: OrderRecord[] };
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function ensureUserProfile(_user: User): Promise<void> {
  try {
    await authFetch('/api/db/sync-user', { method: 'POST' });
  } catch {
    // Non-blocking profile sync
  }
}

export async function updateVendorBioInFirestore(
  vendor: Vendor,
  updates: Pick<Vendor, 'name' | 'craft' | 'location' | 'bio' | 'specialty' | 'leadTime'>,
): Promise<void> {
  const res = await authFetch(`/api/db/vendors/${encodeURIComponent(vendor.id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to update studio details.'));
  }
}

export async function updateOrderStatusInFirestore(
  user: User,
  orderId: string,
  status: OrderRecord['status'],
): Promise<void> {
  if (!isAdminUser(user)) {
    throw new Error('Only the house administrator can update order statuses.');
  }
  const res = await authFetch(`/api/db/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to update order status.'));
  }
}

export async function createVendorInFirestore(
  user: User,
  input: Omit<
    Vendor,
    'id' | 'ownerId' | 'rating' | 'reviewCount' | 'createdAt' | 'updatedAt'
  >,
): Promise<Vendor> {
  if (!isAdminUser(user)) {
    throw new Error('Only the house administrator can add partner studios.');
  }
  const res = await authFetch('/api/db/vendors', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to add partner studio.'));
  }
  const data = (await res.json()) as { vendor: Vendor };
  return data.vendor;
}
