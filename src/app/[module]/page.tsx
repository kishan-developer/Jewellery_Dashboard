import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { moduleRenderers } from "@/components/moduleRegistry";
import { plannedModules } from "@/lib/navigation";

type Props = PageProps<"/[module]">;

const findModule = (slug: string) => plannedModules.find((planned) => planned.slug === slug);

export function generateStaticParams() {
  return plannedModules.map((planned) => ({ module: planned.slug }));
}

export const metadata: Metadata = {
  title: "Workspace",
};

async function ResolvedModule({ params }: Pick<Props, "params">) {
  const slug = (await params).module;
  const planned = findModule(slug);
  if (!planned) notFound();

  const render = moduleRenderers[slug];
  if (!render) notFound();

  return <>{render()}</>;
}

export default function ModulePage({ params }: Props) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <ResolvedModule params={params} />
    </Suspense>
  );
}
