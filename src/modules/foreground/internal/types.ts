export type OperationClass = "espera explícita" | "acompanhamento de CI" | "teste/build" | "instalação" | "shell"

export type Eligibility = "eligible" | "ineligible"

export type ObservationKind =
  | "session-created"
  | "tool-before"
  | "tool-after"
  | "tool-called"
  | "tool-progress"
  | "tool-success"
  | "tool-failed"
  | "shell-created"
  | "shell-exited"
  | "session-idle"
  | "session-deleted"
  | "unload"

export interface Observation {
  kind: ObservationKind
  at: number
  sessionID?: string
  parentID?: string
  messageID?: string
  callID?: string
  tool?: string
  codemode?: boolean
  background?: boolean
  status?: string
  shellID?: string
  startedAt?: number
  promotion?: boolean
  command?: string
}

export interface Target {
  childID: string
  parentID: string
  messageID: string
  callID: string
}

export type MaybeTarget = Target | null

export interface Confirmation {
  parentID?: string
  partRunning?: boolean
}

export interface NoticeMetadata {
  kind: string
  childID: string
  messageID: string
  callID: string
  operationClass: OperationClass
}

export interface Notice {
  sessionID: string
  id: string
  description: string
  text: string
  metadata: NoticeMetadata
}

export interface NoticeInput {
  target: Target
  operationClass: OperationClass
  startedAt: number
  at: number
}

export type CallPhase = "seen" | "armed" | "terminal" | "notified"

export type ActionKind = "arm" | "cancel"

export interface Action {
  kind: ActionKind
  callID: string
  delayMs: number
}

export interface CallState {
  childID: string
  messageID: string
  callID: string
  phase: CallPhase
  operationClass: OperationClass
  shellID?: string
  parentID?: string
  startedAt?: number
}

export interface ShellRecord {
  shellID: string
  startedAt: number
}

export interface ForegroundState {
  thresholdMs: number
  calls: ReadonlyMap<string, CallState>
  shells: ReadonlyMap<string, ShellRecord>
  parents: ReadonlyMap<string, string>
  commands: ReadonlyMap<string, string>
}

export interface Reduction {
  state: ForegroundState
  actions: ReadonlyArray<Action>
}

export interface Runtime {
  state: ForegroundState
  timers: Map<string, CancelHandle>
  disposed: boolean
}

export interface CancelHandle {
  cancel(): void
}

export type Tick = () => void

export type MaybeCall = CallState | null

export type MaybeShell = ShellRecord | null

export type CallMatcher = (call: CallState) => boolean
