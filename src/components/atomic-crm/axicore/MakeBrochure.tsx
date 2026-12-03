import { ActionTile } from "./ActionTile";

/**
 * Start a brochure from its station in the AxiCore track. Hidden while one is being made; "Make a new brochure" once one
 * exists. Admins and managers only (the panel checks the lead's permissions).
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
      label={
        starting
          ? "Starting…"
          : hasBrochure
            ? "Make a new brochure"
            : "Make brochure"
      }
      text={starting ? "Starting…" : hasBrochure ? "New version" : "Create"}
      starting={starting}
      onClick={onMake}
    />
  );
};
