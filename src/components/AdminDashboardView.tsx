import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Download,
  LayoutDashboard,
  Lock,
  LogOut,
  Minus,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { isAdminUser } from '../lib/firebase.ts';
import {
  createProductInFirestore,
  createVendorInFirestore,
  deleteProductInFirestore,
  fetchUserOrders,
  seedStarterCatalog,
  updateOrderStatusInFirestore,
  updateProductInFirestore,
  updateProductStockInFirestore,
} from '../lib/marketplaceService.ts';
import {
  computeProductStatus,
  formatCurrency,
  getStatusLabel,
  type AppRoute,
  type CraftCategory,
  type ModelType,
  type OrderRecord,
  type Product,
  type Vendor,
} from '../lib/types.ts';

type AdminSection = 'overview' | 'orders' | 'inventory' | 'karkhanas' | 'settings';
type OrderFilter = 'all' | OrderRecord['status'];

interface StripeReadiness {
  liveMode: boolean;
  publishableKeyPresent: boolean;
  webhookConfigured: boolean;
  freeShippingThreshold: number;
  standardShippingCost: number;
}

interface AdminDashboardViewProps {
  products: Product[];
  vendors: Vendor[];
  localOrders: OrderRecord[];
  user: User | null;
  authReady: boolean;
  fromFirestore: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshCatalog: () => Promise<void>;
  onProductsChange: (next: Product[]) => void;
  onAddVendor: (vendor: Vendor) => void;
  onOrderStatusChange: (orderId: string, status: OrderRecord['status']) => void;
  onNavigate: (next: AppRoute) => void;
}

const CATEGORIES: CraftCategory[] = [
  'Ceramics',
  'Lighting',
  'Textiles',
  'Glassware',
  'Woodwork',
  'Sculpture',
];

const MODEL_TYPES: { value: ModelType; label: string }[] = [
  { value: 'vase', label: 'Ceramic Amphora' },
  { value: 'lamp', label: 'Table Lamp' },
  { value: 'throw', label: 'Folded Throw' },
  { value: 'carafe', label: 'Glass Carafe Set' },
  { value: 'bowl', label: 'Carved Bowl' },
  { value: 'arch', label: 'Arch Sculpture' },
];

const ORDER_STATUSES: { value: OrderRecord['status']; label: string }[] = [
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
];

const NAV_SECTIONS: { id: AdminSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'karkhanas', label: 'Karkhanas', icon: Building2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function getOrderStatusStyle(status: OrderRecord['status']): string {
  switch (status) {
    case 'delivered':
      return 'text-forest border-forest/30 bg-forest/5';
    case 'shipped':
      return 'text-accent border-accent/30 bg-mineral/60';
    case 'preparing':
      return 'text-amber-text border-amber-text/30 bg-amber-text/5';
    default:
      return 'text-brass-text border-brass/40 bg-mineral/40';
  }
}

function getOrderStatusLabel(status: OrderRecord['status']): string {
  return ORDER_STATUSES.find((s) => s.value === status)?.label || 'Confirmed';
}

export function AdminDashboardView(props: AdminDashboardViewProps) {
  const { user, authReady, onSignIn, onSignOut, onNavigate } = props;

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-24 text-center">
        <p className="text-xs tracking-[0.06em] text-ink-muted">
          Verifying administrator access...
        </p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-lg mx-auto px-6 py-24">
        <div className="bg-surface border border-hairline p-10 text-center">
          <div className="w-11 h-11 mx-auto mb-5 border border-brass/40 bg-mineral flex items-center justify-center text-brass-text">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-[11px] font-medium tracking-[0.08em] text-brass-text mb-2">
            Restricted Console
          </p>
          <h1 className="font-display text-3xl font-medium text-ink mb-3">
            Administrator Access
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed mb-8">
            This dashboard is accessible only to the verified Karigari house
            administrator. Sign in with your authorized Google account to manage
            orders, inventory, and partner karkhanas.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                onSignIn().catch(() => {});
              }}
              className="w-full sm:w-auto px-6 py-2.5 bg-accent text-champagne border border-accent text-xs font-medium tracking-[0.04em] hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'shop' })}
              className="w-full sm:w-auto px-6 py-2.5 border border-hairline bg-canvas text-xs font-medium text-ink hover:border-ink transition-colors cursor-pointer"
            >
              Return to Storefront
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!isAdminUser(user)) {
    return (
      <main className="max-w-lg mx-auto px-6 py-24">
        <div className="bg-surface border border-hairline p-10 text-center">
          <div className="w-11 h-11 mx-auto mb-5 border border-danger/35 bg-danger/5 flex items-center justify-center text-danger">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-[11px] font-medium tracking-[0.08em] text-danger mb-2">
            Unauthorized Account
          </p>
          <h1 className="font-display text-3xl font-medium text-ink mb-3">
            Access Restricted
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed mb-2">
            You are signed in as{' '}
            <span className="font-medium text-ink">{user.email}</span>.
          </p>
          <p className="text-sm text-ink-muted leading-relaxed mb-8">
            Only the verified house administrator can access the Karigari Admin
            Dashboard.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'shop' })}
              className="w-full sm:w-auto px-6 py-2.5 bg-accent text-champagne border border-accent text-xs font-medium tracking-[0.04em] hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Return to Storefront
            </button>
            <button
              type="button"
              onClick={() => {
                onSignOut()
                  .then(() => onSignIn())
                  .catch(() => {});
              }}
              className="w-full sm:w-auto px-6 py-2.5 border border-hairline bg-canvas text-xs font-medium text-ink hover:border-ink transition-colors cursor-pointer"
            >
              Switch Account
            </button>
          </div>
        </div>
      </main>
    );
  }

  return <AdminWorkspace {...props} user={user} />;
}

function AdminWorkspace({
  products,
  vendors,
  localOrders,
  user,
  fromFirestore,
  onSignOut,
  onRefreshCatalog,
  onProductsChange,
  onAddVendor,
  onOrderStatusChange,
  onNavigate,
}: Omit<AdminDashboardViewProps, 'user' | 'authReady' | 'onSignIn'> & { user: User }) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [orders, setOrders] = useState<OrderRecord[]>(localOrders);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [stripeConfig, setStripeConfig] = useState<StripeReadiness | null>(null);
  const [stripeLoading, setStripeLoading] = useState(false);

  const [notice, setNotice] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [orderQuery, setOrderQuery] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const [invQuery, setInvQuery] = useState('');
  const [invCategory, setInvCategory] = useState<'All' | CraftCategory>('All');

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formSku, setFormSku] = useState('KG-NEW-001');
  const [formName, setFormName] = useState('');
  const [formVendorId, setFormVendorId] = useState(vendors[0]?.id || 'marrow-kiln');
  const [formCategory, setFormCategory] = useState<CraftCategory>('Ceramics');
  const [formPrice, setFormPrice] = useState('14500');
  const [formStock, setFormStock] = useState('6');
  const [formMaterials, setFormMaterials] = useState(
    'High-fire stoneware, natural matte ash glaze',
  );
  const [formDescription, setFormDescription] = useState(
    'Small-batch handmade edition finished by hand in the studio workshop.',
  );
  const [formWidth, setFormWidth] = useState('22');
  const [formDepth, setFormDepth] = useState('18');
  const [formHeight, setFormHeight] = useState('28');
  const [formWeight, setFormWeight] = useState('1.8');
  const [formModelType, setFormModelType] = useState<ModelType>('vase');
  const [savingProduct, setSavingProduct] = useState(false);

  // Studio modal state
  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [vName, setVName] = useState('');
  const [vCraft, setVCraft] = useState('');
  const [vLocation, setVLocation] = useState('');
  const [vFoundedYear, setVFoundedYear] = useState(String(new Date().getFullYear()));
  const [vMonogram, setVMonogram] = useState('');
  const [vSpecialty, setVSpecialty] = useState('');
  const [vLeadTime, setVLeadTime] = useState('2–3 weeks');
  const [vBio, setVBio] = useState('');
  const [vVerified, setVVerified] = useState(true);
  const [vFeatured, setVFeatured] = useState(false);
  const [savingVendor, setSavingVendor] = useState(false);

  // Load orders only inside the verified admin workspace
  useEffect(() => {
    let active = true;
    setOrdersLoading(true);
    fetchUserOrders(user)
      .then((remote) => {
        if (!active) return;
        const remoteIds = new Set(remote.map((o) => o.orderNumber));
        const merged = [
          ...remote,
          ...localOrders.filter((o) => !remoteIds.has(o.orderNumber)),
        ];
        setOrders(merged);
      })
      .catch(() => {
        if (active) setOrders(localOrders);
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, localOrders]);

  // Load live Stripe readiness when opening Overview or Settings
  useEffect(() => {
    if (section !== 'settings' && section !== 'overview') return;
    if (stripeConfig) return;
    let active = true;
    setStripeLoading(true);
    fetch('/api/stripe/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: StripeReadiness | null) => {
        if (active && data) setStripeConfig(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setStripeLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, stripeConfig]);

  // Derived metrics
  const totalUnits = useMemo(() => products.reduce((s, p) => s + p.stock, 0), [products]);
  const inventoryValuation = useMemo(
    () => products.reduce((s, p) => s + p.stock * p.price, 0),
    [products],
  );
  const grossOrderValue = useMemo(
    () => orders.reduce((s, o) => s + Number(o.total || 0), 0),
    [orders],
  );
  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 3).sort((a, b) => a.stock - b.stock),
    [products],
  );

  const categoryStats = useMemo(() => {
    const map = new Map<CraftCategory, { category: CraftCategory; value: number; skus: number }>();
    for (const p of products) {
      const entry = map.get(p.category) || { category: p.category, value: 0, skus: 0 };
      entry.value += p.stock * p.price;
      entry.skus += 1;
      map.set(p.category, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.value - a.value);
  }, [products]);

  const maxCategoryValue = useMemo(
    () => Math.max(1, ...categoryStats.map((c) => c.value)),
    [categoryStats],
  );

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderFilter !== 'all' && order.status !== orderFilter) return false;
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.buyerName.toLowerCase().includes(q) ||
        order.buyerEmail.toLowerCase().includes(q) ||
        order.city.toLowerCase().includes(q) ||
        order.summaryText.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderQuery]);

  const filteredProducts = useMemo(() => {
    const q = invQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (invCategory !== 'All' && p.category !== invCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.vendorName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, invCategory, invQuery]);

  const handleSyncCatalog = async () => {
    setSyncing(true);
    setNotice('');
    try {
      await seedStarterCatalog(user);
      await onRefreshCatalog();
      setNotice('Starter catalog and master karkhanas synced to Firestore.');
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : 'Unable to sync starter catalog.',
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleAdjustStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    onProductsChange(
      products.map((p) =>
        p.id === product.id
          ? { ...p, stock: nextStock, status: computeProductStatus(nextStock) }
          : p,
      ),
    );
    if (fromFirestore) {
      try {
        await updateProductStockInFirestore(product.id, nextStock);
        setNotice(`Updated ${product.name} stock to ${nextStock}.`);
      } catch {
        setNotice(`Updated ${product.name} locally in this session.`);
      }
    } else {
      setNotice(`Adjusted ${product.name} stock to ${nextStock} in this session.`);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    onProductsChange(products.filter((p) => p.id !== product.id));
    if (fromFirestore) {
      try {
        await deleteProductInFirestore(product.id);
        setNotice(`Removed ${product.name} from Firestore catalog.`);
      } catch {
        setNotice(`Removed ${product.name} from this session.`);
      }
    } else {
      setNotice(`Removed ${product.name} from this session.`);
    }
  };

  const handleOrderStatusUpdate = async (
    order: OrderRecord,
    nextStatus: OrderRecord['status'],
  ) => {
    if (order.status === 'delivered' || order.status === nextStatus) return;
    setUpdatingOrderId(order.id);
    setNotice('');
    try {
      if (fromFirestore && !order.id.startsWith('local-')) {
        await updateOrderStatusInFirestore(user, order.id, nextStatus);
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o)),
      );
      onOrderStatusChange(order.id, nextStatus);
      setNotice(
        `Order ${order.orderNumber} updated to ${getOrderStatusLabel(nextStatus)}.`,
      );
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Could not update order status in Firestore.',
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const openCreateProduct = () => {
    setEditingProduct(null);
    setFormSku(`KG-${String(products.length + 1).padStart(3, '0')}`);
    setFormName('');
    setFormVendorId(vendors[0]?.id || 'marrow-kiln');
    setFormCategory('Ceramics');
    setFormPrice('14500');
    setFormStock('5');
    setFormMaterials('Hand-worked natural stoneware and mineral ash glaze');
    setFormDescription(
      'Small-batch handmade edition finished by hand in the studio workshop.',
    );
    setFormWidth('22');
    setFormDepth('18');
    setFormHeight('28');
    setFormWeight('1.8');
    setFormModelType('vase');
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setFormSku(product.sku);
    setFormName(product.name);
    setFormVendorId(product.vendorId);
    setFormCategory(product.category);
    setFormPrice(String(product.price));
    setFormStock(String(product.stock));
    setFormMaterials(product.materials);
    setFormDescription(product.description);
    setFormWidth(String(product.widthCm));
    setFormDepth(String(product.depthCm));
    setFormHeight(String(product.heightCm));
    setFormWeight(String(product.weightKg));
    setFormModelType(product.modelType);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setNotice('');
    const chosenVendor = vendors.find((v) => v.id === formVendorId) || vendors[0];
    const parsedPrice = Math.max(1, Number(formPrice) || 100);
    const parsedStock = Math.max(0, Math.floor(Number(formStock) || 0));

    try {
      if (editingProduct) {
        const patch: Partial<Product> = {
          sku: formSku.toUpperCase(),
          name: formName.trim(),
          category: formCategory,
          price: parsedPrice,
          stock: parsedStock,
          materials: formMaterials.trim(),
          description: formDescription.trim(),
          widthCm: Math.max(1, Number(formWidth) || 20),
          depthCm: Math.max(1, Number(formDepth) || 20),
          heightCm: Math.max(1, Number(formHeight) || 25),
          weightKg: Math.max(0.1, Number(formWeight) || 1.5),
          status: computeProductStatus(parsedStock),
        };
        if (fromFirestore) {
          const saved = await updateProductInFirestore(editingProduct, patch);
          onProductsChange(products.map((p) => (p.id === saved.id ? saved : p)));
          setNotice(`Saved changes to ${saved.name}.`);
        } else {
          onProductsChange(
            products.map((p) =>
              p.id === editingProduct.id ? { ...p, ...patch } : p,
            ),
          );
          setNotice(`Updated ${formName.trim()} in this session.`);
        }
      } else {
        const draft: Omit<
          Product,
          'id' | 'ownerId' | 'rating' | 'reviewCount' | 'status'
        > = {
          sku: formSku.toUpperCase(),
          vendorId: chosenVendor?.id || 'marrow-kiln',
          vendorName: chosenVendor?.name || 'Kumhar Ghar',
          name: formName.trim(),
          category: formCategory,
          price: parsedPrice,
          stock: parsedStock,
          description: formDescription.trim(),
          materials: formMaterials.trim(),
          weightKg: Math.max(0.1, Number(formWeight) || 1.5),
          widthCm: Math.max(1, Number(formWidth) || 20),
          depthCm: Math.max(1, Number(formDepth) || 20),
          heightCm: Math.max(1, Number(formHeight) || 25),
          finishes: ['Ash Ivory', 'Charcoal Slate'],
          imageUrl: '',
          modelType: formModelType,
          featured: true,
        };
        if (fromFirestore) {
          const created = await createProductInFirestore(user, draft);
          onProductsChange([created, ...products]);
          setNotice(`Added ${created.name} to Firestore inventory.`);
        } else {
          const localProduct: Product = {
            ...draft,
            id: `local-${Date.now().toString(36)}`,
            ownerId: user.uid,
            rating: 5,
            reviewCount: 0,
            status: computeProductStatus(parsedStock),
          };
          onProductsChange([localProduct, ...products]);
          setNotice(`Added ${localProduct.name} locally.`);
        }
      }
      setProductModalOpen(false);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save piece.');
    } finally {
      setSavingProduct(false);
    }
  };

  const openCreateVendor = () => {
    setVName('');
    setVCraft('');
    setVLocation('');
    setVFoundedYear(String(new Date().getFullYear()));
    setVMonogram('');
    setVSpecialty('');
    setVLeadTime('2–3 weeks');
    setVBio('');
    setVVerified(true);
    setVFeatured(false);
    setVendorModalOpen(true);
  };

  const handleSaveVendor = async (e: FormEvent) => {
    e.preventDefault();
    setSavingVendor(true);
    setNotice('');
    try {
      const input = {
        name: vName.trim(),
        craft: vCraft.trim(),
        location: vLocation.trim(),
        foundedYear: Math.max(1800, Math.min(2030, Number(vFoundedYear) || 2024)),
        monogram: (vMonogram.trim() || vName.trim().slice(0, 2)).toUpperCase().slice(0, 4),
        specialty: vSpecialty.trim(),
        leadTime: vLeadTime.trim(),
        bio: vBio.trim(),
        verified: vVerified,
        featured: vFeatured,
      };
      if (fromFirestore) {
        const created = await createVendorInFirestore(user, input);
        onAddVendor(created);
        setNotice(`Added ${created.name} to Firestore karkhanas.`);
      } else {
        const localVendor: Vendor = {
          ...input,
          id: `local-vendor-${Date.now().toString(36)}`,
          ownerId: user.uid,
          rating: 5,
          reviewCount: 0,
        };
        onAddVendor(localVendor);
        setNotice(`Added ${localVendor.name} in this session.`);
      }
      setVendorModalOpen(false);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to add studio.');
    } finally {
      setSavingVendor(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['SKU', 'Name', 'Studio', 'Category', 'Price INR', 'Stock', 'Status'];
    const rows = products.map((p) => [
      p.sku,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.vendorName.replace(/"/g, '""')}"`,
      p.category,
      String(Math.round(p.price)),
      String(p.stock),
      getStatusLabel(p.status),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'karigari-inventory.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const sectionMeta: Record<AdminSection, { title: string; subtitle: string }> = {
    overview: {
      title: 'House Overview',
      subtitle: 'Valuation, fulfillment pulse, and low-stock priorities.',
    },
    orders: {
      title: 'Orders & Fulfillment',
      subtitle: 'Review customer orders and advance dispatch milestones.',
    },
    inventory: {
      title: 'Stock Ledger',
      subtitle: 'Manage handmade editions, INR pricing, and workshop stock.',
    },
    karkhanas: {
      title: 'Partner Karkhanas',
      subtitle: 'Directory of heritage studios represented by Karigari.',
    },
    settings: {
      title: 'Administration & Payments',
      subtitle: 'Verified administrator access, Stripe readiness, and catalog sync.',
    },
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="flex flex-col lg:flex-row border border-hairline bg-surface min-h-[76vh]">
        {/* Sidebar Navigation (Desktop 240px, Mobile horizontal scroll strip) */}
        <aside className="lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-hairline bg-canvas flex flex-col">
          <div className="px-5 py-6 border-b border-hairline hidden lg:block">
            <p className="text-[11px] font-medium tracking-[0.08em] text-brass-text">
              Karigari House
            </p>
            <p className="font-display text-2xl font-medium text-ink leading-tight mt-0.5">
              Admin Console
            </p>
          </div>

          <nav
            aria-label="Admin sections"
            className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible p-2 lg:p-3 gap-1"
          >
            {NAV_SECTIONS.map(({ id, label, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium tracking-[0.02em] whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-accent text-champagne'
                      : 'text-ink-muted hover:text-ink hover:bg-mineral/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                  {id === 'orders' && orders.length > 0 && (
                    <span
                      className={`ml-auto font-mono text-[11px] tabular-nums ${
                        active ? 'text-champagne/80' : 'text-ink-muted'
                      }`}
                    >
                      {orders.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:flex flex-col gap-3 mt-auto p-5 border-t border-hairline text-xs">
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className="w-4 h-4 text-brass-text shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-medium text-ink truncate">
                  {user.displayName || 'Administrator'}
                </p>
                <p className="text-[11px] text-ink-muted truncate">{user.email}</p>
                <p className="text-[11px] text-forest mt-0.5">Verified Admin</p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-hairline/70">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop' })}
                className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Storefront</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSignOut().catch(() => {});
                }}
                className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-danger cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace Panel */}
        <section className="flex-1 min-w-0 p-6 lg:p-10">
          {/* Header & Primary Actions */}
          <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-hairline mb-8">
            <div>
              <p className="text-[11px] tracking-[0.06em] text-ink-muted mb-1">
                Karigari / Admin / {NAV_SECTIONS.find((n) => n.id === section)?.label}
              </p>
              <h1 className="font-display text-3xl lg:text-4xl font-medium text-ink leading-tight">
                {sectionMeta[section].title}
              </h1>
              <p className="text-sm text-ink-muted mt-1">
                {sectionMeta[section].subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {(section === 'overview' || section === 'inventory') && (
                <>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-2 px-4 py-2 border border-hairline bg-canvas text-xs font-medium text-ink hover:border-ink cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateProduct}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-champagne text-xs font-medium hover:bg-accent-hover cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Piece</span>
                  </button>
                </>
              )}

              {section === 'karkhanas' && (
                <button
                  type="button"
                  onClick={openCreateVendor}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-champagne text-xs font-medium hover:bg-accent-hover cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Studio</span>
                </button>
              )}

              {section === 'settings' && !fromFirestore && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => {
                    handleSyncCatalog().catch(() => {});
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-champagne text-xs font-medium hover:bg-accent-hover cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{syncing ? 'Syncing...' : 'Sync Starter Catalog'}</span>
                </button>
              )}
            </div>
          </header>

          {notice && (
            <div className="mb-6 px-4 py-3 bg-canvas border border-hairline text-xs text-ink flex items-center justify-between gap-4">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice('')}
                aria-label="Dismiss notice"
                className="text-ink-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {section === 'overview' && (
            <div className="space-y-10">
              {/* 4-column flat hairline-divided KPI Strip */}
              <div className="grid grid-cols-2 xl:grid-cols-4 border border-hairline divide-y xl:divide-y-0 divide-x divide-hairline bg-canvas">
                <div className="p-5">
                  <p className="text-xs text-ink-muted">Gross Order Value</p>
                  <p className="font-mono text-2xl text-ink tabular-nums mt-1.5">
                    {formatCurrency(grossOrderValue)}
                  </p>
                  <p className="text-[11px] text-ink-muted mt-1">
                    {orders.length} {orders.length === 1 ? 'order' : 'orders'} recorded
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-ink-muted">Inventory Valuation</p>
                  <p className="font-mono text-2xl text-ink tabular-nums mt-1.5">
                    {formatCurrency(inventoryValuation)}
                  </p>
                  <p className="text-[11px] text-ink-muted mt-1">
                    {products.length} catalog SKUs
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-ink-muted">Units on Hand</p>
                  <p className="font-mono text-2xl text-ink tabular-nums mt-1.5">
                    {totalUnits}
                  </p>
                  <p className="text-[11px] text-ink-muted mt-1">
                    Across {vendors.length} karkhanas
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-ink-muted">Low Stock Alerts</p>
                  <p className="font-mono text-2xl text-amber-text tabular-nums mt-1.5">
                    {lowStockProducts.length}
                  </p>
                  <p className="text-[11px] text-ink-muted mt-1">
                    3 units or fewer remaining
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                {/* Inline SVG Category Valuation Chart */}
                <div className="xl:col-span-7 border border-hairline p-6 bg-canvas">
                  <div className="flex items-baseline justify-between mb-6">
                    <h2 className="font-display text-2xl text-ink">
                      Valuation by Craft Category
                    </h2>
                    <span className="text-[11px] font-mono text-ink-muted">INR</span>
                  </div>
                  {categoryStats.length === 0 ? (
                    <p className="text-sm text-ink-muted py-10 text-center">
                      No catalog items yet.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {categoryStats.map((cat) => {
                        const pct = Math.max(4, Math.round((cat.value / maxCategoryValue) * 100));
                        return (
                          <div key={cat.category}>
                            <div className="flex items-baseline justify-between text-xs mb-1.5">
                              <span className="font-medium text-ink">
                                {cat.category}
                                <span className="ml-2 text-[11px] font-normal text-ink-muted">
                                  ({cat.skus} {cat.skus === 1 ? 'SKU' : 'SKUs'})
                                </span>
                              </span>
                              <span className="font-mono tabular-nums text-ink">
                                {formatCurrency(cat.value)}
                              </span>
                            </div>
                            <svg
                              viewBox="0 0 100 3"
                              preserveAspectRatio="none"
                              className="w-full h-2 block"
                              role="img"
                              aria-label={`${cat.category} valuation ${formatCurrency(cat.value)}`}
                            >
                              <rect x="0" y="0" width="100" height="3" fill="#EAE2D6" />
                              <rect x="0" y="0" width={pct} height="3" fill="#9C7A3C" />
                            </svg>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Low Stock Action Queue */}
                <div className="xl:col-span-5 border border-hairline p-6 bg-canvas flex flex-col">
                  <div className="flex items-baseline justify-between mb-5">
                    <h2 className="font-display text-2xl text-ink">
                      Restock Queue
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('inventory')}
                      className="text-[11px] text-brass-text hover:text-ink underline underline-offset-4 cursor-pointer"
                    >
                      Open ledger
                    </button>
                  </div>
                  {lowStockProducts.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                      <CheckCircle2
                        className="w-6 h-6 text-forest mb-2"
                        aria-hidden="true"
                      />
                      <p className="text-sm font-medium text-ink">
                        All editions well stocked
                      </p>
                      <p className="text-xs text-ink-muted mt-1">
                        Every piece currently has more than 3 units available.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-hairline">
                      {lowStockProducts.slice(0, 5).map((item) => (
                        <li
                          key={item.id}
                          className="py-3.5 flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-ink-muted font-mono">
                              {item.sku} &middot;{' '}
                              <span
                                className={
                                  item.stock === 0 ? 'text-danger' : 'text-amber-text'
                                }
                              >
                                {item.stock} left
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              handleAdjustStock(item, 5).catch(() => {});
                            }}
                            className="px-3 py-1.5 border border-hairline bg-surface text-[11px] font-medium text-ink hover:border-brass hover:text-brass-text whitespace-nowrap cursor-pointer shrink-0"
                          >
                            +5 Restock
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Recent Orders Preview */}
              <div className="border border-hairline bg-canvas">
                <div className="px-6 py-4 border-b border-hairline flex items-baseline justify-between">
                  <h2 className="font-display text-2xl text-ink">Recent Orders</h2>
                  <button
                    type="button"
                    onClick={() => setSection('orders')}
                    className="text-[11px] text-brass-text hover:text-ink underline underline-offset-4 cursor-pointer"
                  >
                    View all orders
                  </button>
                </div>
                {ordersLoading ? (
                  <p className="py-10 text-center text-xs text-ink-muted">
                    Loading order ledger...
                  </p>
                ) : orders.length === 0 ? (
                  <p className="py-12 text-center text-sm text-ink-muted">
                    No customer orders recorded yet. Completed checkouts will appear
                    here automatically.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[640px]">
                      <thead>
                        <tr className="border-b border-hairline text-xs text-ink-muted">
                          <th className="py-3 px-6 font-medium">Order</th>
                          <th className="py-3 px-4 font-medium">Buyer</th>
                          <th className="py-3 px-4 font-medium">Destination</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-6 font-medium text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline text-sm">
                        {orders.slice(0, 5).map((order) => (
                          <tr key={order.id} className="hover:bg-surface/70">
                            <td className="py-3.5 px-6 font-mono text-xs text-ink whitespace-nowrap">
                              {order.orderNumber}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-ink">
                              {order.buyerName}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-ink-muted">
                              {order.city}, {order.country}
                            </td>
                            <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 border text-[11px] font-medium ${getOrderStatusStyle(
                                  order.status,
                                )}`}
                              >
                                {getOrderStatusLabel(order.status)}
                              </span>
                            </td>
                            <td className="py-3.5 px-6 font-mono tabular-nums text-right text-ink">
                              {formatCurrency(order.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ORDERS TAB */}
          {section === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'confirmed', 'preparing', 'shipped', 'delivered'] as OrderFilter[]).map(
                    (status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setOrderFilter(status)}
                        className={`px-3 py-1.5 text-xs font-medium border cursor-pointer capitalize ${
                          orderFilter === status
                            ? 'bg-accent text-champagne border-accent'
                            : 'bg-canvas text-ink-muted border-hairline hover:text-ink'
                        }`}
                      >
                        {status}
                      </button>
                    ),
                  )}
                </div>

                <div className="relative w-full md:w-72">
                  <Search
                    className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={orderQuery}
                    onChange={(e) => setOrderQuery(e.target.value)}
                    placeholder="Search order ID, buyer, city..."
                    aria-label="Search orders"
                    className="w-full pl-9 pr-3 py-2 border border-hairline bg-canvas text-xs text-ink focus:outline-none focus:border-ink"
                  />
                </div>
              </div>

              <div className="border border-hairline bg-canvas overflow-x-auto">
                {ordersLoading ? (
                  <p className="py-16 text-center text-xs text-ink-muted">
                    Loading orders...
                  </p>
                ) : filteredOrders.length === 0 ? (
                  <div className="py-16 px-6 text-center">
                    <p className="font-display text-2xl text-ink mb-2">
                      {orders.length === 0 ? 'No orders yet' : 'No matching orders'}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {orders.length === 0
                        ? 'Completed Stripe checkouts will appear here for dispatch management.'
                        : 'Try adjusting your search query or status filter.'}
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse min-w-[880px]">
                    <thead>
                      <tr className="border-b border-hairline text-xs text-ink-muted">
                        <th className="py-3.5 px-4 font-medium">Order</th>
                        <th className="py-3.5 px-4 font-medium">Date</th>
                        <th className="py-3.5 px-4 font-medium">Buyer</th>
                        <th className="py-3.5 px-4 font-medium">Destination</th>
                        <th className="py-3.5 px-4 font-medium">Items</th>
                        <th className="py-3.5 px-4 font-medium">Payment</th>
                        <th className="py-3.5 px-4 font-medium text-right">Total</th>
                        <th className="py-3.5 px-4 font-medium">Fulfillment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline text-sm">
                      {filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-surface/70">
                          <td className="py-4 px-4 font-mono text-xs text-ink whitespace-nowrap">
                            {order.orderNumber}
                          </td>
                          <td className="py-4 px-4 text-xs text-ink-muted whitespace-nowrap">
                            {order.displayDate || 'Today'}
                          </td>
                          <td className="py-4 px-4">
                            <p className="text-xs font-medium text-ink">
                              {order.buyerName}
                            </p>
                            <p className="text-[11px] text-ink-muted truncate max-w-[160px]">
                              {order.buyerEmail}
                            </p>
                          </td>
                          <td className="py-4 px-4 text-xs text-ink-muted whitespace-nowrap">
                            {order.city}, {order.country}
                          </td>
                          <td className="py-4 px-4 text-xs text-ink-muted max-w-[180px] truncate">
                            {order.summaryText}
                          </td>
                          <td className="py-4 px-4 text-xs text-ink-muted whitespace-nowrap">
                            {order.paymentProvider === 'stripe_live'
                              ? 'Stripe Live'
                              : 'Stripe Preview'}
                          </td>
                          <td className="py-4 px-4 font-mono tabular-nums text-right text-ink whitespace-nowrap">
                            {formatCurrency(order.total)}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            {order.status === 'delivered' ? (
                              <span
                                className={`inline-block px-2.5 py-1 border text-[11px] font-medium ${getOrderStatusStyle(
                                  order.status,
                                )}`}
                              >
                                Delivered
                              </span>
                            ) : (
                              <select
                                aria-label={`Update status for ${order.orderNumber}`}
                                disabled={updatingOrderId === order.id}
                                value={order.status}
                                onChange={(e) => {
                                  handleOrderStatusUpdate(
                                    order,
                                    e.target.value as OrderRecord['status'],
                                  ).catch(() => {});
                                }}
                                className={`px-2.5 py-1 border text-[11px] font-medium cursor-pointer disabled:opacity-60 ${getOrderStatusStyle(
                                  order.status,
                                )}`}
                              >
                                {ORDER_STATUSES.map((st) => (
                                  <option key={st.value} value={st.value}>
                                    {st.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* INVENTORY TAB */}
          {section === 'inventory' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['All', ...CATEGORIES] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setInvCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                        invCategory === cat
                          ? 'bg-accent text-champagne border-accent'
                          : 'bg-canvas text-ink-muted border-hairline hover:text-ink'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-64">
                  <Search
                    className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={invQuery}
                    onChange={(e) => setInvQuery(e.target.value)}
                    placeholder="Search SKU, piece, studio..."
                    aria-label="Search inventory"
                    className="w-full pl-9 pr-3 py-2 border border-hairline bg-canvas text-xs text-ink focus:outline-none focus:border-ink"
                  />
                </div>
              </div>

              <div className="border border-hairline bg-canvas overflow-x-auto">
                {filteredProducts.length === 0 ? (
                  <p className="py-14 text-center text-sm text-ink-muted">
                    No pieces match your current filter.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-hairline text-xs text-ink-muted">
                        <th className="py-3.5 px-4 font-medium">SKU</th>
                        <th className="py-3.5 px-4 font-medium">Piece</th>
                        <th className="py-3.5 px-4 font-medium">Studio</th>
                        <th className="py-3.5 px-4 font-medium">Category</th>
                        <th className="py-3.5 px-4 font-medium text-right">Price</th>
                        <th className="py-3.5 px-4 font-medium text-center">Stock</th>
                        <th className="py-3.5 px-4 font-medium">Status</th>
                        <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline text-sm">
                      {filteredProducts.map((product) => (
                        <tr
                          key={product.id}
                          className="hover:bg-surface/70 transition-colors"
                        >
                          <td className="py-4 px-4 font-mono text-xs text-ink-muted whitespace-nowrap">
                            {product.sku}
                          </td>
                          <td className="py-4 px-4 font-medium text-ink">
                            {product.name}
                          </td>
                          <td className="py-4 px-4 text-ink-muted text-xs">
                            {product.vendorName}
                          </td>
                          <td className="py-4 px-4 text-ink-muted text-xs">
                            {product.category}
                          </td>
                          <td className="py-4 px-4 font-mono tabular-nums text-right text-ink">
                            {formatCurrency(product.price)}
                          </td>
                          <td className="py-4 px-4">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                aria-label={`Decrease stock for ${product.name}`}
                                onClick={() => {
                                  handleAdjustStock(product, -1).catch(() => {});
                                }}
                                className="w-7 h-7 border border-hairline bg-surface inline-flex items-center justify-center text-ink-muted hover:text-ink hover:border-ink cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-mono tabular-nums w-7 text-center text-ink">
                                {product.stock}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase stock for ${product.name}`}
                                onClick={() => {
                                  handleAdjustStock(product, 1).catch(() => {});
                                }}
                                className="w-7 h-7 border border-hairline bg-surface inline-flex items-center justify-center text-ink-muted hover:text-ink hover:border-ink cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-xs whitespace-nowrap">
                            <span
                              className={
                                product.stock <= 0
                                  ? 'text-danger font-medium'
                                  : product.stock <= 3
                                    ? 'text-amber-text font-medium'
                                    : 'text-forest font-medium'
                              }
                            >
                              {getStatusLabel(product.status)}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              aria-label={`Edit ${product.name}`}
                              onClick={() => openEditProduct(product)}
                              className="p-1.5 text-ink-muted hover:text-ink cursor-pointer mr-1"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${product.name}`}
                              onClick={() => {
                                handleDeleteProduct(product).catch(() => {});
                              }}
                              className="p-1.5 text-ink-muted hover:text-danger cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* KARKHANAS TAB */}
          {section === 'karkhanas' && (
            <div className="border border-hairline bg-canvas overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-hairline text-xs text-ink-muted">
                    <th className="py-3.5 px-4 font-medium">Monogram</th>
                    <th className="py-3.5 px-4 font-medium">Studio</th>
                    <th className="py-3.5 px-4 font-medium">Craft</th>
                    <th className="py-3.5 px-4 font-medium">Location</th>
                    <th className="py-3.5 px-4 font-medium text-right">Editions</th>
                    <th className="py-3.5 px-4 font-medium text-right">Rating</th>
                    <th className="py-3.5 px-4 font-medium">Lead Time</th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline text-sm">
                  {vendors.map((vendor) => {
                    const editionCount = products.filter(
                      (p) => p.vendorId === vendor.id,
                    ).length;
                    return (
                      <tr key={vendor.id} className="hover:bg-surface/70">
                        <td className="py-4 px-4">
                          <span className="inline-flex w-9 h-9 items-center justify-center border border-hairline bg-surface font-display text-sm font-medium text-ink">
                            {vendor.monogram}
                          </span>
                        </td>
                        <td className="py-4 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate({ view: 'makers', vendorId: vendor.id })
                            }
                            className="font-medium text-ink hover:text-brass-text cursor-pointer text-left"
                          >
                            {vendor.name}
                          </button>
                          <p className="text-[11px] text-ink-muted">
                            Est. {vendor.foundedYear}
                          </p>
                        </td>
                        <td className="py-4 px-4 text-xs text-ink-muted">
                          {vendor.craft}
                        </td>
                        <td className="py-4 px-4 text-xs text-ink-muted">
                          {vendor.location}
                        </td>
                        <td className="py-4 px-4 font-mono tabular-nums text-right text-xs text-ink">
                          {editionCount}
                        </td>
                        <td className="py-4 px-4 font-mono tabular-nums text-right text-xs text-ink">
                          {vendor.rating.toFixed(1)}
                        </td>
                        <td className="py-4 px-4 text-xs text-ink-muted whitespace-nowrap">
                          {vendor.leadTime}
                        </td>
                        <td className="py-4 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              vendor.verified
                                ? 'text-forest font-medium'
                                : 'text-ink-muted font-medium'
                            }
                          >
                            {vendor.verified ? 'Verified' : 'Standard'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* SETTINGS TAB */}
          {section === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-hairline bg-canvas p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-hairline pb-3">
                  <h2 className="font-display text-2xl text-ink">
                    Administrator Account
                  </h2>
                  <span className="text-[11px] font-medium text-forest border border-forest/30 bg-forest/5 px-2 py-0.5">
                    Verified Admin
                  </span>
                </div>
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted text-xs">Name</dt>
                    <dd className="text-ink font-medium text-xs text-right">
                      {user.displayName || 'Administrator'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted text-xs">Email</dt>
                    <dd className="text-ink font-mono text-xs text-right">
                      {user.email}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted text-xs">Catalog Source</dt>
                    <dd className="text-ink text-xs text-right">
                      {fromFirestore ? 'Firestore Live' : 'Starter Seed (Local)'}
                    </dd>
                  </div>
                </dl>
                <div className="pt-2 flex flex-wrap gap-3">
                  {!fromFirestore && (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => {
                        handleSyncCatalog().catch(() => {});
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-champagne text-xs font-medium hover:bg-accent-hover cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{syncing ? 'Syncing...' : 'Sync Starter Catalog'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut().catch(() => {});
                    }}
                    className="px-4 py-2 border border-hairline bg-surface text-xs font-medium text-ink hover:border-danger hover:text-danger cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              </div>

              <div className="border border-hairline bg-canvas p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-hairline pb-3">
                  <h2 className="font-display text-2xl text-ink">
                    Stripe Payment Readiness
                  </h2>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 border ${
                      stripeConfig?.liveMode
                        ? 'text-forest border-forest/30 bg-forest/5'
                        : 'text-amber-text border-amber-text/30 bg-amber-text/5'
                    }`}
                  >
                    {stripeLoading
                      ? 'Checking...'
                      : stripeConfig?.liveMode
                        ? 'Live'
                        : 'Preview'}
                  </span>
                </div>
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted text-xs">Settlement Currency</dt>
                    <dd className="text-ink font-mono text-xs">INR (₹)</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted text-xs">Publishable Key</dt>
                    <dd className="text-ink text-xs">
                      {stripeConfig?.publishableKeyPresent
                        ? 'Configured'
                        : 'Not set'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted text-xs">Webhook Signature</dt>
                    <dd className="text-ink text-xs">
                      {stripeConfig?.webhookConfigured ? 'Configured' : 'Not set'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted text-xs">
                      Free Insured Shipping
                    </dt>
                    <dd className="text-ink font-mono tabular-nums text-xs">
                      {formatCurrency(stripeConfig?.freeShippingThreshold ?? 25000)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted text-xs">Standard Shipping</dt>
                    <dd className="text-ink font-mono tabular-nums text-xs">
                      {formatCurrency(stripeConfig?.standardShippingCost ?? 950)}
                    </dd>
                  </div>
                </dl>
                <p className="text-[11px] text-ink-muted leading-relaxed pt-2 border-t border-hairline/70">
                  Stripe secrets are read strictly from server environment variables
                  and are never exposed or edited in the browser.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Piece Modal */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="bg-surface border border-hairline w-full max-w-xl max-h-[90vh] overflow-y-auto p-8 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <h2 className="font-display text-2xl text-ink">
                {editingProduct ? 'Edit Piece' : 'Add Handmade Piece'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Close modal"
                className="p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-ink-muted mb-1">SKU</label>
                <input
                  required
                  value={formSku}
                  onChange={(e) => setFormSku(e.target.value)}
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">Karkhana</label>
                <select
                  value={formVendorId}
                  disabled={Boolean(editingProduct)}
                  onChange={(e) => setFormVendorId(e.target.value)}
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm disabled:opacity-60"
                >
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-ink-muted mb-1">Piece Title</label>
              <input
                required
                minLength={2}
                maxLength={100}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Hand-thrown Fluted Pitcher"
                className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-ink-muted mb-1">Category</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as CraftCategory)}
                  className="w-full px-2.5 py-2 border border-hairline bg-canvas text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">
                  Price (INR ₹)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="1"
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  className="w-full px-2.5 py-2 border border-hairline bg-canvas text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">Stock</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={10000}
                  value={formStock}
                  onChange={(e) => setFormStock(e.target.value)}
                  className="w-full px-2.5 py-2 border border-hairline bg-canvas text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">3D Shape</label>
                <select
                  value={formModelType}
                  disabled={Boolean(editingProduct)}
                  onChange={(e) => setFormModelType(e.target.value as ModelType)}
                  className="w-full px-2 py-2 border border-hairline bg-canvas text-sm disabled:opacity-60"
                >
                  {MODEL_TYPES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-ink-muted mb-1">W (cm)</label>
                <input
                  type="number"
                  min={1}
                  value={formWidth}
                  onChange={(e) => setFormWidth(e.target.value)}
                  className="w-full px-2 py-2 border border-hairline bg-canvas text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">D (cm)</label>
                <input
                  type="number"
                  min={1}
                  value={formDepth}
                  onChange={(e) => setFormDepth(e.target.value)}
                  className="w-full px-2 py-2 border border-hairline bg-canvas text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">H (cm)</label>
                <input
                  type="number"
                  min={1}
                  value={formHeight}
                  onChange={(e) => setFormHeight(e.target.value)}
                  className="w-full px-2 py-2 border border-hairline bg-canvas text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">kg</label>
                <input
                  type="number"
                  step="0.1"
                  min={0.1}
                  value={formWeight}
                  onChange={(e) => setFormWeight(e.target.value)}
                  className="w-full px-2 py-2 border border-hairline bg-canvas text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-ink-muted mb-1">Materials</label>
              <input
                required
                value={formMaterials}
                onChange={(e) => setFormMaterials(e.target.value)}
                className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-ink-muted mb-1">Description</label>
              <textarea
                rows={3}
                required
                minLength={10}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="w-full px-3 py-2 border border-hairline bg-canvas text-sm resize-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="px-5 py-2.5 bg-accent text-champagne text-xs font-medium hover:bg-accent-hover cursor-pointer disabled:opacity-60"
              >
                {savingProduct
                  ? 'Saving...'
                  : editingProduct
                    ? 'Save Changes'
                    : 'Add to Catalog'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Partner Karkhana Modal */}
      {vendorModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveVendor}
            className="bg-surface border border-hairline w-full max-w-lg max-h-[90vh] overflow-y-auto p-8 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <h2 className="font-display text-2xl text-ink">
                Add Partner Karkhana
              </h2>
              <button
                type="button"
                onClick={() => setVendorModalOpen(false)}
                aria-label="Close modal"
                className="p-1 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs text-ink-muted mb-1">
                  Studio Name
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  placeholder="Kutch Loom Collective"
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">
                  Monogram
                </label>
                <input
                  maxLength={4}
                  value={vMonogram}
                  onChange={(e) => setVMonogram(e.target.value.toUpperCase())}
                  placeholder="KL"
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm font-mono uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-ink-muted mb-1">
                  Craft Discipline
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={60}
                  value={vCraft}
                  onChange={(e) => setVCraft(e.target.value)}
                  placeholder="Handloom Weaving"
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">Location</label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={vLocation}
                  onChange={(e) => setVLocation(e.target.value)}
                  placeholder="Bhuj, Gujarat"
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-ink-muted mb-1">
                  Founded Year
                </label>
                <input
                  type="number"
                  required
                  min={1800}
                  max={2030}
                  value={vFoundedYear}
                  onChange={(e) => setVFoundedYear(e.target.value)}
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">
                  Lead Time
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={40}
                  value={vLeadTime}
                  onChange={(e) => setVLeadTime(e.target.value)}
                  placeholder="2–3 weeks"
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">
                  Specialty
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={vSpecialty}
                  onChange={(e) => setVSpecialty(e.target.value)}
                  placeholder="Kala cotton throws"
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-ink-muted mb-1">
                Studio Biography
              </label>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={800}
                value={vBio}
                onChange={(e) => setVBio(e.target.value)}
                placeholder="Describe the workshop lineage, materials, and craft process."
                className="w-full px-3 py-2 border border-hairline bg-canvas text-sm resize-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-ink">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vVerified}
                  onChange={(e) => setVVerified(e.target.checked)}
                />
                <span>Verified partner karkhana</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vFeatured}
                  onChange={(e) => setVFeatured(e.target.checked)}
                />
                <span>Feature on storefront</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setVendorModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingVendor}
                className="px-5 py-2.5 bg-accent text-champagne text-xs font-medium hover:bg-accent-hover cursor-pointer disabled:opacity-60"
              >
                {savingVendor ? 'Saving...' : 'Add Karkhana'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
