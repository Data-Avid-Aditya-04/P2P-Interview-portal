"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

type NavUser = {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role?: string;
} | null;

const STUDENT_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/score", label: "Live scoring" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/analytics", label: "Analytics" },
];

const ADMIN_LINKS = [
  { href: "/roster", label: "Roster" },
  { href: "/session", label: "Sessions" },
];

export function NavBar({ user }: { user: NavUser }) {
  const pathname = usePathname();
  const isAdmin = user?.role === "ADMIN";
  const links = isAdmin ? [...STUDENT_LINKS, ...ADMIN_LINKS] : STUDENT_LINKS;

  if (!user) {
    return (
      <header className="border-b border-rule bg-paper-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-5 py-4 flex items-center justify-between">
          <span className="font-[family-name:var(--font-display)] font-bold text-lg">
            Peer Mock Interview
          </span>
        </div>
      </header>
    );
  }

  return (
    <header className="border-b border-rule bg-paper-white sticky top-0 z-10">
      <div className="max-w-3xl mx-auto px-4 sm:px-5 pt-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] font-bold text-lg">
              Peer Mock Interview
            </span>
            <span className="font-[family-name:var(--font-mono)] text-[11px] text-ink-faint tracking-wide">
              SSB
            </span>
          </div>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="font-[family-name:var(--font-display)] text-xs font-semibold text-ink-soft hover:text-pen-rust transition-colors"
          >
            Sign out
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto -mb-px">
          {links.map(link => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-2.5 text-sm whitespace-nowrap font-[family-name:var(--font-display)] border-b-[3px] transition-colors ${
                  active
                    ? "border-pen-green text-ink font-bold"
                    : "border-transparent text-ink-faint font-medium hover:text-ink"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
