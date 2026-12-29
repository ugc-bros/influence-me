import { execFileSync } from "node:child_process";

/** Runs an `aws amplifygen3 local` command, which only reaches the local stack of this folder. */
export const local = (args, input = "") => JSON.parse(execFileSync("aws", ["amplifygen3", "local", ...args, "--output", "json"], {
  input, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"], env: { ...process.env, AWS_PAGER: "" },
}) || "null");

// A seed never writes outside this machine.
const { endpoint } = local(["status"]).data;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(endpoint)) throw new Error(`Not a local stack: ${endpoint}`);
