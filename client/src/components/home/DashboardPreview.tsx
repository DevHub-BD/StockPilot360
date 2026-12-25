
import {
  Package,
  Warehouse,
  ClipboardList,
  ShoppingCart,
  TrendingUp,
  Zap,
} from "lucide-react";

const stats = [
  { label: "Total Products", value: "2,450", Icon: Package },
  { label: "Warehouses", value: "08", Icon: Warehouse },
  { label: "Purchase Orders", value: "124", Icon: ClipboardList },
  { label: "Sales Orders", value: "856", Icon: ShoppingCart },
];

export default function DashboardPreview() {
  return (
    <div className="relative mx-auto w-full container">
      <div className="absolute -inset-5 rounded-full bg-blue-100/70 blur-3xl" />

      <div className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-5">

        <div className="flex items-center justify-between border-b pb-4">
          <div>
            <p className="font-bold">StockPilot 360</p>
            <p className="text-xs text-slate-400">Workspace Dashboard</p>
          </div>

          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-600">
            ● System Online
          </span>
        </div>

        <div className="py-4">
          <h3 className="font-bold">Business Overview</h3>
          <p className="text-xs text-slate-400">
            Monitor your business performance
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map(({ label, value, Icon }) => (
            <div key={label} className="rounded-xl bg-slate-50 p-3">
              <Icon size={18} className="mb-3 text-blue-600" />
              <p className="text-[10px] text-slate-400">{label}</p>
              <p className="text-xl font-extrabold">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1.4fr_1fr]">

          <div className="rounded-xl border p-3">
            <div className="mb-4 flex justify-between text-sm font-bold">
              Sales Overview
              <TrendingUp className="text-emerald-500" size={17} />
            </div>

            <div className="flex h-32 items-end gap-2">
              {[42, 65, 48, 78, 58, 90, 68, 100, 73, 85, 62, 96].map(
                (height, index) => (
                  <div
                    key={index}
                    className="flex-1 rounded-t bg-blue-500/80"
                    style={{ height: `${height}%` }}
                  />
                )
              )}
            </div>

            <div className="mt-2 flex justify-between text-[10px] text-slate-400">
              <span>Jan</span>
              <span>Mar</span>
              <span>Jun</span>
              <span>Sep</span>
              <span>Dec</span>
            </div>
          </div>

          <div className="rounded-xl border p-3">
            <p className="mb-4 text-sm font-bold">Stock Status</p>

            <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full border-[13px] border-blue-500 border-r-emerald-400 border-b-amber-400">
              <div className="text-center font-extrabold">
                85%
                <p className="text-[9px] font-normal text-slate-400">
                  Healthy
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-1 text-xs text-slate-500">
              <p>In Stock <b className="float-right">85%</b></p>
              <p>Low Stock <b className="float-right text-amber-600">10%</b></p>
              <p>Out of Stock <b className="float-right text-red-500">5%</b></p>
            </div>
          </div>

        </div>

        <div className="mt-3 flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50 p-3">
          <Zap size={18} className="text-amber-600" />
          <div>
            <p className="text-xs font-bold">Low Stock Alert</p>
            <p className="text-[10px] text-slate-500">
              12 products need restocking
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
