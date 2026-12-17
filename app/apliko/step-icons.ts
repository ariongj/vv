import type { ShellIconName } from "../components/ShellIcon";
import type { StepId } from "./wizard-model";

/** The line icon of each step of the wizard: in the list of steps, the row on a phone, the heading and the review. */
export const STEP_ICONS: Record<StepId, ShellIconName> = {
  personal: "user",
  center: "home",
  channels: "bell",
  contribution: "heart",
  declarations: "shield",
  review: "clipboard",
};
