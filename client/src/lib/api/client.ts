export type ApiErrorCode = "UNAUTHORIZED" | "FORBIDDEN" | "RATE_LIMITED" | "API_ERROR";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: ApiErrorCode,
  ) {
    super(message);
  }
}

export async function apiClient<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!configuredBaseUrl) {
    throw new ApiError(
      "NEXT_PUBLIC_API_URL is not configured.",
      0,
      "API_ERROR",
    );
  }

  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${configuredBaseUrl}${path}`, {
    ...init,
    credentials: "include",
    headers,
  });

  const data = await response.json().catch(() => null) as
    | { message?: string }
    | null;

  if (!response.ok) {
    const code: ApiErrorCode =
      response.status === 401
        ? "UNAUTHORIZED"
        : response.status === 403
          ? "FORBIDDEN"
          : response.status === 429
            ? "RATE_LIMITED"
            : "API_ERROR";

    throw new ApiError(
      data?.message || "The request could not be completed.",
      response.status,
      code,
    );
  }

  return data as T;
}
