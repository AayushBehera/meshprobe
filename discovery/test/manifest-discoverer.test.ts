// Unit tests for manifest discoverer

import { describe, it, expect, vi, beforeEach } from "vitest";
import { ManifestDiscoverer } from "../src/manifest-discoverer.js";

describe("ManifestDiscoverer", () => {
  let discoverer: ManifestDiscoverer;

  beforeEach(() => {
    discoverer = new ManifestDiscoverer({
      timeoutMs: 5000,
      maxRedirects: 3,
    });
  });

  describe("discover", () => {
    it("should discover valid manifest", async () => {
      const mockManifest = {
        networks: [
          {
            name: "test_network",
            front_man: "test_agent",
            hocon: "./test.network.json",
          },
        ],
      };

      const mockHttp = {
        ok: true,
        status: 200,
        headers: new Headers({
          "content-type": "application/json",
          "access-control-allow-origin": "*",
        }),
        text: () => Promise.resolve(JSON.stringify(mockManifest)),
      };

      // Mock global fetch
      (global as any).fetch = vi.fn().mockResolvedValue(mockHttp);

      const result = await discoverer.discover("https://example.com/");

      expect(result.url).toBe("https://example.com/");
      expect(result.manifest).toEqual(mockManifest);
      expect(result.origin).toBe("https://example.com");
      expect(result.isHttps).toBe(true);
      expect(result.corsEnabled).toBe(true);
    });

    it("should return errors when manifest not found", async () => {
      const mockHttp = {
        ok: false,
        status: 404,
        headers: new Headers({}),
        text: () => Promise.resolve("Not Found"),
      };

      (global as any).fetch = vi.fn().mockResolvedValue(mockHttp);

      const result = await discoverer.discover("https://example.com/");

      expect(result.manifest).toBeUndefined();
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.agents).toHaveLength(0);
      expect(result.peers).toHaveLength(0);
    });

    it("should validate URL and reject unsafe URLs", async () => {
      const result = await discoverer.discover("https://localhost/test/");

      expect(result.url).toBe("https://localhost/test/");
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain("loopback");
    });
  });
});