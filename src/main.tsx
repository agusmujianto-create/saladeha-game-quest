import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

// /admin = panel superadmin (tanpa memuat mesin game); selain itu = game.
const isAdmin = window.location.pathname.replace(/\/+$/, "") === "/admin";
const Root = isAdmin ? lazy(() => import("./admin/AdminApp")) : lazy(() => import("./App"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={null}>
      <Root />
    </Suspense>
  </StrictMode>,
);
