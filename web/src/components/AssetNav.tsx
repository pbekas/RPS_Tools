import Link from "next/link";

export function AssetNav({ current }: { current: "register" | "setup" | "asset" }) {
  const link = (active: boolean) =>
    active ? "text-accent" : "text-ink-soft hover:text-ink";
  return (
    <nav className="flex flex-wrap items-center gap-4 text-sm font-semibold">
      <Link href="/assets" className={link(current === "register" || current === "asset")}>
        Register
      </Link>
      <Link href="/assets/setup" className={link(current === "setup")}>
        Locations & categories
      </Link>
    </nav>
  );
}

export function AssetDatabaseNotice({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Assets</p>
      <h1 className="mt-1 font-display text-3xl text-ink">Asset tracking isn’t ready</h1>
      <p className="mt-3 text-ink-soft">{message}</p>
    </main>
  );
}
