/**
 * The measurement environment, written with every result: without it a
 * number cannot be compared with a later one.
 */
import { execSync } from "node:child_process";
import os from "node:os";

export interface Environment {
  readonly date: string;
  readonly commit: string;
  readonly dirty: boolean;
  readonly branch: string;
  readonly node: string;
  readonly platform: string;
  readonly cpu: string;
  readonly cores: number;
  readonly memoryGb: number;
  readonly container: boolean;
  /** Filled in by the browser harness. */
  browser?: string;
  /** Filled in for real Word measurements only. */
  word?: string;
}

const sh = (cmd: string): string => {
  try {
    return execSync(cmd, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
};

export function environment(): Environment {
  const cpus = os.cpus();
  return {
    date: new Date().toISOString(),
    commit: sh("git rev-parse --short HEAD") || "?",
    dirty: sh("git status --porcelain --untracked-files=no") !== "",
    branch: sh("git rev-parse --abbrev-ref HEAD") || "?",
    node: process.version,
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: cpus[0]?.model.trim() ?? "?",
    cores: cpus.length,
    memoryGb: Math.round((os.totalmem() / 2 ** 30) * 10) / 10,
    container: sh("cat /proc/1/cgroup").includes("docker") || sh("test -f /.dockerenv && echo y") === "y" || process.env.CLAUDE_CODE_REMOTE === "true",
  };
}
