import { desc, eq, sql } from 'drizzle-orm';
import {
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_COST,
  STARTER_PRODUCTS,
  STARTER_VENDORS,
} from '../data/catalog.ts';
import {
  computeProductStatus,
  type CraftCategory,
  type ModelType,
  type OrderRecord,
  type Product,
  type ProductStatus,
  type Review,
  type Vendor,
} from '../lib/types.ts';
import { db } from './index.ts';
import { orders, products, reviews, users, vendors } from './schema.ts';

const sanitizeDbError = (label: string, error: unknown): Error => {
  console.error(`Database ${label} failed:`, error);
  return new Error('Database query failed. Please try again later.', { cause: error });
};

const formatDateLabel = (value: Date | string | null | undefined): string => {
  if (!value) return 'Recently';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

const formatOrderDateLabel = (value: Date | string | null | undefined): string => {
  if (!value) return 'Recently';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const mapVendor = (row: typeof vendors.$inferSelect): Vendor => ({
  id: row.id,
  ownerId: row.ownerId,
  name: row.name,
  craft: row.craft,
  location: row.location,
  foundedYear: row.foundedYear,
  bio: row.bio,
  monogram: row.monogram,
  specialty: row.specialty,
  leadTime: row.leadTime,
  rating: row.rating,
  reviewCount: row.reviewCount,
  verified: row.verified,
  featured: row.featured,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const mapProduct = (row: typeof products.$inferSelect): Product => ({
  id: row.id,
  sku: row.sku,
  vendorId: row.vendorId,
  vendorName: row.vendorName,
  ownerId: row.ownerId,
  name: row.name,
  category: row.category as CraftCategory,
  price: row.price,
  stock: row.stock,
  description: row.description,
  materials: row.materials,
  weightKg: row.weightKg,
  widthCm: row.widthCm,
  depthCm: row.depthCm,
  heightCm: row.heightCm,
  finishes: Array.isArray(row.finishes) && row.finishes.length > 0 ? row.finishes : ['Standard'],
  imageUrl: row.imageUrl,
  modelType: row.modelType as ModelType,
  rating: row.rating,
  reviewCount: row.reviewCount,
  featured: row.featured,
  status: row.status as ProductStatus,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const mapReview = (row: typeof reviews.$inferSelect): Review => ({
  id: row.id,
  productId: row.productId,
  authorId: row.authorId,
  authorName: row.authorName,
  rating: row.rating,
  title: row.title,
  comment: row.comment,
  verifiedPurchase: row.verifiedPurchase,
  createdAt: row.createdAt.toISOString(),
  displayDate: formatDateLabel(row.createdAt),
});

const mapOrder = (row: typeof orders.$inferSelect): OrderRecord => ({
  id: row.id,
  orderNumber: row.orderNumber,
  buyerId: row.buyerId,
  buyerName: row.buyerName,
  buyerEmail: row.buyerEmail,
  shippingAddress: row.shippingAddress,
  city: row.city,
  postalCode: row.postalCode,
  country: row.country,
  itemCount: row.itemCount,
  summaryText: row.summaryText,
  subtotal: row.subtotal,
  shipping: row.shipping,
  total: row.total,
  currency: (row.currency === 'USD' ? 'USD' : 'INR'),
  paymentProvider:
    row.paymentProvider === 'stripe_live' ? 'stripe_live' : 'stripe_preview',
  paymentIntentId: row.paymentIntentId,
  status: row.status as OrderRecord['status'],
  createdAt: row.createdAt.toISOString(),
  displayDate: formatOrderDateLabel(row.createdAt),
});

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName: string,
  isAdmin: boolean,
) {
  try {
    const safeName = displayName.trim().slice(0, 80) || email.split('@')[0] || 'Collector';
    const role = isAdmin ? 'admin' : 'customer';
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: safeName,
        role,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: safeName,
          role,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    throw sanitizeDbError('user upsert', error);
  }
}

export async function listVendors(): Promise<Vendor[]> {
  try {
    const rows = await db.select().from(vendors).limit(50);
    return rows.map(mapVendor);
  } catch (error) {
    throw sanitizeDbError('listVendors', error);
  }
}

export async function listProducts(): Promise<Product[]> {
  try {
    const rows = await db.select().from(products).orderBy(desc(products.featured)).limit(100);
    return rows.map(mapProduct);
  } catch (error) {
    throw sanitizeDbError('listProducts', error);
  }
}

export async function getProductById(productId: string): Promise<Product | null> {
  try {
    const rows = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    return rows[0] ? mapProduct(rows[0]) : null;
  } catch (error) {
    throw sanitizeDbError('getProductById', error);
  }
}

export async function listProductReviews(productId: string): Promise<Review[]> {
  try {
    const rows = await db
      .select()
      .from(reviews)
      .where(eq(reviews.productId, productId))
      .orderBy(desc(reviews.createdAt))
      .limit(50);
    return rows.map(mapReview);
  } catch (error) {
    throw sanitizeDbError('listProductReviews', error);
  }
}

export async function createReview(input: {
  id: string;
  productId: string;
  authorId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
}): Promise<Review> {
  try {
    const [inserted] = await db
      .insert(reviews)
      .values({
        id: input.id,
        productId: input.productId,
        authorId: input.authorId,
        authorName: input.authorName,
        rating: input.rating,
        title: input.title,
        comment: input.comment,
        verifiedPurchase: true,
      })
      .returning();
    return mapReview(inserted);
  } catch (error) {
    throw sanitizeDbError('createReview', error);
  }
}

export async function seedCatalogIfEmpty(ownerId: string): Promise<{ seeded: boolean }> {
  try {
    return await db.transaction(async (tx) => {
      for (const v of STARTER_VENDORS) {
        await tx
          .insert(vendors)
          .values({
            id: v.id,
            ownerId,
            name: v.name,
            craft: v.craft,
            location: v.location,
            foundedYear: v.foundedYear,
            bio: v.bio,
            monogram: v.monogram,
            specialty: v.specialty,
            leadTime: v.leadTime,
            rating: v.rating,
            reviewCount: v.reviewCount,
            verified: v.verified,
            featured: v.featured,
          })
          .onConflictDoNothing({ target: vendors.id });
      }

      for (const p of STARTER_PRODUCTS) {
        await tx
          .insert(products)
          .values({
            id: p.id,
            sku: p.sku,
            vendorId: p.vendorId,
            vendorName: p.vendorName,
            ownerId,
            name: p.name,
            category: p.category,
            price: Number(p.price),
            stock: Math.floor(p.stock),
            description: p.description,
            materials: p.materials,
            weightKg: Number(p.weightKg),
            widthCm: Number(p.widthCm),
            depthCm: Number(p.depthCm),
            heightCm: Number(p.heightCm),
            finishes: p.finishes.slice(0, 6),
            imageUrl: p.imageUrl,
            modelType: p.modelType,
            rating: Number(p.rating),
            reviewCount: Math.floor(p.reviewCount),
            featured: Boolean(p.featured),
            status: computeProductStatus(p.stock),
          })
          .onConflictDoNothing({ target: products.id });
      }

      return { seeded: true };
    });
  } catch (error) {
    throw sanitizeDbError('seedCatalogIfEmpty', error);
  }
}

export async function createVendorRecord(input: {
  id: string;
  ownerId: string;
  name: string;
  craft: string;
  location: string;
  foundedYear: number;
  bio: string;
  monogram: string;
  specialty: string;
  leadTime: string;
  verified: boolean;
  featured: boolean;
}): Promise<Vendor> {
  try {
    const [inserted] = await db
      .insert(vendors)
      .values({
        id: input.id,
        ownerId: input.ownerId,
        name: input.name,
        craft: input.craft,
        location: input.location,
        foundedYear: input.foundedYear,
        bio: input.bio,
        monogram: input.monogram,
        specialty: input.specialty,
        leadTime: input.leadTime,
        rating: 5,
        reviewCount: 0,
        verified: input.verified,
        featured: input.featured,
      })
      .returning();
    return mapVendor(inserted);
  } catch (error) {
    throw sanitizeDbError('createVendor', error);
  }
}

export async function updateVendorRecord(
  vendorId: string,
  updates: {
    name: string;
    craft: string;
    location: string;
    bio: string;
    specialty: string;
    leadTime: string;
  },
): Promise<Vendor | null> {
  try {
    const [updated] = await db
      .update(vendors)
      .set({
        name: updates.name,
        craft: updates.craft,
        location: updates.location,
        bio: updates.bio,
        specialty: updates.specialty,
        leadTime: updates.leadTime,
        updatedAt: new Date(),
      })
      .where(eq(vendors.id, vendorId))
      .returning();
    return updated ? mapVendor(updated) : null;
  } catch (error) {
    throw sanitizeDbError('updateVendor', error);
  }
}

export async function createProductRecord(input: {
  id: string;
  sku: string;
  vendorId: string;
  vendorName: string;
  ownerId: string;
  name: string;
  category: CraftCategory;
  price: number;
  stock: number;
  description: string;
  materials: string;
  weightKg: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  finishes: string[];
  imageUrl: string;
  modelType: ModelType;
  featured: boolean;
}): Promise<Product> {
  try {
    const safeStock = Math.max(0, Math.min(10000, Math.floor(input.stock)));
    const status = computeProductStatus(safeStock);
    const [inserted] = await db
      .insert(products)
      .values({
        ...input,
        stock: safeStock,
        rating: 5,
        reviewCount: 0,
        status,
      })
      .returning();
    return mapProduct(inserted);
  } catch (error) {
    throw sanitizeDbError('createProduct', error);
  }
}

export async function updateProductRecord(
  productId: string,
  updates: Partial<{
    name: string;
    sku: string;
    category: CraftCategory;
    price: number;
    stock: number;
    description: string;
    materials: string;
    weightKg: number;
    widthCm: number;
    depthCm: number;
    heightCm: number;
    featured: boolean;
    status: ProductStatus;
  }>,
): Promise<Product | null> {
  try {
    const [existing] = await db
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);
    if (!existing) return null;

    const mergedStock =
      updates.stock !== undefined
        ? Math.max(0, Math.min(10000, Math.floor(updates.stock)))
        : existing.stock;

    const nextStatus =
      updates.status === 'archived'
        ? 'archived'
        : computeProductStatus(mergedStock);

    const [updated] = await db
      .update(products)
      .set({
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.sku !== undefined ? { sku: updates.sku } : {}),
        ...(updates.category !== undefined ? { category: updates.category } : {}),
        ...(updates.price !== undefined ? { price: updates.price } : {}),
        stock: mergedStock,
        ...(updates.description !== undefined ? { description: updates.description } : {}),
        ...(updates.materials !== undefined ? { materials: updates.materials } : {}),
        ...(updates.weightKg !== undefined ? { weightKg: updates.weightKg } : {}),
        ...(updates.widthCm !== undefined ? { widthCm: updates.widthCm } : {}),
        ...(updates.depthCm !== undefined ? { depthCm: updates.depthCm } : {}),
        ...(updates.heightCm !== undefined ? { heightCm: updates.heightCm } : {}),
        ...(updates.featured !== undefined ? { featured: updates.featured } : {}),
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId))
      .returning();

    return updated ? mapProduct(updated) : null;
  } catch (error) {
    throw sanitizeDbError('updateProduct', error);
  }
}

export async function deleteProductRecord(productId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(products)
      .where(eq(products.id, productId))
      .returning({ id: products.id });
    return deleted.length > 0;
  } catch (error) {
    throw sanitizeDbError('deleteProduct', error);
  }
}

export async function listOrdersForUser(
  uid: string,
  isAdmin: boolean,
): Promise<OrderRecord[]> {
  try {
    const rows = isAdmin
      ? await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(60)
      : await db
          .select()
          .from(orders)
          .where(eq(orders.buyerId, uid))
          .orderBy(desc(orders.createdAt))
          .limit(30);
    return rows.map(mapOrder);
  } catch (error) {
    throw sanitizeDbError('listOrders', error);
  }
}

const canonicalStarterMap = new Map(STARTER_PRODUCTS.map((p) => [p.id, p]));

export async function createOrderAtomic(input: {
  id: string;
  orderNumber: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  shippingAddress: string;
  city: string;
  postalCode: string;
  country: string;
  items: { productId: string; quantity: number; selectedFinish: string }[];
  paymentProvider: 'stripe_live' | 'stripe_preview';
  paymentIntentId: string;
}): Promise<OrderRecord> {
  try {
    return await db.transaction(async (tx) => {
      let subtotal = 0;
      let itemCount = 0;
      const summaryParts: string[] = [];

      for (const item of input.items) {
        const [dbProduct] = await tx
          .select()
          .from(products)
          .where(eq(products.id, item.productId))
          .limit(1);

        if (dbProduct) {
          subtotal += dbProduct.price * item.quantity;
          itemCount += item.quantity;
          summaryParts.push(`${item.quantity}x ${dbProduct.name} (${item.selectedFinish})`);

          const nextStock = Math.max(0, dbProduct.stock - item.quantity);
          await tx
            .update(products)
            .set({
              stock: nextStock,
              status: computeProductStatus(nextStock),
              updatedAt: new Date(),
            })
            .where(eq(products.id, dbProduct.id));
        } else {
          const starter = canonicalStarterMap.get(item.productId);
          if (!starter) {
            throw new Error(`Unknown product ID: ${item.productId}`);
          }
          subtotal += starter.price * item.quantity;
          itemCount += item.quantity;
          summaryParts.push(`${item.quantity}x ${starter.name} (${item.selectedFinish})`);
        }
      }

      const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_COST;
      const total = subtotal + shipping;
      const summaryText = summaryParts.join(', ').slice(0, 600);

      const [inserted] = await tx
        .insert(orders)
        .values({
          id: input.id,
          orderNumber: input.orderNumber,
          buyerId: input.buyerId,
          buyerName: input.buyerName,
          buyerEmail: input.buyerEmail,
          shippingAddress: input.shippingAddress,
          city: input.city,
          postalCode: input.postalCode,
          country: input.country,
          itemCount,
          summaryText,
          subtotal,
          shipping,
          total,
          currency: 'INR',
          paymentProvider: input.paymentProvider,
          paymentIntentId: input.paymentIntentId,
          status: 'confirmed',
        })
        .returning();

      return mapOrder(inserted);
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Unknown product ID:')) {
      throw error;
    }
    throw sanitizeDbError('createOrderAtomic', error);
  }
}

export async function updateOrderStatusRecord(
  orderId: string,
  nextStatus: OrderRecord['status'],
): Promise<{ order?: OrderRecord; error?: 'not_found' | 'locked' }> {
  try {
    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!existing) return { error: 'not_found' };
    if (existing.status === 'delivered' && nextStatus !== 'delivered') {
      return { error: 'locked' };
    }

    const [updated] = await db
      .update(orders)
      .set({
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId))
      .returning();

    return { order: mapOrder(updated) };
  } catch (error) {
    throw sanitizeDbError('updateOrderStatus', error);
  }
}

export async function getCatalogCounts(): Promise<{ vendors: number; products: number }> {
  try {
    const [vRes] = await db.select({ count: sql<number>`count(*)::int` }).from(vendors);
    const [pRes] = await db.select({ count: sql<number>`count(*)::int` }).from(products);
    return { vendors: vRes?.count ?? 0, products: pRes?.count ?? 0 };
  } catch (error) {
    throw sanitizeDbError('getCatalogCounts', error);
  }
}
