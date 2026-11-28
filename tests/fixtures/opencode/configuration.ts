import {
  ANTHROPIC_PROVIDER_PACKAGE,
  CHILD_AGENT_ID,
  FIXTURE_MODEL,
  HOSTNAME_FLAG,
  LISTEN_HOST,
  MODEL_CONTEXT_LIMIT,
  MODEL_OUTPUT_LIMIT,
  OPENAI_PROVIDER_PACKAGE,
  PARENT_AGENT_ID,
  PERMISSION_SINGLE,
  PERMISSION_WILDCARD,
  PORT_FLAG,
  SERVE_COMMAND,
  WILDCARD_ESCAPE,
} from "./constants"
import {
  type AgentMap,
  type ConfigurationInput,
  type OmnirouteModels,
  type PermissionEffect,
  type PermissionRule,
  type TestConfiguration,
} from "./types"

export function buildServeArguments(port: number): ReadonlyArray<string> {
  return [SERVE_COMMAND, HOSTNAME_FLAG, LISTEN_HOST, PORT_FLAG, String(port)]
}

export function buildOmnirouteModels(): OmnirouteModels {
  return {
    "cc/claude-haiku-5-5": {
      name: "Claude Haiku 5.5",
      package: ANTHROPIC_PROVIDER_PACKAGE,
      limit: { context: MODEL_CONTEXT_LIMIT, output: MODEL_OUTPUT_LIMIT },
    },
    "opencode-go/deepseek-v4.1-flash": {
      name: "DeepSeek V4.1 Flash",
      package: OPENAI_PROVIDER_PACKAGE,
      limit: { context: MODEL_CONTEXT_LIMIT, output: MODEL_OUTPUT_LIMIT },
    },
  }
}

export function buildGlobalPermissions(commands: ReadonlyArray<string>): ReadonlyArray<PermissionRule> {
  const rules: Array<PermissionRule> = [{ action: PERMISSION_WILDCARD, resource: PERMISSION_WILDCARD, effect: "deny" }]
  for (const command of commands) {
    rules.push({ action: "shell", resource: command, effect: "allow" })
  }
  rules.push({ action: "edit", resource: PERMISSION_WILDCARD, effect: "deny" })
  rules.push({ action: "external_directory", resource: PERMISSION_WILDCARD, effect: "deny" })
  return rules
}

export function buildAgents(): AgentMap {
  return {
    [PARENT_AGENT_ID]: {
      description: "Delegates one instruction to the child agent and stops.",
      mode: "primary",
      model: FIXTURE_MODEL,
      permissions: [{ action: "subagent", resource: CHILD_AGENT_ID, effect: "allow" }],
    },
    [CHILD_AGENT_ID]: {
      description: "Runs the single fixture command it is given.",
      mode: "subagent",
      model: FIXTURE_MODEL,
      permissions: [],
    },
  }
}

export function buildTestConfiguration(input: ConfigurationInput): TestConfiguration {
  return {
    plugins: [
      { package: input.pluginDirectory },
      { package: input.probeDirectory, options: { directory: input.probeRecords } },
    ],
    model: FIXTURE_MODEL,
    permissions: buildGlobalPermissions(input.fixtureCommands),
    agents: buildAgents(),
    providers: {
      omniroute: {
        name: "OmniRoute",
        env: ["OMNIROUTE_API_KEY"],
        package: OPENAI_PROVIDER_PACKAGE,
        settings: { baseURL: input.baseUrl },
        models: buildOmnirouteModels(),
      },
    },
    snapshots: false,
  }
}

function isPatternMatch(pattern: string, value: string): boolean {
  const source = pattern.replace(WILDCARD_ESCAPE, "\\$&")
  const wildcarded = source.replaceAll(PERMISSION_WILDCARD, ".*").replaceAll(PERMISSION_SINGLE, ".")
  return new RegExp(`^${wildcarded}$`, "i").test(value)
}

export function effectivePermission(
  rules: ReadonlyArray<PermissionRule>,
  action: string,
  resource: string,
): PermissionEffect {
  let effect: PermissionEffect = "ask"
  for (const rule of rules) {
    if (isPatternMatch(rule.action, action) && isPatternMatch(rule.resource, resource)) {
      effect = rule.effect
    }
  }
  return effect
}

export function hasPermissionAllowed(rules: ReadonlyArray<PermissionRule>, action: string, resource: string): boolean {
  return effectivePermission(rules, action, resource) === "allow"
}
