"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import type {
  Announcement,
  Class,
  Section,
  Staff,
  UserRole,
} from "@/lib/generated/prisma/client";
import {
  announcementSchema,
  type AnnouncementValues,
} from "@/lib/validation/announcements";
import { createAnnouncement } from "./actions";

type AnnouncementRow = Announcement & {
  section: Section | null;
  class: Class | null;
  author: Staff | null;
};

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Administrateur",
  direction: "Direction",
  censeur: "Censeur",
  secretariat: "Secrétariat",
  enseignant: "Enseignant",
  eleve: "Élève",
  parent: "Parent",
};

export function AnnouncementsManager({
  announcements,
  sections,
  classes,
}: {
  announcements: AnnouncementRow[];
  sections: Section[];
  classes: Class[];
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<AnnouncementValues>({
    resolver: zodResolver(announcementSchema),
  });

  const onSubmit = (values: AnnouncementValues) => {
    startTransition(async () => {
      const result = await createAnnouncement(values);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success("Annonce publiée.");
        reset();
        setOpen(false);
      }
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="size-4" />
              Nouvelle annonce
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nouvelle annonce</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="title">Titre</Label>
                <Input id="title" {...register("title")} />
                {errors.title && (
                  <p className="text-sm text-destructive">
                    Ce champ est requis.
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="body">Message</Label>
                <Textarea id="body" rows={4} {...register("body")} />
                {errors.body && (
                  <p className="text-sm text-destructive">
                    Ce champ est requis.
                  </p>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Laisser les champs ci-dessous vides pour une annonce
                générale.
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label>Section</Label>
                  <Select
                    onValueChange={(v) => setValue("section_id", v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Toutes" />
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
                  <Label>Classe</Label>
                  <Select onValueChange={(v) => setValue("class_id", v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Toutes" />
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
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Rôle ciblé</Label>
                <Select
                  onValueChange={(v) =>
                    setValue("role", v as AnnouncementValues["role"])
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tous les rôles" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ROLE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={isPending}>
                  Publier
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-col gap-3">
        {announcements.length === 0 && (
          <p className="text-sm text-muted-foreground">Aucune annonce.</p>
        )}
        {announcements.map((a) => (
          <Card key={a.id}>
            <CardHeader>
              <CardTitle className="text-base">{a.title}</CardTitle>
              <CardDescription>
                {a.author ? `${a.author.lastName} ${a.author.firstName}` : ""}{" "}
                · {new Date(a.createdAt).toLocaleDateString("fr-FR")}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <p className="whitespace-pre-wrap text-sm">{a.body}</p>
              <div className="flex gap-2">
                {a.section && (
                  <Badge variant="outline">{a.section.nameFr}</Badge>
                )}
                {a.class && <Badge variant="outline">{a.class.name}</Badge>}
                {a.role && (
                  <Badge variant="secondary">{ROLE_LABELS[a.role]}</Badge>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
