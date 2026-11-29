// Unit tests for network resolver

import { describe, it, expect } from "vitest";
import { NetworkResolver } from "../src/network-resolver.js";

describe("NetworkResolver", () => {
  let resolver: NetworkResolver;

  beforeEach(() => {
    resolver = new NetworkResolver();
  });

  describe("resolve", () => {
    it("should resolve valid JSON network", () => {
      const network = {
        tools: [
          {
            name: "test_agent",
            function: {
              description: "Test agent",
              parameters: { type: "object", properties: {} },
            },
            instructions: "Test instructions",
            tools: [],
          },
        ],
      };

      const result = resolver.resolve("https://example.com/test.network.json", {
        url: "https://example.com/test.network.json",
        statusCode: 200,
        statusText: "OK",
        headers: {},
        redirected: false,
        body: JSON.stringify(network),
      });

      expect(result.resolved).toBe(true);
      expect(result.network).toEqual(network);
      expect(result.validationErrors).toHaveLength(0);
    });

    it("should handle missing body", () => {
      const result = resolver.resolve("https://example.com/test.network.json", {
        url: "https://example.com/test.network.json",
        statusCode: 404,
        statusText: "Not Found",
        headers: {},
        redirected: false,
      });

      expect(result.resolved).toBe(false);
      expect(result.validationErrors).toHaveLength(1);
    });

    it("should validate network structure", () => {
      const invalidNetwork = {
        // Missing tools array
      };

      const result = resolver.resolve("https://example.com/test.network.json", {
        url: "https://example.com/test.network.json",
        statusCode: 200,
        statusText: "OK",
        headers: {},
        redirected: false,
        body: JSON.stringify(invalidNetwork),
      });

      expect(result.resolved).toBe(false);
      expect(result.validationErrors).toContain("Network must have 'tools' array");
    });

    it("should handle empty tools array", () => {
      const invalidNetwork = {
        tools: [],
      };

      const result = resolver.resolve("https://example.com/test.network.json", {
        url: "https://example.com/test.network.json",
        statusCode: 200,
        statusText: "OK",
        headers: {},
        redirected: false,
        body: JSON.stringify(invalidNetwork),
      });

      expect(result.resolved).toBe(false);
      expect(result.validationErrors).toContain("Network 'tools' array is empty");
    });
  });

  describe("extractAgents", () => {
    it("should extract agent information", () => {
      const network = {
        tools: [
          {
            name: "agent1",
            function: {
              description: "First agent",
              parameters: {},
            },
            instructions: "Instructions",
            tools: ["https://example.com/peer1", "https://example.com/peer2"],
          },
          {
            name: "agent2",
            function: {
              description: "Second agent",
              parameters: {},
            },
            tools: [],
          },
        ],
      };

      const agents = resolver.extractAgents(network);

      expect(agents).toHaveLength(2);
      expect(agents[0].name).toBe("agent1");
      expect(agents[0].description).toBe("First agent");
      expect(agents[0].canCall).toEqual(["https://example.com/peer1", "https://example.com/peer2"]);
      expect(agents[1].name).toBe("agent2");
      expect(agents[1].canCall).toEqual([]);
    });
  });

  describe("hasPeerReference", () => {
    it("should detect peer references", () => {
      const network = {
        tools: [
          {
            name: "agent1",
            tools: ["https://example.com/peer1"],
          },
        ],
      };

      expect(resolver.hasPeerReference(network, "https://example.com/peer1")).toBe(true);
      expect(resolver.hasPeerReference(network, "https://example.com/peer2")).toBe(false);
    });
  });
});