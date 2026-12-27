import { authClient } from "@/lib/auth-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

interface ApiRequestOptions
  extends Omit<RequestInit, "body" | "method"> {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
}

export async function apiRequest(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<unknown> {
  const { data, error } = await authClient.token();

  if (error || !data?.token) {
    throw new Error("Authentication required. Please login.");
  }

  const method = options.method ?? "GET";
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${data.token}`);

  let requestBody: BodyInit | undefined;
  if (options.body !== undefined) {
    requestBody =
      typeof options.body === "string"
        ? options.body
        : JSON.stringify(options.body);

  }

  if (requestBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    method,
    headers,
    body: requestBody,
  });

  const contentType = response.headers.get("content-type");
  const result: unknown =
    contentType?.includes("application/json")
      ? await response.json()
      : await response.text();

  if (!response.ok) {
    if (
      typeof result === "object" &&
      result !== null &&
      "message" in result &&
      typeof result.message === "string"
    ) {
      throw new Error(result.message);
    }

    throw new Error(
      typeof result === "string" && result
        ? result
        : "API request failed"
    );
  }

  return result;
}