import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { build } from "vite";

const root = resolve(import.meta.dirname, "..");
const sourceDir = join(root, "mini-tool");
const outputDir = join(root, "mini-tool-dist");
const artifactDir = join(root, "outputs");
const artifactPath = join(artifactDir, "slashz-spin-player-xhs.zip");
const modelPath = join(root, "public", "models", "滔搏.stl");
const allowedExtensions = new Set([
  ".css",
  ".gif",
  ".html",
  ".jpeg",
  ".jpg",
  ".js",
  ".json",
  ".png",
  ".svg",
  ".webp",
  ".woff",
  ".woff2",
]);

const listFiles = (directory) =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });

rmSync(outputDir, { force: true, recursive: true });
mkdirSync(artifactDir, { recursive: true });

await build({
  root: sourceDir,
  base: "./",
  logLevel: "warn",
  plugins: [
    {
      name: "embedded-top-model",
      resolveId(id) {
        return id === "virtual:top-model" ? "\0virtual:top-model" : null;
      },
      load(id) {
        if (id !== "\0virtual:top-model") return null;
        const bytes = new Uint8Array(readFileSync(modelPath));
        bytes.set([0x43, 0x4f, 0x4c, 0x4f, 0x52, 0x3d], 24);
        bytes.set([0xff, 0x2a, 0x25, 0xff], 30);
        const geometry = new STLLoader().parse(bytes.buffer);
        const positions = geometry.getAttribute("position").array;
        const colors = geometry.getAttribute("color")?.array;
        const positionsBase64 = Buffer.from(
          positions.buffer,
          positions.byteOffset,
          positions.byteLength,
        ).toString("base64");
        const colorsBase64 = colors
          ? Buffer.from(colors.buffer, colors.byteOffset, colors.byteLength).toString("base64")
          : "";
        return [
          `export const modelPositionsBase64 = ${JSON.stringify(positionsBase64)};`,
          `export const modelColorsBase64 = ${JSON.stringify(colorsBase64)};`,
        ].join("\n");
      },
    },
  ],
  build: {
    outDir: outputDir,
    emptyOutDir: true,
    modulePreload: false,
    sourcemap: false,
    target: "es2020",
  },
});

const files = listFiles(outputDir);
const relativeFiles = files.map((path) => relative(outputDir, path));
const invalidFiles = relativeFiles.filter((path) => !allowedExtensions.has(extname(path)));
if (!relativeFiles.includes("index.html")) throw new Error("index.html is missing at ZIP root");
if (invalidFiles.length > 0) throw new Error(`Unsupported files: ${invalidFiles.join(", ")}`);

const markupText = files
  .filter((path) => [".css", ".html"].includes(extname(path)))
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");
const scriptText = files
  .filter((path) => extname(path) === ".js")
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");
const markupChecks = [
  ["external resource", /https?:\/\//i],
  ["iframe/object", /<(?:iframe|object)\b/i],
  ["inline event", /\son[a-z]+\s*=/i],
  ["forbidden navigation", /window\.open\s*\(|target=["']_blank/i],
];
const scriptChecks = [
  ["network API", /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/],
  ["dynamic code", /\b(?:eval|Function)\s*\(/],
  ["WebAssembly", /WebAssembly\s*\./],
];
for (const [label, pattern] of markupChecks) {
  if (pattern.test(markupText)) throw new Error(`Forbidden ${label} found in output`);
}
for (const [label, pattern] of scriptChecks) {
  if (pattern.test(scriptText)) throw new Error(`Forbidden ${label} found in output`);
}

rmSync(artifactPath, { force: true });
execFileSync("zip", ["-q", "-r", artifactPath, ".", "-x", "*.DS_Store"], {
  cwd: outputDir,
});

const packageBytes = statSync(artifactPath).size;
const summary = {
  artifact: artifactPath,
  files: relativeFiles.length,
  indexAtRoot: true,
  onlySupportedFiles: true,
  offlineOnly: true,
  packageBytes,
  recommendedUnder2MB: packageBytes < 2 * 1024 * 1024,
};
console.log(JSON.stringify(summary, null, 2));
