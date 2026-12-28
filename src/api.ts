// Attach credentials only to this application's own API, never public sources.
export const apiFetch: typeof fetch = async (input, init) => {
  const url = new URL(
    input instanceof Request ? input.url : String(input),
    window.location.origin,
  );
  let options = init;
  if (
    url.origin === window.location.origin &&
    url.pathname.startsWith("/api/")
  ) {
    const headers = new Headers(
      init?.headers || (input instanceof Request ? input.headers : undefined),
    );
    const token = localStorage.getItem("Crawlix2_session");
    if (token && !headers.has("Authorization"))
      headers.set("Authorization", `Bearer ${token}`);
    options = { ...init, headers };
  }
  const response = await globalThis.fetch(input, options);
  if (
    url.origin === window.location.origin &&
    url.pathname.startsWith("/api/") &&
    !url.pathname.startsWith("/api/auth/")
  ) {
    if (response.status === 401 && localStorage.getItem("Crawlix2_session"))
      window.dispatchEvent(new Event("crawlix-auth-expired"));
    if (response.status === 403) {
      const data = await response
        .clone()
        .json()
        .catch(() => ({}));
      window.dispatchEvent(
        new CustomEvent("crawlix-access-message", {
          detail: data.error || "Your role cannot perform this action.",
        }),
      );
    }
  }
  return response;
};
