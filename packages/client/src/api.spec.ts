import { JsonWebSignature } from "@peculiar/jose";
import { describe, expect, it } from "vitest";
import { ApiClient } from "./api";

describe("ApiClient", () => {
  it("externalAccountBinding has the URL of the newAccount request", async () => {
    const directory = {
      newNonce: "https://example.com/acme/new-nonce",
      newAccount: "https://example.com/acme/new-account",
    };
    let body = "";
    const fetch = async (url: string, init?: RequestInit) => {
      const headers = { "Content-Type": "application/json", "Replay-Nonce": "bm9uY2U", Location: "https://example.com/acme/account/1" };
      if (url === directory.newAccount) {
        body = init?.body as string;
        return new Response("{}", { status: 201, headers });
      }
      return new Response(init?.method === "HEAD" ? null : JSON.stringify(directory), { headers });
    };

    const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
    const client = await ApiClient.create(keys, "https://example.com/acme/directory", { fetch: fetch as typeof globalThis.fetch });
    const mac = new Uint8Array(32).fill(1);
    await client.newAccount({ externalAccountBinding: { kid: "kid-1", challenge: Buffer.from(mac).toString("base64url") } });

    const request = new JsonWebSignature();
    request.parse(body);
    expect(request.getProtected(crypto).url).toBe(directory.newAccount);

    const binding = new JsonWebSignature();
    binding.fromJSON(request.getPayload<{ externalAccountBinding: any }>().externalAccountBinding);
    expect(binding.getProtected()).toEqual({ alg: "HS256", kid: "kid-1", url: directory.newAccount });
    const hmac = await crypto.subtle.importKey("raw", mac, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    expect(await binding.verify(hmac, crypto)).toBe(true);
  });
});
