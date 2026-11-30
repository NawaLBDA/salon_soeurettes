import {readFileSync, readdirSync, mkdirSync, writeFileSync, copyFileSync, existsSync} from "node:fs";
import {join} from "node:path";
const assets = {};
for (const directory of ["web", "web/assets"]) {
  for (const file of readdirSync(directory, {withFileTypes:true})) {
    if (!file.isFile()) continue;
    const path = join(directory, file.name);
    assets[(directory === "web" ? "/" : "/assets/") + file.name] = readFileSync(path).toString("base64");
  }
}
mkdirSync("dist/server", {recursive:true});
mkdirSync("dist/.openai", {recursive:true});
if (existsSync(".openai/hosting.json")) copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
writeFileSync("dist/server/index.js", 'const assets = ' + JSON.stringify(assets) + ';\n' + readFileSync("worker/index.mjs", "utf8").replace(/^\uFEFF/, ""));
