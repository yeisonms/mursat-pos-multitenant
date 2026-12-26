import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Loader2, Plus, CreditCard, BookOpenCheck, Lock, MessageCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { classifyPaymentMethod } from "@/lib/deliveryUtils";
import { BRAND } from "@/config/brand";
import { normalizeWhatsappPhone } from "@/lib/subscription";
import { SAAS_PLANS, type PlanCode } from "@/lib/themes";
import { toast } from "sonner";
import type { PaymentMethod } from "@/types/database";

export default function PaymentMethodsPage() {
    const queryClient = useQueryClient();
    const { tenantId, tenant, hasModule, isSuperadmin, refreshProfile } = useAuth();
    const creditsModuleEnabled = hasModule("usa_creditos");
    const [activatingCredits, setActivatingCredits] = useState(false);
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [newMethodName, setNewMethodName] = useState("");

    const { data: methods = [], isLoading } = useQuery({
        queryKey: ["admin-payment-methods", tenantId ?? "none"],
        enabled: !!tenantId,
        queryFn: async () => {
            if (!tenantId) return [];
            const { data, error } = await supabase
                .from("payment_methods")
                .select("*")
                .eq("tenant_id", tenantId)
                .order("created_at", { ascending: true });
            if (error) throw error;
            return data as PaymentMethod[];
        },
    });

    const toggleMutation = useMutation({
        mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
            const { error } = await supabase
                .from("payment_methods")
                .update({ is_active })
                .eq("id", id);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["admin-payment-methods"] });
            // We also invalidate the active ones that the checkout fetches
            queryClient.invalidateQueries({ queryKey: ["active-payment-methods"] });
            toast.success("Estado actualizado exitosamente");
        },
        onError: (error) => {
            toast.error("Error al actualizar: " + error.message);
        }
    });

    const createMutation = useMutation({
        mutationFn: async (name: string) => {
            const { error } = await supabase
                .from("payment_methods")
                .insert([{ name }]);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["admin-payment-methods"] });
            queryClient.invalidateQueries({ queryKey: ["active-payment-methods"] });
            toast.success("Método de pago agregado exitosamente");
            setIsAddOpen(false);
            setNewMethodName("");
        },
        onError: (error: any) => {
            // Check for unique constraint violation
            if (error?.code === '23505') {
                toast.error("Ese método de pago ya existe");
            } else {
                toast.error("Error al agregar: " + error.message);
            }
        }
    });

    const handleToggle = (id: string, currentStatus: boolean) => {
        toggleMutation.mutate({ id, is_active: !currentStatus });
    };

    const handleAdd = () => {
        if (!newMethodName.trim()) {
            toast.warning("El nombre no puede estar vacío");
            return;
        }
        createMutation.mutate(newMethodName.trim());
    };

    const handleEnableCreditsModule = async () => {
        if (!tenant) return;
        setActivatingCredits(true);
        try {
            const nextModules = {
                ...(tenant.active_modules ?? {}),
                usa_clientes: true,
                usa_creditos: true,
            };
            const { error } = await supabase
                .from("tenants")
                .update({
                    active_modules: nextModules,
                    updated_at: new Date().toISOString(),
                })
                .eq("id", tenant.id);
            if (error) throw error;

            await supabase
                .from("payment_methods")
                .upsert(
                    { tenant_id: tenant.id, name: "Crédito", is_active: true },
                    { onConflict: "tenant_id,name" }
                );

            queryClient.invalidateQueries({ queryKey: ["admin-payment-methods"] });
            queryClient.invalidateQueries({ queryKey: ["active-payment-methods"] });
            await refreshProfile();
            toast.success("Módulo Créditos y Cartera activado para este negocio");
        } catch (err: any) {
            toast.error(err?.message || "No se pudo activar el módulo de Créditos");
        } finally {
            setActivatingCredits(false);
        }
    };

    const hasCreditMethodRow = methods.some((m) => classifyPaymentMethod(m.name) === "credito");
    const currentPlanCode = (
        tenant?.plan_code && tenant.plan_code in SAAS_PLANS ? tenant.plan_code : "pro"
    ) as PlanCode;
    const currentPlanName = SAAS_PLANS[currentPlanCode].name;
    const isEmprendedorPlan = currentPlanCode === "emprendedor";
    const supportPhone = normalizeWhatsappPhone(BRAND.supportWhatsapp);
    const businessName = tenant?.name || "mi negocio";
    const creditsWhatsAppMessage = isEmprendedorPlan
        ? `Hola, soy de ${businessName} (${currentPlanName}) en ${BRAND.productName}. Quiero información para mejorar a Plan Pro o agregar el módulo de Créditos y Cartera (Fiados).`
        : `Hola, soy de ${businessName} (${currentPlanName}) en ${BRAND.productName}. Me gustaría solicitar la activación del módulo Créditos y Cartera (Fiados).`;
    const creditsUpgradeWhatsAppUrl = supportPhone
        ? `https://wa.me/${supportPhone}?text=${encodeURIComponent(creditsWhatsAppMessage)}`
        : null;

    if (isLoading) {
        return (
            <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                        <CreditCard className="h-6 w-6 text-primary" />
                        Métodos de Pago
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Configura los medios de cobro habilitados para Cajas y Mesas.
                    </p>
                </div>
                <Button onClick={() => setIsAddOpen(true)} className="gap-2">
                    <Plus className="h-4 w-4" />
                    <span className="hidden sm:inline">Nuevo Método</span>
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">Métodos Registrados</CardTitle>
                    <CardDescription>
                        Activa o desactiva qué medios de pago aparecen en la pantalla de cobro.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {!creditsModuleEnabled && hasCreditMethodRow && (
                        <Alert className="border-amber-300 bg-amber-50 text-amber-950">
                            <BookOpenCheck className="h-4 w-4 text-amber-700" />
                            <AlertDescription className="ml-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                {isSuperadmin ? (
                                    <>
                                        <span>
                                            <Badge
                                                variant="outline"
                                                className="text-[10px] border-amber-400 bg-amber-100/70 text-amber-900 mr-1.5 align-middle"
                                            >
                                                Solo Superadmin
                                            </Badge>
                                            El módulo <strong>Créditos y Cartera (Fiados)</strong> está desactivado en este negocio, por eso <strong>Crédito</strong> no aparece en Caja.
                                        </span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={handleEnableCreditsModule}
                                            disabled={activatingCredits}
                                            className="shrink-0 h-8 text-xs"
                                        >
                                            {activatingCredits && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                                            Activar módulo Créditos ahora
                                        </Button>
                                    </>
                                ) : isEmprendedorPlan ? (
                                    <>
                                        <span>
                                            ¿Vendes fiado o a crédito? El módulo <strong>Créditos y Cartera (Fiados)</strong> está disponible desde el <strong>Plan Pro</strong> (o como módulo adicional) para controlar saldos, registrar abonos en arqueo y enviar recordatorios por WhatsApp.
                                        </span>
                                        {creditsUpgradeWhatsAppUrl && (
                                            <Button
                                                asChild
                                                size="sm"
                                                className="shrink-0 h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                                            >
                                                <a
                                                    href={creditsUpgradeWhatsAppUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    <MessageCircle className="h-3.5 w-3.5" />
                                                    Mejorar plan / Solicitar módulo
                                                </a>
                                            </Button>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        <span>
                                            El módulo <strong>Créditos y Cartera (Fiados)</strong> no está habilitado actualmente en tu negocio, por eso <strong>Crédito</strong> no aparece en Caja. Escríbenos si deseas activarlo.
                                        </span>
                                        {creditsUpgradeWhatsAppUrl && (
                                            <Button
                                                asChild
                                                size="sm"
                                                className="shrink-0 h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                                            >
                                                <a
                                                    href={creditsUpgradeWhatsAppUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    <MessageCircle className="h-3.5 w-3.5" />
                                                    Solicitar activación
                                                </a>
                                            </Button>
                                        )}
                                    </>
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {methods.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground border-2 border-dashed rounded-lg">
                            No hay métodos de pago registrados.
                        </div>
                    ) : (
                        <div className="border rounded-lg overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead className="w-[150px] text-center">Estado</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {methods.map((method) => {
                                        const isCreditRow = classifyPaymentMethod(method.name) === "credito";
                                        const lockedByModule = isCreditRow && !creditsModuleEnabled;
                                        return (
                                            <TableRow key={method.id}>
                                                <TableCell className="font-medium">
                                                    <div className="flex items-center gap-2">
                                                        <span>{method.name}</span>
                                                        {lockedByModule && (
                                                            <Badge variant="outline" className="text-[11px] border-amber-300 bg-amber-50 text-amber-800 gap-1">
                                                                <Lock className="h-3 w-3" />
                                                                {isSuperadmin
                                                                    ? "Módulo apagado"
                                                                    : isEmprendedorPlan
                                                                        ? "Disponible en Plan Pro"
                                                                        : "No habilitado"}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <Switch
                                                        checked={lockedByModule ? false : method.is_active}
                                                        disabled={lockedByModule || toggleMutation.isPending}
                                                        onCheckedChange={() => handleToggle(method.id, method.is_active)}
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Agregar Método de Pago</DialogTitle>
                        <DialogDescription>
                            Añade un nuevo tipo de pago. El nombre que escribas aquí es el que se guardará en los registros de venta.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">Nombre</Label>
                            <Input
                                id="name"
                                placeholder="Ej: Nequi, Daviplata, Efectivo USD..."
                                value={newMethodName}
                                onChange={(e) => setNewMethodName(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") handleAdd();
                                }}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
                        <Button onClick={handleAdd} disabled={createMutation.isPending}>
                            {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                            Guardar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
