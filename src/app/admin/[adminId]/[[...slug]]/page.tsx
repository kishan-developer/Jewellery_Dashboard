import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Customers from "@/app/customers/page";
import Orders from "@/app/orders/page";
import Overview from "@/app/page";
import { moduleRenderers } from "@/components/moduleRegistry";
import { ProductDetailPageView } from "@/components/ProductDetailPage";
import { EditProductPageView, NewProductPageView } from "@/components/ProductFormPage";
import { ProductsManager } from "@/components/ProductsManager";

type Props = PageProps<"/admin/[adminId]/[[...slug]]">;

const SAFE_ADMIN_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;

export const metadata: Metadata = {
  title: "Workspace",
};

export default async function AdminScopedPage({ params }: Props) {
  const { adminId, slug = [] } = await params;
  if (!SAFE_ADMIN_ID_RE.test(adminId)) {
    notFound();
  }

  const routeKey = `${adminId}/${slug.join("/")}`;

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
