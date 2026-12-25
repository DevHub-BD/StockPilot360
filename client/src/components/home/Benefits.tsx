
import { BarChart3, Check, Globe, Users } from "lucide-react";

const points = [
  ["Better stock visibility", "Know what you have and where it is."],
  ["Fewer operational mistakes", "Use consistent workflows and permissions."],
  ["Smarter decisions", "Understand your business through meaningful data."],
  ["Connected teams", "Bring procurement, warehouse, and sales together."],
];

export default function Benefits() {
  return (
    <section
      id="benefits"
      className="scroll-mt-24 px-5 py-24 lg:px-8"
    >
      <div className="mx-auto grid container items-center gap-14 lg:grid-cols-2">

        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-blue-600">
            Built for better decisions
          </span>

          <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">
            Stop guessing.
            <br />
            Start managing with clarity.
          </h2>

          <p className="mt-5 leading-8 text-slate-500">
            Keep your business connected with accurate inventory records,
            clear workflows, and useful insights.
          </p>

          <div className="mt-8 space-y-5">
            {points.map(([title, desc]) => (
              <div key={title} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <Check size={14} />
                </span>

                <div>
                  <p className="font-bold">{title}</p>
                  <p className="mt-1 text-sm text-slate-500">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl bg-blue-50 p-6 sm:p-10">
          <div className="rounded-2xl bg-white p-6 shadow-xl">

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-400">
                  INVENTORY INSIGHTS
                </p>
                <h3 className="mt-2 text-xl font-extrabold">
                  Stock Health
                </h3>
              </div>
              <BarChart3 className="text-blue-600" />
            </div>

            <div className="mt-8 space-y-6">
              {[
                { n: "Available Stock", v: "85%", w: "85%", c: "bg-blue-600" },
                { n: "Reserved Stock", v: "10%", w: "10%", c: "bg-amber-400" },
                { n: "Damaged Stock", v: "5%", w: "5%", c: "bg-red-400" },
              ].map((item) => (
                <div key={item.n}>
                  <div className="mb-2 flex justify-between text-sm">
                    <span>{item.n}</span>
                    <b>{item.v}</b>
                  </div>

                  <div className="h-2.5 rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${item.c}`}
                      style={{ width: item.w }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-9 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-4">
                <Globe className="text-blue-600" />
                <p className="mt-3 text-xs text-slate-400">Locations</p>
                <b className="text-xl">08</b>
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <Users className="text-blue-600" />
                <p className="mt-3 text-xs text-slate-400">Team Members</p>
                <b className="text-xl">24</b>
              </div>
            </div>

          </div>
        </div>

      </div>
    </section>
  );
}
