"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Download, Upload } from "lucide-react";
import Papa from "papaparse";
import { toast } from "sonner";
import { Field, Notice, Panel, Select } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAttempt } from "@/components/use-attempt";
import {
  COLUMNS,
  decode,
  type ParsedFile,
  readSyllabus,
  TEMPLATE,
} from "@/lib/lesson-book/syllabus-file";
import { saveSyllabus, validateSyllabus } from "../manage-actions";

export function ValidateButton({
  id,
  validated,
}: {
  id: string;
  validated: boolean;
}) {
  const t = useTranslations("lessonBook");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      variant={validated ? "ghost" : "outline"}
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const result = await attempt(validateSyllabus(id, !validated));
          if (result === null) return;
          if ("error" in result) toast.error(t(`errors.${result.error}`));
        })
      }
    >
      {t(validated ? "syllabus.unvalidate" : "syllabus.validate")}
    </Button>
  );
}

export function SyllabusImportForm({
  subjects,
}: {
  subjects: { id: string; name: string; levels: string[] }[];
}) {
  const t = useTranslations("lessonBook");
  const [subjectId, setSubjectId] = useState("");
  const [level, setLevel] = useState("");
  const [entry, setEntry] = useState<"life" | "work">("life");
  const [source, setSource] = useState("");
  const [file, setFile] = useState<ParsedFile | null>(null);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const levels = subjects.find((s) => s.id === subjectId)?.levels ?? [];
  const ready =
    !!subjectId &&
    !!level &&
    !!file &&
    file.rows.length > 0 &&
    file.missing.length + file.problems.length === 0;

  const template = () => {
    const url = URL.createObjectURL(
      new Blob([TEMPLATE], { type: "text/csv;charset=utf-8" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "modele-programme.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Panel
      title={t("syllabus.import")}
      action={
        <Button variant="outline" onClick={template}>
          <Download />
          {t("syllabus.template")}
        </Button>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready) return;
          startTransition(async () => {
            const result = await attempt(saveSyllabus({
              subjectId,
              level,
              entry,
              source,
              rows: file.rows,
            }));
            if (result === null) return;
            if ("error" in result) {
              toast.error(
                t(`syllabus.${result.error}`, {
                  numbers: ("numbers" in result && result.numbers) || "",
                })
              );
              return;
            }
            toast.success(t("syllabus.imported", { count: result.lessons }));
            setFile(null);
          });
        }}
      >
        <p>{t("syllabus.hint")}</p>
        <p className="text-sm break-words text-muted-foreground">
          {t("syllabus.columns")} {COLUMNS.map(([name]) => name).join(" ; ")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("subject")}>
            <Select
              required
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setLevel("");
              }}
            >
              <option value="">{t("choose")}</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("syllabus.level")}>
            <Select
              required
              value={level}
              disabled={!subjectId}
              onChange={(e) => setLevel(e.target.value)}
            >
              <option value="">{t("choose")}</option>
              {levels.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </Field>
          <Field label={t("syllabus.entry")}>
            <Select
              value={entry}
              onChange={(e) => setEntry(e.target.value as "life" | "work")}
            >
              <option value="life">{t("entry.life")}</option>
              <option value="work">{t("entry.work")}</option>
            </Select>
          </Field>
          <Field label={t("syllabus.source")} hint={t("syllabus.sourceHint")}>
            <Input
              value={source}
              maxLength={300}
              onChange={(e) => setSource(e.target.value)}
            />
          </Field>
        </div>
        <Field label={t("syllabus.file")}>
          <Input
            type="file"
            accept=".csv,text/csv"
            className="h-auto py-2"
            onChange={async (e) => {
              const picked = e.target.files?.[0];
              if (!picked) return setFile(null);
              const { data } = Papa.parse<Record<string, string>>(
                decode(await picked.arrayBuffer()),
                { header: true, skipEmptyLines: "greedy" }
              );
              setFile(readSyllabus(data));
            }}
          />
        </Field>
        {file && (file.missing.length > 0 || file.problems.length > 0) && (
          <Notice tone="late">
            {file.missing.length > 0 && (
              <p>
                {t("syllabus.missing", { columns: file.missing.join(", ") })}
              </p>
            )}
            <ul>
              {file.problems.slice(0, 20).map((p) => (
                <li key={`${p.line}:${p.column}`}>{t("syllabus.problem", p)}</li>
              ))}
            </ul>
          </Notice>
        )}
        {file && file.missing.length + file.problems.length === 0 && (
          <>
            <p className="font-semibold">
              {t("syllabus.read", { count: file.rows.length })}
            </p>
            <ol className="max-h-72 overflow-y-auto rounded-xl border p-3">
              {file.rows.map((r) => (
                <li key={r.number} className="py-1">
                  {r.number} · {r.title}
                  {r.isPractical && ` (${t("practicalShort")})`}
                </li>
              ))}
            </ol>
          </>
        )}
        <Button
          type="submit"
          disabled={!ready || isPending}
          className="sm:self-start"
        >
          <Upload />
          {t("syllabus.save")}
        </Button>
      </form>
    </Panel>
  );
}
