"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AssetCategory, AssetLocation } from "@/lib/assetTypes";

const inputClass = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink";

export function AssetSetup({
  initialLocations,
  initialCategories,
}: {
  initialLocations: AssetLocation[];
  initialCategories: AssetCategory[];
}) {
  const router = useRouter();
  const [locations, setLocations] = useState(initialLocations);
  const [categories, setCategories] = useState(initialCategories);
  const [message, setMessage] = useState("");
  const [locationName, setLocationName] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [locationAddress, setLocationAddress] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [categoryLife, setCategoryLife] = useState("60");
  const [categoryPhi, setCategoryPhi] = useState(false);
  const [categoryInterval, setCategoryInterval] = useState("");

  useEffect(() => {
    setLocations(initialLocations);
    setCategories(initialCategories);
  }, [initialLocations, initialCategories]);

  async function send(url: string, method: string, body: unknown) {
    setMessage("");
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Save failed");
    return data;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Assets</p>
      <h1 className="mt-1 font-display text-3xl text-ink">Locations & categories</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">
        Add each clinic first. Category defaults fill useful life, service interval, and the patient-data flag
        on new assets. Changing a default does not rewrite assets you already saved.
      </p>
      {message ? <p className="mt-4 text-sm text-fail">{message}</p> : null}

      <section className="mt-8">
        <h2 className="font-display text-2xl text-ink">Locations</h2>
        <form
          className="mt-4 grid gap-3 rounded-2xl border border-line bg-white p-4 shadow-soft sm:grid-cols-[1fr_8rem_1.4fr_auto]"
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              await send("/api/assets/locations", "POST", {
                name: locationName,
                code: locationCode,
                address: locationAddress,
              });
              setLocationName("");
              setLocationCode("");
              setLocationAddress("");
              router.refresh();
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Save failed");
            }
          }}
        >
          <input value={locationName} onChange={(event) => setLocationName(event.target.value)} placeholder="Clinic name" required className={inputClass} />
          <input value={locationCode} onChange={(event) => setLocationCode(event.target.value.toUpperCase())} placeholder="Code" required className={inputClass} />
          <input value={locationAddress} onChange={(event) => setLocationAddress(event.target.value)} placeholder="Address" className={inputClass} />
          <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-deep">
            Add
          </button>
        </form>
        <div className="mt-4 space-y-3">
          {locations.map((location) => (
            <LocationRow
              key={location.id}
              location={location}
              onSave={async (next) => {
                await send(`/api/assets/locations/${location.id}`, "PATCH", next);
                router.refresh();
              }}
              onError={(text) => setMessage(text)}
            />
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl text-ink">Categories</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Starting points: furniture 84 months, computers 48, clinical equipment 84, HVAC 180. Override them per asset
          when a device’s real life is different.
        </p>
        <form
          className="mt-4 grid gap-3 rounded-2xl border border-line bg-white p-4 shadow-soft sm:grid-cols-[1.4fr_8rem_8rem_auto_auto]"
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              await send("/api/assets/categories", "POST", {
                name: categoryName,
                default_life_months: Number(categoryLife),
                phi_default: categoryPhi,
                default_service_interval_months: categoryInterval === "" ? null : Number(categoryInterval),
              });
              setCategoryName("");
              setCategoryLife("60");
              setCategoryPhi(false);
              setCategoryInterval("");
              router.refresh();
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Save failed");
            }
          }}
        >
          <input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Category name" required className={inputClass} />
          <input type="number" min={1} value={categoryLife} onChange={(event) => setCategoryLife(event.target.value)} aria-label="Default life in months" className={inputClass} />
          <input type="number" min={1} value={categoryInterval} onChange={(event) => setCategoryInterval(event.target.value)} placeholder="Service mo." aria-label="Service interval in months" className={inputClass} />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={categoryPhi} onChange={(event) => setCategoryPhi(event.target.checked)} />
            Patient data
          </label>
          <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-deep">
            Add
          </button>
        </form>
        <div className="mt-4 space-y-3">
          {categories.map((category) => (
            <CategoryRow
              key={category.id}
              category={category}
              onSave={async (next) => {
                await send(`/api/assets/categories/${category.id}`, "PATCH", next);
                router.refresh();
              }}
              onError={(text) => setMessage(text)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function LocationRow({
  location,
  onSave,
  onError,
}: {
  location: AssetLocation;
  onSave: (next: { name: string; code: string; address: string; active: boolean }) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState(location.name);
  const [code, setCode] = useState(location.code);
  const [address, setAddress] = useState(location.address);
  const [active, setActive] = useState(location.active);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(location.name);
    setCode(location.code);
    setAddress(location.address);
    setActive(location.active);
  }, [location]);

  return (
    <form
      className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-[1fr_8rem_1.4fr_auto_auto]"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          await onSave({ name, code, address, active });
        } catch (err) {
          onError(err instanceof Error ? err.message : "Save failed");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
      <input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} className={inputClass} />
      <input value={address} onChange={(event) => setAddress(event.target.value)} className={inputClass} />
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
        Active
      </label>
      <button type="submit" disabled={busy} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-wash disabled:opacity-60">
        Save
      </button>
    </form>
  );
}

function CategoryRow({
  category,
  onSave,
  onError,
}: {
  category: AssetCategory;
  onSave: (next: {
    name: string;
    default_life_months: number;
    phi_default: boolean;
    default_service_interval_months: number | null;
    active: boolean;
  }) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState(category.name);
  const [life, setLife] = useState(String(category.default_life_months));
  const [interval, setInterval] = useState(
    category.default_service_interval_months ? String(category.default_service_interval_months) : ""
  );
  const [phi, setPhi] = useState(category.phi_default);
  const [active, setActive] = useState(category.active);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(category.name);
    setLife(String(category.default_life_months));
    setInterval(category.default_service_interval_months ? String(category.default_service_interval_months) : "");
    setPhi(category.phi_default);
    setActive(category.active);
  }, [category]);

  return (
    <form
      className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-[1.2fr_7rem_7rem_auto_auto_auto]"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          await onSave({
            name,
            default_life_months: Number(life),
            phi_default: phi,
            default_service_interval_months: interval === "" ? null : Number(interval),
            active,
          });
        } catch (err) {
          onError(err instanceof Error ? err.message : "Save failed");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
        <p className="mt-1 text-xs text-ink-soft">Tag prefix {category.slug}</p>
      </div>
      <input type="number" min={1} value={life} onChange={(event) => setLife(event.target.value)} aria-label="Life months" className={inputClass} />
      <input type="number" min={1} value={interval} onChange={(event) => setInterval(event.target.value)} aria-label="Service months" placeholder="Service" className={inputClass} />
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={phi} onChange={(event) => setPhi(event.target.checked)} />
        Patient data
      </label>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
        Active
      </label>
      <button type="submit" disabled={busy} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-wash disabled:opacity-60">
        Save
      </button>
    </form>
  );
}
