import { redirect } from "next/navigation";

// Legacy route kept for compatibility; the platform dashboard lives at /platform/dashboard.
export default function AdminPage() {
  redirect("/platform/dashboard");
}
