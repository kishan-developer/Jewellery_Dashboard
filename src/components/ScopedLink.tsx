"use client";

import Link, { type LinkProps } from "next/link";
import type { ReactNode } from "react";
import { useAuthSession } from "@/lib/apiClient";
import { adminScopedHref } from "@/lib/navigation";

export function ScopedLink({
  href,
  children,
  className,
  ...rest
}: Omit<LinkProps, "href"> & { href: string; children: ReactNode; className?: string }) {
  const auth = useAuthSession();
  return (
    <Link href={adminScopedHref(href, auth?.user._id)} className={className} {...rest}>
      {children}
    </Link>
  );
}
