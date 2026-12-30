export type CraftCategory =
  | 'Ceramics'
  | 'Lighting'
  | 'Textiles'
  | 'Glassware'
  | 'Woodwork'
  | 'Sculpture';

export type ModelType = 'vase' | 'lamp' | 'throw' | 'carafe' | 'bowl' | 'arch';

export type ProductStatus = 'active' | 'low_stock' | 'sold_out' | 'archived';

export interface ProductAngle {
  url: string;
  label: string;
  focus?: string;
}

export interface Vendor {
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
  rating: number;
  reviewCount: number;
  verified: boolean;
  featured: boolean;
  createdAt?: string | unknown;
  updatedAt?: string | unknown;
}

export interface Product {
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
  gallery?: ProductAngle[];
  modelType: ModelType;
  rating: number;
  reviewCount: number;
  featured: boolean;
  status: ProductStatus;
  createdAt?: string | unknown;
  updatedAt?: string | unknown;
}

export interface Review {
  id: string;
  productId: string;
  authorId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt?: string | unknown;
  displayDate?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedFinish: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  shippingAddress: string;
  city: string;
  postalCode: string;
  country: string;
  itemCount: number;
  summaryText: string;
  subtotal: number;
  shipping: number;
  total: number;
  currency: 'INR' | 'USD';
  paymentProvider: 'stripe_live' | 'stripe_preview';
  paymentIntentId: string;
  status: 'confirmed' | 'preparing' | 'shipped' | 'delivered';
  createdAt?: string | unknown;
  displayDate?: string;
}

export type AppRoute =
  | { view: 'shop' }
  | { view: 'product'; productId: string }
  | { view: 'makers'; vendorId?: string }
  | { view: 'ar'; productId?: string }
  | { view: 'inventory' };

export function computeProductStatus(stock: number): ProductStatus {
  if (stock <= 0) return 'sold_out';
  if (stock <= 3) return 'low_stock';
  return 'active';
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function getStatusLabel(status: ProductStatus): string {
  switch (status) {
    case 'active':
      return 'In Stock';
    case 'low_stock':
      return 'Low Stock';
    case 'sold_out':
      return 'Sold Out';
    case 'archived':
      return 'Archived';
  }
}
