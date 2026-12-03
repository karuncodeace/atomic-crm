import { Loader2 } from "lucide-react";

import { STATION_BUTTON } from "./DocTrack";

interface ActionTileProps {
  label: string;
  /** Shorter visible text (the accessible name stays the full label). */
  text?: string;
  starting: boolean;
  onClick: () => void;
}

/** The start button of a track station ("Create", "New version"). */
export const ActionTile = ({
  label,
  text,
  starting,
  onClick,
}: ActionTileProps) => (
  <button
    type="button"
    aria-label={label}
    disabled={starting}
    onClick={onClick}
    className={STATION_BUTTON}
  >
    {starting ? <Loader2 className="size-3 animate-spin" /> : null}
    {text ?? label}
  </button>
);
