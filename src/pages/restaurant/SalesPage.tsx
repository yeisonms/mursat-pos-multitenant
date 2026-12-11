import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { ROUTE_ROLE_GROUPS, hasAllowedRole } from "@/lib/roleAccess";
import SalesTab from "./SalesTab";
import ArqueosTab from "./ArqueosTab";
import ProfitabilityTab from "./ProfitabilityTab";
import VoidAuditTab from "./VoidAuditTab";

export default function SalesPage() {
  const { role, hasModule } = useAuth();
  const canViewProfitability = hasAllowedRole(
    role,
    ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE
  );
  const canViewAudit = canViewProfitability && hasModule("usa_control_empresarial");

  const [searchParams, setSearchParams] = useSearchParams();
  const isAllowedTab = (tab: string) =>
    tab === "ventas" ||
    tab === "arqueos" ||
    (tab === "rentabilidad" && canViewProfitability) ||
    (tab === "auditoria" && canViewAudit);

  const tabParam = searchParams.get("tab") || "ventas";
  const [activeTab, setActiveTab] = useState(
    isAllowedTab(tabParam) ? tabParam : "ventas"
  );

  useEffect(() => {
    const param = searchParams.get("tab");
    if (param && isAllowedTab(param)) {
      setActiveTab(param);
    } else if (
      (activeTab === "rentabilidad" && !canViewProfitability) ||
      (activeTab === "auditoria" && !canViewAudit)
    ) {
      setActiveTab("ventas");
    }
  }, [searchParams, canViewProfitability, canViewAudit]);

  const handleTabChange = (value: string) => {
    if (!isAllowedTab(value)) return;
    setActiveTab(value);
    const next = new URLSearchParams(searchParams);
    if (value === "ventas") {
      next.delete("tab");
    } else {
      next.set("tab", value);
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="flex flex-col h-full">
      <div className="border-b border-border bg-card px-4 overflow-x-auto">
        <TabsList className="bg-transparent h-10 p-0 gap-0">
          <TabsTrigger
            value="ventas"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-5 text-sm font-medium"
          >
            Ventas
          </TabsTrigger>
          <TabsTrigger
            value="arqueos"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-5 text-sm font-medium"
          >
            Arqueos
          </TabsTrigger>
          {canViewProfitability && (
            <TabsTrigger
              value="rentabilidad"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-5 text-sm font-medium"
            >
              Rentabilidad (P&amp;G)
            </TabsTrigger>
          )}
          {canViewAudit && (
            <TabsTrigger
              value="auditoria"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-5 text-sm font-medium"
            >
              Auditoría
            </TabsTrigger>
          )}
        </TabsList>
      </div>
      <TabsContent value="ventas" className="flex-1 mt-0 overflow-hidden">
        <SalesTab />
      </TabsContent>
      <TabsContent value="arqueos" className="flex-1 mt-0 overflow-hidden">
        <ArqueosTab />
      </TabsContent>
      {canViewProfitability && (
        <TabsContent value="rentabilidad" className="flex-1 mt-0 overflow-hidden">
          <ProfitabilityTab />
        </TabsContent>
      )}
      {canViewAudit && (
        <TabsContent value="auditoria" className="flex-1 mt-0 overflow-hidden">
          <VoidAuditTab />
        </TabsContent>
      )}
    </Tabs>
  );
}
