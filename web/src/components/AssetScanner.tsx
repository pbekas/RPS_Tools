"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";

const FORMATS = [
  "QR_CODE",
  "CODE_128",
  "CODE_39",
  "CODE_93",
  "CODABAR",
  "EAN_13",
  "EAN_8",
  "UPC_A",
  "UPC_E",
  "ITF",
  "DATA_MATRIX",
  "PDF_417",
] as const;

function cameraMessage(error: unknown): string {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name: string }).name)
      : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Allow camera access to scan, or choose a photo of the code.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera was found. Choose a photo of the code instead.";
  }
  return "The camera could not start. Choose a photo of the code instead.";
}

export function cleanScan(raw: string, target: "tag" | "serial"): string {
  const value = raw
    .trim()
    .replace(/\s+/g, "")
    .replace(/^(assettag|tagid|tag|serialnumber|serial|s\/n|sn)[:#=-]?/i, "");
  if (!value) return "";
  return target === "tag" ? value.toUpperCase() : value;
}

export function AssetScanner({
  title,
  onScan,
  onClose,
}: {
  title: string;
  onScan: (value: string) => void;
  onClose: () => void;
}) {
  const elementId = useId().replace(/:/g, "");
  const onScanRef = useRef(onScan);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [error, setError] = useState("");
  const [readingPhoto, setReadingPhoto] = useState(false);
  onScanRef.current = onScan;

  useEffect(() => {
    let active = true;
    const finish = (value: string) => {
      const scanner = scannerRef.current;
      const done = () => onScanRef.current(value);
      if (scanner?.isScanning) {
        scanner.stop().catch(() => undefined).finally(done);
        return;
      }
      done();
    };

    async function start() {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (!active) return;
      const formats = FORMATS.map(
        (name) => Html5QrcodeSupportedFormats[name]
      );
      const scanner = new Html5Qrcode(elementId, {
        formatsToSupport: formats,
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      });
      scannerRef.current = scanner;
      try {
        await scanner.start(
          { facingMode: "environment" },
          { fps: 8, qrbox: { width: 260, height: 150 }, aspectRatio: 1.6 },
          (text) => {
            if (!active) return;
            active = false;
            finish(text);
          },
          () => undefined
        );
      } catch (err) {
        if (active) setError(cameraMessage(err));
      }
    }

    start();
    return () => {
      active = false;
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (!scanner) return;
      const clear = () => {
        try {
          scanner.clear();
        } catch {
          // The preview node is already gone.
        }
      };
      if (scanner.isScanning) {
        scanner.stop().catch(() => undefined).finally(clear);
      } else {
        clear();
      }
    };
  }, [elementId]);

  async function readPhoto(file: File | undefined) {
    if (!file) return;
    setReadingPhoto(true);
    setError("");
    try {
      let scanner = scannerRef.current;
      if (!scanner) {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        scanner = new Html5Qrcode(elementId, {
          formatsToSupport: FORMATS.map((name) => Html5QrcodeSupportedFormats[name]),
          verbose: false,
        });
        scannerRef.current = scanner;
      }
      if (scanner.isScanning) await scanner.stop();
      const text = await scanner.scanFile(file, false);
      onScanRef.current(text);
    } catch {
      setError("No barcode or QR code was found in that photo.");
      setReadingPhoto(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-soft">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl text-ink">{title}</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Hold the barcode or QR code inside the frame.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-ink-soft hover:bg-wash"
          >
            Close
          </button>
        </div>
        <div id={elementId} className="mt-4 overflow-hidden rounded-xl bg-black [&_video]:w-full" />
        {error ? <p className="mt-3 text-sm text-fail">{error}</p> : null}
        <label className="mt-4 flex cursor-pointer items-center justify-center rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-wash">
          {readingPhoto ? "Reading photo…" : "Choose a photo instead"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              readPhoto(file);
            }}
          />
        </label>
      </div>
    </div>
  );
}
