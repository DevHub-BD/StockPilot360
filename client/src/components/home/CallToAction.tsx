
import { ArrowRight } from "lucide-react";

export default function CallToAction() {
  return (
    <section className="px-5 pb-24 lg:px-8">
      <div className="mx-auto container rounded-3xl bg-blue-600 px-7 py-16 text-center text-white sm:px-12">

        <span className="text-xs font-bold uppercase tracking-widest text-blue-100">
          Ready to take control?
        </span>

        <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-extrabold sm:text-5xl">
          Your business deserves a smarter way to operate.
        </h2>

        <p className="mx-auto mt-5 max-w-xl leading-7 text-blue-100">
          Bring your inventory, warehouses, procurement, and sales together
          with StockPilot 360.
        </p>

        <a
          href="/auth/register"
          className="mt-9 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-4 text-sm font-bold text-blue-700"
        >
          Get Started Now
          <ArrowRight size={17} />
        </a>

      </div>
    </section>
  );
}
