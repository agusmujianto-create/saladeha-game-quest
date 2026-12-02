import fiqih4 from "./packages/k4-fiqih.json";
import ipas4 from "./packages/k4-ipas.json";
import type { PackageDef } from "./catalog";

/**
 * Paket soal untuk MODE DEV saja. Di mode Supabase modul ini tidak di-bundle.
 *
 * Paket contoh (draf) ada di ./packages dan ikut repo. Soal UJIAN ASLI dari guru
 * disimpan di ./private (git-ignored) — tersedia saat dev lokal bila foldernya ada,
 * tidak pernah ikut ke GitHub maupun build Vercel.
 */
const privatePkgs = import.meta.glob<PackageDef>("./private/packages/*.json", { eager: true, import: "default" });
const privateKeys = import.meta.glob<{ keys: Record<string, { correct: string | string[] }> }>("./private/keys.json", { eager: true, import: "default" });

export const PACKAGES: PackageDef[] = [fiqih4 as PackageDef, ipas4 as PackageDef, ...Object.values(privatePkgs)].sort(
  (a, b) => a.grade - b.grade || a.title.localeCompare(b.title),
);

export const PRIVATE_KEYS: Record<string, { correct: string | string[] }> = Object.assign({}, ...Object.values(privateKeys).map((k) => k.keys));
