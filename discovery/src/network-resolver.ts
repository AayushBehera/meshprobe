// Network definition resolution and validation

// For MVP, we implement minimal validation without requiring full runtime
// In a full implementation, you would:
// import { parseHocon } from "@cognizant/agentify-website/runtime/hocon.js";
// import { validateNetwork } from "@cognizant/agentify-website/runtime/kernel.js";

import type {
  DiscoveryResult,
  AgentNetwork,
  Agent,
  HttpResponse,
} from "./types.js";

export class NetworkResolver {
  /**
   * Resolve and validate a network definition from discovery results.
   */
  resolve(networkUrl: string, http: HttpResponse): {
    resolved: boolean;
    network?: AgentNetwork;
    validationErrors: string[];
    validationWarnings: string[];
  } {
    if (!http.body) {
      return {
        resolved: false,
        validationErrors: ["No body content in response"],
        validationWarnings: [],
      };
    }

    // Try to parse as JSON
    try {
      const network = JSON.parse(http.body);
      const validation = this.validateNetworkStructure(network);
      return {
        resolved: validation.valid,
        network: validation.valid ? network : undefined,
        validationErrors: validation.errors,
        validationWarnings: validation.warnings,
      };
    } catch {
      // HOCON parsing would go here in a full implementation
      return {
        resolved: false,
        validationErrors: ["Failed to parse network definition as JSON. HOCON parsing requires full runtime."],
        validationWarnings: [],
      };
    }
  }

  /**
   * Validate network structure against expected format.
   */
  validateNetworkStructure(network: any): {
    valid: boolean;
    errors: string[];
    warnings: string[];
  } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!network || typeof network !== "object") {
      errors.push("Network is not a valid object");
      return { valid: false, errors, warnings };
    }

    // Check required fields
    if (!network.tools || !Array.isArray(network.tools)) {
      errors.push("Network must have 'tools' array");
      return { valid: false, errors, warnings };
    }

    if (network.tools.length === 0) {
      errors.push("Network 'tools' array is empty");
      return { valid: false, errors, warnings };
    }

    // Validate agents
    for (const tool of network.tools) {
      if (!tool.name) {
        errors.push("Tool missing 'name' field");
      } else {
        if (!tool.function || !tool.function.description) {
          errors.push(`Agent '${tool.name}' missing function description`);
        }
        if (!tool.instructions) {
          warnings.push(`Agent '${tool.name}' has no instructions`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Extract agent information from network.
   */
  extractAgents(network: AgentNetwork): Array<{ name: string; description: string; canCall: string[] }> {
    const agents: Array<{ name: string; description: string; canCall: string[] }> = [];

    if (network.tools && Array.isArray(network.tools)) {
      for (const tool of network.tools) {
        if (tool.name) {
          const canCall = (tool.tools ?? []).map((t: any) => {
            if (typeof t === "string") return t;
            if (t && typeof t === "object") return t.url ?? "unknown";
            return "unknown";
          });

          agents.push({
            name: tool.name,
            description: tool.function?.description ?? "No description",
            canCall,
          });
        }
      }
    }

    return agents;
  }

  /**
   * Check if an agent references a peer network.
   */
  hasPeerReference(network: AgentNetwork, peerUrl: string): boolean {
    for (const agent of network.tools ?? []) {
      if (agent.tools && Array.isArray(agent.tools)) {
        for (const tool of agent.tools) {
          const toolUrl = typeof tool === "string" ? tool : tool.url;
          if (toolUrl === peerUrl) return true;
        }
      }
    }
    return false;
  }

  /**
   * Find the front agent in a network.
   */
  findFrontAgent(network: AgentNetwork): string | undefined {
    // Try to find agent with instructions
    for (const tool of network.tools ?? []) {
      if (tool.instructions && !tool.tools?.includes("demo_mode")) {
        return tool.name;
      }
    }

    // Fallback to first agent
    return network.tools?.[0]?.name;
  }
}