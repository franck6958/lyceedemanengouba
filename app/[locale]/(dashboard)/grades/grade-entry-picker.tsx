"use client";

import { useMemo, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ClassOption = { id: string; name: string; sectionId: string };
type SubjectOption = { id: string; nameFr: string };
type Pair = { class: ClassOption; subject: SubjectOption };
type SequenceOption = { id: string; name: string; termName: string };
type TermWithSequences = {
  id: string;
  name: string;
  sectionId: string;
  sequences: { id: string; name: string }[];
};

export function GradeEntryPicker({
  pairs,
  terms,
}: {
  pairs: Pair[];
  terms: TermWithSequences[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [sequenceId, setSequenceId] = useState("");

  const uniqueClasses = useMemo(() => {
    const map = new Map<string, ClassOption>();
    pairs.forEach((p) => map.set(p.class.id, p.class));
    return Array.from(map.values());
  }, [pairs]);

  const subjectsForClass = pairs
    .filter((p) => p.class.id === classId)
    .map((p) => p.subject);

  const selectedClass = uniqueClasses.find((c) => c.id === classId);

  const sequenceOptions: SequenceOption[] = terms
    .filter((t) => t.sectionId === selectedClass?.sectionId)
    .flatMap((t) => t.sequences.map((s) => ({ ...s, termName: t.name })));

  const canGo = Boolean(classId && subjectId && sequenceId);

  if (uniqueClasses.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Aucune classe/matière assignée pour la saisie des notes.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
      <div className="flex flex-col gap-1.5">
        <Label>Classe</Label>
        <Select
          value={classId}
          onValueChange={(v) => {
            setClassId(v);
            setSubjectId("");
            setSequenceId("");
          }}
        >
          <SelectTrigger className="w-48">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {uniqueClasses.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Matière</Label>
        <Select value={subjectId} onValueChange={setSubjectId} disabled={!classId}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {subjectsForClass.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.nameFr}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Séquence</Label>
        <Select
          value={sequenceId}
          onValueChange={setSequenceId}
          disabled={!classId}
        >
          <SelectTrigger className="w-56">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {sequenceOptions.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.termName} · {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button
        disabled={!canGo || isPending}
        onClick={() =>
          startTransition(() => {
            router.push(`/grades/${classId}/${subjectId}/${sequenceId}`);
          })
        }
      >
        {isPending && <Loader2 className="animate-spin" />}
        Saisir les notes
      </Button>
    </div>
  );
}
