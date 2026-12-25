"use client";

import { useState } from "react";
import { Boxes, Menu, X, ArrowUpRight } from "lucide-react";

const links = [
  ["Features", "#features"],
  ["How It Works", "#how-it-works"],
  ["Benefits", "#benefits"],
  ["FAQ", "#faq"],
];

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] container items-center justify-between px-5 lg:px-8">

        <a href="#" className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Boxes size={23} />
          </span>

          <span className="text-xl font-extrabold">
            StockPilot<span className="text-blue-600">360</span>
          </span>
        </a>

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

        <div className="hidden items-center gap-4 md:flex">
          <a href="/login" className="text-sm font-semibold">
            Log in
          </a>

          <a
            href="/register"
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white"
          >
            Get Started <ArrowUpRight size={16} />
          </a>
        </div>

        <button
          onClick={() => setOpen(!open)}
          className="rounded-lg p-2 md:hidden"
          aria-label="Toggle menu"
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>

      {open && (
        <nav className="flex flex-col gap-4 border-t bg-white px-5 py-5 md:hidden">
          {links.map(([name, href]) => (
            <a
              key={name}
              href={href}
              onClick={() => setOpen(false)}
            >
              {name}
            </a>
          ))}

          <a href="/login">Log in</a>
          <a
            href="/register"
            className="rounded-lg bg-blue-600 p-3 text-center text-white"
          >
            Get Started
          </a>
        </nav>
      )}
    </header>
  );
}
