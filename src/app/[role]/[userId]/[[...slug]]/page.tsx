import type { Metadata } from "next";
import { renderRoleWorkspaceRoute } from "@/components/WorkspaceRoute";

type Props = PageProps<"/[role]/[userId]/[[...slug]]">;

export const metadata: Metadata = {
  title: "Workspace",
};

export default async function RoleScopedPage({ params }: Props) {
  const { role, userId, slug = [] } = await params;
  return renderRoleWorkspaceRoute({ roleScope: role, userId, slug });
}
