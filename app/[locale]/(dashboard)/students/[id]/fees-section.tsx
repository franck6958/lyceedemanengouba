"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Payment } from "@/lib/generated/prisma/client";
import { formatDate } from "@/lib/format";
import { paymentSchema, type PaymentValues } from "@/lib/validation/fees";
import { recordPayment } from "../../fees/actions";

function money(amount: number) {
  return `${amount.toLocaleString("fr-FR")} FCFA`;
}

export function FeesSection({
  studentId,
  schoolYearId,
  totalDue,
  totalPaid,
  balance,
  payments,
  canManage,
}: {
  studentId: string;
  schoolYearId: string | null;
  totalDue: number;
  totalPaid: number;
  balance: number;
  payments: Payment[];
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { student_id: studentId, school_year_id: schoolYearId ?? "" },
  });

  const onSubmit = (values: PaymentValues) => {
    startTransition(async () => {
      const result = await recordPayment(values);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success(`Versement enregistré (reçu ${result?.receiptNumber}).`);
        reset({ student_id: studentId, school_year_id: schoolYearId ?? "" });
        setOpen(false);
      }
    });
  };

  if (!schoolYearId) {
    return (
      <p className="text-sm text-muted-foreground">
        Aucune année scolaire courante.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-6 text-sm">
          <span>Dû : {money(totalDue)}</span>
          <span>Versé : {money(totalPaid)}</span>
          <span className={balance > 0 ? "font-medium text-destructive" : ""}>
            Solde : {money(balance)}
          </span>
        </div>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="size-4" />
                Versement
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Nouveau versement</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="amount">Montant (FCFA)</Label>
                  <Input
                    id="amount"
                    type="number"
                    min={1}
                    {...register("amount", { valueAsNumber: true })}
                  />
                  {errors.amount && (
                    <p className="text-sm text-destructive">
                      Ce champ est requis.
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Méthode</Label>
                  <Select
                    onValueChange={(v) =>
                      setValue("method", v as PaymentValues["method"])
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">Espèces</SelectItem>
                      <SelectItem value="mobile_money">Mobile Money</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.method && (
                    <p className="text-sm text-destructive">
                      Ce champ est requis.
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="reference">Référence (optionnel)</Label>
                  <Input id="reference" {...register("reference")} />
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isPending}>
                    Enregistrer
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Reçu</TableHead>
            <TableHead>Montant</TableHead>
            <TableHead>Méthode</TableHead>
            <TableHead>Date</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground">
                Aucun versement.
              </TableCell>
            </TableRow>
          )}
          {payments.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="font-medium">{p.receiptNumber}</TableCell>
              <TableCell>{money(p.amount)}</TableCell>
              <TableCell>
                {p.method === "cash" ? "Espèces" : "Mobile Money"}
              </TableCell>
              <TableCell>{formatDate(p.paidAt)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
