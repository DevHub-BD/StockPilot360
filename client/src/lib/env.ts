function trimTrailingSlash(value: string | undefined) {
  return value?.replace(/\/$/, "");
}

export const env = {
  appUrl: trimTrailingSlash(process.env.NEXT_PUBLIC_APP_URL) ?? "",
  apiUrl: trimTrailingSlash(process.env.NEXT_PUBLIC_API_URL) ?? "",
};
