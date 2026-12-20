export const API_BASE_URL =
  process.env.NEXT_PUBLIC_ORBII_PROXY === "1" ? "" : process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function signalAuthFailure(response: Response) {
  if (typeof window === "undefined") return;
  if (response.headers.get("X-GitHub-Reconnect") === "1") {
    window.dispatchEvent(new Event("huntr:github-reconnect"));
  } else if (response.status === 401) {
    window.dispatchEvent(new Event("huntr:check-session"));
  }
}

export async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });
  if (!res.ok) {
    if (!path.startsWith("/api/v1/auth/")) signalAuthFailure(res);
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json();
}
