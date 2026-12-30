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
