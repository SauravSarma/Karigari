import { ArrowLeft, ArrowRight, MapPin, Pencil, Star, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { KARKHANA_HERITAGE } from '../data/catalog.ts';
import { isAdminUser } from '../lib/firebase.ts';
import { updateVendorBioInFirestore } from '../lib/marketplaceService.ts';
import {
  formatCurrency,
  getStatusLabel,
  type AppRoute,
  type Product,
  type Vendor,
} from '../lib/types.ts';
import { ProductMedia } from './ProductMedia.tsx';

interface MakersViewProps {
  vendors: Vendor[];
  products: Product[];
  selectedVendorId?: string;
  user: User | null;
  fromFirestore: boolean;
  onNavigate: (next: AppRoute) => void;
  onUpdateVendor: (vendor: Vendor) => void;
}

function JaaliDivider() {
  return (
    <div
      className="flex items-center justify-center gap-4 my-2"
      aria-hidden="true"
    >
      <div className="h-px flex-1 bg-hairline" />
      <svg
        viewBox="0 0 44 16"
        className="w-11 h-4 text-brass shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M22 1L29 8L22 15L15 8L22 1Z"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M11 5L14 8L11 11L8 8L11 5Z"
          stroke="currentColor"
          strokeWidth="0.9"
        />
        <path
          d="M33 5L36 8L33 11L30 8L33 5Z"
          stroke="currentColor"
          strokeWidth="0.9"
        />
        <circle cx="22" cy="8" r="1.6" fill="currentColor" />
      </svg>
      <div className="h-px flex-1 bg-hairline" />
    </div>
  );
}

function getRegionForVendor(vendor: Vendor): string {
  const mapped = KARKHANA_HERITAGE[vendor.id]?.region;
  if (mapped) return mapped;
  const parts = vendor.location.split(',');
  return (parts[parts.length - 1] || 'India').trim();
}

export function MakersView({
  vendors,
  products,
  selectedVendorId,
  user,
  fromFirestore,
  onNavigate,
  onUpdateVendor,
}: MakersViewProps) {
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<string>('All');
  const [formState, setFormState] = useState<Pick<
    Vendor,
    'name' | 'craft' | 'location' | 'bio' | 'specialty' | 'leadTime'
  > | null>(null);

  const regions = useMemo(() => {
    const unique = Array.from(new Set(vendors.map(getRegionForVendor)));
    return ['All', ...unique];
  }, [vendors]);

  const visibleVendors = useMemo(() => {
    if (selectedRegion === 'All') return vendors;
    return vendors.filter((v) => getRegionForVendor(v) === selectedRegion);
  }, [vendors, selectedRegion]);

  const selectedVendor = selectedVendorId
    ? vendors.find((v) => v.id === selectedVendorId)
    : undefined;

  if (selectedVendor) {
    const heritage = KARKHANA_HERITAGE[selectedVendor.id];
    const makerProducts = products.filter(
      (p) => p.vendorId === selectedVendor.id && p.status !== 'archived',
    );
    const canEdit =
      user && (isAdminUser(user) || selectedVendor.ownerId === user.uid);

    const openEdit = () => {
      setFormState({
        name: selectedVendor.name,
        craft: selectedVendor.craft,
        location: selectedVendor.location,
        bio: selectedVendor.bio,
        specialty: selectedVendor.specialty,
        leadTime: selectedVendor.leadTime,
      });
      setNotice('');
      setEditing(true);
    };

    const handleSave = async (e: FormEvent) => {
      e.preventDefault();
      if (!formState) return;
      const updated: Vendor = { ...selectedVendor, ...formState };
      if (fromFirestore && canEdit) {
        try {
          await updateVendorBioInFirestore(selectedVendor, formState);
          setNotice('Karkhana profile saved to database.');
        } catch {
          setNotice('Updated locally for this session.');
        }
      } else {
        setNotice('Updated locally for this session.');
      }
      onUpdateVendor(updated);
      setEditing(false);
    };

    return (
      <main className="max-w-7xl mx-auto px-6 py-10 lg:py-14">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'makers' })}
          className="inline-flex items-center gap-2 text-sm text-ink-muted hover:text-brass-text transition-colors mb-8 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>All Karkhanas</span>
        </button>

        {/* Heritage Workshop Profile Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 pb-16 border-b border-hairline items-stretch">
          <div className="lg:col-span-6">
            {heritage?.imageUrl ? (
              <div className="mat-frame shadow-atelier h-full">
                <div className="aspect-[4/3] lg:h-full lg:min-h-[380px] overflow-hidden bg-mineral">
                  <img
                    src={heritage.imageUrl}
                    alt={`${selectedVendor.name} workshop in ${selectedVendor.location}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[320px] bg-surface border border-hairline flex flex-col items-center justify-center p-10 text-center">
                <div className="w-20 h-20 bg-mineral border border-brass/50 text-accent font-display text-4xl font-semibold flex items-center justify-center mb-4">
                  {selectedVendor.monogram}
                </div>
                <p className="text-xs tracking-[0.06em] text-brass-text">
                  {selectedVendor.craft}
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <div className="flex items-center gap-3 text-xs tracking-[0.04em] text-brass-text mb-4">
                {heritage?.hindiName && (
                  <>
                    <span
                      lang={heritage.region === 'Assam' ? 'as' : 'hi'}
                      className="text-sm font-medium"
                    >
                      {heritage.hindiName}
                    </span>
                    <span aria-hidden="true" className="w-6 h-px bg-brass/70" />
                  </>
                )}
                <span>
                  {selectedVendor.verified
                    ? 'Verified Heritage Karkhana'
                    : 'Independent Workshop'}
                </span>
              </div>

              <h1 className="font-display text-4xl lg:text-5xl font-medium text-ink leading-[1.06]">
                {selectedVendor.name}
              </h1>

              <p className="text-sm text-ink-muted mt-3 inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-brass-text" aria-hidden="true" />
                <span>{selectedVendor.location}</span>
                <span aria-hidden="true" className="mx-1.5 text-hairline">
                  |
                </span>
                <span>Est. {selectedVendor.foundedYear}</span>
              </p>

              <p className="font-display text-xl lg:text-2xl text-ink leading-relaxed mt-7 max-w-xl">
                {selectedVendor.bio}
              </p>
            </div>

            <div className="mt-10 pt-6 border-t border-hairline">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-xs">
                <div>
                  <dt className="text-ink-muted">Discipline</dt>
                  <dd className="text-ink font-medium mt-0.5">
                    {selectedVendor.craft}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Specialty</dt>
                  <dd className="text-ink font-medium mt-0.5">
                    {selectedVendor.specialty}
                  </dd>
                </div>
                {heritage?.materialNote && (
                  <div>
                    <dt className="text-ink-muted">Signature Materials</dt>
                    <dd className="text-ink font-medium mt-0.5">
                      {heritage.materialNote}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-ink-muted">Collector Rating</dt>
                  <dd className="inline-flex items-center gap-1 font-mono text-ink tabular-nums mt-0.5">
                    <Star
                      className="w-3 h-3 fill-brass text-brass"
                      aria-hidden="true"
                    />
                    {selectedVendor.rating.toFixed(1)} ({selectedVendor.reviewCount}{' '}
                    reviews)
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Dispatch Lead Time</dt>
                  <dd className="text-ink font-medium mt-0.5">
                    {selectedVendor.leadTime}
                  </dd>
                </div>
              </dl>

              {notice && (
                <p className="mt-5 text-xs text-forest font-medium">{notice}</p>
              )}

              {canEdit && (
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={openEdit}
                    className="inline-flex items-center gap-2 px-4 py-2 border border-hairline bg-surface text-xs font-medium text-ink hover:border-brass transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Karkhana Profile</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="pt-14">
          <div className="flex items-baseline justify-between mb-8">
            <h2 className="font-display text-3xl font-medium text-ink">
              Works by {selectedVendor.name}
            </h2>
            <span className="text-xs text-ink-muted">
              {makerProducts.length}{' '}
              {makerProducts.length === 1 ? 'edition' : 'editions'}
            </span>
          </div>
          {makerProducts.length === 0 ? (
            <p className="text-sm text-ink-muted">
              No active editions listed right now.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-9">
              {makerProducts.map((product) => (
                <article key={product.id} className="group flex flex-col">
                  <div className="mat-frame shadow-atelier transition-colors group-hover:border-brass/60">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({ view: 'product', productId: product.id })
                      }
                      className="aspect-[4/3] w-full bg-mineral overflow-hidden cursor-pointer block text-left"
                    >
                      <ProductMedia
                        src={product.imageUrl}
                        alt={product.name}
                        modelType={product.modelType}
                        className="w-full h-full"
                      />
                    </button>
                  </div>
                  <div className="pt-4">
                    <div className="flex justify-between text-xs text-ink-muted">
                      <span>{product.category}</span>
                      <span>{getStatusLabel(product.status)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({ view: 'product', productId: product.id })
                      }
                      className="mt-1 font-display text-xl font-medium text-ink hover:text-brass-text cursor-pointer text-left"
                    >
                      {product.name}
                    </button>
                    <p className="mt-1 font-mono text-sm text-ink tabular-nums">
                      {formatCurrency(product.price)}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {editing && formState && (
          <div className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSave}
              className="bg-surface border border-hairline w-full max-w-lg p-8 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-hairline">
                <h2 className="font-display text-2xl text-ink">
                  Edit Karkhana Profile
                </h2>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  aria-label="Close edit modal"
                  className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-ink-muted mb-1">
                    Karkhana Name
                  </label>
                  <input
                    required
                    value={formState.name}
                    onChange={(e) =>
                      setFormState({ ...formState, name: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-muted mb-1">
                    Location
                  </label>
                  <input
                    required
                    value={formState.location}
                    onChange={(e) =>
                      setFormState({ ...formState, location: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-ink-muted mb-1">Craft</label>
                  <input
                    required
                    value={formState.craft}
                    onChange={(e) =>
                      setFormState({ ...formState, craft: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-muted mb-1">
                    Lead Time
                  </label>
                  <input
                    required
                    value={formState.leadTime}
                    onChange={(e) =>
                      setFormState({ ...formState, leadTime: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">
                  Specialty
                </label>
                <input
                  required
                  value={formState.specialty}
                  onChange={(e) =>
                    setFormState({ ...formState, specialty: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-muted mb-1">
                  Workshop Lineage &amp; Story
                </label>
                <textarea
                  rows={4}
                  required
                  value={formState.bio}
                  onChange={(e) =>
                    setFormState({ ...formState, bio: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-hairline bg-canvas text-sm resize-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-accent text-champagne text-xs font-medium hover:bg-accent-hover cursor-pointer"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
      {/* Indian Heritage Directory Masthead */}
      <section className="text-center max-w-3xl mx-auto mb-10">
        <div className="inline-flex items-center gap-3 text-xs tracking-[0.06em] text-brass-text mb-4">
          <span aria-hidden="true" className="w-7 h-px bg-brass/70" />
          <span lang="hi" className="text-sm font-medium">
            प्रमुख कारखाने
          </span>
          <span aria-hidden="true" className="w-1 h-1 rotate-45 bg-brass" />
          <span>Across India&apos;s Living Craft Guilds</span>
          <span aria-hidden="true" className="w-7 h-px bg-brass/70" />
        </div>

        <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-medium text-ink leading-[1.05]">
          Master Karkhanas of{' '}
          <em className="italic font-normal text-brass-text">India</em>
        </h1>

        <p className="mt-5 text-[15px] text-ink-muted leading-[1.75] max-w-2xl mx-auto">
          From Jaipur&apos;s flywheel kilns, Bhujodi&apos;s pit looms, and
          Sualkuchi&apos;s golden Muga silk verandahs to Saharanpur&apos;s
          timber lanes and Firozabad&apos;s glass furnaces, every Karigari
          edition carries the lineage and signature of its home workshop.
        </p>
      </section>

      <div className="mb-10">
        <JaaliDivider />
      </div>

      {/* Region Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-12">
        <div
          role="tablist"
          aria-label="Filter karkhanas by Indian region"
          className="flex flex-wrap items-center gap-2"
        >
          {regions.map((region) => {
            const active = selectedRegion === region;
            return (
              <button
                key={region}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedRegion(region)}
                className={`px-4 py-2 text-xs font-medium tracking-[0.03em] border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-accent text-champagne border-accent'
                    : 'bg-surface text-ink-muted border-hairline hover:text-ink hover:border-brass/60'
                }`}
              >
                {region === 'All' ? 'All Regions' : region}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-ink-muted tabular-nums">
          {visibleVendors.length}{' '}
          {visibleVendors.length === 1 ? 'karkhana' : 'karkhanas'} featured
        </p>
      </div>

      {/* Rich Editorial Indian Workshop Cards */}
      <div className="space-y-12">
        {visibleVendors.map((vendor, index) => {
          const heritage = KARKHANA_HERITAGE[vendor.id];
          const count = products.filter(
            (p) => p.vendorId === vendor.id && p.status !== 'archived',
          ).length;
          const imageFirst = index % 2 === 0;

          return (
            <article
              key={vendor.id}
              className="group bg-surface border border-hairline hover:border-brass/70 transition-colors grid grid-cols-1 lg:grid-cols-12"
            >
              {/* Workshop Photography */}
              <div
                className={`lg:col-span-6 p-5 sm:p-6 ${
                  imageFirst ? 'lg:order-1' : 'lg:order-2'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'makers', vendorId: vendor.id })
                  }
                  aria-label={`Explore ${vendor.name}`}
                  className="block w-full h-full mat-frame overflow-hidden bg-mineral cursor-pointer text-left"
                >
                  {heritage?.imageUrl ? (
                    <div className="aspect-[4/3] lg:h-full lg:min-h-[300px] overflow-hidden">
                      <img
                        src={heritage.imageUrl}
                        alt={`${vendor.name} heritage craft studio in ${vendor.location}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[4/3] flex flex-col items-center justify-center p-10">
                      <span className="w-16 h-16 border border-brass/50 bg-surface font-display text-3xl font-semibold text-accent flex items-center justify-center mb-3">
                        {vendor.monogram}
                      </span>
                      <span className="text-xs text-ink-muted">
                        {vendor.location}
                      </span>
                    </div>
                  )}
                </button>
              </div>

              {/* Editorial Story & Provenance */}
              <div
                className={`lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-between ${
                  imageFirst ? 'lg:order-2' : 'lg:order-1'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-4 mb-5">
                    <div className="flex items-center gap-3 text-xs text-brass-text">
                      {heritage?.hindiName && (
                        <>
                          <span
                            lang={heritage.region === 'Assam' ? 'as' : 'hi'}
                            className="text-sm font-medium"
                          >
                            {heritage.hindiName}
                          </span>
                          <span
                            aria-hidden="true"
                            className="w-5 h-px bg-brass/60"
                          />
                        </>
                      )}
                      <span className="tracking-[0.03em]">
                        Est. {vendor.foundedYear}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-ink shrink-0">
                      <Star
                        className="w-3 h-3 fill-brass text-brass"
                        aria-hidden="true"
                      />
                      {vendor.rating.toFixed(1)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ view: 'makers', vendorId: vendor.id })
                    }
                    className="text-left font-display text-3xl sm:text-4xl font-medium text-ink group-hover:text-brass-text transition-colors cursor-pointer leading-tight"
                  >
                    {vendor.name}
                  </button>

                  <p className="mt-2.5 text-xs text-ink-muted inline-flex items-center gap-1.5 flex-wrap">
                    <MapPin
                      className="w-3.5 h-3.5 text-brass-text shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-ink font-medium">{vendor.location}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>{vendor.craft}</span>
                  </p>

                  <p className="mt-6 text-sm text-ink-muted leading-[1.8]">
                    {vendor.bio}
                  </p>

                  <dl className="mt-6 pt-5 border-t border-hairline/80 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <dt className="text-ink-muted">Signature Craft</dt>
                      <dd className="text-ink font-medium mt-0.5">
                        {vendor.specialty}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Material Tradition</dt>
                      <dd className="text-ink font-medium mt-0.5">
                        {heritage?.materialNote || vendor.craft}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-8 pt-5 border-t border-hairline flex flex-wrap items-center justify-between gap-4">
                  <span className="text-xs text-ink-muted">
                    {count} {count === 1 ? 'edition' : 'editions'} &middot; Ships
                    in {vendor.leadTime}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ view: 'makers', vendorId: vendor.id })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-accent text-champagne text-xs font-medium tracking-[0.04em] hover:bg-accent-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Explore Karkhana</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Quiet Indian Craft Belt Strip */}
      <section className="mt-20 pt-10 border-t border-hairline grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-8 text-center">
        <div>
          <p className="font-display text-2xl text-ink" lang="hi">
            जयपुर
          </p>
          <p className="text-xs font-medium text-ink mt-1">Jaipur, Rajasthan</p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Flywheel Pottery &amp; Glaze
          </p>
        </div>
        <div>
          <p className="font-display text-2xl text-ink" lang="hi">
            भुजोड़ी
          </p>
          <p className="text-xs font-medium text-ink mt-1">Bhujodi, Gujarat</p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Pit-Loom Kala Cotton
          </p>
        </div>
        <div>
          <p className="font-display text-2xl text-ink" lang="as">
            সুৱালকুছি
          </p>
          <p className="text-xs font-medium text-ink mt-1">Sualkuchi, Assam</p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Golden Muga &amp; Eri Silk
          </p>
        </div>
        <div>
          <p className="font-display text-2xl text-ink" lang="hi">
            सहारनपुर
          </p>
          <p className="text-xs font-medium text-ink mt-1">Saharanpur, U.P.</p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Turned Teak &amp; Brass
          </p>
        </div>
        <div>
          <p className="font-display text-2xl text-ink" lang="hi">
            फ़िरोज़ाबाद
          </p>
          <p className="text-xs font-medium text-ink mt-1">Firozabad, U.P.</p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Mould-Blown Neel Glass
          </p>
        </div>
      </section>
    </main>
  );
}
