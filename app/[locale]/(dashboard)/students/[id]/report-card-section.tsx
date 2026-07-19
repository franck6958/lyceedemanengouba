"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveRemark } from "../../grades/actions";

type TermOption = { id: string; name: string };

export function ReportCardSection({
  studentId,
  terms,
  remarksByTerm,
  canManage,
}: {
  studentId: string;
  terms: TermOption[];
  remarksByTerm: Record<string, string>;
  canManage: boolean;
}) {
  const [termId, setTermId] = useState(terms[0]?.id ?? "");
  const [remark, setRemark] = useState(remarksByTerm[terms[0]?.id ?? ""] ?? "");
  const [isPending, startTransition] = useTransition();

  if (terms.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Aucune période définie pour l&apos;année scolaire en cours.
      </p>
    );
  }

  const handleTermChange = (value: string) => {
    setTermId(value);
    setRemark(remarksByTerm[value] ?? "");
  };

  const handleSaveRemark = () => {
    startTransition(async () => {
      const result = await saveRemark({
        student_id: studentId,
        term_id: termId,
        remark,
      });
      if (result?.error) toast.error(result.error);
      else toast.success("Appréciation enregistrée.");
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>Période</Label>
          <Select value={termId} onValueChange={handleTermChange}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {terms.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button asChild variant="outline">
          <a
            href={`/students/${studentId}/report-card?termId=${termId}`}
            target="_blank"
            rel="noreferrer"
          >
            <Download className="size-4" />
            Bulletin PDF
          </a>
        </Button>
      </div>
      {canManage && (
        <div className="flex flex-col gap-1.5">
          <Label>Appréciation du conseil de classe</Label>
          <Textarea
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            rows={3}
          />
          <Button
            size="sm"
            className="self-start"
            disabled={isPending || !remark.trim()}
            onClick={handleSaveRemark}
          >
            Enregistrer l&apos;appréciation
          </Button>
        </div>
      )}
    </div>
  );
}
