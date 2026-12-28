"use client";

import { DynamicThemeProvider } from "@/components/shared/layout/dynamic-theme-provider";
import { LogoLoader } from "@/components/shared/logo-loader";
import { useV2 } from "@/lib/v2-context";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const v2 = useV2("login");
  return <DynamicThemeProvider fallback={v2 ? <LogoLoader /> : undefined}>{children}</DynamicThemeProvider>;
}
