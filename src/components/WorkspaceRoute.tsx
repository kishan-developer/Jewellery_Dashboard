import { notFound } from "next/navigation";
import Customers from "@/app/customers/page";
import Orders from "@/app/orders/page";
import Overview from "@/app/page";
import { moduleRenderers } from "@/components/moduleRegistry";
import { ProductDetailPageView } from "@/components/ProductDetailPage";
import { EditProductPageView, NewProductPageView } from "@/components/ProductFormPage";
import { ProductsManager } from "@/components/ProductsManager";

const VALID_ROLE_SCOPES = new Set(["admin", "manager", "customer"]);
const SAFE_USER_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;

export function renderRoleWorkspaceRoute({
  roleScope,
  userId,
  slug = [],
}: {
  roleScope: string;
  userId: string;
  slug?: string[];
}) {
  const normalizedRole = roleScope.trim().toLowerCase();
  if (!VALID_ROLE_SCOPES.has(normalizedRole) || !SAFE_USER_ID_RE.test(userId)) {
    notFound();
  }

  const routeKey = `${normalizedRole}/${userId}/${slug.join("/")}`;

  if (slug.length === 0) {
    return <Overview key={routeKey} />;
  }

  if (slug[0] === "products") {
    if (slug.length === 1) return <ProductsManager key={routeKey} />;
    if (slug.length === 2 && slug[1] === "new") return <NewProductPageView key={routeKey} />;
    if (slug.length === 2) return <ProductDetailPageView key={routeKey} id={slug[1]} />;
    if (slug.length === 3 && slug[2] === "edit") return <EditProductPageView key={routeKey} id={slug[1]} />;
    notFound();
  }

  if (slug[0] === "orders" && slug.length === 1) {
    return <Orders key={routeKey} />;
  }

  if (slug[0] === "customers" && slug.length === 1) {
    return <Customers key={routeKey} />;
  }

  if (slug.length === 1) {
    const render = moduleRenderers[slug[0]];
    if (render) return <div key={routeKey}>{render()}</div>;
  }

  notFound();
}
