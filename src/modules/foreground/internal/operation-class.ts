import {
  BUILD_PATTERN,
  CI_PATTERN,
  CLASS_BUILD,
  CLASS_CI,
  CLASS_INSTALL,
  CLASS_SHELL,
  CLASS_WAIT,
  INSTALL_PATTERN,
  WAIT_PATTERN,
} from "./constants"
import { type OperationClass } from "./types"

export function classifyOperation(command: string): OperationClass {
  if (WAIT_PATTERN.test(command)) {
    return CLASS_WAIT
  }
  if (CI_PATTERN.test(command)) {
    return CLASS_CI
  }
  if (INSTALL_PATTERN.test(command)) {
    return CLASS_INSTALL
  }
  if (BUILD_PATTERN.test(command)) {
    return CLASS_BUILD
  }
  return CLASS_SHELL
}
