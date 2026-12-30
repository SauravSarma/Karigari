import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import Stripe from 'stripe';
import { z } from 'zod';
import {
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_COST,
  STARTER_PRODUCTS,
} from './src/data/catalog.ts';
import {
  isDecodedAdmin,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  createOrderAtomic,
  createProductRecord,
  createReview,
  createVendorRecord,
  deleteProductRecord,
  getOrCreateUser,
  listOrdersForUser,
  listProductReviews,
  listProducts,
  listVendors,
  seedCatalogIfEmpty,
  updateOrderStatusRecord,
  updateProductRecord,
  updateVendorRecord,
} from './src/db/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const STRIPE_SECRET_KEY = (process.env.STRIPE_SECRET_KEY || '').trim();
const STRIPE_PUBLISHABLE_KEY = (process.env.STRIPE_PUBLISHABLE_KEY || '').trim();
const STRIPE_WEBHOOK_SECRET = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();

const stripeClient = STRIPE_SECRET_KEY
  ? new Stripe(STRIPE_SECRET_KEY)
  : null;

const canonicalProductMap = new Map(
  STARTER_PRODUCTS.map((p) => [p.id, p]),
);

const checkoutItemSchema = z.object({
  productId: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
  quantity: z.number().int().min(1).max(50),
  selectedFinish: z.string().min(1).max(60).optional(),
  fallbackName: z.string().min(1).max(100).optional(),
  fallbackPrice: z.number().positive().max(5000000).optional(),
});

const createPaymentSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(20),
  customerEmail: z.string().email().max(150),
  customerName: z.string().min(2).max(100),
  shippingAddress: z.string().min(4).max(200),
  city: z.string().min(2).max(80),
  postalCode: z.string().min(2).max(24),
  country: z.string().min(2).max(80),
});

function resolveSafeOrigin(req: Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https?:\/\//.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  const safeProto = proto === 'https' ? 'https' : 'http';
  return `${safeProto}://${host}`;
}

function calculateServerTotals(items: z.infer<typeof checkoutItemSchema>[], allowCustomFallback: boolean) {
  const lineItems: {
    productId: string;
    name: string;
    unitPriceCents: number;
    quantity: number;
    selectedFinish: string;
  }[] = [];

  for (const item of items) {
    const canonical = canonicalProductMap.get(item.productId);
    if (canonical) {
      lineItems.push({
        productId: canonical.id,
        name: canonical.name,
        unitPriceCents: Math.round(canonical.price * 100),
        quantity: item.quantity,
        selectedFinish: item.selectedFinish || canonical.finishes[0] || 'Standard',
      });
    } else if (allowCustomFallback && item.fallbackName && item.fallbackPrice) {
      lineItems.push({
        productId: item.productId,
        name: item.fallbackName,
        unitPriceCents: Math.round(item.fallbackPrice * 100),
        quantity: item.quantity,
        selectedFinish: item.selectedFinish || 'Standard',
      });
    } else {
      throw new Error(`Unknown product ID: ${item.productId}`);
    }
  }

  const subtotalCents = lineItems.reduce(
    (sum, line) => sum + line.unitPriceCents * line.quantity,
    0,
  );
  const shippingCents =
    subtotalCents >= FREE_SHIPPING_THRESHOLD * 100 ? 0 : STANDARD_SHIPPING_COST * 100;
  const totalCents = subtotalCents + shippingCents;

  return { lineItems, subtotalCents, shippingCents, totalCents };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers compatible with AI Studio iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Stripe Webhook MUST receive raw body before express.json()
  app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      if (!stripeClient || !STRIPE_WEBHOOK_SECRET) {
        res.status(400).json({ error: 'Stripe webhook is not configured on this server.' });
        return;
      }
      const sig = req.headers['stripe-signature'];
      if (typeof sig !== 'string') {
        res.status(400).json({ error: 'Missing stripe-signature header.' });
        return;
      }
      try {
        const event = stripeClient.webhooks.constructEvent(
          req.body as Buffer,
          sig,
          STRIPE_WEBHOOK_SECRET,
        );
        // Handle verified Stripe lifecycle events
        switch (event.type) {
          case 'payment_intent.succeeded':
          case 'checkout.session.completed':
            break;
          default:
            break;
        }
        res.json({ received: true, type: event.type });
      } catch (err) {
        console.error('Stripe webhook verification failed:', err instanceof Error ? err.message : err);
        res.status(400).json({ error: 'Invalid webhook signature.' });
      }
    },
  );

  app.use(express.json({ limit: '256kb' }));

  // Public Stripe readiness endpoint (never leaks secrets)
  app.get('/api/stripe/config', (_req: Request, res: Response) => {
    res.json({
      liveMode: Boolean(stripeClient),
      publishableKeyPresent: Boolean(STRIPE_PUBLISHABLE_KEY),
      webhookConfigured: Boolean(STRIPE_WEBHOOK_SECRET),
      freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
      standardShippingCost: STANDARD_SHIPPING_COST,
    });
  });

  // Create PaymentIntent with server-authoritative pricing
  app.post('/api/create-payment-intent', async (req: Request, res: Response) => {
    const parsed = createPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checkout details.', issues: parsed.error.issues });
      return;
    }

    try {
      const { lineItems, subtotalCents, shippingCents, totalCents } = calculateServerTotals(
        parsed.data.items,
        !stripeClient,
      );

      const orderNumber = `KG-${new Date().getFullYear()}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      if (stripeClient) {
        const intent = await stripeClient.paymentIntents.create({
          amount: totalCents,
          currency: 'inr',
          automatic_payment_methods: { enabled: true },
          receipt_email: parsed.data.customerEmail,
          description: `Karigari Order ${orderNumber}`,
          metadata: {
            orderNumber,
            itemCount: String(lineItems.reduce((acc, i) => acc + i.quantity, 0)),
          },
        });

        res.json({
          mode: 'stripe_live',
          orderNumber,
          paymentIntentId: intent.id,
          clientSecret: intent.client_secret,
          subtotal: subtotalCents / 100,
          shipping: shippingCents / 100,
          total: totalCents / 100,
          currency: 'INR',
          lineItems,
        });
        return;
      }

      // Sandbox preview response when STRIPE_SECRET_KEY is unset
      res.json({
        mode: 'stripe_preview',
        orderNumber,
        paymentIntentId: `pi_preview_${crypto.randomBytes(8).toString('hex')}`,
        clientSecret: null,
        subtotal: subtotalCents / 100,
        shipping: shippingCents / 100,
        total: totalCents / 100,
        currency: 'INR',
        lineItems,
      });
    } catch (error) {
      console.error('PaymentIntent creation error:', error instanceof Error ? error.message : error);
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to prepare payment.',
      });
    }
  });

  // Hosted Stripe Checkout Session route
  app.post('/api/create-checkout-session', async (req: Request, res: Response) => {
    const parsed = createPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checkout details.' });
      return;
    }

    if (!stripeClient) {
      res.status(503).json({
        error: 'Live Stripe Checkout requires STRIPE_SECRET_KEY in server Secrets.',
      });
      return;
    }

    try {
      const { lineItems, shippingCents } = calculateServerTotals(parsed.data.items, false);
      const origin = resolveSafeOrigin(req);

      const stripeLineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = lineItems.map(
        (line) => ({
          quantity: line.quantity,
          price_data: {
            currency: 'inr',
            unit_amount: line.unitPriceCents,
            product_data: {
              name: `${line.name} — ${line.selectedFinish}`,
            },
          },
        }),
      );

      if (shippingCents > 0) {
        stripeLineItems.push({
          quantity: 1,
          price_data: {
            currency: 'inr',
            unit_amount: shippingCents,
            product_data: {
              name: 'Insured Artisan Courier Shipping',
            },
          },
        });
      }

      const session = await stripeClient.checkout.sessions.create({
        mode: 'payment',
        customer_email: parsed.data.customerEmail,
        line_items: stripeLineItems,
        success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/?checkout=cancelled`,
      });

      res.json({ sessionId: session.id, url: session.url });
    } catch (error) {
      console.error('Checkout session error:', error instanceof Error ? error.message : error);
      res.status(500).json({ error: 'Unable to start Stripe Checkout session.' });
    }
  });

  // --- PostgreSQL Marketplace API (Cloud SQL + Drizzle ORM) ---
  const sanitizeSlugId = (raw: string, fallbackPrefix = 'item'): string =>
    raw
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || `${fallbackPrefix}-${Date.now().toString(36)}`;

  const sanitizeSku = (raw: string): string =>
    raw
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 32) || 'KG-GEN-001';

  const craftCategorySchema = z.enum([
    'Ceramics',
    'Lighting',
    'Textiles',
    'Glassware',
    'Woodwork',
    'Sculpture',
  ]);
  const modelTypeSchema = z.enum(['vase', 'lamp', 'throw', 'carafe', 'bowl', 'arch']);
  const productStatusSchema = z.enum(['active', 'low_stock', 'sold_out', 'archived']);
  const orderStatusSchema = z.enum(['confirmed', 'preparing', 'shipped', 'delivered']);
  const safeIdParamSchema = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/);

  const createVendorSchema = z.object({
    name: z.string().trim().min(2).max(80),
    craft: z.string().trim().min(2).max(60),
    location: z.string().trim().min(2).max(80),
    foundedYear: z.number().int().min(1800).max(2030),
    bio: z.string().trim().min(4).max(800),
    monogram: z.string().trim().max(4).optional(),
    specialty: z.string().trim().min(2).max(80),
    leadTime: z.string().trim().min(2).max(40),
    verified: z.boolean().optional(),
    featured: z.boolean().optional(),
  });

  const updateVendorSchema = z.object({
    name: z.string().trim().min(2).max(80),
    craft: z.string().trim().min(2).max(60),
    location: z.string().trim().min(2).max(80),
    bio: z.string().trim().min(4).max(800),
    specialty: z.string().trim().min(2).max(80),
    leadTime: z.string().trim().min(2).max(40),
  });

  const createProductSchema = z.object({
    sku: z.string().trim().min(2).max(32),
    vendorId: safeIdParamSchema,
    vendorName: z.string().trim().min(2).max(80),
    name: z.string().trim().min(2).max(100),
    category: craftCategorySchema,
    price: z.number().positive().max(5000000),
    stock: z.number().int().min(0).max(10000),
    description: z.string().trim().min(4).max(1200),
    materials: z.string().trim().min(2).max(200),
    weightKg: z.number().positive().max(500),
    widthCm: z.number().positive().max(500),
    depthCm: z.number().positive().max(500),
    heightCm: z.number().positive().max(500),
    finishes: z.array(z.string().trim().min(1).max(60)).min(1).max(6),
    imageUrl: z.string().trim().min(1).max(300),
    modelType: modelTypeSchema,
    featured: z.boolean().optional(),
  });

  const updateProductSchema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    sku: z.string().trim().min(2).max(32).optional(),
    category: craftCategorySchema.optional(),
    price: z.number().positive().max(5000000).optional(),
    stock: z.number().int().min(0).max(10000).optional(),
    description: z.string().trim().min(4).max(1200).optional(),
    materials: z.string().trim().min(2).max(200).optional(),
    weightKg: z.number().positive().max(500).optional(),
    widthCm: z.number().positive().max(500).optional(),
    depthCm: z.number().positive().max(500).optional(),
    heightCm: z.number().positive().max(500).optional(),
    featured: z.boolean().optional(),
    status: productStatusSchema.optional(),
  });

  const createReviewSchema = z.object({
    rating: z.number().int().min(1).max(5),
    title: z.string().trim().min(2).max(100),
    comment: z.string().trim().min(4).max(1000),
  });

  const createOrderSchema = z.object({
    orderNumber: z.string().trim().min(3).max(32),
    buyerName: z.string().trim().min(2).max(100),
    buyerEmail: z.string().email().max(150),
    shippingAddress: z.string().trim().min(4).max(200),
    city: z.string().trim().min(2).max(80),
    postalCode: z.string().trim().min(2).max(24),
    country: z.string().trim().min(2).max(80),
    items: z
      .array(
        z.object({
          productId: safeIdParamSchema,
          quantity: z.number().int().min(1).max(50),
          selectedFinish: z.string().trim().min(1).max(60),
        }),
      )
      .min(1)
      .max(20),
    paymentProvider: z.enum(['stripe_live', 'stripe_preview']),
    paymentIntentId: z.string().trim().min(3).max(128),
  });

  // Public catalog reads
  app.get('/api/db/vendors', async (_req: Request, res: Response) => {
    try {
      const items = await listVendors();
      res.json({ vendors: items });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to fetch studios.',
      });
    }
  });

  app.get('/api/db/products', async (_req: Request, res: Response) => {
    try {
      const items = await listProducts();
      res.json({ products: items });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to fetch products.',
      });
    }
  });

  app.get('/api/db/products/:productId/reviews', async (req: Request, res: Response) => {
    const idCheck = safeIdParamSchema.safeParse(req.params.productId);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    try {
      const items = await listProductReviews(idCheck.data);
      res.json({ reviews: items });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to fetch reviews.',
      });
    }
  });

  // Authenticated user sync
  app.post('/api/db/sync-user', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const decoded = req.user!;
      const email = decoded.email ?? '';
      const displayName =
        (typeof decoded.name === 'string' && decoded.name) || email.split('@')[0] || 'Collector';
      const userRecord = await getOrCreateUser(
        decoded.uid,
        email,
        displayName,
        isDecodedAdmin(decoded),
      );
      res.json({ user: { id: userRecord.id, uid: userRecord.uid, role: userRecord.role } });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to sync profile.',
      });
    }
  });

  // Authenticated review submission
  app.post(
    '/api/db/products/:productId/reviews',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const idCheck = safeIdParamSchema.safeParse(req.params.productId);
      const parsed = createReviewSchema.safeParse(req.body);
      if (!idCheck.success || !parsed.success) {
        res.status(400).json({ error: 'Invalid review details.' });
        return;
      }
      try {
        const decoded = req.user!;
        const authorName = (
          (typeof decoded.name === 'string' && decoded.name) ||
          decoded.email?.split('@')[0] ||
          'Verified Buyer'
        ).slice(0, 80);
        const reviewId = sanitizeSlugId(
          `rev-${Date.now().toString(36)}-${decoded.uid.slice(0, 6)}`,
          'rev',
        );
        const review = await createReview({
          id: reviewId,
          productId: idCheck.data,
          authorId: decoded.uid,
          authorName,
          rating: parsed.data.rating,
          title: parsed.data.title,
          comment: parsed.data.comment,
        });
        res.status(201).json({ review });
      } catch (error) {
        res.status(500).json({
          error: error instanceof Error ? error.message : 'Unable to save review.',
        });
      }
    },
  );

  // Authenticated order history & atomic placement
  app.get('/api/db/orders', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const decoded = req.user!;
      const rows = await listOrdersForUser(decoded.uid, isDecodedAdmin(decoded));
      res.json({ orders: rows });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to fetch orders.',
      });
    }
  });

  app.post('/api/db/orders', requireAuth, async (req: AuthRequest, res: Response) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order details.' });
      return;
    }
    try {
      const decoded = req.user!;
      const orderId = sanitizeSlugId(
        `ord-${Date.now().toString(36)}-${decoded.uid.slice(0, 6)}`,
        'ord',
      );
      const order = await createOrderAtomic({
        id: orderId,
        orderNumber: parsed.data.orderNumber,
        buyerId: decoded.uid,
        buyerName: parsed.data.buyerName,
        buyerEmail: parsed.data.buyerEmail,
        shippingAddress: parsed.data.shippingAddress,
        city: parsed.data.city,
        postalCode: parsed.data.postalCode,
        country: parsed.data.country,
        items: parsed.data.items,
        paymentProvider: parsed.data.paymentProvider,
        paymentIntentId: parsed.data.paymentIntentId,
      });
      res.status(201).json({ order });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Unknown product ID:')) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to place order.',
      });
    }
  });

  // Admin-only catalog & order management routes
  app.post('/api/db/seed', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const result = await seedCatalogIfEmpty(req.user!.uid);
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to seed catalog.',
      });
    }
  });

  app.post('/api/db/vendors', requireAdmin, async (req: AuthRequest, res: Response) => {
    const parsed = createVendorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid studio details.' });
      return;
    }
    try {
      const slug = sanitizeSlugId(
        `${parsed.data.name}-${Date.now().toString(36).slice(-4)}`,
        'studio',
      );
      const monogram = (parsed.data.monogram || parsed.data.name.slice(0, 2))
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4) || 'KG';
      const vendor = await createVendorRecord({
        id: slug,
        ownerId: req.user!.uid,
        name: parsed.data.name,
        craft: parsed.data.craft,
        location: parsed.data.location,
        foundedYear: parsed.data.foundedYear,
        bio: parsed.data.bio,
        monogram,
        specialty: parsed.data.specialty,
        leadTime: parsed.data.leadTime,
        verified: parsed.data.verified ?? true,
        featured: parsed.data.featured ?? false,
      });
      res.status(201).json({ vendor });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to create studio.',
      });
    }
  });

  app.patch('/api/db/vendors/:vendorId', requireAdmin, async (req: AuthRequest, res: Response) => {
    const idCheck = safeIdParamSchema.safeParse(req.params.vendorId);
    const parsed = updateVendorSchema.safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid studio update details.' });
      return;
    }
    try {
      const vendor = await updateVendorRecord(idCheck.data, parsed.data);
      if (!vendor) {
        res.status(404).json({ error: 'Studio not found.' });
        return;
      }
      res.json({ vendor });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to update studio.',
      });
    }
  });

  app.post('/api/db/products', requireAdmin, async (req: AuthRequest, res: Response) => {
    const parsed = createProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product details.' });
      return;
    }
    try {
      const id = sanitizeSlugId(
        `${parsed.data.name}-${Date.now().toString(36).slice(-4)}`,
        'piece',
      );
      const product = await createProductRecord({
        id,
        sku: sanitizeSku(parsed.data.sku),
        vendorId: parsed.data.vendorId,
        vendorName: parsed.data.vendorName,
        ownerId: req.user!.uid,
        name: parsed.data.name,
        category: parsed.data.category,
        price: parsed.data.price,
        stock: parsed.data.stock,
        description: parsed.data.description,
        materials: parsed.data.materials,
        weightKg: parsed.data.weightKg,
        widthCm: parsed.data.widthCm,
        depthCm: parsed.data.depthCm,
        heightCm: parsed.data.heightCm,
        finishes: parsed.data.finishes,
        imageUrl: parsed.data.imageUrl,
        modelType: parsed.data.modelType,
        featured: Boolean(parsed.data.featured),
      });
      res.status(201).json({ product });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to create product.',
      });
    }
  });

  app.patch('/api/db/products/:productId', requireAdmin, async (req: AuthRequest, res: Response) => {
    const idCheck = safeIdParamSchema.safeParse(req.params.productId);
    const parsed = updateProductSchema.safeParse(req.body);
    if (!idCheck.success || !parsed.success) {
      res.status(400).json({ error: 'Invalid product update details.' });
      return;
    }
    try {
      const patch = {
        ...parsed.data,
        ...(parsed.data.sku !== undefined ? { sku: sanitizeSku(parsed.data.sku) } : {}),
      };
      const product = await updateProductRecord(idCheck.data, patch);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json({ product });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to update product.',
      });
    }
  });

  app.delete('/api/db/products/:productId', requireAdmin, async (req: AuthRequest, res: Response) => {
    const idCheck = safeIdParamSchema.safeParse(req.params.productId);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    try {
      const ok = await deleteProductRecord(idCheck.data);
      if (!ok) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to delete product.',
      });
    }
  });

  app.patch(
    '/api/db/orders/:orderId/status',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      const idCheck = safeIdParamSchema.safeParse(req.params.orderId);
      const parsed = z.object({ status: orderStatusSchema }).safeParse(req.body);
      if (!idCheck.success || !parsed.success) {
        res.status(400).json({ error: 'Invalid order status update.' });
        return;
      }
      try {
        const result = await updateOrderStatusRecord(idCheck.data, parsed.data.status);
        if (result.error === 'not_found') {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        if (result.error === 'locked') {
          res.status(409).json({ error: 'Delivered orders are locked and cannot be reverted.' });
          return;
        }
        res.json({ order: result.order });
      } catch (error) {
        res.status(500).json({
          error: error instanceof Error ? error.message : 'Unable to update order status.',
        });
      }
    },
  );

  // Mount Vite middleware in dev, or static dist in production
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 injects transport.connect() into /@vite/client even with hmr: false & ws: false.
    // Neutralize the WebSocket connect in middlewareMode so browsers never hit a closed port.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const code = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in middlewareMode */',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(code);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Karigari server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
