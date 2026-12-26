"use client";

import { useState } from "react";
import { Boxes, Menu, X, ArrowUpRight, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession, authClient } from "@/lib/auth-client";

const links = [
  ["Features", "#features"],
  ["How It Works", "#how-it-works"],
  ["Benefits", "#benefits"],
  ["FAQ", "#faq"],
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const router = useRouter();
  const { data: session, isPending } = useSession();

  const isLoggedIn = !!session?.user;

  const handleLogout = async () => {
    setLoading(true);

    try {
      await authClient.signOut();
      setOpen(false);
      router.push("/");
      window.location.reload();
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/90 backdrop-blur-xl">
      <div className="container mx-auto flex h-[76px] items-center justify-between px-5 lg:px-8">

        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Boxes size={23} />
          </span>

          <span className="text-xl font-extrabold">
            StockPilot<span className="text-blue-600">360</span>
          </span>
        </Link>

        {/* Navigation */}
        <nav className="hidden gap-8 md:flex">
          {links.map(([name, href]) => (
            <a
              key={name}
              href={href}
              className="text-sm font-medium text-slate-600 hover:text-blue-600"
            >
              {name}
            </a>
          ))}
        </nav>

        {/* Desktop Auth Buttons */}
        <div className="hidden items-center gap-4 md:flex">

          {!isPending && !isLoggedIn && (
            <>
              <Link href="/auth/login" className="text-sm font-semibold">
                Log in
              </Link>

              <Link
                href="/auth/register"
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Get Started <ArrowUpRight size={16} />
              </Link>
            </>
          )}

          {!isPending && isLoggedIn && (
            <button
              onClick={handleLogout}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl bg-red-50 px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:opacity-60"
            >
              <LogOut size={16} />
              {loading ? "Logging out..." : "Logout"}
            </button>
          )}

        </div>

        {/* Mobile Menu Button */}
        {!isPending && (
          <button
            onClick={() => setOpen(!open)}
            className="rounded-lg p-2 md:hidden"
            aria-label="Toggle menu"
          >
            {open ? <X /> : <Menu />}
          </button>
        )}
      </div>

      {/* Mobile Navigation */}
      {open && (
        <nav className="flex flex-col gap-4 border-t bg-white px-5 py-5 md:hidden">

          {links.map(([name, href]) => (
            <a
              key={name}
              href={href}
              onClick={() => setOpen(false)}
              className="text-sm text-slate-600"
            >
              {name}
            </a>
          ))}

          {!isPending && !isLoggedIn && (
            <>
              <Link
                href="/auth/login"
                onClick={() => setOpen(false)}
              >
                Log in
              </Link>

              <Link
                href="/auth/register"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-blue-600 p-3 text-center text-white"
              >
                Get Started
              </Link>
            </>
          )}

          {!isPending && isLoggedIn && (
            <button
              onClick={handleLogout}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg bg-red-50 p-3 font-semibold text-red-600 disabled:opacity-60"
            >
              <LogOut size={16} />
              {loading ? "Logging out..." : "Logout"}
            </button>
          )}

        </nav>
      )}
    </header>
  );
}