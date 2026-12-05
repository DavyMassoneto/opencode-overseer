export const POWERSHELL_EXECUTABLE = "powershell.exe"

export const POWERSHELL_FLAGS = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"]

export const FIXTURE_SCRIPT_NAME = "shell-fixture.ps1"

export const FIXTURE_PIPE_ENVIRONMENT_ARGUMENT = "-PipeName"

export const FIXTURE_MARKER_ARGUMENT = "-Marker"

export const FIXTURE_MARKER = "overseer-fixture-done"

export const FIXTURE_PIPE_PREFIX = "overseer-phase0-"

export const RELEASE_LINE = "release\n"
