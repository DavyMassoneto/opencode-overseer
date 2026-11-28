import { Plugin } from "@opencode/plugin"
import { PROBE_PLUGIN_ID } from "./constants"
import { setupProbe } from "./server"

export default Plugin.define({ id: PROBE_PLUGIN_ID, setup: setupProbe })
