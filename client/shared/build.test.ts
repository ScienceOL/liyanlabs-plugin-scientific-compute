// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildClientModules } from "../build.mjs";

describe("Scientific Compute client factory artifacts", () => {
  it("builds deterministic declared factories with only platform seed imports", async () => {
    const first = await buildClientModules({ write: false });
    const second = await buildClientModules({ write: false });
    expect(first.metadata).toEqual(second.metadata);
    expect(first.metadata.schema).toBe(
      "liyanlabs.scientific-compute-client-build/1",
    );
    expect(first.metadata.modules.map((item) => item.platform)).toEqual([
      "web",
      "native",
    ]);
    for (const artifact of first.artifacts) {
      let registration:
        | {
            id: string;
            factory: (require: (id: string) => unknown) => { apply: unknown };
          }
        | undefined;
      new Function("register", artifact.source)(
        (value: typeof registration) => {
          registration = value;
        },
      );
      expect(registration?.id).toBe("scientific-compute");
      const imported: string[] = [];
      const exports = registration!.factory((id) => {
        imported.push(id);
        if (id === "@liyanlabs/plugin-ui")
          return { StyleSheet: { create: (value: unknown) => value } };
        return {};
      });
      expect(exports.apply).toBeTypeOf("function");
      expect(
        imported.every((id) =>
          ["react", "react/jsx-runtime", "@liyanlabs/plugin-ui"].includes(id),
        ),
      ).toBe(true);
    }
  });
});
