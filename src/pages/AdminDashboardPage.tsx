import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Printer, Trash2, Plus, LogOut, Database } from 'lucide-react';
import type { Category, Order, Product, Review } from '../types';
import { apiFetch, formatPKR, getAdminToken, setAdminToken } from '../lib/api';
import { signInWithGoogle, signOutFirebase } from '../firebase';
import {
  checkIsFirebaseAdmin,
  deleteProductInFirestore,
  deleteReviewInFirestore,
  fetchAdminDashboardFromFirestore,
  saveProductInFirestore,
  saveSettingsInFirestore,
  seedCatalogToFirestore,
  updateOrderStatusInFirestore,
} from '../lib/firebaseStore';

interface AdminOverview {
  seeded?: boolean;
  metrics: {
    total_revenue: number;
    total_orders: number;
    pending_orders: number;
    total_customers: number;
    total_products: number;
  };
  orders: Order[];
  products: Product[];
  categories: Category[];
  customers: Array<{
    id: number | string;
    full_name: string;
    email: string;
    phone: string;
    city: string;
    order_count: number;
    total_spent: number;
  }>;
  reviews: Review[];
  messages: Array<{
    id: number | string;
    full_name: string;
    email: string;
    phone: string;
    subject: string;
    message: string;
    status: string;
    created_at: string;
  }>;
  subscribers: Array<{ id: number | string; email: string; created_at: string }>;
  settings: Record<string, string>;
}

interface AdminDashboardPageProps {
  firebaseUser?: User | null;
  fallbackSettings: Record<string, string>;
  fallbackCategories: Category[];
  fallbackProducts: Product[];
  fallbackReviews: Review[];
  onSettingsChanged: () => Promise<void>;
}

const DEFAULT_PERFUME_IMAGE =
  '/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.15_PM__1__cff3bc6e.jpeg';

export function AdminDashboardPage({
  firebaseUser,
  fallbackSettings,
  fallbackCategories,
  fallbackProducts,
  fallbackReviews,
  onSettingsChanged,
}: AdminDashboardPageProps) {
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [authed, setAuthed] = useState(Boolean(getAdminToken()));
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [showLegacyForm, setShowLegacyForm] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState<
    | 'overview'
    | 'products'
    | 'categories'
    | 'orders'
    | 'customers'
    | 'reviews'
    | 'messages'
    | 'newsletter'
    | 'settings'
  >('overview');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Product form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState(1);
  const [pBrand, setPBrand] = useState('House of Rashid');
  const [pPrice, setPPrice] = useState('');
  const [pOldPrice, setPOldPrice] = useState('');
  const [pDiscount, setPDiscount] = useState('0');
  const [pStock, setPStock] = useState('25');
  const [pGender, setPGender] = useState<'Men' | 'Women' | 'Unisex'>('Unisex');
  const [pFamily, setPFamily] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [pShort, setPShort] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pFeatured, setPFeatured] = useState(true);
  const [pImages, setPImages] = useState<string[]>([DEFAULT_PERFUME_IMAGE]);
  const [settingsDraft, setSettingsDraft] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');

  async function loadFirestoreOverview() {
    const fsOverview = await fetchAdminDashboardFromFirestore();
    const customerMap = new Map<
      string,
      {
        id: string;
        full_name: string;
        email: string;
        phone: string;
        city: string;
        order_count: number;
        total_spent: number;
      }
    >();
    for (const o of fsOverview.orders) {
      const key = o.email.toLowerCase() || o.phone;
      const existing = customerMap.get(key);
      if (existing) {
        existing.order_count += 1;
        existing.total_spent += o.total_amount;
      } else {
        customerMap.set(key, {
          id: key,
          full_name: o.full_name,
          email: o.email,
          phone: o.phone,
          city: o.city,
          order_count: 1,
          total_spent: o.total_amount,
        });
      }
    }

    const activeSettings =
      Object.keys(fsOverview.settings).length > 0 ? fsOverview.settings : fallbackSettings;
    setData({
      seeded: fsOverview.seeded,
      metrics: fsOverview.metrics,
      orders: fsOverview.orders,
      products: fsOverview.products,
      categories: fsOverview.categories,
      customers: Array.from(customerMap.values()),
      reviews: fsOverview.reviews,
      messages: fsOverview.messages,
      subscribers: fsOverview.subscribers,
      settings: activeSettings,
    });
    setSettingsDraft(activeSettings);
  }

  async function loadOverview(useFb = isFirebaseAdmin) {
    if (useFb) {
      await loadFirestoreOverview();
      return;
    }
    const res = await apiFetch<AdminOverview>('/api/admin/overview', { authKind: 'admin' });
    setData(res);
    setSettingsDraft(res.settings);
  }

  useEffect(() => {
    let ignore = false;
    async function init() {
      if (firebaseUser) {
        const fbAdmin = await checkIsFirebaseAdmin(firebaseUser);
        if (!ignore && fbAdmin) {
          setIsFirebaseAdmin(true);
          setAuthed(true);
          setNeedsSetup(false);
          await loadFirestoreOverview();
          return;
        }
      }

      if (!ignore) setIsFirebaseAdmin(false);
      const res = await apiFetch<{ needsSetup: boolean; authenticated: boolean }>(
        '/api/admin/status',
        { authKind: 'admin' }
      );
      if (!ignore) {
        setNeedsSetup(res.needsSetup);
        setAuthed(res.authenticated);
        if (res.authenticated) {
          await loadOverview(false);
        }
      }
    }
    init();
    return () => {
      ignore = true;
    };
  }, [firebaseUser]);

  async function handleGoogleAdminLogin() {
    setAuthError('');
    try {
      const user = await signInWithGoogle();
      const fbAdmin = await checkIsFirebaseAdmin(user);
      if (!fbAdmin) {
        setAuthError(
          `Signed in as ${user.email}, which is not listed as a Firebase store administrator.`
        );
        return;
      }
      setIsFirebaseAdmin(true);
      setAuthed(true);
      await loadFirestoreOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Admin sign-in failed.');
    }
  }

  async function handleSeedFirestoreCatalog() {
    if (!firebaseUser) return;
    setSeeding(true);
    setNotice('');
    try {
      const [bootRes, prodRes] = await Promise.all([
        apiFetch<{
          settings: Record<string, string>;
          categories?: Category[];
          reviews: Review[];
        }>('/api/storefront/bootstrap'),
        apiFetch<{ products: Product[] }>('/api/products'),
      ]);
      await seedCatalogToFirestore({
        uid: firebaseUser.uid,
        settings: Object.keys(fallbackSettings).length > 0 ? fallbackSettings : bootRes.settings,
        categories: bootRes.categories && bootRes.categories.length > 0 ? bootRes.categories : fallbackCategories,
        products: prodRes.products.length > 0 ? prodRes.products : fallbackProducts,
        reviews: bootRes.reviews.length > 0 ? bootRes.reviews : fallbackReviews,
      });
      await loadFirestoreOverview();
      await onSettingsChanged();
      setNotice('Storefront catalog synchronized to Firestore.');
    } finally {
      setSeeding(false);
    }
  }

  async function handleSetup(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await apiFetch<{ token: string }>('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      setAdminToken(res.token);
      setNeedsSetup(false);
      setAuthed(true);
      await loadOverview(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Setup failed.');
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await apiFetch<{ token: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAdminToken(res.token);
      setAuthed(true);
      await loadOverview(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  }

  async function handleUploadImage(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) return;
    for (const file of Array.from(files)) {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result !== 'string') return;
        const uploaded = await apiFetch<{ url: string }>('/api/admin/upload', {
          method: 'POST',
          authKind: 'admin',
          body: JSON.stringify({ filename: file.name, dataUrl: reader.result }),
        });
        setPImages((prev) => [...prev, uploaded.url]);
      };
      reader.readAsDataURL(file);
    }
  }

  async function saveProduct(e: FormEvent) {
    e.preventDefault();
    if (isFirebaseAdmin) {
      const cat =
        data?.categories.find((c) => c.id === pCat) ||
        data?.categories[0] || {
          id: 1,
          name: 'Perfumes',
          slug: 'perfumes',
          description: '',
          banner_image: '',
          display_order: 1,
        };
      await saveProductInFirestore({
        existingDocId: editingDocId,
        numericId: editingId || undefined,
        category: cat,
        name: pName,
        brand: pBrand,
        price: Number(pPrice),
        old_price: pOldPrice ? Number(pOldPrice) : null,
        discount_percent: Number(pDiscount || 0),
        stock: Number(pStock || 0),
        gender: pGender,
        fragrance_family: pFamily,
        scent_notes: pNotes,
        short_description: pShort || pName,
        description: pDesc || pShort || pName,
        featured: pFeatured,
        images: pImages,
      });
    } else {
      const payload = {
        name: pName,
        category_id: pCat,
        brand: pBrand,
        price: Number(pPrice),
        old_price: pOldPrice ? Number(pOldPrice) : null,
        discount_percent: Number(pDiscount || 0),
        stock: Number(pStock || 0),
        gender: pGender,
        fragrance_family: pFamily,
        scent_notes: pNotes,
        short_description: pShort || pName,
        description: pDesc || pShort || pName,
        featured: pFeatured,
        images: pImages,
      };
      if (editingId) {
        await apiFetch(`/api/admin/products/${editingId}`, {
          method: 'PUT',
          authKind: 'admin',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          authKind: 'admin',
          body: JSON.stringify(payload),
        });
      }
    }

    setEditingId(null);
    setEditingDocId(null);
    setPName('');
    setPPrice('');
    setPOldPrice('');
    setPShort('');
    setPDesc('');
    setNotice('Product saved.');
    await loadOverview();
    await onSettingsChanged();
  }

  function startEdit(p: Product) {
    setEditingId(p.id);
    setEditingDocId(p.docId || p.slug);
    setPName(p.name);
    setPCat(p.category_id);
    setPBrand(p.brand);
    setPPrice(String(p.price));
    setPOldPrice(p.old_price ? String(p.old_price) : '');
    setPDiscount(String(p.discount_percent));
    setPStock(String(p.stock));
    setPGender(p.gender);
    setPFamily(p.fragrance_family);
    setPNotes(p.scent_notes);
    setPShort(p.short_description);
    setPDesc(p.description);
    setPFeatured(Boolean(p.featured));
    setPImages(p.images.map((i) => i.image_url));
    setTab('products');
  }

  async function deleteProduct(p: Product) {
    if (isFirebaseAdmin) {
      await deleteProductInFirestore(p.docId || p.slug);
    } else {
      await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE', authKind: 'admin' });
    }
    await loadOverview();
    await onSettingsChanged();
  }

  async function updateOrder(o: Order, order_status: string, payment_status: string) {
    if (isFirebaseAdmin && o.docId) {
      await updateOrderStatusInFirestore(o.docId, o.order_number, order_status, payment_status);
    } else {
      await apiFetch(`/api/admin/orders/${o.id}`, {
        method: 'PATCH',
        authKind: 'admin',
        body: JSON.stringify({ order_status, payment_status }),
      });
    }
    await loadOverview();
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    if (isFirebaseAdmin) {
      await saveSettingsInFirestore(settingsDraft);
    } else {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        authKind: 'admin',
        body: JSON.stringify(settingsDraft),
      });
    }
    await onSettingsChanged();
    setNotice('Website settings updated.');
  }

  if (needsSetup === null && !authed) {
    return <div className="py-16 text-center text-sm">Loading admin console...</div>;
  }

  if (!authed) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-[#130D0A]/15 p-8 space-y-5">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#4A1019]">
              House of Rashid Management
            </p>
            <h1 className="font-serif text-3xl font-semibold mt-1">Admin Portal</h1>
            <p className="text-xs text-[#130D0A]/65 mt-2 leading-relaxed">
              Sign in with your authorized administrator Google account to manage Firestore products, orders, reviews, and storefront banners.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleAdminLogin}
            className="w-full py-3.5 bg-[#C49A59] text-[#130D0A] text-xs font-semibold uppercase tracking-wider hover:bg-[#DFBA7C] transition-colors"
          >
            Sign In with Google (Admin)
          </button>

          {authError && <p className="text-xs text-red-700">{authError}</p>}

          <div className="pt-2 border-t border-[#130D0A]/10">
            <button
              type="button"
              onClick={() => setShowLegacyForm((v) => !v)}
              className="text-xs text-[#130D0A]/65 hover:text-[#4A1019] underline"
            >
              {showLegacyForm ? 'Hide Local Credentials Form' : 'Use Local Server Credentials'}
            </button>

            {showLegacyForm && (
              <form
                onSubmit={needsSetup ? handleSetup : handleLogin}
                className="space-y-3 mt-4"
              >
                {needsSetup && (
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Administrator Name"
                    className="w-full border border-[#130D0A]/20 px-3.5 py-2.5 text-sm"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Admin Email"
                  className="w-full border border-[#130D0A]/20 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 8 chars)"
                  className="w-full border border-[#130D0A]/20 px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-3 bg-[#4A1019] text-[#F7F0E6] text-xs font-semibold uppercase tracking-wider hover:bg-[#350A11]"
                >
                  {needsSetup ? 'Claim Local Admin Access' : 'Sign In Locally'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!data) return <div className="py-16 text-center text-sm">Loading dashboard...</div>;

  if (printOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10 bg-white my-8 border border-[#130D0A]/20 space-y-6">
        <div className="flex justify-between items-start border-b pb-4">
          <div>
            <h1 className="font-serif text-2xl font-bold">HOUSE OF RASHID — INVOICE</h1>
            <p className="text-xs text-[#130D0A]/65">Order #{printOrder.order_number}</p>
          </div>
          <div className="flex gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-[#4A1019] text-white text-xs uppercase"
            >
              Print Invoice
            </button>
            <button
              type="button"
              onClick={() => setPrintOrder(null)}
              className="px-4 py-2 border text-xs uppercase"
            >
              Back
            </button>
          </div>
        </div>
        <div className="text-sm space-y-1">
          <p><strong>Customer:</strong> {printOrder.full_name} ({printOrder.phone})</p>
          <p><strong>Address:</strong> {printOrder.address}, {printOrder.city}, {printOrder.province}</p>
          <p><strong>Payment:</strong> {printOrder.payment_method} ({printOrder.payment_status})</p>
        </div>
        <div className="divide-y border-t border-b">
          {printOrder.items?.map((item) => (
            <div key={item.docId || item.id} className="py-2 flex justify-between text-sm">
              <span>{item.product_name} × {item.quantity}</span>
              <span className="tabular-nums">{formatPKR(item.line_total)}</span>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-base font-bold">
          <span>Total</span>
          <span className="tabular-nums">{formatPKR(printOrder.total_amount)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#130D0A]/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#4A1019]">
            {isFirebaseAdmin ? 'Firebase Operations Suite' : 'Operations Suite'}
          </p>
          <h1 className="font-serif text-3xl font-semibold">Admin Dashboard</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {notice && <span className="text-xs text-[#4A1019] font-medium">{notice}</span>}
          {isFirebaseAdmin && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedFirestoreCatalog}
              className="px-4 py-2 bg-[#C49A59] text-[#130D0A] text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-[#DFBA7C] disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{seeding ? 'Syncing Firestore...' : data.seeded ? 'Sync Catalog to Firestore' : 'Initialize Storefront in Firestore'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              if (isFirebaseAdmin) {
                await signOutFirebase().catch(() => {});
              }
              setAdminToken(null);
              setIsFirebaseAdmin(false);
              setAuthed(false);
            }}
            className="px-4 py-2 border border-[#130D0A]/25 text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {isFirebaseAdmin && !data.seeded && (
        <div className="bg-[#130D0A] text-[#F7F0E6] border border-[#C49A59]/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.18em] text-[#C49A59]">
              First-Time Firestore Setup
            </p>
            <p className="text-sm text-[#F7F0E6]/85">
              Your Cloud Firestore database is ready. Click to publish the curated House of Rashid perfumes, watches, bags, and storefront settings to Firestore.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedFirestoreCatalog}
            className="px-5 py-2.5 bg-[#C49A59] text-[#130D0A] text-xs font-semibold uppercase tracking-wider shrink-0 hover:bg-[#DFBA7C]"
          >
            {seeding ? 'Publishing...' : 'Publish Catalog to Firestore'}
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            'overview',
            'products',
            'categories',
            'orders',
            'customers',
            'reviews',
            'messages',
            'newsletter',
            'settings',
          ] as const
        ).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider border ${
              tab === t
                ? 'bg-[#4A1019] text-[#F7F0E6] border-[#4A1019]'
                : 'bg-white text-[#130D0A] border-[#130D0A]/15'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { label: 'Total Revenue', val: formatPKR(data.metrics.total_revenue) },
              { label: 'Total Orders', val: String(data.metrics.total_orders) },
              { label: 'Pending Orders', val: String(data.metrics.pending_orders) },
              { label: 'Customers', val: String(data.metrics.total_customers) },
              { label: 'Catalog Products', val: String(data.metrics.total_products) },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-[#130D0A]/10 p-5">
                <p className="text-xs uppercase tracking-wider text-[#130D0A]/60">{kpi.label}</p>
                <p className="font-serif text-2xl font-bold mt-2 tabular-nums text-[#130D0A]">
                  {kpi.val}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#130D0A]/10 p-6">
            <h2 className="font-serif text-xl font-semibold mb-4">Recent Orders</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b text-xs uppercase text-[#130D0A]/60">
                  <tr>
                    <th className="py-2 pr-4">Order #</th>
                    <th className="py-2 pr-4">Customer</th>
                    <th className="py-2 pr-4">City</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.orders.slice(0, 6).map((o) => (
                    <tr key={o.docId || o.id}>
                      <td className="py-2.5 pr-4 font-semibold tabular-nums">{o.order_number}</td>
                      <td className="py-2.5 pr-4">{o.full_name}</td>
                      <td className="py-2.5 pr-4">{o.city}</td>
                      <td className="py-2.5 pr-4 text-[#4A1019]">{o.order_status}</td>
                      <td className="py-2.5 text-right tabular-nums font-medium">{formatPKR(o.total_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form onSubmit={saveProduct} className="lg:col-span-5 bg-white border border-[#130D0A]/10 p-6 space-y-3 h-fit">
            <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#4A1019]" />
              <span>{editingId ? 'Edit Product' : 'Add Product'}</span>
            </h2>
            <input
              type="text"
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              placeholder="Product Name"
              className="w-full border border-[#130D0A]/20 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={pCat}
                onChange={(e) => setPCat(Number(e.target.value))}
                className="border border-[#130D0A]/20 px-3 py-2 text-sm bg-white"
              >
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={pGender}
                onChange={(e) => setPGender(e.target.value as 'Men' | 'Women' | 'Unisex')}
                className="border border-[#130D0A]/20 px-3 py-2 text-sm bg-white"
              >
                <option value="Men">Men</option>
                <option value="Women">Women</option>
                <option value="Unisex">Unisex</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="number"
                required
                value={pPrice}
                onChange={(e) => setPPrice(e.target.value)}
                placeholder="Price PKR"
                className="border border-[#130D0A]/20 px-3 py-2 text-sm"
              />
              <input
                type="number"
                value={pOldPrice}
                onChange={(e) => setPOldPrice(e.target.value)}
                placeholder="Old Price"
                className="border border-[#130D0A]/20 px-3 py-2 text-sm"
              />
              <input
                type="number"
                value={pStock}
                onChange={(e) => setPStock(e.target.value)}
                placeholder="Stock"
                className="border border-[#130D0A]/20 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={pBrand}
                onChange={(e) => setPBrand(e.target.value)}
                placeholder="Brand"
                className="border border-[#130D0A]/20 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={pDiscount}
                onChange={(e) => setPDiscount(e.target.value)}
                placeholder="Discount %"
                className="border border-[#130D0A]/20 px-3 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              value={pFamily}
              onChange={(e) => setPFamily(e.target.value)}
              placeholder="Fragrance Family (e.g. Woody, Floral)"
              className="w-full border border-[#130D0A]/20 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={pNotes}
              onChange={(e) => setPNotes(e.target.value)}
              placeholder="Notes / Specs (e.g. Oud · Rose · Amber)"
              className="w-full border border-[#130D0A]/20 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={pShort}
              onChange={(e) => setPShort(e.target.value)}
              placeholder="Short Summary"
              className="w-full border border-[#130D0A]/20 px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              placeholder="Full Description"
              className="w-full border border-[#130D0A]/20 px-3 py-2 text-sm"
            />
            <div>
              <label className="block text-xs font-semibold mb-1">Upload Product Images</label>
              <input type="file" multiple accept="image/*" onChange={handleUploadImage} className="text-xs" />
              <div className="flex flex-wrap gap-2 mt-2">
                {pImages.map((url, idx) => (
                  <img key={idx} src={url} alt="" className="w-12 h-12 object-cover border" />
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} />
              <span>Feature on Homepage</span>
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#4A1019] text-[#F7F0E6] text-xs font-semibold uppercase tracking-wider"
              >
                {editingId ? 'Update Product' : 'Create Product'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setEditingDocId(null);
                  }}
                  className="px-4 py-2.5 border text-xs uppercase"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#130D0A]/10 p-6 space-y-3">
            <h2 className="font-serif text-xl font-semibold">Catalog ({data.products.length})</h2>
            <div className="divide-y">
              {data.products.map((p) => (
                <div key={p.docId || p.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={p.primary_image} alt={p.name} className="w-12 h-10 object-cover bg-[#F7F0E6]" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{p.name}</p>
                      <p className="text-xs text-[#130D0A]/60 tabular-nums">
                        {p.category_name} · {formatPKR(p.price)} · Stock {p.stock}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      className="px-3 py-1 border text-xs hover:bg-[#F7F0E6]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteProduct(p)}
                      className="p-1.5 text-[#130D0A]/60 hover:text-red-700"
                      aria-label="Delete product"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {data.categories.map((c) => (
            <div key={c.id} className="bg-white border border-[#130D0A]/10 p-6 space-y-2">
              <h3 className="font-serif text-xl font-semibold">{c.name}</h3>
              <p className="text-xs text-[#4A1019] uppercase tracking-wider">/{c.slug}</p>
              <p className="text-sm text-[#130D0A]/75">{c.description}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div className="bg-white border border-[#130D0A]/10 p-6 space-y-4">
          <h2 className="font-serif text-xl font-semibold">Order Management</h2>
          <div className="space-y-4">
            {data.orders.map((o) => (
              <div key={o.docId || o.id} className="border border-[#130D0A]/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold tabular-nums">{o.order_number} — {o.full_name}</p>
                    <p className="text-xs text-[#130D0A]/65">
                      {o.phone} · {o.address}, {o.city}, {o.province} · {o.payment_method}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={o.order_status}
                      onChange={(e) => updateOrder(o, e.target.value, o.payment_status)}
                      className="border px-2.5 py-1.5 text-xs bg-white"
                    >
                      {['Order Placed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <select
                      value={o.payment_status}
                      onChange={(e) => updateOrder(o, o.order_status, e.target.value)}
                      className="border px-2.5 py-1.5 text-xs bg-white"
                    >
                      {['Pending', 'Awaiting Verification', 'Paid', 'Refunded'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setPrintOrder(o)}
                      className="px-3 py-1.5 border text-xs inline-flex items-center gap-1 hover:bg-[#F7F0E6]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Invoice</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className="bg-white border border-[#130D0A]/10 p-6">
          <h2 className="font-serif text-xl font-semibold mb-4">Registered Customers</h2>
          <table className="w-full text-sm text-left">
            <thead className="border-b text-xs uppercase text-[#130D0A]/60">
              <tr>
                <th className="py-2">Name</th>
                <th className="py-2">Email</th>
                <th className="py-2">Phone</th>
                <th className="py-2">Orders</th>
                <th className="py-2 text-right">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.customers.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5">{c.full_name}</td>
                  <td className="py-2.5">{c.email}</td>
                  <td className="py-2.5">{c.phone}</td>
                  <td className="py-2.5 tabular-nums">{c.order_count}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatPKR(c.total_spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="bg-white border border-[#130D0A]/10 p-6 space-y-3">
          <h2 className="font-serif text-xl font-semibold">Customer Reviews</h2>
          {data.reviews.map((r) => (
            <div key={r.docId || r.id} className="border p-4 flex justify-between items-start gap-4">
              <div>
                <p className="text-sm font-semibold">{r.reviewer_name} on {r.product_name} ({r.rating}/5)</p>
                <p className="text-sm text-[#130D0A]/75 mt-1">{r.comment}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (isFirebaseAdmin && r.docId) {
                    await deleteReviewInFirestore(r.docId);
                  } else {
                    await apiFetch(`/api/admin/reviews/${r.id}`, { method: 'DELETE', authKind: 'admin' });
                  }
                  await loadOverview();
                }}
                className="text-xs text-red-700 hover:underline"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'messages' && (
        <div className="bg-white border border-[#130D0A]/10 p-6 space-y-3">
          <h2 className="font-serif text-xl font-semibold">Contact Inquiries</h2>
          {data.messages.map((m) => (
            <div key={m.id} className="border p-4 space-y-1">
              <div className="flex justify-between text-sm font-semibold">
                <span>{m.subject} — {m.full_name}</span>
                <span className="text-xs text-[#4A1019]">{m.status}</span>
              </div>
              <p className="text-xs text-[#130D0A]/60">{m.email} · {m.phone}</p>
              <p className="text-sm text-[#130D0A]/80 pt-1">{m.message}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'newsletter' && (
        <div className="bg-white border border-[#130D0A]/10 p-6 space-y-3">
          <h2 className="font-serif text-xl font-semibold">Newsletter Subscribers ({data.subscribers.length})</h2>
          <div className="divide-y text-sm">
            {data.subscribers.map((s) => (
              <div key={s.id} className="py-2 flex justify-between">
                <span>{s.email}</span>
                <span className="text-xs text-[#130D0A]/55">{s.created_at}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={saveSettings} className="bg-white border border-[#130D0A]/10 p-6 space-y-4 max-w-2xl">
          <h2 className="font-serif text-xl font-semibold">Website &amp; Banner Settings</h2>
          {Object.entries(settingsDraft).map(([key, val]) => (
            <div key={key}>
              <label className="block text-xs font-semibold uppercase tracking-wider mb-1">
                {key.replace(/_/g, ' ')}
              </label>
              <input
                type="text"
                value={val}
                onChange={(e) => setSettingsDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                className="w-full border border-[#130D0A]/20 px-3 py-2 text-sm"
              />
            </div>
          ))}
          <button
            type="submit"
            className="px-6 py-3 bg-[#4A1019] text-[#F7F0E6] text-xs font-semibold uppercase tracking-wider"
          >
            Save Settings
          </button>
        </form>
      )}
    </div>
  );
}
