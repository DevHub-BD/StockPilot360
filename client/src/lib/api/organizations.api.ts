import { apiClient } from "./client";

export interface OrganizationInput {
  name: string;
  slug: string;
  type: string;
  email: string;
  phone: string;
}

export function createOrganization(data: OrganizationInput) {
  return apiClient<{ id?: string; message?: string }>("/api/organizations", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
