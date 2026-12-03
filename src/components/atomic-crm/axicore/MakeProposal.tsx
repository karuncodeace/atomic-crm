import { ActionTile } from "./ActionTile";

/**
 * Start a proposal from its station in the AxiCore track. Hidden while one is being made; "Make a new proposal" once one
 * exists. Admins and managers only (the panel checks the lead's permissions).
 */
export const MakeProposal = ({
  hasProposal,
  working,
  starting,
  onMake,
}: {
  hasProposal: boolean;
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
          : hasProposal
            ? "Make a new proposal"
            : "Make proposal"
      }
      text={starting ? "Starting…" : hasProposal ? "New version" : "Create"}
      starting={starting}
      onClick={onMake}
    />
  );
};
