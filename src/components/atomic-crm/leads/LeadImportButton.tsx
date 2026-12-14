import { useCallback, useEffect, useMemo, useState } from "react";
import { Upload } from "lucide-react";
import * as Papa from "papaparse";
import {
  Form,
  useDataProvider,
  useNotify,
  useRefresh,
  useTranslate,
} from "ra-core";
import { Link } from "react-router";
import { FileField } from "@/components/admin/file-field";
import { FileInput } from "@/components/admin/file-input";
import { FormToolbar } from "@/components/admin/simple-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import type { CrmDataProvider } from "../providers/types";
import {
  mergeReports,
  prepareLeadRecords,
  rejectsToCsv,
  type LeadImportResult,
} from "./leadImport";
import {
  LEAD_IMPORT_FIELD_LABELS,
  LEAD_IMPORT_MAPPING_FIELDS,
  remapLeadRecords,
  suggestLeadColumnMapping,
  type LeadColumnMapping,
  type LeadImportField,
  type LeadImportMode,
} from "./leadImportMapping";
import type { LeadUpdateResult } from "./updateLeadsFromImportInMemory";

const SAMPLE_CSV = `lead date,company,website,vertical,phone,whatsApp_number,email,Social Media URLs,address,place,priority,business_description,SWOT analysis,Decision Makers,Category
15/03/2026,Acme Foods,https://acmefoods.in,FMCG,9876543210,9876543210,ravi@acmefoods.in,"https://instagram.com/acmefoods, https://facebook.com/acmefoods",MG Road,Kochi,high,Wholesale spices and oils,"S: Strong brand. W: Limited digital. O: Online retail. T: Larger competitors.","1. Ravi Kumar — Owner — +91 98765 43210
2. Anita Menon — Purchase Manager — +91 98470 12345",E-commerce
`;

const SKIP_VALUE = "__skip__";

/**
 * Imports calling leads from a CSV: company + contact + New-stage deal,
 * or updates existing leads only (e.g. SWOT) via sheet → CRM column mapping.
 */
export const LeadImportButton = ({
  variant = "outline",
  size = "default",
}: {
  variant?: "outline" | "default" | "secondary" | "ghost";
  size?: "default" | "sm" | "lg";
} = {}) => {
  const translate = useTranslate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => setOpen(true)}
        disabled={busy}
        className="flex items-center gap-2 cursor-pointer"
      >
        <Upload /> {translate("crm.lead_import.button", { _: "Import leads" })}
      </Button>
      <LeadImportDialog
        open={open}
        busy={busy}
        setBusy={setBusy}
        onClose={() => !busy && setOpen(false)}
      />
    </>
  );
};

export const LeadImportDialog = ({
  open,
  busy,
  setBusy,
  onClose,
}: {
  open: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onClose: () => void;
}) => {
  const translate = useTranslate();
  const notify = useNotify();
  const refresh = useRefresh();
  const dataProvider = useDataProvider<CrmDataProvider>();
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<LeadColumnMapping>({});
  const [mode, setMode] = useState<LeadImportMode>("create");
  const [createReport, setCreateReport] = useState<LeadImportResult | null>(
    null,
  );
  const [updateReport, setUpdateReport] = useState<LeadUpdateResult | null>(
    null,
  );

  useEffect(() => {
    if (!open) {
      setFile(null);
      setHeaders([]);
      setRawRows([]);
      setMapping({});
      setMode("create");
      setCreateReport(null);
      setUpdateReport(null);
    }
  }, [open]);

  const sampleUrl = `data:text/csv;name=leads_sample.csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`;

  const loadFile = useCallback(async (next: File | null) => {
    setFile(next);
    setCreateReport(null);
    setUpdateReport(null);
    if (!next) {
      setHeaders([]);
      setRawRows([]);
      setMapping({});
      return;
    }
    const records = await parseCsvAsText(next);
    const cols =
      records[0] != null
        ? Object.keys(records[0])
        : await parseCsvHeaders(next);
    setRawRows(records);
    setHeaders(cols);
    setMapping(suggestLeadColumnMapping(cols));
  }, []);

  const mappingReady = useMemo(() => {
    if (mode === "create") return !!mapping.company_name;
    return !!(mapping.phone || mapping.email);
  }, [mapping, mode]);

  const handleStart = useCallback(async () => {
    if (!file || busy || !mappingReady) return;
    setBusy(true);
    setCreateReport(null);
    setUpdateReport(null);
    try {
      const remapped = remapLeadRecords(rawRows, mapping);
      const { leads, invalid } = prepareLeadRecords(remapped);

      if (mode === "update") {
        if (typeof dataProvider.updateLeadsFromImport !== "function") {
          throw new Error(
            "Lead update import is not available in this build. Redeploy the app.",
          );
        }
        const server =
          leads.length === 0
            ? {
                updated: 0,
                not_found: 0,
                invalid: 0,
                unchanged: 0,
                rows: [],
              }
            : await dataProvider.updateLeadsFromImport(leads);
        const merged: LeadUpdateResult = {
          ...server,
          invalid: server.invalid + invalid.length,
          rows: [
            ...invalid.map((row) => ({
              row: row.row,
              status: "invalid" as const,
              reason: row.reason,
            })),
            ...server.rows,
          ].sort((a, b) => a.row - b.row),
        };
        setUpdateReport(merged);
        refresh();
        notify("crm.lead_import.update_complete", {
          type: merged.updated > 0 ? "success" : "warning",
          messageArgs: {
            updated: merged.updated,
            not_found: merged.not_found,
            invalid: merged.invalid,
          },
        });
        return;
      }

      if (typeof dataProvider.importLeads !== "function") {
        throw new Error(
          "Lead import is not available in this build. Redeploy the app.",
        );
      }
      const server =
        leads.length === 0
          ? {
              batch_id: null,
              created: 0,
              duplicates: 0,
              invalid: 0,
              rows: [],
            }
          : await dataProvider.importLeads(file.name, leads);
      const merged = mergeReports(server, invalid);
      setCreateReport(merged);
      refresh();
      notify("crm.lead_import.complete", {
        type: merged.created > 0 ? "success" : "warning",
        messageArgs: {
          created: merged.created,
          duplicates: merged.duplicates,
          invalid: merged.invalid,
        },
      });
    } catch (error) {
      console.error("lead import failed", error);
      const message =
        error instanceof Error && error.message
          ? error.message
          : translate("crm.lead_import.error");
      notify(message, { type: "error" });
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    dataProvider,
    file,
    mapping,
    mappingReady,
    mode,
    notify,
    rawRows,
    refresh,
    setBusy,
    translate,
  ]);

  const rejectsHref =
    createReport && rawRows.length
      ? `data:text/csv;name=leads_rejects.csv;charset=utf-8,${encodeURIComponent(rejectsToCsv(createReport.rows, rawRows))}`
      : null;

  const setFieldMapping = (field: LeadImportField, header: string | null) => {
    setMapping((current) => {
      const next = { ...current };
      if (!header || header === SKIP_VALUE) delete next[field];
      else next[field] = header;
      return next;
    });
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] gap-6 overflow-y-auto p-6 sm:max-w-2xl sm:p-8">
        <Form className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>
              {translate("crm.lead_import.title", { _: "Import leads" })}
            </DialogTitle>
          </DialogHeader>

          <Alert>
            <AlertDescription className="flex flex-col gap-4">
              {translate("crm.lead_import.sample_hint")}
              <Link
                to={sampleUrl}
                download="leads_sample.csv"
                target="_blank"
                rel="noreferrer"
                className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
              >
                {translate("crm.lead_import.sample_download", {
                  _: "Download CSV sample",
                })}
              </Link>
            </AlertDescription>
          </Alert>

          <div className="flex flex-col gap-2">
            <Label>
              {translate("crm.lead_import.mode_label", { _: "Import mode" })}
            </Label>
            <Select
              value={mode}
              onValueChange={(value) => {
                if (value === "create" || value === "update") setMode(value);
              }}
            >
              <SelectTrigger className="w-full max-w-md">
                <SelectValue>
                  {mode === "update"
                    ? translate("crm.lead_import.mode_update", {
                        _: "Update existing only (e.g. SWOT)",
                      })
                    : translate("crm.lead_import.mode_create", {
                        _: "Create new leads",
                      })}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="create">
                  {translate("crm.lead_import.mode_create", {
                    _: "Create new leads",
                  })}
                </SelectItem>
                <SelectItem value="update">
                  {translate("crm.lead_import.mode_update", {
                    _: "Update existing only (e.g. SWOT)",
                  })}
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {mode === "update"
                ? translate("crm.lead_import.mode_update_hint", {
                    _: "Match by phone or email. No new leads. Mapped fields (like SWOT) are written on the company.",
                  })
                : translate("crm.lead_import.mode_create_hint", {
                    _: "Creates company + contact + lead. Duplicates are skipped.",
                  })}
            </p>
          </div>

          <FileInput
            source="csv"
            label="crm.lead_import.csv_file"
            accept={{
              "text/csv": [".csv"],
              "application/vnd.ms-excel": [".csv"],
              "text/plain": [".csv"],
            }}
            onChange={(value) => {
              void loadFile(asBrowserFile(value));
            }}
          >
            <FileField source="src" title="title" target="_blank" />
          </FileInput>

          {headers.length > 0 && (
            <div className="flex flex-col gap-3 rounded-lg border p-4">
              <div>
                <p className="text-sm font-medium">
                  {translate("crm.lead_import.mapping_title", {
                    _: "Map sheet columns → CRM",
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {mode === "update"
                    ? translate("crm.lead_import.mapping_hint_update", {
                        _: "Map Phone or Email to find the lead, and SWOT analysis (or other fields) to update.",
                      })
                    : translate("crm.lead_import.mapping_hint_create", {
                        _: "Company is required. Other columns are optional.",
                      })}
                </p>
              </div>
              <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                {LEAD_IMPORT_MAPPING_FIELDS.map((field) => (
                  <div
                    key={field}
                    className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[10rem_1fr] sm:gap-3"
                  >
                    <Label className="text-xs sm:text-sm">
                      {LEAD_IMPORT_FIELD_LABELS[field]}
                      {(mode === "create" && field === "company_name") ||
                      (mode === "update" &&
                        (field === "phone" || field === "email"))
                        ? " *"
                        : ""}
                    </Label>
                    <Select
                      value={mapping[field] ?? SKIP_VALUE}
                      onValueChange={(value) => setFieldMapping(field, value)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {mapping[field] ??
                            translate("crm.lead_import.mapping_skip", {
                              _: "— Skip —",
                            })}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SKIP_VALUE}>
                          {translate("crm.lead_import.mapping_skip", {
                            _: "— Skip —",
                          })}
                        </SelectItem>
                        {headers.map((header) => (
                          <SelectItem key={header} value={header}>
                            {header}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {createReport && (
            <Alert>
              <AlertDescription>
                {translate("crm.lead_import.summary", {
                  _: "Created %{created}, duplicates %{duplicates}, invalid %{invalid}",
                  created: createReport.created,
                  duplicates: createReport.duplicates,
                  invalid: createReport.invalid,
                })}
                {rejectsHref && createReport.created < rawRows.length && (
                  <div className="mt-3">
                    <Link
                      to={rejectsHref}
                      download="leads_rejects.csv"
                      target="_blank"
                      rel="noreferrer"
                      className={cn(
                        buttonVariants({ variant: "outline" }),
                        "w-fit",
                      )}
                    >
                      {translate("crm.lead_import.download_rejects", {
                        _: "Download rejects",
                      })}
                    </Link>
                  </div>
                )}
              </AlertDescription>
            </Alert>
          )}

          {updateReport && (
            <Alert>
              <AlertDescription>
                {translate("crm.lead_import.update_summary", {
                  _: "Updated %{updated}, not found %{not_found}, invalid %{invalid}, unchanged %{unchanged}",
                  updated: updateReport.updated,
                  not_found: updateReport.not_found,
                  invalid: updateReport.invalid,
                  unchanged: updateReport.unchanged,
                })}
              </AlertDescription>
            </Alert>
          )}
        </Form>

        <div className="flex justify-start">
          <FormToolbar>
            <Button
              onClick={handleStart}
              disabled={!file || busy || !mappingReady || headers.length === 0}
            >
              {busy
                ? translate("crm.lead_import.in_progress", {
                    _: "Import in progress…",
                  })
                : mode === "update"
                  ? translate("crm.lead_import.start_update", {
                      _: "Update leads",
                    })
                  : translate("crm.lead_import.start", { _: "Start import" })}
            </Button>
          </FormToolbar>
        </div>
      </DialogContent>
    </Dialog>
  );
};

/** FileInput stores `{ rawFile, src, title }`; Papa needs the browser File. */
const asBrowserFile = (value: unknown): File | null => {
  if (value instanceof File) return value;
  if (
    value &&
    typeof value === "object" &&
    "rawFile" in value &&
    (value as { rawFile: unknown }).rawFile instanceof File
  ) {
    return (value as { rawFile: File }).rawFile;
  }
  return null;
};

const parseCsvAsText = (file: File) =>
  new Promise<Record<string, unknown>[]>((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      complete(results) {
        if (results.errors.length && !results.data.length) {
          reject(
            new Error(
              results.errors[0]?.message || "Could not parse this CSV file",
            ),
          );
          return;
        }
        resolve(results.data);
      },
      error(error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    });
  });

const parseCsvHeaders = (file: File) =>
  new Promise<string[]>((resolve, reject) => {
    Papa.parse<string[]>(file, {
      preview: 1,
      complete(results) {
        const row = results.data[0];
        resolve(Array.isArray(row) ? row.map(String) : []);
      },
      error(error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    });
  });
