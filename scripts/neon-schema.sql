-- Karigari PostgreSQL schema for Neon (run once in Neon Console -> SQL Editor)

CREATE TABLE IF NOT EXISTS "users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL UNIQUE,
  "email" text NOT NULL,
  "display_name" text DEFAULT 'Collector' NOT NULL,
  "role" text DEFAULT 'customer' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "vendors" (
  "id" text PRIMARY KEY NOT NULL,
  "owner_id" text NOT NULL,
  "name" text NOT NULL,
  "craft" text NOT NULL,
  "location" text NOT NULL,
  "founded_year" integer NOT NULL,
  "bio" text NOT NULL,
  "monogram" text NOT NULL,
  "specialty" text NOT NULL,
  "lead_time" text NOT NULL,
  "rating" double precision DEFAULT 5 NOT NULL,
  "review_count" integer DEFAULT 0 NOT NULL,
  "verified" boolean DEFAULT true NOT NULL,
  "featured" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "products" (
  "id" text PRIMARY KEY NOT NULL,
  "sku" text NOT NULL,
  "vendor_id" text NOT NULL REFERENCES "public"."vendors"("id") ON DELETE restrict,
  "vendor_name" text NOT NULL,
  "owner_id" text NOT NULL,
  "name" text NOT NULL,
  "category" text NOT NULL,
  "price" double precision NOT NULL,
  "stock" integer DEFAULT 0 NOT NULL,
  "description" text NOT NULL,
  "materials" text NOT NULL,
  "weight_kg" double precision DEFAULT 1 NOT NULL,
  "width_cm" double precision DEFAULT 20 NOT NULL,
  "depth_cm" double precision DEFAULT 20 NOT NULL,
  "height_cm" double precision DEFAULT 25 NOT NULL,
  "finishes" jsonb DEFAULT '["Standard"]'::jsonb NOT NULL,
  "image_url" text NOT NULL,
  "model_type" text DEFAULT 'vase' NOT NULL,
  "rating" double precision DEFAULT 5 NOT NULL,
  "review_count" integer DEFAULT 0 NOT NULL,
  "featured" boolean DEFAULT false NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "reviews" (
  "id" text PRIMARY KEY NOT NULL,
  "product_id" text NOT NULL REFERENCES "public"."products"("id") ON DELETE cascade,
  "author_id" text NOT NULL,
  "author_name" text NOT NULL,
  "rating" integer NOT NULL,
  "title" text NOT NULL,
  "comment" text NOT NULL,
  "verified_purchase" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "orders" (
  "id" text PRIMARY KEY NOT NULL,
  "order_number" text NOT NULL UNIQUE,
  "buyer_id" text NOT NULL,
  "buyer_name" text NOT NULL,
  "buyer_email" text NOT NULL,
  "shipping_address" text NOT NULL,
  "city" text NOT NULL,
  "postal_code" text NOT NULL,
  "country" text NOT NULL,
  "item_count" integer NOT NULL,
  "summary_text" text NOT NULL,
  "subtotal" double precision NOT NULL,
  "shipping" double precision NOT NULL,
  "total" double precision NOT NULL,
  "currency" text DEFAULT 'INR' NOT NULL,
  "payment_provider" text DEFAULT 'stripe_preview' NOT NULL,
  "payment_intent_id" text NOT NULL,
  "status" text DEFAULT 'confirmed' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
