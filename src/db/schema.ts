import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Collector'),
  role: text('role').notNull().default('customer'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const vendors = pgTable('vendors', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(),
  name: text('name').notNull(),
  craft: text('craft').notNull(),
  location: text('location').notNull(),
  foundedYear: integer('founded_year').notNull(),
  bio: text('bio').notNull(),
  monogram: text('monogram').notNull(),
  specialty: text('specialty').notNull(),
  leadTime: text('lead_time').notNull(),
  rating: doublePrecision('rating').notNull().default(5),
  reviewCount: integer('review_count').notNull().default(0),
  verified: boolean('verified').notNull().default(true),
  featured: boolean('featured').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: text('id').primaryKey(),
  sku: text('sku').notNull(),
  vendorId: text('vendor_id')
    .notNull()
    .references(() => vendors.id, { onDelete: 'restrict' }),
  vendorName: text('vendor_name').notNull(),
  ownerId: text('owner_id').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  price: doublePrecision('price').notNull(),
  stock: integer('stock').notNull().default(0),
  description: text('description').notNull(),
  materials: text('materials').notNull(),
  weightKg: doublePrecision('weight_kg').notNull().default(1),
  widthCm: doublePrecision('width_cm').notNull().default(20),
  depthCm: doublePrecision('depth_cm').notNull().default(20),
  heightCm: doublePrecision('height_cm').notNull().default(25),
  finishes: jsonb('finishes').$type<string[]>().notNull().default(['Standard']),
  imageUrl: text('image_url').notNull(),
  modelType: text('model_type').notNull().default('vase'),
  rating: doublePrecision('rating').notNull().default(5),
  reviewCount: integer('review_count').notNull().default(0),
  featured: boolean('featured').notNull().default(false),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: text('id').primaryKey(),
  productId: text('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  authorId: text('author_id').notNull(),
  authorName: text('author_name').notNull(),
  rating: integer('rating').notNull(),
  title: text('title').notNull(),
  comment: text('comment').notNull(),
  verifiedPurchase: boolean('verified_purchase').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  buyerId: text('buyer_id').notNull(),
  buyerName: text('buyer_name').notNull(),
  buyerEmail: text('buyer_email').notNull(),
  shippingAddress: text('shipping_address').notNull(),
  city: text('city').notNull(),
  postalCode: text('postal_code').notNull(),
  country: text('country').notNull(),
  itemCount: integer('item_count').notNull(),
  summaryText: text('summary_text').notNull(),
  subtotal: doublePrecision('subtotal').notNull(),
  shipping: doublePrecision('shipping').notNull(),
  total: doublePrecision('total').notNull(),
  currency: text('currency').notNull().default('INR'),
  paymentProvider: text('payment_provider').notNull().default('stripe_preview'),
  paymentIntentId: text('payment_intent_id').notNull(),
  status: text('status').notNull().default('confirmed'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const vendorsRelations = relations(vendors, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  vendor: one(vendors, {
    fields: [products.vendorId],
    references: [vendors.id],
  }),
  reviews: many(reviews),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  product: one(products, {
    fields: [reviews.productId],
    references: [products.id],
  }),
}));
