import { LocalDevExamAdapter } from "./LocalDevExamAdapter";
import { PACKAGES } from "../content/dev-packages";

/** Paket & adapter khusus mode dev. Hanya dimuat lewat dynamic import (lihat App). */
export const devAdapter = new LocalDevExamAdapter({ failRate: 0.15 });
export const devPackages = PACKAGES;
