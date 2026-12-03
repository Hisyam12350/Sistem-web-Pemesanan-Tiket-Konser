import type { SessionUser } from "@/lib/auth";
import { LogoutButton } from "@/components/auth/LogoutButton";

interface PortalSessionStubProps {
  title: string;
  routeLabel: string;
  user: SessionUser;
}

/**
 * Minimal authenticated placeholder shell used to verify role-based login redirects
 * before the full Dashboard Overview and Scanner pages are sliced.
 */
export function PortalSessionStub({
  title,
  routeLabel,
  user,
}: PortalSessionStubProps) {
  return (
    <div className="min-h-screen bg-[#faf9fa] flex items-center justify-center p-6">
      <div className="w-full max-w-lg bg-white border border-slate-200/80 rounded-2xl shadow-sm p-8 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-[11px] font-semibold text-[#094cb2] uppercase tracking-wider">
              {routeLabel}
            </p>
            <h1 className="text-xl font-bold font-heading text-slate-900 mt-1">
              {title}
            </h1>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            {user.role}
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
            <dt className="text-slate-400 font-medium">Username</dt>
            <dd className="text-slate-900 font-semibold mt-0.5">
              {user.username}
            </dd>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
            <dt className="text-slate-400 font-medium">Email</dt>
            <dd className="text-slate-900 font-semibold mt-0.5">{user.email}</dd>
          </div>
        </dl>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-400">
            Sesi aktif terverifikasi via GET /api/auth/me.
          </p>
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
