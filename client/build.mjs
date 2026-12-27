import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const clientRoot = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.dirname(clientRoot);
const moduleId = "scientific-compute";
const inject = ["react", "react/jsx-runtime", "@liyanlabs/plugin-ui"];
const esbuildVersion = "0.27.7";
const maxBundleBytes = 8 * 1024 * 1024;

export async function buildClientModules({
  outputDirectory = path.join(clientRoot, "dist"),
  clientOutputRoot = null,
  write = true,
} = {}) {
  if (esbuild.version !== esbuildVersion)
    throw new Error(
      `Scientific Compute requires esbuild ${esbuildVersion}, found ${esbuild.version}`,
    );
  const manifest = JSON.parse(
    await readFile(path.join(packageRoot, "plugin.json"), "utf8"),
  );
  const declarations = manifest.extensions["com.liyanlabs"].clientModules;
  const artifacts = [],
    modules = [];
  for (const platform of ["web", "native"]) {
    const expectedEntry = `client/dist/${platform}.js`;
    const declaration = declarations.find(
      (module) => module.id === moduleId && module.platform === platform,
    );
    if (
      !declaration ||
      declaration.entry !== expectedEntry ||
      JSON.stringify(declaration.files) !==
        JSON.stringify([declaration.entry]) ||
      JSON.stringify(declaration.inject) !== JSON.stringify(inject)
    )
      throw new Error(
        "Scientific Compute client declaration does not match its build",
      );
    const result = await esbuild.build({
      absWorkingDir: packageRoot,
      entryPoints: [`client/${platform}/index.tsx`],
      bundle: true,
      write: false,
      format: "cjs",
      platform: "browser",
      target: "es2022",
      jsx: "automatic",
      external: inject,
      minify: true,
      metafile: true,
      logLevel: "silent",
    });
    for (const output of Object.values(result.metafile.outputs)) {
      for (const dependency of output.imports) {
        if (dependency.external && !inject.includes(dependency.path))
          throw new Error("Undeclared Scientific Compute client dependency");
      }
    }
    if (result.outputFiles.length !== 1)
      throw new Error(
        "Scientific Compute client build emitted undeclared files",
      );
    const source = `register({id:"${moduleId}",factory(require){const module={exports:{}};const exports=module.exports;${result.outputFiles[0].text}\nreturn module.exports;}});\n`;
    const bytes = Buffer.from(source, "utf8");
    if (bytes.length >= maxBundleBytes)
      throw new Error(
        `Scientific Compute ${platform} bundle exceeds 8 MiB (${bytes.length} bytes)`,
      );
    const
      file = {
        path: declaration.entry,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        size: bytes.length,
        mediaType: "text/javascript; charset=utf-8",
      };
    artifacts.push({ platform, source });
    modules.push({ ...declaration, files: [file] });
    if (write) {
      const destination = clientOutputRoot
        ? path.join(clientOutputRoot, expectedEntry)
        : path.join(outputDirectory, `${platform}.js`);
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, bytes);
    }
  }
  const metadata = {
    schema: "liyanlabs.scientific-compute-client-build/1",
    modules,
  };
  if (write && clientOutputRoot) {
    await mkdir(clientOutputRoot, { recursive: true });
    await writeFile(
      path.join(clientOutputRoot, "client-build.json"),
      JSON.stringify(metadata) + "\n",
      "utf8",
    );
  }
  return {
    metadata,
    artifacts,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  let outputDirectory;
  let clientOutputRoot = null;
  if (process.argv.length === 4 && process.argv[2] === "--output-dir")
    outputDirectory = path.resolve(process.argv[3]);
  else if (process.argv.length === 4 && process.argv[2] === "--client-root")
    clientOutputRoot = path.resolve(process.argv[3]);
  else if (process.argv.length !== 2)
    throw new Error(
      "Usage: node client/build.mjs [--output-dir <directory> | --client-root <directory>]",
    );
  const result = await buildClientModules({ outputDirectory, clientOutputRoot });
  process.stdout.write(JSON.stringify(result.metadata) + "\n");
}
