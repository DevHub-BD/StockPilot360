
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { shouldRedirectOnboardingToDashboard } from "@/lib/auth-flow";
import { prisma } from "@/lib/prisma";
import OnboardingForm from "@/features/onboarding/OnboardingForm";

export default async function OnboardingPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  let organizationId =
    session && "organizationId" in session.user &&
    typeof session.user.organizationId === "string"
      ? session.user.organizationId
      : null;
  if (!organizationId && session?.user?.id) {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { organizationId: true },
    });
    organizationId = user?.organizationId ?? null;
  }
  if (shouldRedirectOnboardingToDashboard(organizationId)) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full container">

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <OnboardingForm />
        </div>

      </div>
    </main>
  );
}
