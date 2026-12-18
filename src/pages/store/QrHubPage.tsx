import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export default function QrHubPage() {
  const { slug } = useParams<{ slug?: string }>();
  const { tenant } = useAuth();
  const targetSlug = slug || tenant?.slug;
  return <Navigate to={targetSlug ? `/t/${targetSlug}` : "/menu"} replace />;
}
