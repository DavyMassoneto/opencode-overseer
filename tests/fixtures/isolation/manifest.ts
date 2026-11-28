import { randomBytes } from "node:crypto"
import { existsSync, lstatSync, mkdirSync, realpathSync } from "node:fs"
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path"
import {
  APPDATA_FOLDER,
  CACHE_FOLDER,
  CONFIG_FOLDER,
  DATA_FOLDER,
  DATABASE_FILE_NAME,
  FIXTURE_FOLDER,
  HERITABLE_CONFIG_NAMES,
  HOME_FOLDER,
  INSTALL_FOLDER,
  LOCALAPPDATA_FOLDER,
  OPENCODE_APPLICATION_FOLDER,
  PROBE_FOLDER,
  PROGRAM_DATA_ENVIRONMENT,
  PROJECT_ALT_FOLDER,
  PROJECT_FOLDER,
  RUN_FOLDER_PREFIX,
  SCRATCH_ROOT,
  STATE_FOLDER,
  TEMP_FOLDER,
  WORK_FOLDER,
} from "./constants"
import { systemConfigDirectory } from "./system-directory"
import { type NamedPath, type PreflightDecision, type ScratchLayout } from "./types"

export function planScratchLayout(root: string): ScratchLayout {
  const home = join(root, HOME_FOLDER)
  const configBase = join(root, CONFIG_FOLDER)
  const configDir = join(configBase, OPENCODE_APPLICATION_FOLDER)
  const work = join(root, WORK_FOLDER)
  return {
    root,
    home,
    appData: join(home, APPDATA_FOLDER),
    localAppData: join(home, LOCALAPPDATA_FOLDER),
    configBase,
    configDir,
    configFile: join(configDir, "opencode.jsonc"),
    dataBase: join(root, DATA_FOLDER),
    cacheBase: join(root, CACHE_FOLDER),
    stateBase: join(root, STATE_FOLDER),
    tempBase: join(root, TEMP_FOLDER),
    work,
    project: join(work, PROJECT_FOLDER),
    projectAlt: join(work, PROJECT_ALT_FOLDER),
    fixture: join(root, FIXTURE_FOLDER),
    install: join(root, INSTALL_FOLDER),
    probe: join(root, PROBE_FOLDER),
    databaseFile: join(root, DATA_FOLDER, DATABASE_FILE_NAME),
  }
}

export function createRunFolderName(): string {
  return `${RUN_FOLDER_PREFIX}${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`
}

export function isInside(parent: string, candidate: string): boolean {
  const relativePath = relative(resolve(parent), resolve(candidate))
  if (relativePath.length === 0) {
    return false
  }
  if (isAbsolute(relativePath)) {
    return false
  }
  return !relativePath.startsWith(`..${sep}`) && relativePath !== ".."
}

export function isWithin(parent: string, candidate: string): boolean {
  return resolve(parent) === resolve(candidate) || isInside(parent, candidate)
}

export function canonicalPath(path: string): string {
  const resolved = resolve(path)
  const remainder: Array<string> = []
  let existing = resolved
  while (!existsSync(existing)) {
    const parent = dirname(existing)
    if (parent === existing) {
      return resolved
    }
    remainder.unshift(basename(existing))
    existing = parent
  }
  return join(realpathSync(existing), ...remainder)
}

export function layoutPaths(layout: ScratchLayout): ReadonlyArray<NamedPath> {
  return [
    { name: "root", value: layout.root },
    { name: "home", value: layout.home },
    { name: "appData", value: layout.appData },
    { name: "localAppData", value: layout.localAppData },
    { name: "configBase", value: layout.configBase },
    { name: "configDir", value: layout.configDir },
    { name: "configFile", value: layout.configFile },
    { name: "dataBase", value: layout.dataBase },
    { name: "cacheBase", value: layout.cacheBase },
    { name: "stateBase", value: layout.stateBase },
    { name: "tempBase", value: layout.tempBase },
    { name: "work", value: layout.work },
    { name: "project", value: layout.project },
    { name: "projectAlt", value: layout.projectAlt },
    { name: "fixture", value: layout.fixture },
    { name: "install", value: layout.install },
    { name: "probe", value: layout.probe },
    { name: "databaseFile", value: layout.databaseFile },
  ]
}

export function ancestorPaths(target: string): ReadonlyArray<string> {
  const resolved = resolve(target)
  const root = parse(resolved).root
  const segments = resolved
    .slice(root.length)
    .split(sep)
    .filter((segment) => segment.length > 0)
  const paths: Array<string> = [root]
  let current = root
  for (const segment of segments) {
    current = join(current, segment)
    paths.push(current)
  }
  return paths
}

export function checkRootPlacement(layout: ScratchLayout): ReadonlyArray<string> {
  if (isInside(SCRATCH_ROOT, layout.root)) {
    return []
  }
  return [`The run root ${layout.root} is not a new subfolder of the approved scratch root ${SCRATCH_ROOT}.`]
}

function checkRootAbsent(layout: ScratchLayout): ReadonlyArray<string> {
  if (existsSync(layout.root)) {
    return [`The run root ${layout.root} already exists.`]
  }
  return []
}

function checkAncestorLinks(layout: ScratchLayout): ReadonlyArray<string> {
  const reasons: Array<string> = []
  for (const path of scratchAncestors(layout.root)) {
    const stats = lstatSync(path, { throwIfNoEntry: false })
    if (stats?.isSymbolicLink()) {
      reasons.push(`The ancestor ${path} is a link or junction.`)
    }
  }
  return reasons
}

function scratchAncestors(root: string): ReadonlyArray<string> {
  return ancestorPaths(root).filter((path) => isWithin(SCRATCH_ROOT, path))
}

function checkAncestorConfig(layout: ScratchLayout): ReadonlyArray<string> {
  const reasons: Array<string> = []
  const ancestors = ancestorPaths(layout.root)
  for (const path of ancestors.slice(0, ancestors.length - 1)) {
    for (const name of HERITABLE_CONFIG_NAMES) {
      if (existsSync(join(path, name))) {
        reasons.push(`The ancestor ${path} holds ${name}, which a test location could inherit.`)
      }
    }
  }
  return reasons
}

function checkSystemConfiguration(): ReadonlyArray<string> {
  const directory = systemConfigDirectory(process.platform, process.env)
  if (typeof directory !== "string") {
    return [`${PROGRAM_DATA_ENVIRONMENT} is not set, so the machine-wide opencode folder cannot be checked.`]
  }
  if (existsSync(directory)) {
    return [`${directory} exists and could add configuration to the test server.`]
  }
  return []
}

function checkDerivedPaths(layout: ScratchLayout): ReadonlyArray<string> {
  const reasons: Array<string> = []
  for (const path of layoutPaths(layout)) {
    if (path.name === "root") {
      continue
    }
    if (!isInside(layout.root, path.value)) {
      reasons.push(`The planned ${path.name} ${path.value} is outside the run root.`)
    }
  }
  return reasons
}

export function createScratchFolders(layout: ScratchLayout): void {
  for (const path of layoutPaths(layout)) {
    if (path.name.endsWith("File")) {
      continue
    }
    mkdirSync(path.value, { recursive: true })
  }
}

export function validateScratchLayout(layout: ScratchLayout): PreflightDecision {
  const reasons = [
    ...checkRootPlacement(layout),
    ...checkRootAbsent(layout),
    ...checkAncestorLinks(layout),
    ...checkAncestorConfig(layout),
    ...checkSystemConfiguration(),
    ...checkDerivedPaths(layout),
  ]
  return { approved: reasons.length === 0, reasons }
}
