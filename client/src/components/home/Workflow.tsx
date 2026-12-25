
const steps = [
  {
    n: "01",
    title: "Set up your organization",
    desc: "Create your workspace, invite your team, and configure business settings.",
  },
  {
    n: "02",
    title: "Manage your operations",
    desc: "Add products, organize warehouses, manage suppliers, and process orders.",
  },
  {
    n: "03",
    title: "Grow with insights",
    desc: "Monitor performance, identify low stock, and make smarter business decisions.",
  },
];

export default function Workflow() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-24 bg-slate-950 px-5 py-24 text-white lg:px-8"
    >
      <div className="mx-auto container">

        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-blue-400">
            Simple Workflow
          </span>

          <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">
            Get started in three simple steps.
          </h2>

          <p className="mt-5 text-slate-400">
            A connected workflow that keeps your entire business moving.
          </p>
        </div>

        <div className="mt-16 grid gap-8 md:grid-cols-3">
          {steps.map((step) => (
            <article key={step.n}>
              <span className="text-5xl font-extrabold text-blue-500/40">
                {step.n}
              </span>

              <h3 className="mt-6 text-xl font-bold">
                {step.title}
              </h3>

              <p className="mt-3 max-w-sm text-sm leading-7 text-slate-400">
                {step.desc}
              </p>
            </article>
          ))}
        </div>

      </div>
    </section>
  );
}
