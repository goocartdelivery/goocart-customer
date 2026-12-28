import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const walk = (directory) => fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap((entry) => {
  const relative = path.join(directory, entry.name);
  return entry.isDirectory() ? walk(relative) : [relative];
});
const sourceText = walk("src").filter((file) => /\.(ts|tsx|js)$/.test(file)).map((file) => read(file)).join("\n");
const checks = [
  ["Fresh365 centre tab is present", /name="fresh365"[\s\S]*Fresh365/.test(read("app/(tabs)/_layout.tsx"))],
  ["Offers remains a deep-link route", fs.existsSync(path.join(root, "app/(tabs)/offers.tsx"))],
  ["Fresh365 enrollment is idempotent", /getFresh365EnrollmentKey/.test(read("src/services/Fresh365Service.ts")) && /idempotencyKey/.test(read("app/fresh365/subscribe.tsx"))],
  ["Web storage avoids native SQLite", !/from ["']expo-sqlite["']/.test(read("src/services/SmartStorageService.web.ts"))],
  ["Global error boundary is mounted", /AppErrorBoundary/.test(read("app/_layout.tsx"))],
  ["Notification inbox is routed", fs.existsSync(path.join(root, "app/notifications.tsx")) && /\/notifications/.test(read("app/(tabs)/account.tsx"))],
  ["Location-scoped catalog requests exist", /latitude/.test(read("src/services/RestaurantService.ts")) || /apiGetForService/.test(read("src/services/apiClient.ts"))],
  ["Payment provider secrets are not bundled", !/RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET/.test(sourceText)],
];
const failed = checks.filter(([, passed]) => !passed);
for (const [name, passed] of checks) console.log(`${passed ? "PASS" : "FAIL"} ${name}`);
if (failed.length) process.exitCode = 1;
