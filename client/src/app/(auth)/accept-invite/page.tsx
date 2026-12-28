import AcceptInviteForm from "@/features/auth/AcceptInviteForm";

export const instant = false;

export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  return <AcceptInviteForm token={token} />;
}
