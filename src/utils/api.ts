const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();

if (import.meta.env.PROD && !configuredApiBaseUrl) {
  throw new Error("VITE_API_BASE_URL must be configured for production.");
}

export const API_BASE_URL = (
  configuredApiBaseUrl || "http://localhost:8080"
).replace(/\/+$/, "");

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export type SessionTokenGetter = () => Promise<string | null>;

export async function authenticatedFetch(
  path: string,
  getToken: SessionTokenGetter,
  init: RequestInit = {},
): Promise<Response> {
  const token = await getToken();
  if (!token) throw new Error("Your session has expired. Please sign in again.");

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  try {
    return await fetch(apiUrl(path), { ...init, headers });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Could not connect to the Skillora API at ${API_BASE_URL}. Check that the backend is running and VITE_API_BASE_URL points to it.`,
        { cause: error },
      );
    }
    throw error;
  }
}

export async function setAccountRole(
  role: "candidate" | "employer",
  getToken: SessionTokenGetter,
): Promise<void> {
  const response = await authenticatedFetch("/api/account/role", getToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.detail || `Could not set account role (${response.status})`);
  }
}
