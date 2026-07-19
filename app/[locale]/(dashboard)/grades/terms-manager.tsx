"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  Section,
  Sequence,
  Term,
} from "@/lib/generated/prisma/client";
import {
  termSchema,
  sequenceSchema,
  type TermValues,
  type SequenceValues,
} from "@/lib/validation/grades";
import { createTerm, createSequence } from "./actions";

type TermRow = Term & { sequences: Sequence[]; section: Section };

export function TermsManager({
  terms,
  sections,
  schoolYearId,
}: {
  terms: TermRow[];
  sections: Section[];
  schoolYearId: string | null;
}) {
  const [termOpen, setTermOpen] = useState(false);
  const [sequenceOpen, setSequenceOpen] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const termForm = useForm<TermValues>({
    resolver: zodResolver(termSchema),
    defaultValues: { school_year_id: schoolYearId ?? "" },
  });
  const sequenceForm = useForm<SequenceValues>({
    resolver: zodResolver(sequenceSchema),
  });

  const onCreateTerm = (values: TermValues) => {
    startTransition(async () => {
      const result = await createTerm(values);
      if (result?.error) toast.error(result.error);
      else {
        toast.success("Période créée.");
        termForm.reset();
        setTermOpen(false);
      }
    });
  };

  const onCreateSequence = (termId: string) => (values: SequenceValues) => {
    startTransition(async () => {
      const result = await createSequence({ ...values, term_id: termId });
      if (result?.error) toast.error(result.error);
      else {
        toast.success("Séquence créée.");
        sequenceForm.reset();
        setSequenceOpen(null);
      }
    });
  };

  if (!schoolYearId) {
    return (
      <p className="text-sm text-muted-foreground">
        Définissez une année scolaire courante avant de créer des périodes.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Dialog open={termOpen} onOpenChange={setTermOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="outline" className="self-start">
            <Plus className="size-4" />
            Nouveau trimestre
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouveau trimestre</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={termForm.handleSubmit((values) =>
              onCreateTerm({ ...values, school_year_id: schoolYearId })
            )}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <Label>Section</Label>
              <Select
                onValueChange={(v) => termForm.setValue("section_id", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  {sections.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.nameFr}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="term-name">Nom</Label>
              <Input
                id="term-name"
                placeholder="Trimestre 1"
                {...termForm.register("name")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="term-order">Ordre</Label>
              <Input
                id="term-order"
                type="number"
                min={1}
                max={3}
                {...termForm.register("order", { valueAsNumber: true })}
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={isPending}>
                Enregistrer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div className="flex flex-col gap-3">
        {terms.length === 0 && (
          <p className="text-sm text-muted-foreground">Aucune période.</p>
        )}
        {terms.map((term) => (
          <div key={term.id} className="rounded-md border p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-medium">{term.name}</span>
                <Badge variant="outline">{term.section.nameFr}</Badge>
              </div>
              <Dialog
                open={sequenceOpen === term.id}
                onOpenChange={(open) => {
                  setSequenceOpen(open ? term.id : null);
                  if (open) sequenceForm.reset({ term_id: term.id });
                }}
              >
                <DialogTrigger asChild>
                  <Button size="sm" variant="ghost">
                    <Plus className="size-4" />
                    Séquence
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Nouvelle séquence — {term.name}</DialogTitle>
                  </DialogHeader>
                  <form
                    onSubmit={sequenceForm.handleSubmit(
                      onCreateSequence(term.id)
                    )}
                    className="flex flex-col gap-4"
                  >
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="seq-name">Nom</Label>
                      <Input
                        id="seq-name"
                        placeholder="Séquence 1"
                        {...sequenceForm.register("name")}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="seq-order">Ordre</Label>
                      <Input
                        id="seq-order"
                        type="number"
                        min={1}
                        max={2}
                        {...sequenceForm.register("order", {
                          valueAsNumber: true,
                        })}
                      />
                    </div>
                    <DialogFooter>
                      <Button type="submit" disabled={isPending}>
                        Enregistrer
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {term.sequences.map((seq) => (
                <Badge key={seq.id} variant="secondary">
                  {seq.name}
                </Badge>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
