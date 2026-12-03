import { Button } from "@/components/ui/button";

/**
 * "Make brochure" in the Documents panel (owner, 2026-12-03): starts a brochure for the lead whatever its call stage.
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
    <Button
      size="sm"
      variant="outline"
      className="h-8 w-full text-xs"
      disabled={starting}
      onClick={onMake}
    >
      {starting
        ? "Starting…"
        : hasBrochure
          ? "Make a new brochure"
          : "Make brochure"}
    </Button>
  );
};
