import fiqih4 from "./packages/k4-fiqih.json";
import ipas4 from "./packages/k4-ipas.json";
import type { PackageDef } from "./catalog";

/**
 * Paket soal lokal untuk MODE DEV saja. Di mode Supabase modul ini tidak
 * di-bundle (dimuat lewat dynamic import yang dihapus saat build produksi),
 * sehingga soal dan kunci tidak terkirim ke browser siswa.
 */
export const PACKAGES: PackageDef[] = [fiqih4 as PackageDef, ipas4 as PackageDef];
