export interface ReleasePipe {
  name: string
  arrived: Promise<void>
  release(): void
  close(): Promise<void>
}

export interface FixtureCommand {
  command: string
  scriptPath: string
  pipeName: string
  marker: string
}
