import { KIND_LOOK } from "./DocCard";

import { ActionTile } from "./ActionTile";

/**
 * "Make brochure" in the AxiCore panel (owner, 2026-12-03): starts a brochure for the lead whatever its call stage.
 * Hidden while a brochure is being made; "Make a new brochure" once one exists. Admins and managers only (the panel
 * checks can_make_brochure).
 */
export const MakeBrochure = ({
  hasBrochure,
  working,
  starting,
  onMake,
}: {
  hasBrochure: boolean;
  working: boolean;
  starting: boolean;
  onMake: () => void;
}) => {
  if (working) return null;
  return (
    <ActionTile
      icon={KIND_LOOK.brochure.icon}
      label={
        starting
          ? "Starting…"
          : hasBrochure
            ? "Make a new brochure"
            : "Make brochure"
      }
      starting={starting}
      text={
        starting ? "Starting…" : hasBrochure ? "New brochure" : "Make brochure"
      }
      onClick={onMake}
    />
  );
};
