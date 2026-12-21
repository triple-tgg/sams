/**
 * tutorial:validate — static, target, route, text, permission and safety checks.
 * Exit 1 on any error (CI gate). `--types` also type-checks tutorial files
 * (only errors in tutorial files count; the repo has pre-existing errors elsewhere).
 * `--json` prints machine-readable output.
 */
import { flag, formatValidation, runValidation } from "./shared";

const r = runValidation(flag("types"));
console.log(flag("json") ? JSON.stringify(r, null, 2) : formatValidation(r));
process.exit(r.ok ? 0 : 1);
