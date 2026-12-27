import type { ComponentType } from "react";
import type {
  CapsuleExtensionProps,
  ClientModuleContext,
} from "../shared/hostTypes";
import { scientificComputePanel } from "../shared/panel";
import { registerScientificComputeResources } from "../shared/resources";
import { ScientificComputeView } from "./ScientificComputeView";
import { styles } from "./styles";

export function apply(
  ctx: ClientModuleContext<ComponentType<CapsuleExtensionProps>>,
  config: Record<string, unknown>,
): void {
  if (Object.keys(config).length)
    throw new Error("Scientific Compute client configuration must be empty");
  registerScientificComputeResources(ctx);
  ctx.effect(() => {
    const style = document.createElement("style");
    style.textContent = styles;
    document.head.append(style);
    return () => style.remove();
  });
  ctx.sidebarRightTabs.register(scientificComputePanel, () => (
    <ScientificComputeView context={ctx} />
  ));
}
