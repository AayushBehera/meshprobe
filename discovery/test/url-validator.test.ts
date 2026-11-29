// Unit tests for URL validator

import { describe, it, expect } from "vitest";
import { URLValidator } from "../src/url-validator.js";

describe("URLValidator", () => {
  let validator: URLValidator;

  beforeEach(() => {
    validator = new URLValidator();
  });

  describe("validate", () => {
    it("should accept valid HTTPS URL", () => {
      const result = validator.validate("https://example.com/agent-manifest.json");
      expect(result.isValid).toBe(true);
      expect(result.isAllowed).toBe(true);
      expect(result.scheme).toBe("https:");
      expect(result.hostname).toBe("example.com");
    });

    it("should accept valid HTTP URL", () => {
      const result = validator.validate("http://example.com/agent-manifest.json");
      expect(result.isValid).toBe(true);
      expect(result.isAllowed).toBe(true);
      expect(result.scheme).toBe("http:");
    });

    it("should reject FTP scheme", () => {
      const result = validator.validate("ftp://example.com/file");
      expect(result.isValid).toBe(true);
      expect(result.isAllowed).toBe(false);
      expect(result.reason).toContain("Scheme not allowed");
    });

    it("should reject file:// scheme", () => {
      const result = validator.validate("file:///etc/passwd");
      expect(result.isValid).toBe(true);
      expect(result.isAllowed).toBe(false);
    });

    it("should block localhost addresses", () => {
      const result = validator.validate("https://localhost/agent-manifest.json");
      expect(result.isValid).toBe(true);
      expect(result.isAllowed).toBe(false);
      expect(result.isLoopback).toBe(true);
    });

    it("should block 127.0.0.1", () => {
      const result = validator.validate("https://127.0.0.1/agent-manifest.json");
      expect(result.isValid).toBe(true);
      expect(result.isAllowed).toBe(false);
      expect(result.isLoopback).toBe(true);
    });

    it("should block private IP ranges", () => {
      const result = validator.validate("https://192.168.1.1/agent-manifest.json");
      expect(result.isValid).toBe(true);
      expect(result.isAllowed).toBe(false);
      expect(result.isPrivateIP).toBe(true);
    });

    it("should block metadata endpoints", () => {
      const result = validator.validate("https://169.254.169.254/latest/meta-data/");
      expect(result.isValid).toBe(true);
      expect(result.isAllowed).toBe(false);
      expect(result.isMetadataEndpoint).toBe(true);
    });

    it("should validate URL format", () => {
      const result = validator.validate("not-a-valid-url");
      expect(result.isValid).toBe(false);
      expect(result.isAllowed).toBe(false);
    });
  });

  describe("isSafe", () => {
    it("should return true for safe URLs", () => {
      expect(validator.isSafe("https://example.com/agent-manifest.json")).toBe(true);
    });

    it("should return false for unsafe URLs", () => {
      expect(validator.isSafe("https://localhost/agent-manifest.json")).toBe(false);
      expect(validator.isSafe("https://127.0.0.1/agent-manifest.json")).toBe(false);
      expect(validator.isSafe("https://192.168.1.1/agent-manifest.json")).toBe(false);
    });
  });
});