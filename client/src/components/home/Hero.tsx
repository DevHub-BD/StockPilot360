
import { ArrowRight, Check } from "lucide-react";
import DashboardPreview from "./DashboardPreview";

export default function Hero() {
  return (
    <section className="px-5 py-20 lg:px-8 lg:py-28">
      <div className="mx-auto grid container items-center gap-16 lg:grid-cols-2">

        <div>
          <span className="rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700">
            One platform. Complete business control.
          </span>

          <h1 className="mt-7 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            Take control of your{" "}
            <span className="text-blue-600">inventory.</span>
            <br />
            Grow with confidence.
          </h1>

          <p className="mt-7 max-w-xl text-base leading-8 text-slate-500 sm:text-lg">
            Simplify inventory, procurement, warehouse, and sales operations
            with one powerful platform built to help your business move forward.
          </p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <a
              href="/auth/register"
              className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-7 py-4 text-sm font-bold text-white"
            >
              Start Managing Smarter
              <ArrowRight size={17} />
            </a>

            <a
              href="#features"
              className="rounded-xl border px-7 py-4 text-center text-sm font-bold"
            >
              Explore Features
            </a>
          </div>

          <div className="mt-8 flex flex-wrap gap-5 text-xs text-slate-500">
            {[
              "Real-time stock visibility",
              "Multi-warehouse support",
              "Role-based access",
            ].map((item) => (
              <span key={item} className="flex items-center gap-2">
                <Check size={15} className="text-emerald-500" />
                {item}
              </span>
            ))}
          </div>
        </div>

        <DashboardPreview />

      </div>
    </section>
  );
}
