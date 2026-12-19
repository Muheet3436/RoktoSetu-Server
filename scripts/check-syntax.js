// Syntax-check every server-side JS module (server.js + src/**/*.js).
const { readdirSync, statSync } = require("fs");
const { join, relative } = require("path");
const { execFileSync } = require("child_process");

const root = join(__dirname, "..");
const srcDir = join(root, "src");

function collectJs(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...collectJs(full));
    else if (entry.endsWith(".js")) files.push(full);
  }
  return files;
}

const files = [join(root, "server.js"), ...collectJs(srcDir)];
for (const file of files) {
  execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
}
console.log(`Syntax check passed for ${files.length} files.`);
