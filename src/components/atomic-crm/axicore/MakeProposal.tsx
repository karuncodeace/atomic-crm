import { KIND_LOOK } from "./DocCard";

import { ActionTile } from "./ActionTile";

/**
 * "Make proposal" in the AxiCore panel (owner, 2026-11-14): hidden while a proposal is being made, and
 * "Make a new proposal" once one exists. Admins and managers only (the panel checks can_propose).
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
      icon={KIND_LOOK.proposal.icon}
      label={
        starting
          ? "Starting…"
          : hasProposal
            ? "Make a new proposal"
            : "Make proposal"
      }
      starting={starting}
      primary
      text={
        starting ? "Starting…" : hasProposal ? "New proposal" : "Make proposal"
      }
      onClick={onMake}
    />
  );
};
