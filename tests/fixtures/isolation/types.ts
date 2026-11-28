export interface ScratchLayout {
  root: string
  home: string
  appData: string
  localAppData: string
  configBase: string
  configDir: string
  configFile: string
  dataBase: string
  cacheBase: string
  stateBase: string
  tempBase: string
  work: string
  project: string
  projectAlt: string
  fixture: string
  install: string
  probe: string
  databaseFile: string
}

export interface EnvironmentEntry {
  name: string
  value: string
}

export interface PreflightRoots {
  data: string
  cache: string
  config: string
  state: string
  tmp: string
}

export interface PreflightReport {
  homedir: string
  tmpdir: string
  cwd: string
  appData: string
  localAppData: string
  configDir: string
  databaseFile: string
  roots: PreflightRoots
}

export interface PreflightDecision {
  approved: boolean
  reasons: ReadonlyArray<string>
}

export interface NamedPath {
  name: string
  value: string
}

export interface Deferred {
  promise: Promise<void>
  resolve(): void
}

export type DeferredSettle = () => void

export type MaybeString = string | null

export type LinkType = "dir" | "file" | "junction"
