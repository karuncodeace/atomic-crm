import { CalendarRange } from "lucide-react";
import { useTranslate } from "ra-core";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import {
  DATE_RANGE_PRESETS,
  type DateRange,
  type DateRangePreset,
} from "./dateRange";

const FALLBACK_LABELS: Record<DateRangePreset, string> = {
  all: "All time",
  "7": "Last 7 days",
  "15": "Last 15 days",
  "30": "Last 30 days",
  custom: "Custom range",
};

/**
 * "All time / Last 7 / 15 / 30 days / Custom range" picker. `label` names
 * the date it filters on (e.g. "Last updated"); a custom range shows a from
 * and a to day.
 */
export const DateRangeFilter = ({
  value,
  onChange,
  label,
  className,
  presets = DATE_RANGE_PRESETS,
}: {
  value: DateRange;
  onChange: (range: DateRange) => void;
  label: string;
  className?: string;
  /** The choices offered, e.g. without "all" for a chart. */
  presets?: readonly DateRangePreset[];
}) => {
  const translate = useTranslate();
  const presetLabel = (preset: DateRangePreset) =>
    translate(`crm.date_range.${preset}`, { _: FALLBACK_LABELS[preset] });

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Select
        value={value.preset}
        onValueChange={(preset) => {
          if (!preset) return;
          onChange(
            preset === "custom"
              ? { preset, from: value.from, to: value.to }
              : { preset: preset as DateRangePreset },
          );
        }}
      >
        <SelectTrigger
          aria-label={label}
          className={cn(
            "gap-2",
            value.preset !== "all" && "border-primary text-foreground",
          )}
        >
          <CalendarRange className="size-4 text-muted-foreground" />
          <span className="text-muted-foreground">{label}:</span>
          <SelectValue>{presetLabel(value.preset)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {presets.map((preset) => (
            <SelectItem key={preset} value={preset}>
              {presetLabel(preset)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {value.preset === "custom" && (
        <>
          <Input
            type="date"
            aria-label={translate("crm.date_range.from", { _: "From" })}
            value={value.from ?? ""}
            max={value.to || undefined}
            onChange={(event) =>
              onChange({ ...value, from: event.target.value || undefined })
            }
            className="w-auto"
          />
          <span className="text-sm text-muted-foreground">–</span>
          <Input
            type="date"
            aria-label={translate("crm.date_range.to", { _: "To" })}
            value={value.to ?? ""}
            min={value.from || undefined}
            onChange={(event) =>
              onChange({ ...value, to: event.target.value || undefined })
            }
            className="w-auto"
          />
        </>
      )}
    </div>
  );
};
