import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { moduleRenderers } from "@/components/moduleRegistry";
import { plannedModules } from "@/lib/navigation";

type Props = PageProps<"/[role]">;

const ROLE_ROOTS = new Set(["admin", "manager", "customer"]);
const findModule = (slug: string) => plannedModules.find((planned) => planned.slug === slug);

export function generateStaticParams() {
  return plannedModules.map((planned) => ({ role: planned.slug }));
}

export const metadata: Metadata = {
  title: "Workspace",
};

export default async function RoleOrModulePage({ params }: Props) {
  const { role } = await params;

  if (ROLE_ROOTS.has(role.toLowerCase())) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted">
        Routing to your workspace…
      </div>
    );
  }

  const planned = findModule(role);
  if (!planned) notFound();

  const render = moduleRenderers[role];
  if (!render) notFound();

  return <div key={role}>{render()}</div>;
}
