import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Customers from "@/app/customers/page";
import Orders from "@/app/orders/page";
import Overview from "@/app/page";
import { moduleRenderers } from "@/components/moduleRegistry";
import { ProductDetailPageView } from "@/components/ProductDetailPage";
import { EditProductPageView, NewProductPageView } from "@/components/ProductFormPage";
import { ProductsManager } from "@/components/ProductsManager";

type Props = PageProps<"/admin/[adminId]/[[...slug]]">;

const SAFE_ADMIN_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;

export function generateStaticParams() {
  return [{ adminId: "session", slug: [] }];
}

export const metadata: Metadata = {
  title: "Workspace",
};

async function ResolvedAdminRoute({ params }: Pick<Props, "params">) {
  const { adminId, slug = [] } = await params;
  if (!SAFE_ADMIN_ID_RE.test(adminId)) {
    notFound();
  }

  if (slug.length === 0) {
    return <Overview />;
  }

  if (slug[0] === "products") {
    if (slug.length === 1) return <ProductsManager />;
    if (slug.length === 2 && slug[1] === "new") return <NewProductPageView />;
    if (slug.length === 2) return <ProductDetailPageView id={slug[1]} />;
    if (slug.length === 3 && slug[2] === "edit") return <EditProductPageView id={slug[1]} />;
    notFound();
  }

  if (slug[0] === "orders" && slug.length === 1) {
    return <Orders />;
  }

  if (slug[0] === "customers" && slug.length === 1) {
    return <Customers />;
  }

  if (slug.length === 1) {
    const render = moduleRenderers[slug[0]];
    if (render) return <>{render()}</>;
  }

  notFound();
}

export default function AdminScopedPage({ params }: Props) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading workspace…</p>}>
      <ResolvedAdminRoute params={params} />
    </Suspense>
  );
}
