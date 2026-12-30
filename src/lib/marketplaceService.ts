import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  STARTER_PRODUCTS,
  STARTER_REVIEWS,
  STARTER_VENDORS,
} from '../data/catalog.ts';
import {
  db,
  handleFirestoreError,
  isAdminUser,
  OperationType,
} from './firebase.ts';
import {
  computeProductStatus,
  type CartItem,
  type OrderRecord,
  type Product,
  type Review,
  type Vendor,
} from './types.ts';

const sanitizeId = (raw: string): string =>
  raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 60) || `item-${Date.now()}`;

const sanitizeSku = (raw: string): string =>
  raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 32) || 'LS-GEN-001';

function formatTimestampLabel(value: unknown): string {
  if (!value) return 'Recently';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') {
      return fn().toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });
    }
  }
  return 'Recently';
}

export async function fetchVendors(): Promise<Vendor[]> {
  try {
    const q = query(collection(db, 'vendors'), limit(30));
    const snap = await getDocs(q);
    if (snap.empty) return STARTER_VENDORS;
    return snap.docs.map((d) => ({ ...(d.data() as Vendor), id: d.id }));
  } catch (error) {
    // Public catalog fallback keeps storefront legible if rules/network reject
    console.warn('Using starter vendors fallback:', error);
    return STARTER_VENDORS;
  }
}

export async function fetchProducts(): Promise<{
  products: Product[];
  fromFirestore: boolean;
}> {
  try {
    const q = query(
      collection(db, 'products'),
      where('status', 'in', ['active', 'low_stock', 'sold_out', 'archived']),
      limit(60),
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return { products: STARTER_PRODUCTS, fromFirestore: false };
    }
    const items = snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
    return { products: items, fromFirestore: true };
  } catch (error) {
    console.warn('Using starter products fallback:', error);
    return { products: STARTER_PRODUCTS, fromFirestore: false };
  }
}

export async function fetchProductReviews(productId: string): Promise<Review[]> {
  const starterForProduct = STARTER_REVIEWS.filter(
    (r) => r.productId === productId,
  );
  try {
    const q = query(
      collection(db, 'products', productId, 'reviews'),
      where('productId', '==', productId),
      limit(30),
    );
    const snap = await getDocs(q);
    if (snap.empty) return starterForProduct;
    const remote = snap.docs.map((d) => {
      const data = d.data() as Review;
      return {
        ...data,
        id: d.id,
        displayDate: formatTimestampLabel(data.createdAt),
      };
    });
    return [...remote, ...starterForProduct];
  } catch {
    return starterForProduct;
  }
}

export async function seedStarterCatalog(user: User): Promise<void> {
  if (!isAdminUser(user)) {
    throw new Error('Only the marketplace administrator can sync the starter catalog.');
  }
  const metaRef = doc(db, 'meta', 'catalog_seed');
  try {
    const existingMeta = await getDoc(metaRef);
    if (existingMeta.exists()) return;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'meta/catalog_seed');
  }

  const batch = writeBatch(db);
  for (const vendor of STARTER_VENDORS) {
    const ref = doc(db, 'vendors', vendor.id);
    batch.set(ref, {
      id: vendor.id,
      ownerId: user.uid,
      name: vendor.name.slice(0, 80),
      craft: vendor.craft.slice(0, 60),
      location: vendor.location.slice(0, 80),
      foundedYear: vendor.foundedYear,
      bio: vendor.bio.slice(0, 800),
      monogram: vendor.monogram.slice(0, 4),
      specialty: vendor.specialty.slice(0, 80),
      leadTime: vendor.leadTime.slice(0, 40),
      rating: vendor.rating,
      reviewCount: vendor.reviewCount,
      verified: vendor.verified,
      featured: vendor.featured,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const product of STARTER_PRODUCTS) {
    const ref = doc(db, 'products', product.id);
    batch.set(ref, {
      id: product.id,
      sku: product.sku,
      vendorId: product.vendorId,
      vendorName: product.vendorName,
      ownerId: user.uid,
      name: product.name,
      category: product.category,
      price: Number(product.price),
      stock: Math.floor(product.stock),
      description: product.description,
      materials: product.materials,
      weightKg: Number(product.weightKg),
      widthCm: Number(product.widthCm),
      depthCm: Number(product.depthCm),
      heightCm: Number(product.heightCm),
      finishes: product.finishes.slice(0, 6),
      imageUrl: product.imageUrl,
      modelType: product.modelType,
      rating: Number(product.rating),
      reviewCount: Math.floor(product.reviewCount),
      featured: Boolean(product.featured),
      status: computeProductStatus(product.stock),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(metaRef, {
    seeded: true,
    seededAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function createProductInFirestore(
  user: User,
  input: Omit<Product, 'id' | 'ownerId' | 'rating' | 'reviewCount' | 'status'>,
): Promise<Product> {
  const id = sanitizeId(
    `${input.name.toLowerCase().replace(/\s+/g, '-')}-${Date.now().toString(36).slice(-4)}`,
  );
  const stock = Math.max(0, Math.min(10000, Math.floor(input.stock)));
  const status = computeProductStatus(stock);
  const payload = {
    id,
    sku: sanitizeSku(input.sku),
    vendorId: sanitizeId(input.vendorId),
    vendorName: input.vendorName.trim().slice(0, 80),
    ownerId: user.uid,
    name: input.name.trim().slice(0, 100),
    category: input.category,
    price: Math.max(1, Math.min(5000000, Number(input.price))),
    stock,
    description: input.description.trim().slice(0, 1200),
    materials: input.materials.trim().slice(0, 200),
    weightKg: Math.max(0.1, Math.min(500, Number(input.weightKg) || 1)),
    widthCm: Math.max(1, Math.min(500, Number(input.widthCm) || 20)),
    depthCm: Math.max(1, Math.min(500, Number(input.depthCm) || 20)),
    heightCm: Math.max(1, Math.min(500, Number(input.heightCm) || 25)),
    finishes: input.finishes.length > 0 ? input.finishes.slice(0, 6) : ['Standard'],
    imageUrl: input.imageUrl.trim().slice(0, 300),
    modelType: input.modelType,
    rating: 5,
    reviewCount: 0,
    featured: Boolean(input.featured),
    status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'products', id), payload);
    return { ...payload, createdAt: undefined, updatedAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${id}`);
  }
}

export async function updateProductStockInFirestore(
  productId: string,
  newStock: number,
): Promise<void> {
  const safeStock = Math.max(0, Math.min(10000, Math.floor(newStock)));
  const status = computeProductStatus(safeStock);
  try {
    await updateDoc(doc(db, 'products', productId), {
      stock: safeStock,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function updateProductInFirestore(
  product: Product,
  updates: Partial<Product>,
): Promise<Product> {
  const mergedStock =
    updates.stock !== undefined
      ? Math.max(0, Math.min(10000, Math.floor(updates.stock)))
      : product.stock;
  const status =
    updates.status === 'archived'
      ? 'archived'
      : computeProductStatus(mergedStock);

  const patch = {
    name: (updates.name ?? product.name).trim().slice(0, 100),
    sku: sanitizeSku(updates.sku ?? product.sku),
    category: updates.category ?? product.category,
    price: Math.max(1, Math.min(5000000, Number(updates.price ?? product.price))),
    stock: mergedStock,
    description: (updates.description ?? product.description).trim().slice(0, 1200),
    materials: (updates.materials ?? product.materials).trim().slice(0, 200),
    widthCm: Math.max(1, Math.min(500, Number(updates.widthCm ?? product.widthCm))),
    depthCm: Math.max(1, Math.min(500, Number(updates.depthCm ?? product.depthCm))),
    heightCm: Math.max(1, Math.min(500, Number(updates.heightCm ?? product.heightCm))),
    weightKg: Math.max(0.1, Math.min(500, Number(updates.weightKg ?? product.weightKg))),
    featured: updates.featured ?? product.featured,
    status,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'products', product.id), patch);
    return { ...product, ...patch, updatedAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function deleteProductInFirestore(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function submitReviewToFirestore(
  user: User,
  productId: string,
  rating: number,
  title: string,
  comment: string,
): Promise<Review> {
  const reviewId = sanitizeId(`rev-${Date.now().toString(36)}-${user.uid.slice(0, 6)}`);
  const safeRating = Math.max(1, Math.min(5, Math.floor(rating)));
  const authorName = (user.displayName || user.email?.split('@')[0] || 'Verified Buyer').slice(0, 80);

  const payload = {
    id: reviewId,
    productId,
    authorId: user.uid,
    authorName,
    rating: safeRating,
    title: title.trim().slice(0, 100),
    comment: comment.trim().slice(0, 1000),
    verifiedPurchase: true,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'products', productId, 'reviews', reviewId), payload);
    return {
      ...payload,
      createdAt: undefined,
      displayDate: new Date().toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `products/${productId}/reviews/${reviewId}`,
    );
  }
}

export async function persistOrderAndDecrementStock(
  user: User,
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
  isFirestoreCatalog: boolean,
): Promise<OrderRecord> {
  const orderId = sanitizeId(`ord-${Date.now().toString(36)}-${user.uid.slice(0, 6)}`);
  const itemCount = order.items.reduce((acc, i) => acc + i.quantity, 0);
  const summaryText = order.items
    .map((i) => `${i.quantity}x ${i.product.name} (${i.selectedFinish})`)
    .join(', ')
    .slice(0, 600);

  const orderDocPayload = {
    id: orderId,
    orderNumber: order.orderNumber.slice(0, 32),
    buyerId: user.uid,
    buyerName: order.buyerName.trim().slice(0, 100),
    buyerEmail: order.buyerEmail.trim().slice(0, 150),
    shippingAddress: order.shippingAddress.trim().slice(0, 200),
    city: order.city.trim().slice(0, 80),
    postalCode: order.postalCode.trim().slice(0, 24),
    country: order.country.trim().slice(0, 80),
    itemCount,
    summaryText,
    subtotal: Number(order.subtotal),
    shipping: Number(order.shipping),
    total: Number(order.total),
    currency: 'INR' as const,
    paymentProvider: order.paymentProvider,
    paymentIntentId: order.paymentIntentId.slice(0, 128),
    status: 'confirmed' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      if (isFirestoreCatalog) {
        const snapshots = await Promise.all(
          order.items.map((item) => tx.get(doc(db, 'products', item.product.id))),
        );
        snapshots.forEach((snap, idx) => {
          if (!snap.exists()) return;
          const currentStock = Number(snap.data().stock ?? 0);
          const nextStock = Math.max(0, currentStock - order.items[idx].quantity);
          if (nextStock < currentStock) {
            tx.update(doc(db, 'products', order.items[idx].product.id), {
              stock: nextStock,
              status: computeProductStatus(nextStock),
              updatedAt: serverTimestamp(),
            });
          }
        });
      }
      tx.set(doc(db, 'orders', orderId), orderDocPayload);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }

  return {
    ...orderDocPayload,
    createdAt: undefined,
    displayDate: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  };
}

export async function fetchUserOrders(user: User): Promise<OrderRecord[]> {
  try {
    const q = isAdminUser(user)
      ? query(collection(db, 'orders'), limit(40))
      : query(
          collection(db, 'orders'),
          where('buyerId', '==', user.uid),
          limit(30),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as OrderRecord;
      return {
        ...data,
        id: d.id,
        displayDate: formatTimestampLabel(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function ensureUserProfile(user: User): Promise<void> {
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Collector').slice(0, 80),
        role: 'customer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking profile sync
  }
}

export async function updateVendorBioInFirestore(
  vendor: Vendor,
  updates: Pick<Vendor, 'name' | 'craft' | 'location' | 'bio' | 'specialty' | 'leadTime'>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'vendors', vendor.id), {
      name: updates.name.trim().slice(0, 80),
      craft: updates.craft.trim().slice(0, 60),
      location: updates.location.trim().slice(0, 80),
      bio: updates.bio.trim().slice(0, 800),
      specialty: updates.specialty.trim().slice(0, 80),
      leadTime: updates.leadTime.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vendors/${vendor.id}`);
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
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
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
  const baseSlug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42);
  const id = sanitizeId(`${baseSlug || 'studio'}-${Date.now().toString(36).slice(-4)}`);
  const foundedYear = Math.max(
    1800,
    Math.min(2030, Math.floor(Number(input.foundedYear) || new Date().getFullYear())),
  );
  const monogramRaw = (input.monogram || input.name.slice(0, 2))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);

  const payload = {
    id,
    ownerId: user.uid,
    name: input.name.trim().slice(0, 80),
    craft: input.craft.trim().slice(0, 60),
    location: input.location.trim().slice(0, 80),
    foundedYear,
    bio: input.bio.trim().slice(0, 800),
    monogram: monogramRaw || 'KG',
    specialty: input.specialty.trim().slice(0, 80),
    leadTime: input.leadTime.trim().slice(0, 40),
    rating: 5,
    reviewCount: 0,
    verified: Boolean(input.verified),
    featured: Boolean(input.featured),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'vendors', id), payload);
    return { ...payload, createdAt: undefined, updatedAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `vendors/${id}`);
  }
}

