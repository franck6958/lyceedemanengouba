"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import Papa from "papaparse";
import { Download, Upload, Check, TriangleAlert } from "lucide-react";
import { Pager, usePaged } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type ImportEntity,
  TEMPLATE_HEADERS,
  TEMPLATE_EXAMPLE,
  mapHeaders,
  buildRow,
  delimiterOf,
} from "@/lib/import-fields";
import {
  importStudentRowSchema,
  importStaffRowSchema,
} from "@/lib/validation/import";
import type { ImportResult } from "@/lib/import-records";
import { importStudents, importStaff } from "./actions";

type ParsedRow = {
  line: number;
  data: Record<string, string>;
  valid: boolean;
  error?: string;
};

/** Excel often saves in the old Windows encoding, which breaks the accents. */
async function readText(file: File) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function ImportWizard() {
  const t = useTranslations("import");
  const fileRef = useRef<HTMLInputElement>(null);
  const [entity, setEntity] = useState<ImportEntity>("students");
  const [fields, setFields] = useState<string[]>([]);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const preview = usePaged(rows);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const schema =
    entity === "students" ? importStudentRowSchema : importStaffRowSchema;

  const reset = () => {
    setRows([]);
    setFields([]);
    setUnmatched([]);
    setResult(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const changeEntity = (value: string) => {
    setEntity(value as ImportEntity);
    reset();
  };

  const fieldLabel = (f: string) => t(`fields.${f}`);

  const translateError = (message: string) => {
    const [code, value] = message.split(/:(.*)/);
    if (code === "class_not_found") return t("errClassNotFound", { name: value });
    if (code === "class_ambiguous") return t("errClassAmbiguous", { name: value });
    if (code === "subject_not_found") return t("errSubjectNotFound", { name: value });
    if (code === "subject_not_in_class") return t("errSubjectNotInClass", { name: value });
    if (code === "already_taught") return t("warnAlreadyTaught", { count: Number(value) });
    if (code === "duplicate_matricule") return t("errDuplicate", { value });
    if (code === "duplicate_person") return t("errDuplicatePerson", { name: value });
    const known: Record<string, string> = {
      lastName_required: t("errRequiredName"),
      firstName_required: t("errRequiredName"),
      dob_format: t("errDate"),
      gender_format: t("errGender"),
      no_class: t("warnNoClass"),
      classes_missing: t("errClassesMissing"),
      subject_missing: t("errSubjectMissing"),
      email_format: t("errEmail"),
      too_many_rows: t("errTooMany"),
    };
    return known[message] ?? message;
  };

  const onFile = async (file: File) => {
    setResult(null);
    const text = await readText(file);
    const parsed = Papa.parse<string[]>(text, {
      skipEmptyLines: "greedy",
      delimiter: delimiterOf(text),
    });
    const data = parsed.data.filter((r) => r.some((c) => c && c.trim() !== ""));
    if (data.length < 2) {
      toast.error(t("emptyFile"));
      reset();
      return;
    }

    const headers = data[0];
    const headerMap = mapHeaders(headers, entity);
    const recognized = Object.values(headerMap);
    setFields(recognized);
    setUnmatched(headers.filter((_, i) => !(i in headerMap)));

    const parsedRows: ParsedRow[] = data.slice(1).map((cells, idx) => {
      const rowData = buildRow(headerMap, cells);
      const check = schema.safeParse(rowData);
      return {
        line: idx + 1,
        data: rowData,
        valid: check.success,
        error: check.success ? undefined : check.error.issues[0]?.message,
      };
    });
    setRows(parsedRows);
    preview.toFirstPage();
  };

  const downloadTemplate = () => {
    const csv = Papa.unparse([
      TEMPLATE_HEADERS[entity],
      TEMPLATE_EXAMPLE[entity],
    ]);
    const blob = new Blob(["﻿" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lymankong-${entity}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const validRows = rows.filter((r) => r.valid);

  const runImport = () => {
    const payload = validRows.map((r) => r.data);
    startTransition(async () => {
      const res =
        entity === "students"
          ? await importStudents(payload)
          : await importStaff(payload);
      // Only the valid rows were sent: back to the line numbers of the table.
      const placed = <T extends { row: number }>(notes: T[]) =>
        notes.map((n) => ({ ...n, row: validRows[n.row - 1]?.line ?? n.row }));
      setResult({
        ...res,
        errors: placed(res.errors),
        warnings: placed(res.warnings),
      });
      if (res.created > 0) toast.success(t("done", { count: res.created }));
      else if (res.assigned > 0) toast.success(`${t("assigned")} : ${res.assigned}`);
      else toast.error(t("nothingImported"));
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Controls */}
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <Label>{t("dataType")}</Label>
          <Select value={entity} onValueChange={changeEntity}>
            <SelectTrigger className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="students">{t("students")}</SelectItem>
              <SelectItem value="staff">{t("staff")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button type="button" variant="outline" onClick={downloadTemplate}>
          <Download className="size-4" />
          {t("template")}
        </Button>
        <Button type="button" onClick={() => fileRef.current?.click()}>
          <Upload className="size-4" />
          {t("chooseFile")}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
          }}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        {t("hint")}
        {entity === "staff" && <> {t("hintStaff")}</>}
      </p>

      {/* Preview */}
      {rows.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span>
              {t("detected")}: <strong>{rows.length}</strong>
            </span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {t("valid")}: <strong>{validRows.length}</strong>
            </span>
            <span className="text-destructive">
              {t("invalid")}: <strong>{rows.length - validRows.length}</strong>
            </span>
          </div>

          {unmatched.length > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
              <TriangleAlert className="size-3.5" />
              {t("unmatched", { cols: unmatched.join(", ") })}
            </p>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                {fields.map((f) => (
                  <TableHead key={f}>{fieldLabel(f)}</TableHead>
                ))}
                <TableHead>{t("status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.rows.map((r) => (
                <TableRow key={r.line} className={r.valid ? "" : "bg-destructive/5"}>
                  <TableCell className="text-muted-foreground">{r.line}</TableCell>
                  {fields.map((f) => (
                    <TableCell key={f}>{r.data[f] || "—"}</TableCell>
                  ))}
                  <TableCell>
                    {r.valid ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <Check className="size-3.5" />
                      </span>
                    ) : (
                      <span className="text-xs text-destructive">
                        {translateError(r.error ?? "invalid")}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager {...preview.pager} />

          <div>
            <Button
              onClick={runImport}
              disabled={isPending || validRows.length === 0}
            >
              {isPending
                ? t("importing")
                : t("importCount", { count: validRows.length })}
            </Button>
          </div>
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-4 text-sm">
          <p className="font-medium">{t("resultTitle")}</p>
          <p className="text-emerald-600 dark:text-emerald-400">
            {t("created")}: {result.created}
          </p>
          {entity === "staff" && (
            <p className="text-emerald-600 dark:text-emerald-400">
              {t("assigned")}: {result.assigned}
            </p>
          )}
          <p className="text-muted-foreground">
            {t("skipped")}: {result.skipped}
          </p>
          {result.warnings.length > 0 && (
            <div className="max-h-60 overflow-y-auto text-amber-600 dark:text-amber-400">
              {result.warnings.map((w, i) => (
                <p key={i} className="text-xs">
                  {t("line")} {w.row}: {translateError(w.message)}
                </p>
              ))}
            </div>
          )}
          {result.errors.length > 0 && (
            <div className="max-h-60 overflow-y-auto text-destructive">
              {result.errors.map((e, i) => (
                <p key={i} className="text-xs">
                  {t("line")} {e.row}: {translateError(e.message)}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
