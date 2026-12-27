import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { flockDb, type FlockWingPass } from "@/lib/flock";
import { formatWingPassId, resolveKycDocumentUrl } from "@/lib/wing-pass";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { format, formatDistanceToNow } from "date-fns";
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  QrCode,
  ShieldX,
  ExternalLink,
  FileText,
  User,
} from "lucide-react";

type TravellerKYCRecord = {
  id: string;
  host_id: string;
  full_name: string;
  mobile: string;
  email: string | null;
  aadhaar: string | null;
  pan: string | null;
  driving_licence: string | null;
  address: string | null;
  emergency_contact: Record<string, string>;
  uploaded_documents: { type: string; path: string }[] | null;
  verification_status: "pending" | "verified" | "rejected";
  created_at: string;
  host_name?: string;
};

const DOC_TYPE_LABEL: Record<string, string> = {
  aadhaar: "Aadhaar Card",
  pan: "PAN Card",
  driving_licence: "Driving Licence",
};

const QR_STATUS_BADGE: Record<string, { label: string; cls: string; icon: React.ElementType }> = {
  pending: { label: "Pending", cls: "bg-yellow-100 text-yellow-800 border-yellow-200", icon: Clock },
  verified: { label: "Verified", cls: "bg-green-100 text-green-800 border-green-200", icon: ShieldCheck },
  rejected: { label: "Rejected", cls: "bg-red-100 text-red-800 border-red-200", icon: ShieldX },
};

function DocPhotoViewer({ doc }: { doc: { type: string; path: string } }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    resolveKycDocumentUrl(doc.path).then(setUrl);
  }, [doc.path]);

  const isPdf = doc.path.toLowerCase().endsWith(".pdf");

  return (
    <div>
      <p className="text-xs text-muted-foreground mb-1">{DOC_TYPE_LABEL[doc.type] ?? doc.type}</p>
      {url ? (
        isPdf ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium text-[#005445] hover:bg-muted"
          >
            <FileText className="h-4 w-4" /> Open PDF Document <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <a href={url} target="_blank" rel="noopener noreferrer">
            <img
              src={url}
              alt={doc.type}
              className="w-full rounded-lg border object-cover max-h-48 hover:opacity-90 transition-opacity cursor-zoom-in"
            />
          </a>
        )
      ) : (
        <div className="h-24 rounded-lg border border-dashed flex items-center justify-center text-xs text-muted-foreground">
          Loading…
        </div>
      )}
    </div>
  );
}

function useTravellerQRKYC() {
  return useQuery({
    queryKey: ["admin-traveller-qr-kyc"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_host_traveller_kyc");
      if (error) throw error;
      const records = (data ?? []) as TravellerKYCRecord[];
      const hostIds = [...new Set(records.map((r) => r.host_id))];
      const hostMap: Record<string, string> = {};
      if (hostIds.length) {
        const { data: profiles } = await (supabase as any)
          .from("profiles")
          .select("id, full_name")
          .in("id", hostIds);
        (profiles ?? []).forEach((p: any) => {
          hostMap[p.id] = p.full_name;
        });
      }
      return records.map((r) => ({ ...r, host_name: hostMap[r.host_id] ?? "—" }));
    },
    staleTime: 30_000,
  });
}

function TravellerQRKYCTab() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selected, setSelected] = useState<TravellerKYCRecord | null>(null);
  const { data: records = [], isLoading } = useTravellerQRKYC();

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await (supabase as any).rpc("admin_update_traveller_kyc_status", {
        p_kyc_id: id,
        p_status: status,
      });
      if (error) throw error;
    },
    onSuccess: (_, { status }) => {
      toast({ title: `KYC marked as ${status}.` });
      queryClient.invalidateQueries({ queryKey: ["admin-traveller-qr-kyc"] });
      setSelected((prev) => (prev ? { ...prev, verification_status: status as any } : null));
    },
    onError: (e: any) => toast({ variant: "destructive", title: e.message ?? "Update failed" }),
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Traveller</TableHead>
            <TableHead>Host</TableHead>
            <TableHead>Mobile</TableHead>
            <TableHead>Aadhaar</TableHead>
            <TableHead>PAN</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Submitted</TableHead>
            <TableHead></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                <QrCode className="h-8 w-8 mx-auto mb-2 opacity-30" />
                No QR KYC submissions yet.
              </TableCell>
            </TableRow>
          )}
          {records.map((kyc) => {
            const badge = QR_STATUS_BADGE[kyc.verification_status];
            const Icon = badge?.icon ?? Clock;
            return (
              <TableRow key={kyc.id} className="cursor-pointer" onClick={() => setSelected(kyc)}>
                <TableCell>
                  <p className="text-sm font-semibold">{kyc.full_name}</p>
                  <p className="text-xs text-muted-foreground">{kyc.email || "—"}</p>
                </TableCell>
                <TableCell className="text-sm">{kyc.host_name}</TableCell>
                <TableCell className="font-mono text-sm">{kyc.mobile}</TableCell>
                <TableCell className="font-mono text-xs">{kyc.aadhaar || "—"}</TableCell>
                <TableCell className="font-mono text-xs">{kyc.pan || "—"}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={`${badge?.cls} gap-1 text-[10px]`}>
                    <Icon className="h-3 w-3" />
                    {badge?.label}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                  {formatDistanceToNow(new Date(kyc.created_at), { addSuffix: true })}
                </TableCell>
                <TableCell>
                  <Button size="sm" variant="outline">
                    Review
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto space-y-5">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <User className="h-5 w-5 text-primary" /> {selected.full_name}
                </SheetTitle>
              </SheetHeader>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Mobile</p>
                  <p className="font-mono font-semibold">{selected.mobile}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Email</p>
                  <p>{selected.email || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Host</p>
                  <p>{selected.host_name}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Submitted</p>
                  <p>{format(new Date(selected.created_at), "dd MMM yyyy, HH:mm")}</p>
                </div>
                {selected.aadhaar && (
                  <div>
                    <p className="text-xs text-muted-foreground">Aadhaar</p>
                    <p className="font-mono">{selected.aadhaar}</p>
                  </div>
                )}
                {selected.pan && (
                  <div>
                    <p className="text-xs text-muted-foreground">PAN</p>
                    <p className="font-mono">{selected.pan}</p>
                  </div>
                )}
                {selected.driving_licence && (
                  <div>
                    <p className="text-xs text-muted-foreground">Driving Licence</p>
                    <p className="font-mono">{selected.driving_licence}</p>
                  </div>
                )}
              </div>

              {selected.uploaded_documents && selected.uploaded_documents.length > 0 && (
                <div className="space-y-3 border-t pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Uploaded Documents (R2)
                  </p>
                  <div className="grid grid-cols-1 gap-3">
                    {selected.uploaded_documents.map((doc) => (
                      <DocPhotoViewer key={doc.path} doc={doc} />
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 border-t pt-4">
                <Button
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                  disabled={updateStatus.isPending || selected.verification_status === "verified"}
                  onClick={() => updateStatus.mutate({ id: selected.id, status: "verified" })}
                >
                  <ShieldCheck className="h-4 w-4 mr-1.5" /> Verify
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  disabled={updateStatus.isPending || selected.verification_status === "rejected"}
                  onClick={() => updateStatus.mutate({ id: selected.id, status: "rejected" })}
                >
                  <ShieldX className="h-4 w-4 mr-1.5" /> Reject
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function WingPassKYCTab() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<"pending" | "verified" | "rejected" | "all">("pending");
  const [selectedWp, setSelectedWp] = useState<FlockWingPass | null>(null);
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const { data: passes = [], isLoading, refetch } = useQuery({
    queryKey: ["admin-wing-pass-kyc"],
    queryFn: async () => {
      const { data, error } = await flockDb
        .from<FlockWingPass[]>("flock_wing_pass")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 20_000,
  });

  const openPassReview = async (wp: FlockWingPass) => {
    setSelectedWp(wp);
    setDocUrl(null);
    if (wp.govt_id_doc_url) {
      setLoadingDoc(true);
      const resolved = await resolveKycDocumentUrl(wp.govt_id_doc_url);
      setDocUrl(resolved);
      setLoadingDoc(false);
    }
  };

  const handleDecision = async (wp: FlockWingPass, status: "verified" | "rejected") => {
    setUpdatingId(wp.user_id);
    try {
      const { error } = await flockDb
        .from("flock_wing_pass")
        .update({
          verification_status: status,
          verified_at: status === "verified" ? new Date().toISOString() : null,
          verified_by: status === "verified" ? user?.id ?? null : null,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", wp.user_id);
      if (error) throw error;

      const issuedId =
        status === "verified" ? formatWingPassId({ ...wp, verification_status: "verified" }) : null;
      toast({
        title: status === "verified" ? `Wing Pass Issued: ${issuedId ?? "Verified"}` : "KYC Rejected",
      });
      await refetch();
      setSelectedWp((prev) => (prev ? { ...prev, verification_status: status } : null));
    } catch (err: any) {
      toast({ variant: "destructive", title: err?.message || "Failed to update Wing Pass" });
    } finally {
      setUpdatingId(null);
    }
  };

  const filtered = passes.filter((p) => statusFilter === "all" || p.verification_status === statusFilter);

  if (isLoading) {
    return (
      <div className="p-6 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
        <div>
          <h3 className="text-sm font-bold">Wing Pass KYC &amp; Pass Issuance</h3>
          <p className="text-xs text-muted-foreground">
            Verify uploaded R2 identity documents to issue an official{" "}
            <span className="font-mono font-semibold">XW-PASS</span> ID.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "pending", label: `Pending (${passes.filter((w) => w.verification_status === "pending").length})` },
              { key: "verified", label: `Verified (${passes.filter((w) => w.verification_status === "verified").length})` },
              { key: "rejected", label: `Rejected (${passes.filter((w) => w.verification_status === "rejected").length})` },
              { key: "all", label: `All (${passes.length})` },
            ] as const
          ).map((opt) => (
            <Button
              key={opt.key}
              size="sm"
              variant={statusFilter === opt.key ? "default" : "outline"}
              className="h-7 rounded-full text-xs"
              onClick={() => setStatusFilter(opt.key)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Traveller</TableHead>
            <TableHead>Wing Pass ID</TableHead>
            <TableHead>Govt ID</TableHead>
            <TableHead>Document (R2)</TableHead>
            <TableHead>Status</TableHead>
            <TableHead></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="text-center py-10 text-muted-foreground text-sm">
                No Wing Pass KYC submissions in this status.
              </TableCell>
            </TableRow>
          )}
          {filtered.map((wp) => {
            const passId = formatWingPassId(wp);
            const badge = QR_STATUS_BADGE[wp.verification_status] ?? QR_STATUS_BADGE.pending;
            const Icon = badge.icon;
            return (
              <TableRow key={wp.user_id} className="cursor-pointer" onClick={() => openPassReview(wp)}>
                <TableCell>
                  <p className="text-sm font-semibold">{wp.full_name}</p>
                  <p className="text-xs text-muted-foreground">{wp.phone}</p>
                </TableCell>
                <TableCell>
                  {passId ? (
                    <Badge className="bg-[#005445] text-[#E5F76D] font-mono font-bold border-0">
                      {passId}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">Not issued</span>
                  )}
                </TableCell>
                <TableCell className="text-xs uppercase">
                  {wp.govt_id_type.replace("_", " ")} · ****{wp.govt_id_last4}
                </TableCell>
                <TableCell className="text-xs">
                  {wp.govt_id_doc_url ? (
                    <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
                      Uploaded (R2)
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">Missing</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={`${badge.cls} gap-1 text-[10px]`}>
                    <Icon className="h-3 w-3" />
                    {badge.label}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      openPassReview(wp);
                    }}
                  >
                    Review
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <Sheet open={!!selectedWp} onOpenChange={(o) => !o && setSelectedWp(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto space-y-5">
          {selectedWp &&
            (() => {
              const passId = formatWingPassId(selectedWp);
              return (
                <>
                  <SheetHeader>
                    <SheetTitle className="flex items-center justify-between gap-2">
                      <span>{selectedWp.full_name}</span>
                      <Badge variant="outline" className="capitalize">
                        {selectedWp.verification_status}
                      </Badge>
                    </SheetTitle>
                  </SheetHeader>

                  {passId && (
                    <div className="p-3.5 rounded-xl bg-[#005445] text-white flex items-center justify-between">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-white/75 font-semibold">
                          Issued Wing Pass
                        </p>
                        <p className="text-base font-black tracking-wide text-[#E5F76D] font-mono">
                          {passId}
                        </p>
                      </div>
                      <Badge className="bg-[#E5F76D] text-[#005445] border-0 font-bold">Active</Badge>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">Phone</p>
                      <p className="font-mono">{selectedWp.phone}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">DOB / Age Band</p>
                      <p>
                        {selectedWp.date_of_birth} ({selectedWp.age_band})
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Govt ID</p>
                      <p className="uppercase">
                        {selectedWp.govt_id_type.replace("_", " ")} · ****{selectedWp.govt_id_last4}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Emergency Contact</p>
                      <p>
                        {selectedWp.emergency_contact_name} ({selectedWp.emergency_contact_phone})
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 border-t pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Uploaded KYC Document (Cloudflare R2)
                    </p>
                    {loadingDoc ? (
                      <div className="h-28 rounded-lg border border-dashed flex items-center justify-center text-xs text-muted-foreground">
                        Loading from R2…
                      </div>
                    ) : docUrl ? (
                      docUrl.toLowerCase().includes(".pdf") ? (
                        <a
                          href={docUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium text-[#005445] hover:bg-muted"
                        >
                          <FileText className="h-4 w-4" /> View PDF Document <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <a href={docUrl} target="_blank" rel="noopener noreferrer">
                          <img
                            src={docUrl}
                            alt="KYC Document"
                            className="w-full rounded-xl border object-cover max-h-72 cursor-zoom-in"
                          />
                        </a>
                      )
                    ) : (
                      <p className="text-xs text-muted-foreground">No document uploaded.</p>
                    )}
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button
                      className="flex-1 bg-[#005445] hover:bg-[#005445]/90 text-white"
                      disabled={updatingId === selectedWp.user_id || selectedWp.verification_status === "verified"}
                      onClick={() => handleDecision(selectedWp, "verified")}
                    >
                      <CheckCircle2 className="h-4 w-4 mr-1.5" />
                      Verify &amp; Issue Wing Pass
                    </Button>
                    <Button
                      variant="destructive"
                      className="flex-1"
                      disabled={updatingId === selectedWp.user_id || selectedWp.verification_status === "rejected"}
                      onClick={() => handleDecision(selectedWp, "rejected")}
                    >
                      <XCircle className="h-4 w-4 mr-1.5" />
                      Reject
                    </Button>
                  </div>
                </>
              );
            })()}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function AdminWingPass() {
  const [subTab, setSubTab] = useState<"wing_pass" | "qr">("wing_pass");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Wing Pass &amp; Traveller KYC</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Verify traveller identity documents stored in Cloudflare R2 and issue official{" "}
          <span className="font-mono font-semibold">XW-PASS</span> credentials.
        </p>
      </div>

      <div className="flex gap-2">
        <Button
          size="sm"
          variant={subTab === "wing_pass" ? "default" : "outline"}
          className="rounded-xl gap-2"
          onClick={() => setSubTab("wing_pass")}
        >
          <ShieldCheck className="h-4 w-4" /> Wing Pass KYC (XW-PASS)
        </Button>
        <Button
          size="sm"
          variant={subTab === "qr" ? "default" : "outline"}
          className="rounded-xl gap-2"
          onClick={() => setSubTab("qr")}
        >
          <QrCode className="h-4 w-4" /> Host Check-in QR KYC
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {subTab === "wing_pass" ? <WingPassKYCTab /> : <TravellerQRKYCTab />}
        </CardContent>
      </Card>
    </div>
  );
}
