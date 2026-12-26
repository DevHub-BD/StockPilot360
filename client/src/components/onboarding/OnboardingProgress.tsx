
const steps = [
  { number: 1, title: "Account", description: "Create account" },
  { number: 2, title: "Organization", description: "Company details" },
  { number: 3, title: "Dashboard", description: "Get started" },
];

export default function OnboardingProgress() {
  const currentStep = 2;

  return (
    <div className="mb-8 flex items-center justify-between">
      {steps.map((step, index) => (
        <div key={step.number} className="flex flex-1 items-center">
          <div className="flex flex-col items-center">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold ${
                step.number <= currentStep
                  ? "bg-blue-600 text-white"
                  : "bg-slate-200 text-slate-500"
              }`}
            >
              {step.number < currentStep ? "✓" : step.number}
            </div>

            <p className="mt-2 text-xs font-semibold text-slate-700">
              {step.title}
            </p>

            <p className="hidden text-xs text-slate-400 sm:block">
              {step.description}
            </p>
          </div>

          {index !== steps.length - 1 && (
            <div className="mx-2 mb-7 h-px flex-1 bg-slate-200" />
          )}
        </div>
      ))}
    </div>
  );
}
