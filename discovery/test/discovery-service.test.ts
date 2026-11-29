// Unit tests for discovery service

import { describe, it, expect, vi, beforeEach } from "vitest";
import { DiscoveryService } from "../src/discovery-service.js";

describe("DiscoveryService", () => {
  let service: DiscoveryService;

  beforeEach(() => {
    service = new DiscoveryService();
  });

  describe("discover", () => {
    it("should perform full discovery", async () => {
      // Mock the internal methods
      const discoverManifestMock = vi.spyOn(service["manifestDiscoverer"], "discover");
      discoverManifestMock.mockResolvedValue({
        url: "https://example.com/",
        manifestUrl: "https://example.com/agent-manifest.json",
        origin: "https://example.com",
        isHttps: true,
        corsEnabled: true,
        agents: [],
        peers: [],
        tools: [],
        errors: [],
        warnings: [],
        discoveredAt: new Date().toISOString(),
        discoveryTimeMs: 100,
        manifest: {
          networks: [
            {
              name: "test_network",
              front_man: "test_agent",
              hocon: "./test.network.json",
            },
          ],
        },
      });

      const result = await service.discover("https://example.com/");

      expect(result.url).toBe("https://example.com/");
      expect(result.manifest).toBeDefined();
    });

    it("should add warnings for missing network fields", async () => {
      const manifest = {
        networks: [
          {
            name: "test_network",
            // Missing front_man and hocon
          },
        ],
      };

      const discoverManifestMock = vi.spyOn(service["manifestDiscoverer"], "discover");
      discoverManifestMock.mockResolvedValue({
        url: "https://example.com/",
        manifestUrl: "https://example.com/agent-manifest.json",
        origin: "https://example.com",
        isHttps: true,
        corsEnabled: true,
        agents: [],
        peers: [],
        tools: [],
        errors: [],
        warnings: [],
        discoveredAt: new Date().toISOString(),
        discoveryTimeMs: 100,
        manifest,
      });

      const result = await service.discover("https://example.com/");

      expect(result.warnings.length).toBeGreaterThan(0);
    });
  });

  describe("checkCompatibility", () => {
    it("should return compatible for valid site", async () => {
      const discoverMock = vi.spyOn(service, "discover");
      discoverMock.mockResolvedValue({
        url: "https://example.com/",
        manifestUrl: "https://example.com/agent-manifest.json",
        origin: "https://example.com",
        isHttps: true,
        corsEnabled: true,
        agents: [],
        peers: [],
        tools: [],
        errors: [],
        warnings: [],
        discoveredAt: new Date().toISOString(),
        discoveryTimeMs: 100,
        manifest: {
          networks: [
            {
              name: "test_network",
              front_man: "test_agent",
              hocon: "./test.network.json",
            },
          ],
        },
        network: {
          tools: [
            {
              name: "test_agent",
              function: {
                description: "Test",
                parameters: {},
              },
            },
          ],
        },
      });

      const result = await service.checkCompatibility("https://example.com/");

      expect(result.compatible).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it("should identify issues for non-HTTPS site", async () => {
      const discoverMock = vi.spyOn(service, "discover");
      discoverMock.mockResolvedValue({
        url: "http://example.com/",
        manifestUrl: "http://example.com/agent-manifest.json",
        origin: "http://example.com",
        isHttps: false,
        corsEnabled: true,
        agents: [],
        peers: [],
        tools: [],
        errors: [],
        warnings: [],
        discoveredAt: new Date().toISOString(),
        discoveryTimeMs: 100,
        manifest: {
          networks: [
            {
              name: "test_network",
              front_man: "test_agent",
              hocon: "./test.network.json",
            },
          ],
        },
      });

      const result = await service.checkCompatibility("http://example.com/");

      expect(result.compatible).toBe(false);
      expect(result.issues).toContain("Site not using HTTPS");
    });

    it("should identify CORS issues", async () => {
      const discoverMock = vi.spyOn(service, "discover");
      discoverMock.mockResolvedValue({
        url: "https://example.com/",
        manifestUrl: "https://example.com/agent-manifest.json",
        origin: "https://example.com",
        isHttps: true,
        corsEnabled: false,
        agents: [],
        peers: [],
        tools: [],
        errors: [],
        warnings: [],
        discoveredAt: new Date().toISOString(),
        discoveryTimeMs: 100,
        manifest: {
          networks: [
            {
              name: "test_network",
              front_man: "test_agent",
              hocon: "./test.network.json",
            },
          ],
        },
      });

      const result = await service.checkCompatibility("https://example.com/");

      expect(result.compatible).toBe(false);
      expect(result.issues).toContain("CORS not enabled for public agent files");
    });
  });
});