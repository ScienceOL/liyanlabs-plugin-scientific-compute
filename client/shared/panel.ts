import { getLocale } from "@liyanlabs/plugin-ui";
import type { CapsuleExtensionDefinition } from "./hostTypes";
import { capabilityKey } from "./contract";
import { labels } from "./translations";

export const panelAddress = `liyanlabs-resource://${capabilityKey}/panel`;

export const scientificComputePanel: CapsuleExtensionDefinition = {
  id: capabilityKey,
  kind: capabilityKey,
  initialAddress: panelAddress,
  workspaceAddress: panelAddress,
  canOpen: (value) => value === panelAddress,
  title: () => labels(getLocale()).title,
};
