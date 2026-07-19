"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ClassOption = { id: string; name: string };

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function AttendancePicker({ classes }: { classes: ClassOption[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(today());

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="flex flex-col gap-1.5">
        <Label>Classe</Label>
        <Select value={classId} onValueChange={setClassId}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Date</Label>
        <Input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-40"
        />
      </div>
      <Button
        disabled={!classId || !date || isPending}
        onClick={() =>
          startTransition(() => {
            router.push(`/discipline/${classId}/${date}`);
          })
        }
      >
        {isPending && <Loader2 className="animate-spin" />}
        Faire l&apos;appel
      </Button>
    </div>
  );
}
