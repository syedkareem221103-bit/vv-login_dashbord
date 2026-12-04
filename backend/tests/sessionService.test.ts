import { describe, expect, it } from "bun:test";
import { hashSessionToken, readSessionCookie } from "../services/sessionService";

describe("session token helpers", () => {
  it("hashes the same token consistently and distinguishes different tokens", () => {
    const firstHash = hashSessionToken("opaque-session-token");

    expect(firstHash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashSessionToken("opaque-session-token")).toBe(firstHash);
    expect(hashSessionToken("different-session-token")).not.toBe(firstHash);
  });

  it("reads only the exact session cookie and preserves its full value", () => {
    expect(readSessionCookie("other=value; vv_session=token==; vv_session_extra=ignored")).toBe("token==");
    expect(readSessionCookie("vv_session_extra=ignored")).toBeNull();
    expect(readSessionCookie(undefined)).toBeNull();
  });
});
