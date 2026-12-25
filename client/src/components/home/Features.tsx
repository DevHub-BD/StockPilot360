
import {
  BarChart3,
  Package,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Warehouse,
} from "lucide-react";

const items = [
  {
    Icon: Package,
    title: "Smart Inventory",
    desc: "Track products, stock movements, and inventory levels from one centralized platform.",
  },
  {
    Icon: Warehouse,
    title: "Multi-Warehouse",
    desc: "Manage multiple warehouses, transfer stock, and monitor availability across locations.",
  },
  {
    Icon: Truck,
    title: "Procurement Management",
    desc: "Manage suppliers, purchase orders, goods receiving, and procurement workflows.",
  },
  {
    Icon: ShoppingCart,
    title: "Sales Management",
    desc: "Create sales orders, reserve inventory, and track fulfillment without overselling.",
  },
  {
    Icon: BarChart3,
    title: "Business Analytics",
    desc: "Turn inventory and sales data into useful insights with reports and dashboards.",
  },
  {
    Icon: ShieldCheck,
    title: "Secure Team Access",
    desc: "Control access with role-based permissions and organization-level data isolation.",
  },
];

export default function Features() {
  return (
    <section
      id="features"
      className="scroll-mt-24 px-5 py-24 lg:px-8"
    >
      <div className="mx-auto container">

        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-blue-600">
            Powerful Features
          </span>

          <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">
            Everything in one place.
            <br />
            <span className="text-blue-600">
              Nothing out of control.
            </span>
          </h2>

          <p className="mt-5 text-slate-500">
            Manage your business operations with tools that work together.
          </p>
        </div>

        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ Icon, title, desc }) => (
            <article
              key={title}
              className="group rounded-2xl border p-7 transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white">
                <Icon size={23} />
              </div>

              <h3 className="mt-6 text-lg font-bold">{title}</h3>

              <p className="mt-3 text-sm leading-7 text-slate-500">
                {desc}
              </p>
            </article>
          ))}
        </div>

      </div>
    </section>
  );
}
