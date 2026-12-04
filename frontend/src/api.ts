import type { ApiResponse } from "../../shared/types";

export interface ApiResult {
  response: Response;
  data: ApiResponse;
}

export async function requestApi(
  url: string,
  method = "GET",
  body?: unknown,
  csrfToken?: string
): Promise<ApiResult> {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (method !== "GET") headers.set("X-Requested-With", "SYED_WED");
  if (csrfToken) headers.set("X-CSRF-Token", csrfToken);

  const response = await fetch(url, {
    method,
    credentials: "same-origin",
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  let data: ApiResponse;
  try {
    data = (await response.json()) as ApiResponse;
  } catch {
    data = { message: "The server returned an invalid response." };
  }

  return { response, data };
}
