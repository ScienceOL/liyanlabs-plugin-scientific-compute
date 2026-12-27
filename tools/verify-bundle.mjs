import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const toolsRoot = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.dirname(toolsRoot);
const localRequire = createRequire(path.join(packageRoot, "package.json"));

const webUiExports = {
  getLocale: () => "en",
  useTranslation: () => ({ i18n: { resolvedLanguage: "en" } }),
  Button: () => null,
  StatefulButton: () => null,
  Select: () => null,
  SelectTrigger: () => null,
  SelectContent: () => null,
  SelectItem: () => null,
  SelectValue: () => null,
};

const nativeUiExports = {
  getLocale: () => "en",
  useTranslation: () => ({ i18n: { resolvedLanguage: "en" } }),
  View: () => null,
  Text: () => null,
  ScrollView: () => null,
  Pressable: () => null,
  StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
  useThemeColors: () => ({ colors: {}, isDark: false }),
  useWindowDimensions: () => ({ width: 390, height: 844 }),
};

function strictExportProxy(target, platform) {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      if (prop === "__esModule" || typeof prop === "symbol") {
        return Reflect.get(obj, prop, receiver);
      }
      if (!(prop in obj)) {
        throw new Error(
          `Bundle for ${platform} accessed unsupported @liyanlabs/plugin-ui export "${String(prop)}"`,
        );
      }
      return Reflect.get(obj, prop, receiver);
    },
  });
}

export function verifyPlatformBundle(platform, bundlePath) {
  const bytes = readFileSync(bundlePath);
  const source = bytes.toString("utf8");
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  let registration = null;
  const appendedStyles = [];
  let removedStyles = 0;

  const globals = {
    register(value) {
      registration = value;
    },
    console,
    URL,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
  };

  if (platform === "web") {
    globals.document = {
      createElement(tag) {
        return {
          tag,
          dataset: {},
          textContent: "",
          remove() {
            removedStyles += 1;
          },
        };
      },
      head: {
        append(node) {
          appendedStyles.push(node);
        },
      },
    };
  }

  const context = vm.createContext(globals);
  vm.runInContext(source, context, { filename: `${platform}.js` });

  if (!registration || registration.id !== "scientific-compute") {
    throw new Error(`${platform} bundle did not register id "scientific-compute"`);
  }
  if (typeof registration.factory !== "function") {
    throw new Error(`${platform} registration missing factory()`);
  }

  const usedExternals = new Set();
  const exportsValue = registration.factory((specifier) => {
    usedExternals.add(specifier);
    if (specifier === "react") return localRequire("react");
    if (specifier === "react/jsx-runtime") {
      return localRequire("react/jsx-runtime");
    }
    if (specifier === "@liyanlabs/plugin-ui") {
      return strictExportProxy(
        platform === "web" ? webUiExports : nativeUiExports,
        platform,
      );
    }
    throw new Error(`Unexpected external import "${specifier}" in ${platform}`);
  });

  if (typeof exportsValue?.apply !== "function") {
    throw new Error(`${platform} module does not export apply()`);
  }

  const registrations = [];
  const resources = [];
  const cleanups = [];
  const controller = new AbortController();

  const ctx = {
    signal: controller.signal,
    sidebarRightTabs: {
      register(definition, Body) {
        registrations.push({ definition, Body });
        return async () => {};
      },
    },
    resources: {
      register(provider) {
        resources.push(provider);
        return async () => {};
      },
      source() {
        return {
          getSnapshot: () => ({ status: "none", value: undefined, failure: undefined }),
          subscribe: () => () => {},
        };
      },
      pin() {
        return () => {};
      },
    },
    connections: {
      list: async () => [],
    },
    effect(factory) {
      const cleanup = factory();
      if (typeof cleanup === "function") cleanups.push(cleanup);
      return async () => {
        if (typeof cleanup === "function") await cleanup();
      };
    },
    tools: {
      call: async () => ({ content: [], isError: false }),
    },
  };

  let rejectedNonEmptyConfig = false;
  try {
    exportsValue.apply(ctx, { unexpected: true });
  } catch {
    rejectedNonEmptyConfig = true;
  }
  if (!rejectedNonEmptyConfig) {
    throw new Error(`${platform} apply() must reject non-empty config`);
  }

  exportsValue.apply(ctx, {});

  const tab = registrations[0];
  if (!tab) {
    throw new Error(`${platform} apply() did not register a sidebar tab`);
  }
  const expectedPanel = "liyanlabs-resource://scientific-compute/panel";
  if (
    tab.definition.id !== "scientific-compute" ||
    tab.definition.kind !== "scientific-compute" ||
    tab.definition.initialAddress !== expectedPanel ||
    tab.definition.workspaceAddress !== expectedPanel
  ) {
    throw new Error(`${platform} tab definition does not match contract`);
  }
  if (!tab.definition.canOpen?.(expectedPanel)) {
    throw new Error(`${platform} canOpen rejected panel address`);
  }
  if (tab.definition.canOpen?.("liyanlabs-resource://other/panel")) {
    throw new Error(`${platform} canOpen accepted foreign address`);
  }
  if (!tab.definition.title(expectedPanel)) {
    throw new Error(`${platform} title() returned empty string`);
  }
  if (typeof tab.Body !== "function") {
    throw new Error(`${platform} registered Body is not a component function`);
  }
  if (resources.length !== 1 || resources[0].protocol !== "scientific-compute") {
    throw new Error(`${platform} did not register "scientific-compute" resource provider`);
  }

  if (platform === "web" && appendedStyles.length !== 1) {
    throw new Error("web bundle must inject exactly one <style> element");
  }

  for (const cleanup of cleanups) {
    cleanup();
  }
  controller.abort();

  if (platform === "web" && removedStyles !== 1) {
    throw new Error("web bundle style cleanup did not remove injected <style>");
  }

  return {
    platform,
    size: bytes.length,
    sha256,
    externals: [...usedExternals].sort(),
    workspaceAddress: tab.definition.workspaceAddress,
  };
}

export function verifyAllBundles(distDir = path.join(packageRoot, "client", "dist")) {
  const web = verifyPlatformBundle("web", path.join(distDir, "web.js"));
  const native = verifyPlatformBundle("native", path.join(distDir, "native.js"));
  return { web, native };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  let distDir;
  if (process.argv.length === 4 && process.argv[2] === "--dist-dir") {
    distDir = path.resolve(process.argv[3]);
  } else if (process.argv.length !== 2) {
    throw new Error(
      "Usage: node tools/verify-bundle.mjs [--dist-dir <directory>]",
    );
  }
  const summary = verifyAllBundles(distDir);
  process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
}
