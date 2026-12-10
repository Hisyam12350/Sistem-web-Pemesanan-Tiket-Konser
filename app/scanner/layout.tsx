import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { getServerAuthToken, getServerSessionUser } from "@/lib/auth";
import { ScannerShell } from "@/components/scanner/ScannerShell";
import { ScannerShellSkeleton } from "@/components/scanner/events/ScannerEventsSkeleton";

async function ScannerLayoutGate({ children }: { children: ReactNode }) {
  const [user, token] = await Promise.all([
    getServerSessionUser(),
    getServerAuthToken(),
  ]);

  if (!user || !token) {
    redirect("/login");
  }

  return <ScannerShell user={user}>{children}</ScannerShell>;
}

export default function ScannerLayout({ children }: LayoutProps<"/scanner">) {
  return (
    <Suspense fallback={<ScannerShellSkeleton />}>
      <ScannerLayoutGate>{children}</ScannerLayoutGate>
    </Suspense>
  );
}
