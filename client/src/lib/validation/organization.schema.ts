
import { z } from "zod";

export const organizationSchema = z.object({
  name: z
    .string()
    .min(2, "Organization name must be at least 2 characters")
    .max(100, "Organization name is too long"),

  slug: z
    .string()
    .min(3, "Slug must be at least 3 characters")
    .max(50, "Slug is too long")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use lowercase letters, numbers and hyphens only"
    ),

  type: z.enum([
    "RETAIL",
    "WHOLESALE",
    "DISTRIBUTION",
    "MANUFACTURING",
    "OTHER",
  ]),

  email: z.string().email("Enter a valid email address"),

  phone: z
    .string()
    .min(7, "Enter a valid phone number")
    .max(20, "Phone number is too long"),
});

export type OrganizationFormData = z.infer<
  typeof organizationSchema
>;
