
"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const faqs = [
  {
    q: "What is StockPilot 360?",
    a: "StockPilot 360 is a multi-tenant SaaS platform designed to help retailers, distributors, and wholesalers manage inventory, warehouses, procurement, sales, and business performance.",
  },
  {
    q: "Can I manage multiple warehouses?",
    a: "Yes. You can manage stock across multiple warehouses, transfer products between locations, and monitor warehouse-wise inventory.",
  },
  {
    q: "Does StockPilot 360 support team roles?",
    a: "Yes. The platform is designed with role-based access control so organization owners can manage permissions for their teams.",
  },
  {
    q: "Can I track purchase and sales orders?",
    a: "Yes. You can manage purchase orders, goods receiving, sales orders, stock reservations, and order fulfillment.",
  },
];

export default function FAQ() {
  const [active, setActive] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="scroll-mt-24 bg-slate-50 px-5 py-24 lg:px-8"
    >
      <div className="mx-auto grid container gap-12 lg:grid-cols-[.8fr_1.2fr]">

        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-blue-600">
            FAQs
          </span>

          <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">
            Got questions?
            <br />
            We have answers.
          </h2>

          <p className="mt-5 leading-7 text-slate-500">
            Learn more about how StockPilot 360 can support your daily
            business operations.
          </p>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, index) => (
            <div
              key={faq.q}
              className="rounded-xl border bg-white px-5"
            >
              <button
                onClick={() =>
                  setActive(active === index ? null : index)
                }
                className="flex w-full items-center justify-between gap-4 py-5 text-left"
                aria-expanded={active === index}
              >
                <span className="text-sm font-bold sm:text-base">
                  {faq.q}
                </span>

                <ChevronDown
                  size={18}
                  className={`transition ${
                    active === index ? "rotate-180" : ""
                  }`}
                />
              </button>

              {active === index && (
                <p className="pb-5 text-sm leading-7 text-slate-500">
                  {faq.a}
                </p>
              )}
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
