import { type ForegroundOptions } from "#vigia/modules"

export type ResolutionKind = "resolved" | "rejected"

export interface Resolution {
  kind: ResolutionKind
  options: ForegroundOptions
  reason: string
}
