import type { Metadata } from "next";
import { notFound } from "next/navigation";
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

export default async function ModulePage({ params }: Props) {
  const slug = (await params).module;
  const planned = findModule(slug);
  if (!planned) notFound();

  const render = moduleRenderers[slug];
  if (!render) notFound();

  return <div key={slug}>{render()}</div>;
}
