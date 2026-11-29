// Discovery module types

export interface AgentManifest {
  brand?: string;
  networks: Array<{
    name: string;
    front_man: string;
    hocon: string;
    description?: string;
    tags?: string[];
    sample_queries?: string[];
  }>;
  llm_router?: {
    base_url: string;
    mock?: boolean;
    byok_router?: string;
    publisher_funded?: boolean;
  };
  allowed_peers?: string[];
  peer_policy?: {
    mode: "open" | "closed";
    deny_origins?: string[];
    note?: string;
  };
  agent_mcp?: {
    protocol: string;
    network: string;
    front_man: string;
    available: boolean;
    reason?: string;
  };
  theme?: {
    primary: string;
    secondary?: string;
  };
  linking?: {
    protocol: string;
    exports: Array<{
      network: string;
      front_man: string;
      aliases?: string[];
      url: string;
    }>;
    imports?: Array<{
      network: string;
      url: string;
    }>;
    link_updates?: {
      mode: "browser-local" | "server";
    };
  };
  deployment?: {
    mode: "static" | "dynamic";
    self_contained_runtime?: boolean;
    browser_mock?: boolean;
    direct_byok?: boolean;
    direct_mcp_requires_cors?: boolean;
    public_mcp_facade?: boolean;
  };
  actions?: {
    version: number;
    module: string;
    bridge: string;
    agentTools: string[];
  };
}

export interface AgentNetwork {
  metadata?: {
    description?: string;
    sample_queries?: string[];
  };
  tools: Agent[];
  llm_config?: {
    model_name: string;
    provider?: string;
  };
  max_steps?: number;
  max_iterations?: number;
  cruse?: {
    version: number;
  };
  link_labels?: Record<string, string>;
  commondefs?: {
    replacement_strings?: Record<string, string>;
  };
}

export interface Agent {
  name: string;
  function: {
    description: string;
    parameters: Record<string, any>;
  };
  instructions?: string;
  tools?: Array<string | { url: string; tools?: string[] }>;
}

export interface DiscoveryResult {
  url: string;
  manifestUrl: string;
  networkUrl: string;
  origin: string;
  isHttps: boolean;
  corsEnabled: boolean;
  manifest?: AgentManifest;
  network?: AgentNetwork;
  agents: AgentInfo[];
  peers: PeerInfo[];
  tools: ToolInfo[];
  errors: string[];
  warnings: string[];
  discoveredAt: string;
  discoveryTimeMs: number;
}

export interface AgentInfo {
  name: string;
  description: string;
  canCall: string[];
}

export interface PeerInfo {
  url: string;
  label?: string;
  allowed: boolean;
  reason?: string;
}

export interface ToolInfo {
  name: string;
  type: "agent" | "website" | "mcp";
  description: string;
}

export interface ValidationResult {
  testId: string;
  name: string;
  status: "PASS" | "FAIL" | "WARNING" | "INCONCLUSIVE";
  expected: string;
  actual: string;
  evidence: string;
  remediation?: string;
}

export interface TestExecution {
  executionId: string;
  targetUrl: string;
  targetOrigin: string;
  startTime: string;
  endTime?: string;
  results: ValidationResult[];
  summary: {
    total: number;
    pass: number;
    fail: number;
    warning: number;
    inconclusive: number;
  };
}