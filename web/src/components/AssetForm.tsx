"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { describeAsset, formatIsoDate, formatLongDate, formatUsd } from "@/lib/assetMath";
import { AssetScanner, cleanScan } from "@/components/AssetScanner";
import {
  ASSET_CONDITIONS,
  ASSET_OWNERSHIP,
  ASSET_STATUSES,
  CAPITAL_SUGGESTION,
  type Asset,
  type AssetCategory,
  type AssetLocation,
  type AssetStatus,
} from "@/lib/assetTypes";

const inputClass = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink";
const labelClass = "block text-sm font-semibold text-ink";

function moneyInput(value: number | null | undefined): string {
  return value == null ? "" : String(value);
}

export function AssetForm({
  mode,
  asset,
  locations,
  categories,
}: {
  mode: "create" | "edit";
  asset?: Asset;
  locations: AssetLocation[];
  categories: AssetCategory[];
}) {
  const router = useRouter();
  const editing = mode === "edit";
  const activeCategories = categories.filter((category) => category.active || category.id === asset?.category_id);
  const activeLocations = locations.filter((location) => location.active || location.id === asset?.location_id);
  const firstLocation = activeLocations.find((location) => location.active)?.id || "";
  const starter = categories.find(
    (item) => item.id === (asset?.category_id || activeCategories[0]?.id)
  );

  const [tag, setTag] = useState(asset?.tag || "");
  const [tagTouched, setTagTouched] = useState(editing);
  const [name, setName] = useState(asset?.name || "");
  const [categoryId, setCategoryId] = useState(asset?.category_id || activeCategories[0]?.id || "");
  const [locationId, setLocationId] = useState(asset?.location_id || firstLocation);
  const [room, setRoom] = useState(asset?.room || "");
  const [custodian, setCustodian] = useState(asset?.custodian || "");
  const [manufacturer, setManufacturer] = useState(asset?.manufacturer || "");
  const [model, setModel] = useState(asset?.model || "");
  const [serial, setSerial] = useState(asset?.serial_number || "");
  const [quantity, setQuantity] = useState(String(asset?.quantity || 1));
  const [status, setStatus] = useState<AssetStatus>(asset?.status || "in_service");
  const [condition, setCondition] = useState(asset?.condition || "good");
  const [ownership, setOwnership] = useState(asset?.ownership || "owned");
  const [cost, setCost] = useState(moneyInput(asset?.acquisition_cost));
  const [salvage, setSalvage] = useState(moneyInput(asset?.salvage_value ?? 0));
  const [capitalized, setCapitalized] = useState(asset?.capitalized || false);
  const [capitalTouched, setCapitalTouched] = useState(editing);
  const [acquiredOn, setAcquiredOn] = useState(asset?.acquired_on || "");
  const [inServiceOn, setInServiceOn] = useState(
    asset?.in_service_on || (editing ? "" : formatIsoDate(new Date()))
  );
  const [life, setLife] = useState(
    editing
      ? asset?.useful_life_months
        ? String(asset.useful_life_months)
        : ""
      : starter
        ? String(starter.default_life_months)
        : ""
  );
  const [lifeTouched, setLifeTouched] = useState(editing);
  const [vendor, setVendor] = useState(asset?.vendor_name || "");
  const [warranty, setWarranty] = useState(asset?.warranty_ends_on || "");
  const [phi, setPhi] = useState(editing ? Boolean(asset?.phi_device) : Boolean(starter?.phi_default));
  const [phiTouched, setPhiTouched] = useState(editing);
  const [interval, setInterval] = useState(
    editing
      ? asset?.service_interval_months
        ? String(asset.service_interval_months)
        : ""
      : starter?.default_service_interval_months
        ? String(starter.default_service_interval_months)
        : ""
  );
  const [intervalTouched, setIntervalTouched] = useState(editing);
  const [lastService, setLastService] = useState(asset?.last_service_on || "");
  const [leaseEnd, setLeaseEnd] = useState(asset?.lease_ends_on || "");
  const [replaceOn, setReplaceOn] = useState(asset?.replace_on || "");
  const [notes, setNotes] = useState(asset?.notes || "");
  const [outOn, setOutOn] = useState(asset?.out_of_service_on || "");
  const [disposalNote, setDisposalNote] = useState(asset?.disposal_note || "");
  const [wiped, setWiped] = useState(asset?.data_wiped || false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState<null | "tag" | "serial">(null);
  const [savedId, setSavedId] = useState(asset?.id || "");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => {
    if (!photoFile) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  useEffect(() => {
    if (editing || tagTouched || !categoryId) return;
    const params = new URLSearchParams({ categoryId });
    if (locationId) params.set("locationId", locationId);
    let cancelled = false;
    fetch(`/api/assets/next-tag?${params}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.tag) setTag(data.tag);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [categoryId, locationId, editing, tagTouched]);

  function applyCategory(nextId: string) {
    setCategoryId(nextId);
    const category = categories.find((item) => item.id === nextId);
    if (!category) return;
    if (!lifeTouched) setLife(String(category.default_life_months));
    if (!phiTouched) setPhi(category.phi_default);
    if (!intervalTouched) {
      setInterval(category.default_service_interval_months ? String(category.default_service_interval_months) : "");
    }
  }

  function onCost(value: string) {
    setCost(value);
    if (!capitalTouched) {
      const amount = Number(value);
      setCapitalized(Number.isFinite(amount) && amount >= CAPITAL_SUGGESTION);
    }
  }

  const offService = status === "retired" || status === "disposed" || status === "lost";
  const preview = useMemo(() => {
    const amount = cost === "" ? null : Number(cost);
    const lifeMonths = life === "" ? null : Number(life);
    return describeAsset({
      status,
      acquisition_cost: amount != null && Number.isFinite(amount) ? amount : null,
      salvage_value: salvage === "" ? 0 : Number(salvage) || 0,
      in_service_on: inServiceOn || null,
      useful_life_months: lifeMonths && Number.isInteger(lifeMonths) ? lifeMonths : null,
      depreciation_method: capitalized ? "straight_line" : "none",
      capitalized,
      warranty_ends_on: warranty || null,
      phi_device: phi,
      service_interval_months: interval === "" ? null : Number(interval) || null,
      last_service_on: lastService || null,
      lease_ends_on: ownership === "leased" ? leaseEnd || null : null,
      replace_on: replaceOn || null,
      out_of_service_on: offService ? outOn || null : null,
      data_wiped: wiped,
    });
  }, [
    status,
    cost,
    salvage,
    inServiceOn,
    life,
    capitalized,
    warranty,
    phi,
    interval,
    lastService,
    ownership,
    leaseEnd,
    replaceOn,
    offService,
    outOn,
    wiped,
  ]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      tag,
      name,
      category_id: categoryId,
      location_id: locationId || null,
      room,
      custodian,
      manufacturer,
      model,
      serial_number: serial,
      quantity: Number(quantity || 1),
      status,
      condition,
      ownership,
      acquisition_cost: cost === "" ? null : Number(cost),
      salvage_value: salvage === "" ? 0 : Number(salvage),
      acquired_on: acquiredOn || null,
      in_service_on: inServiceOn || null,
      useful_life_months: life === "" ? null : Number(life),
      capitalized,
      vendor_name: vendor,
      warranty_ends_on: warranty || null,
      phi_device: phi,
      service_interval_months: interval === "" ? null : Number(interval),
      last_service_on: lastService || null,
      lease_ends_on: ownership === "leased" ? leaseEnd || null : null,
      replace_on: replaceOn || null,
      notes,
      out_of_service_on: offService ? outOn || null : null,
      disposal_note: offService ? disposalNote : "",
      data_wiped: wiped,
    };
    try {
      const existingId = savedId || asset?.id || "";
      const res = await fetch(existingId ? `/api/assets/${existingId}` : "/api/assets", {
        method: existingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      const id = data.asset.id as string;
      setSavedId(id);
      if (photoFile) {
        const body = new FormData();
        body.set("file", photoFile);
        const photoRes = await fetch(`/api/assets/${id}/photo`, { method: "POST", body });
        const photoData = await photoRes.json().catch(() => ({}));
        if (!photoRes.ok) throw new Error(photoData.error || "The asset was saved, but the photo was not.");
      } else if (removePhoto && existingId) {
        const photoRes = await fetch(`/api/assets/${id}/photo`, { method: "DELETE" });
        const photoData = await photoRes.json().catch(() => ({}));
        if (!photoRes.ok) throw new Error(photoData.error || "The asset was saved, but the photo was not removed.");
      }
      router.push(`/assets/${id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-6">
        {error ? (
          <p className="rounded-xl border border-fail/30 bg-white px-4 py-3 text-sm text-fail">{error}</p>
        ) : null}

        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <h2 className="font-display text-xl text-ink">Identity</h2>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {previewUrl || (!removePhoto && asset?.photo_key) ? (
              <img
                src={previewUrl || `/api/assets/${asset?.id}/photo`}
                alt=""
                className="h-24 w-24 rounded-xl border border-line object-cover"
              />
            ) : (
              <span className="flex h-24 w-24 items-center justify-center rounded-xl bg-wash text-center text-xs text-ink-soft">
                No photo
              </span>
            )}
            <div className="flex flex-col gap-2">
              <label className="w-fit cursor-pointer rounded-lg border border-line px-3 py-2 text-sm font-semibold text-accent hover:bg-wash">
                {asset?.photo_key || photoFile ? "Replace photo" : "Add photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0] || null;
                    setPhotoFile(file);
                    if (file) setRemovePhoto(false);
                  }}
                />
              </label>
              {asset?.photo_key && !removePhoto ? (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoFile(null);
                    setRemovePhoto(true);
                  }}
                  className="w-fit text-sm font-semibold text-ink-soft hover:text-fail"
                >
                  Remove photo
                </button>
              ) : null}
            </div>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} required className={`${inputClass} mt-1`} />
            </label>
            <label className={labelClass}>
              Tag
              <div className="mt-1 flex gap-2">
                <input
                  value={tag}
                  onChange={(event) => {
                    setTagTouched(true);
                    setTag(event.target.value.toUpperCase());
                  }}
                  required
                  className={`${inputClass} font-mono`}
                />
                <button
                  type="button"
                  onClick={() => setScanning("tag")}
                  className="shrink-0 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-accent hover:bg-wash"
                >
                  Scan
                </button>
              </div>
            </label>
            <label className={labelClass}>
              Category
              <select
                value={categoryId}
                onChange={(event) => applyCategory(event.target.value)}
                className={`${inputClass} mt-1`}
              >
                {activeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Quantity
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className={labelClass}>
              Manufacturer
              <input value={manufacturer} onChange={(event) => setManufacturer(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className={labelClass}>
              Model
              <input value={model} onChange={(event) => setModel(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Serial number
              <div className="mt-1 flex gap-2">
                <input value={serial} onChange={(event) => setSerial(event.target.value)} className={inputClass} />
                <button
                  type="button"
                  onClick={() => setScanning("serial")}
                  className="shrink-0 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-accent hover:bg-wash"
                >
                  Scan
                </button>
              </div>
            </label>
          </div>
          <p className="mt-3 text-xs text-ink-soft">
            Use a quantity above 1 only when the items were bought together and will be retired together.
            Tag anything you might move, repair, or dispose of on its own.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <h2 className="font-display text-xl text-ink">Where it is</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Location
              <select value={locationId} onChange={(event) => setLocationId(event.target.value)} className={`${inputClass} mt-1`}>
                <option value="">Unassigned</option>
                {activeLocations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name} ({location.code})
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Room
              <input
                value={room}
                onChange={(event) => setRoom(event.target.value)}
                placeholder="Exam 2, mechanical room"
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className={labelClass}>
              Custodian
              <input
                value={custodian}
                onChange={(event) => setCustodian(event.target.value)}
                placeholder="Front desk, facilities"
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className={labelClass}>
              Condition
              <select value={condition} onChange={(event) => setCondition(event.target.value as typeof condition)} className={`${inputClass} mt-1`}>
                {ASSET_CONDITIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Status
              <select value={status} onChange={(event) => setStatus(event.target.value as AssetStatus)} className={`${inputClass} mt-1`}>
                {ASSET_STATUSES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Ownership
              <select value={ownership} onChange={(event) => setOwnership(event.target.value as typeof ownership)} className={`${inputClass} mt-1`}>
                {ASSET_OWNERSHIP.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {offService ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                Out of service
                <input type="date" value={outOn} onChange={(event) => setOutOn(event.target.value)} className={`${inputClass} mt-1`} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                What happened to it
                <textarea
                  value={disposalNote}
                  onChange={(event) => setDisposalNote(event.target.value)}
                  rows={2}
                  className={`${inputClass} mt-1`}
                />
              </label>
              {phi && status !== "lost" ? (
                <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2">
                  <input type="checkbox" checked={wiped} onChange={(event) => setWiped(event.target.checked)} className="mt-1" />
                  <span>Data was wiped before it left service. Required for devices that may store patient information.</span>
                </label>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <h2 className="font-display text-xl text-ink">Cost and life</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Cost
              <input type="number" min={0} step="0.01" value={cost} onChange={(event) => onCost(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className={labelClass}>
              Purchase date
              <input type="date" value={acquiredOn} onChange={(event) => setAcquiredOn(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className={labelClass}>
              In service
              <input type="date" value={inServiceOn} onChange={(event) => setInServiceOn(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className={labelClass}>
              {capitalized ? "Useful life (months)" : "Expected life (months)"}
              <input
                type="number"
                min={1}
                value={life}
                onChange={(event) => {
                  setLifeTouched(true);
                  setLife(event.target.value);
                }}
                className={`${inputClass} mt-1`}
              />
            </label>
            {capitalized ? (
              <label className={labelClass}>
                Salvage value
                <input type="number" min={0} step="0.01" value={salvage} onChange={(event) => setSalvage(event.target.value)} className={`${inputClass} mt-1`} />
              </label>
            ) : null}
            <label className={labelClass}>
              Planned replacement
              <input type="date" value={replaceOn} onChange={(event) => setReplaceOn(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className={labelClass}>
              Vendor
              <input value={vendor} onChange={(event) => setVendor(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
          </div>
          <label className="mt-4 flex items-start gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={capitalized}
              onChange={(event) => {
                setCapitalTouched(true);
                setCapitalized(event.target.checked);
              }}
              className="mt-1"
            />
            <span>
              Depreciate on a straight line. Purchases under ${CAPITAL_SUGGESTION.toLocaleString()} start unchecked
              and stay on the register as expensed items.
            </span>
          </label>
          <p className="mt-2 text-xs text-ink-soft">
            Depreciation starts on the in-service date, which can be later than the purchase date. Leave planned
            replacement blank to use the in-service date plus the life above.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <h2 className="font-display text-xl text-ink">Upkeep</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Warranty ends
              <input type="date" value={warranty} onChange={(event) => setWarranty(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className={labelClass}>
              Service every (months)
              <input
                type="number"
                min={1}
                value={interval}
                onChange={(event) => {
                  setIntervalTouched(true);
                  setInterval(event.target.value);
                }}
                placeholder="Blank if none"
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className={labelClass}>
              Last service
              <input type="date" value={lastService} onChange={(event) => setLastService(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            {ownership === "leased" ? (
              <label className={labelClass}>
                Lease ends
                <input type="date" value={leaseEnd} onChange={(event) => setLeaseEnd(event.target.value)} className={`${inputClass} mt-1`} />
              </label>
            ) : null}
          </div>
          <label className="mt-4 flex items-start gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={phi}
              onChange={(event) => {
                setPhiTouched(true);
                setPhi(event.target.checked);
              }}
              className="mt-1"
            />
            <span>
              May store patient information. Computers, copiers, and imaging. Retiring or disposing of it requires
              a data-wipe confirmation.
            </span>
          </label>
          <label className={`${labelClass} mt-4`}>
            Notes
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} className={`${inputClass} mt-1`} />
          </label>
        </section>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving || !categoryId}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-deep disabled:opacity-60"
          >
            {saving ? "Saving…" : editing ? "Save changes" : "Add asset"}
          </button>
          <Link href={editing ? `/assets/${asset?.id}` : "/assets"} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-wash">
            Cancel
          </Link>
        </div>
      </div>

      <aside className="h-fit rounded-2xl border border-line bg-white p-5 shadow-soft lg:sticky lg:top-20">
        <h2 className="font-display text-xl text-ink">Estimate</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-ink-soft">Book value</dt>
            <dd className="font-semibold text-ink">
              {preview.snapshot.depreciating
                ? formatUsd(preview.snapshot.bookValue)
                : capitalized
                  ? "Add cost, life, and in-service date"
                  : "Expensed"}
            </dd>
          </div>
          {preview.snapshot.monthly != null ? (
            <div>
              <dt className="text-ink-soft">Monthly depreciation</dt>
              <dd className="font-semibold text-ink">{formatUsd(preview.snapshot.monthly)}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-ink-soft">Replace by</dt>
            <dd className="font-semibold text-ink">
              {preview.snapshot.eolDate ? formatLongDate(preview.snapshot.eolDate) : "—"}
            </dd>
          </div>
        </dl>
        {preview.alerts.length ? (
          <ul className="mt-4 space-y-2 text-xs">
            {preview.alerts.map((alert) => (
              <li key={alert.id} className={alert.tone === "fail" ? "text-fail" : "text-warn"}>
                {alert.label}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-xs text-ink-soft">Nothing is due from the dates on this form.</p>
        )}
        <p className="mt-4 text-xs text-ink-soft">
          Straight-line book value is for replacement planning. Your accountant’s tax schedule can differ.
        </p>
      </aside>
      {scanning ? (
        <AssetScanner
          title={scanning === "tag" ? "Scan asset tag" : "Scan serial number"}
          onClose={() => setScanning(null)}
          onScan={(value) => {
            const cleaned = cleanScan(value, scanning);
            if (cleaned && scanning === "tag") {
              setTagTouched(true);
              setTag(cleaned);
            } else if (cleaned) {
              setSerial(cleaned);
            }
            setScanning(null);
          }}
        />
      ) : null}
    </form>
  );
}
