import { defineConfig } from "vitest/config";
// Reports read whole guide fixtures and write *-report.txt; they are not timed tests.
export default defineConfig({ test: { include: ["test/report.*.ts"], testTimeout: 300_000 } });
