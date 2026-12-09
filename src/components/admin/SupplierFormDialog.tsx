import { useEffect, useState } from "react";
import { Building2, Loader2, Plus, Tag, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useCreateSupplier, useUpdateSupplier } from "@/hooks/useSuppliers";
import type { Supplier } from "@/types/database";
import { toast } from "sonner";

interface SupplierFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplier?: Supplier | null;
  onSaved?: (saved: Supplier) => void;
}

const CREDIT_DAYS_PRESETS = [
  { label: "Contado", days: 0 },
  { label: "8 días", days: 8 },
  { label: "15 días", days: 15 },
  { label: "30 días", days: 30 },
  { label: "45 días", days: 45 },
];

export function SupplierFormDialog({
  open,
  onOpenChange,
  supplier,
  onSaved,
}: SupplierFormDialogProps) {
  const createSupplier = useCreateSupplier();
  const updateSupplier = useUpdateSupplier();
  const isEditing = !!supplier;

  const [name, setName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [creditDays, setCreditDays] = useState("0");
  const [paymentDetails, setPaymentDetails] = useState("");
  const [specialtyTags, setSpecialtyTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [notes, setNotes] = useState("");
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (supplier) {
      setName(supplier.name || "");
      setTaxId(supplier.tax_id || "");
      setContactName(supplier.contact_name || "");
      setPhone(supplier.phone || "");
      setEmail(supplier.email || "");
      setCity(supplier.city || "");
      setAddress(supplier.address || "");
      setCreditDays(String(supplier.credit_days ?? 0));
      setPaymentDetails(supplier.payment_details || "");
      setSpecialtyTags(Array.isArray(supplier.specialty_tags) ? supplier.specialty_tags : []);
      setTagDraft("");
      setNotes(supplier.notes || "");
      setIsActive(supplier.is_active !== false);
    } else {
      setName("");
      setTaxId("");
      setContactName("");
      setPhone("");
      setEmail("");
      setCity("");
      setAddress("");
      setCreditDays("0");
      setPaymentDetails("");
      setSpecialtyTags([]);
      setTagDraft("");
      setNotes("");
      setIsActive(true);
    }
  }, [open, supplier]);

  const addTag = (raw: string) => {
    const pieces = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return;
    setSpecialtyTags((prev) => {
      const next = [...prev];
      for (const piece of pieces) {
        if (!next.some((t) => t.toLowerCase() === piece.toLowerCase())) {
          next.push(piece);
        }
      }
      return next;
    });
    setTagDraft("");
  };

  const removeTag = (tag: string) => {
    setSpecialtyTags((prev) => prev.filter((t) => t !== tag));
  };

  const isSaving = createSupplier.isPending || updateSupplier.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Ingresa el nombre o razón social del proveedor.");
      return;
    }

    const finalTags = [...specialtyTags];
    if (tagDraft.trim()) {
      for (const piece of tagDraft.split(",").map((s) => s.trim()).filter(Boolean)) {
        if (!finalTags.some((t) => t.toLowerCase() === piece.toLowerCase())) {
          finalTags.push(piece);
        }
      }
    }

    const payload = {
      name: name.trim(),
      tax_id: taxId.trim() || null,
      contact_name: contactName.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      city: city.trim() || null,
      address: address.trim() || null,
      credit_days: Math.max(0, Math.round(Number(creditDays || 0))),
      payment_details: paymentDetails.trim() || null,
      specialty_tags: finalTags,
      notes: notes.trim() || null,
      is_active: isActive,
    };

    try {
      const saved = isEditing
        ? await updateSupplier.mutateAsync({ id: supplier!.id, ...payload })
        : await createSupplier.mutateAsync(payload);
      toast.success(isEditing ? "Proveedor actualizado" : "Proveedor creado");
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "No se pudo guardar el proveedor.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            {isEditing ? "Editar proveedor" : "Nuevo proveedor"}
          </DialogTitle>
          <DialogDescription>
            Registra los datos comerciales, líneas que surte y plazo habitual de crédito.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="supplier-name">Nombre o Razón Social *</Label>
              <Input
                id="supplier-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Distribuidora Aromas del Norte S.A.S."
                autoFocus
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-tax-id">NIT / Cédula</Label>
              <Input
                id="supplier-tax-id"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder="Ej. 901.234.567-8"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-contact">Nombre del vendedor / contacto</Label>
              <Input
                id="supplier-contact"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Ej. Carlos Gómez"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-phone">WhatsApp / Teléfono</Label>
              <Input
                id="supplier-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 300 123 4567"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-email">Correo electrónico</Label>
              <Input
                id="supplier-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pedidos@proveedor.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-city">Ciudad</Label>
              <Input
                id="supplier-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ej. Medellín, Cali, Bogotá"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-address">Dirección / Bodega</Label>
              <Input
                id="supplier-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle / Centro comercial / Local"
              />
            </div>
          </div>

          {/* Etiquetas de líneas o rubros que surte */}
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            <Label htmlFor="supplier-tags" className="flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-primary" />
              Líneas o productos que surte (etiquetas de búsqueda rápida)
            </Label>
            <div className="flex gap-2">
              <Input
                id="supplier-tags"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag(tagDraft);
                  }
                }}
                placeholder="Ej. Lociones, Sandalias, Bolsos, Empaques (Enter para agregar)"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => addTag(tagDraft)}
                disabled={!tagDraft.trim()}
              >
                <Plus className="h-4 w-4 mr-1" />
                Agregar
              </Button>
            </div>
            {specialtyTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {specialtyTags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="gap-1 pr-1.5">
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      className="rounded-full hover:bg-muted p-0.5"
                      aria-label={`Quitar ${tag}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Agrega etiquetas para encontrar este proveedor en segundos al buscar «lociones», «sandalias» o cualquier línea. También podrás vincular categorías o productos exactos desde su ficha.
              </p>
            )}
          </div>

          {/* Plazo de crédito y datos bancarios */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="supplier-credit-days">Plazo habitual de crédito (días)</Label>
              <Input
                id="supplier-credit-days"
                type="number"
                min={0}
                max={365}
                value={creditDays}
                onChange={(e) => setCreditDays(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {CREDIT_DAYS_PRESETS.map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => setCreditDays(String(preset.days))}
                    className={`text-xs px-2 py-0.5 rounded-full border transition-colors ${
                      Number(creditDays) === preset.days
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background hover:bg-muted border-border text-muted-foreground"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-payment-details">Datos bancarios / Nequi / Daviplata</Label>
              <Textarea
                id="supplier-payment-details"
                value={paymentDetails}
                onChange={(e) => setPaymentDetails(e.target.value)}
                placeholder="Ej. Bancolombia Ahorros 123-456789-00 · Nequi 3001234567 · Titular: ..."
                rows={3}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="supplier-notes">Notas y condiciones comerciales</Label>
            <Textarea
              id="supplier-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Pedido mínimo $200.000, despacha martes y jueves, 5% descuento pronto pago."
              rows={2}
            />
          </div>

          {isEditing && (
            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">Proveedor activo</p>
                <p className="text-xs text-muted-foreground">
                  Desactívalo si ya no le compras pero quieres conservar su historial financiero.
                </p>
              </div>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {isEditing ? "Guardar cambios" : "Crear proveedor"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
