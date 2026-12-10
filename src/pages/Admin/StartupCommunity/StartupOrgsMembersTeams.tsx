import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Building2,
  Check,
  Eye,
  Plus,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  fetchMemberBookingsAndSavings,
  notifyStartupUser,
  ORGANISATION_TYPE_LABELS,
  PERSONA_TYPE_LABELS,
  recordStartupAuditLog,
  type MemberPersonaType,
  type OrganisationType,
  type StartupMember,
  type StartupMembershipPlan,
  type StartupOrganisation,
  type StartupSubscription,
  type StartupVerification,
} from "@/lib/startupCommunity";

interface Props {
  tab: "organisations" | "members" | "verification" | "teams";
  organisations: StartupOrganisation[];
  members: StartupMember[];
  plans: StartupMembershipPlan[];
  subscriptions: StartupSubscription[];
  verifications: StartupVerification[];
  onRefresh: () => Promise<void>;
}

export function StartupOrgsMembersTeams({
  tab,
  organisations,
  members,
  plans,
  subscriptions,
  verifications,
  onRefresh,
}: Props) {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [orgTypeFilter, setOrgTypeFilter] = useState<string>("all");
  const [verifFilter, setVerifFilter] = useState<string>("all");
  const [saving, setSaving] = useState(false);

  // Organisation Dialogs
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<StartupOrganisation | null>(null);
  const [orgForm, setOrgForm] = useState({
    name: "",
    org_identifier: "",
    organisation_type: "startup" as OrganisationType,
    founder_user_id: "",
    industry: "",
    startup_stage: "Seed",
    team_size: 2,
    website: "",
    location: "Bengaluru",
    incorporation_number: "",
    membership_plan_id: "",
  });
  const [viewOrg, setViewOrg] = useState<StartupOrganisation | null>(null);
  const [orgBookings, setOrgBookings] = useState<any[]>([]);

  // Link Existing User / Member Dialog
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [profileSearch, setProfileSearch] = useState("");
  const [profileResults, setProfileResults] = useState<any[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [memberForm, setMemberForm] = useState({
    organisation_id: "none",
    plan_id: "",
    member_role: "founder" as "founder" | "org_admin" | "member",
    persona_type: "founder" as MemberPersonaType,
    membership_status: "active" as "active" | "trial" | "pending",
    invited_email: "",
  });

  // View Member History Dialog
  const [viewMember, setViewMember] = useState<StartupMember | null>(null);
  const [memberBookings, setMemberBookings] = useState<any[]>([]);

  // Verification Review Dialog
  const [reviewVerif, setReviewVerif] = useState<StartupVerification | null>(null);
  const [verifStatus, setVerifStatus] = useState<StartupVerification["status"]>("under_review");
  const [verifAdminNotes, setVerifAdminNotes] = useState("");

  // Team Management
  const [selectedTeamOrgId, setSelectedTeamOrgId] = useState<string>("");
  const [teamHistory, setTeamHistory] = useState<any[]>([]);

  useEffect(() => {
    if (!selectedTeamOrgId && organisations.length > 0) {
      setSelectedTeamOrgId(organisations[0].id);
    }
  }, [organisations, selectedTeamOrgId]);

  useEffect(() => {
    if (tab !== "teams" || !selectedTeamOrgId) return;
    (supabase as any)
      .from("startup_team_history")
      .select("*")
      .eq("organisation_id", selectedTeamOrgId)
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data }: any) => setTeamHistory(data || []));
  }, [tab, selectedTeamOrgId]);

  // Search existing Xplorwing users from profiles (never duplicate auth)
  useEffect(() => {
    if (!memberModalOpen && !orgModalOpen) return;
    let active = true;
    (async () => {
      let q = supabase.from("profiles").select("id, full_name, phone").order("created_at", { ascending: false }).limit(50);
      if (profileSearch.trim()) {
        q = q.or(`full_name.ilike.%${profileSearch}%,phone.ilike.%${profileSearch}%`);
      }
      const { data, error } = await q;
      if (error) {
        console.error("[StartupCommunity] profiles fetch error:", error);
      }
      if (active) setProfileResults(data || []);
    })();
    return () => {
      active = false;
    };
  }, [memberModalOpen, orgModalOpen, profileSearch]);

  const openViewOrg = async (org: StartupOrganisation) => {
    setViewOrg(org);
    const orgMemberIds = members
      .filter((m) => m.organisation_id === org.id)
      .map((m) => m.user_id);
    if (org.founder_user_id) orgMemberIds.push(org.founder_user_id);
    const stats = await fetchMemberBookingsAndSavings(orgMemberIds);
    setOrgBookings(stats.recentBookings);
  };

  const openViewMember = async (m: StartupMember) => {
    setViewMember(m);
    const stats = await fetchMemberBookingsAndSavings([m.user_id]);
    setMemberBookings(stats.recentBookings);
  };

  const handleSaveOrg = async () => {
    if (!orgForm.name.trim()) {
      toast.error("Organisation name is required");
      return;
    }
    setSaving(true);
    try {
      const identifier =
        orgForm.org_identifier.trim() ||
        orgForm.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") +
          "-" +
          Math.floor(1000 + Math.random() * 9000);

      const payload: any = {
        name: orgForm.name.trim(),
        org_identifier: identifier,
        organisation_type: orgForm.organisation_type || "startup",
        founder_user_id: orgForm.founder_user_id && orgForm.founder_user_id !== "none" ? orgForm.founder_user_id : null,
        industry: orgForm.industry.trim() || null,
        startup_stage: orgForm.startup_stage || null,
        team_size: Number(orgForm.team_size) || 1,
        website: orgForm.website.trim() || null,
        location: orgForm.location.trim() || null,
        incorporation_number: orgForm.incorporation_number.trim() || null,
        membership_plan_id: orgForm.membership_plan_id && orgForm.membership_plan_id !== "none" ? orgForm.membership_plan_id : null,
        updated_at: new Date().toISOString(),
      };

      if (editingOrg) {
        const { error } = await (supabase as any)
          .from("startup_organisations")
          .update(payload)
          .eq("id", editingOrg.id);
        if (error) throw error;
        await recordStartupAuditLog("organisation", editingOrg.id, "updated", user?.id || null, payload);
        toast.success("Organisation updated");
      } else {
        const { data, error } = await (supabase as any)
          .from("startup_organisations")
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        await recordStartupAuditLog("organisation", data?.id || null, "created", user?.id || null, payload);
        toast.success("Organisation created");
      }
      setOrgModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save organisation");
    } finally {
      setSaving(false);
    }
  };

  const handleOrgQuickAction = async (
    org: StartupOrganisation,
    action: "approve" | "reject" | "suspend" | "reactivate"
  ) => {
    try {
      const patch: any = { updated_at: new Date().toISOString() };
      if (action === "approve") patch.verification_status = "approved";
      if (action === "reject") patch.verification_status = "rejected";
      if (action === "suspend") patch.account_status = "suspended";
      if (action === "reactivate") patch.account_status = "active";

      const { error } = await (supabase as any)
        .from("startup_organisations")
        .update(patch)
        .eq("id", org.id);
      if (error) throw error;
      await recordStartupAuditLog("organisation", org.id, `org_${action}`, user?.id || null);
      if (org.founder_user_id) {
        await notifyStartupUser(
          org.founder_user_id,
          `Startup Organisation ${action === "approve" ? "Verified" : "Updated"}`,
          `${org.name} status has been updated (${action}).`
        );
      }
      toast.success(`Organisation ${action} completed`);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    }
  };

  const handleLinkMember = async () => {
    if (!selectedProfile?.id) {
      toast.error("Select an existing Xplorwing user first");
      return;
    }
    const orgId = memberForm.organisation_id === "none" ? null : memberForm.organisation_id;
    const planObj = plans.find((p) => p.id === memberForm.plan_id);

    // Enforce team employee limit if org + plan selected
    if (orgId) {
      const org = organisations.find((o) => o.id === orgId);
      const orgPlan = plans.find((p) => p.id === (org?.membership_plan_id || memberForm.plan_id));
      if (orgPlan?.employee_limit) {
        const currentCount = members.filter(
          (m) => m.organisation_id === orgId && m.invite_status !== "removed"
        ).length;
        if (currentCount >= orgPlan.employee_limit) {
          toast.error(`Team limit reached (${orgPlan.employee_limit} members for ${orgPlan.name})`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const normalizedPlanId = memberForm.plan_id && memberForm.plan_id !== "none" ? memberForm.plan_id : null;
      const payload = {
        user_id: selectedProfile.id,
        organisation_id: orgId,
        plan_id: normalizedPlanId,
        member_role: memberForm.member_role,
        persona_type: memberForm.persona_type,
        membership_tier: planObj?.name || null,
        membership_status: memberForm.membership_status,
        verification_status: "approved",
        invited_email: memberForm.invited_email.trim() || null,
        invite_status: "accepted",
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await (supabase as any)
        .from("startup_members")
        .upsert(payload, { onConflict: "user_id" })
        .select()
        .single();
      if (error) throw error;

      if (orgId) {
        await (supabase as any).from("startup_team_history").insert({
          organisation_id: orgId,
          member_id: data?.id || null,
          user_id: selectedProfile.id,
          action: `linked_as_${memberForm.member_role}`,
          performed_by: user?.id || null,
        });
      }
      await recordStartupAuditLog("member", data?.id || null, "linked_user", user?.id || null, payload);
      await notifyStartupUser(
        selectedProfile.id,
        "Startup Community Membership Activated",
        `Your Xplorwing account has been linked to Startup Community (${planObj?.name || "Member"}).`
      );
      toast.success("Existing Xplorwing user linked to Startup Community");
      setMemberModalOpen(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to link member");
    } finally {
      setSaving(false);
    }
  };

  const handleMemberAction = async (
    m: StartupMember,
    action: "suspend" | "activate" | "remove_org" | "make_admin"
  ) => {
    try {
      const patch: any = { updated_at: new Date().toISOString() };
      if (action === "suspend") patch.membership_status = "suspended";
      if (action === "activate") patch.membership_status = "active";
      if (action === "remove_org") {
        patch.organisation_id = null;
        patch.invite_status = "removed";
      }
      if (action === "make_admin") patch.member_role = "org_admin";

      const { error } = await (supabase as any)
        .from("startup_members")
        .update(patch)
        .eq("id", m.id);
      if (error) throw error;

      if (m.organisation_id) {
        await (supabase as any).from("startup_team_history").insert({
          organisation_id: m.organisation_id,
          member_id: m.id,
          user_id: m.user_id,
          action: `member_${action}`,
          performed_by: user?.id || null,
        });
      }
      await recordStartupAuditLog("member", m.id, action, user?.id || null);
      toast.success("Member updated");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update member");
    }
  };

  const handleSaveVerification = async () => {
    if (!reviewVerif) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await (supabase as any)
        .from("startup_verifications")
        .update({
          status: verifStatus,
          admin_notes: verifAdminNotes.trim() || null,
          reviewed_by: user?.id || null,
          reviewed_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", reviewVerif.id);
      if (error) throw error;

      if (reviewVerif.organisation_id) {
        await (supabase as any)
          .from("startup_organisations")
          .update({ verification_status: verifStatus, updated_at: nowIso })
          .eq("id", reviewVerif.organisation_id);
      }
      if (reviewVerif.member_id) {
        await (supabase as any)
          .from("startup_members")
          .update({
            verification_status: verifStatus,
            ...(verifStatus === "approved" ? { membership_status: "active" } : {}),
            updated_at: nowIso,
          })
          .eq("id", reviewVerif.member_id);
      }

      await recordStartupAuditLog("verification", reviewVerif.id, `status_${verifStatus}`, user?.id || null, {
        admin_notes: verifAdminNotes,
      });
      await notifyStartupUser(
        reviewVerif.user_id,
        `Startup Verification: ${verifStatus.replace("_", " ").toUpperCase()}`,
        verifAdminNotes.trim() || `Your Startup Community verification status is now ${verifStatus}.`
      );
      toast.success("Verification updated");
      setReviewVerif(null);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update verification");
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = (status: string) => {
    const cls =
      status === "approved" || status === "active"
        ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
        : status === "rejected" || status === "suspended"
        ? "bg-destructive/15 text-destructive border-destructive/30"
        : "bg-amber-500/15 text-amber-700 border-amber-500/30";
    return (
      <Badge variant="outline" className={`capitalize text-[11px] ${cls}`}>
        {status.replace(/_/g, " ")}
      </Badge>
    );
  };

  // ==================== B. ORGANISATIONS ====================
  if (tab === "organisations") {
    const filteredOrgs = organisations.filter((o) => {
      const matchesText = `${o.name} ${o.org_identifier} ${o.industry || ""} ${o.location || ""}`
        .toLowerCase()
        .includes(search.toLowerCase());
      const matchesType =
        orgTypeFilter === "all" || (o.organisation_type || "startup") === orgTypeFilter;
      return matchesText && matchesType;
    });

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="flex flex-wrap gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
              <Input
                placeholder="Search organisations..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={orgTypeFilter} onValueChange={setOrgTypeFilter}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Filter by type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Organisation Types</SelectItem>
                {(Object.entries(ORGANISATION_TYPE_LABELS) as [OrganisationType, string][]).map(([k, lbl]) => (
                  <SelectItem key={k} value={k}>{lbl}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={() => {
              setEditingOrg(null);
              setOrgForm({
                name: "",
                org_identifier: "",
                organisation_type: "startup",
                founder_user_id: "none",
                industry: "",
                startup_stage: "Seed",
                team_size: 2,
                website: "",
                location: "Bengaluru",
                incorporation_number: "",
                membership_plan_id: plans[1]?.id || plans[0]?.id || "none",
              });
              setOrgModalOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" /> Add Organisation
          </Button>
        </div>

        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organisation</TableHead>
                  <TableHead>Founder / Primary Admin</TableHead>
                  <TableHead>Industry & Stage</TableHead>
                  <TableHead>Team Size</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Verification</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrgs.map((org) => (
                  <TableRow key={org.id}>
                    <TableCell>
                      <p className="font-semibold text-sm">{org.name}</p>
                      <p className="text-[11px] font-mono text-muted-foreground">{org.org_identifier}</p>
                    </TableCell>
                    <TableCell className="text-xs">
                      {org.founder_profile?.full_name || "Unassigned"}
                      {org.founder_profile?.phone && (
                        <p className="text-muted-foreground">{org.founder_profile.phone}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {org.industry || "—"} · {org.startup_stage || "—"}
                      <p className="text-muted-foreground">{org.location || "India"}</p>
                    </TableCell>
                    <TableCell className="text-xs font-medium">{org.team_size}</TableCell>
                    <TableCell className="text-xs">{org.plan?.name || "—"}</TableCell>
                    <TableCell>{statusBadge(org.verification_status)}</TableCell>
                    <TableCell>{statusBadge(org.account_status)}</TableCell>
                    <TableCell className="text-right space-x-1 whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => openViewOrg(org)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingOrg(org);
                          setOrgForm({
                            name: org.name,
                            org_identifier: org.org_identifier,
                            organisation_type: (org.organisation_type || "startup") as OrganisationType,
                            founder_user_id: org.founder_user_id || "none",
                            industry: org.industry || "",
                            startup_stage: org.startup_stage || "Seed",
                            team_size: org.team_size,
                            website: org.website || "",
                            location: org.location || "",
                            incorporation_number: org.incorporation_number || "",
                            membership_plan_id: org.membership_plan_id || "none",
                          });
                          setOrgModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      {org.verification_status !== "approved" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-emerald-700"
                          onClick={() => handleOrgQuickAction(org, "approve")}
                        >
                          Verify
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleOrgQuickAction(
                            org,
                            org.account_status === "suspended" ? "reactivate" : "suspend"
                          )
                        }
                      >
                        {org.account_status === "suspended" ? "Reactivate" : "Suspend"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredOrgs.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                      No organisations found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Create/Edit Organisation Dialog */}
        <Dialog open={orgModalOpen} onOpenChange={setOrgModalOpen}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingOrg ? "Edit Organisation" : "Add Startup Organisation"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Organisation Name *</Label>
                  <Input value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} />
                </div>
                <div>
                  <Label>Organisation Type</Label>
                  <Select value={orgForm.organisation_type} onValueChange={(v: OrganisationType) => setOrgForm({ ...orgForm, organisation_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.entries(ORGANISATION_TYPE_LABELS) as [OrganisationType, string][]).map(([k, lbl]) => (
                        <SelectItem key={k} value={k}>{lbl}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Identifier (slug)</Label>
                <Input
                  value={orgForm.org_identifier}
                  onChange={(e) => setOrgForm({ ...orgForm, org_identifier: e.target.value })}
                  placeholder="auto-generated"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Industry</Label>
                  <Input value={orgForm.industry} onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })} placeholder="SaaS, Fintech..." />
                </div>
                <div>
                  <Label>Startup Stage</Label>
                  <Select value={orgForm.startup_stage} onValueChange={(v) => setOrgForm({ ...orgForm, startup_stage: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Idea / MVP">Idea / MVP</SelectItem>
                      <SelectItem value="Pre-Seed">Pre-Seed</SelectItem>
                      <SelectItem value="Seed">Seed</SelectItem>
                      <SelectItem value="Series A+">Series A+</SelectItem>
                      <SelectItem value="Bootstrapped">Bootstrapped</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Team Size</Label>
                  <Input type="number" min={1} value={orgForm.team_size} onChange={(e) => setOrgForm({ ...orgForm, team_size: Number(e.target.value) })} />
                </div>
                <div>
                  <Label>Membership Plan</Label>
                  <Select value={orgForm.membership_plan_id || "none"} onValueChange={(v) => setOrgForm({ ...orgForm, membership_plan_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Select plan" /></SelectTrigger>
                    <SelectContent className="z-[100] pointer-events-auto">
                      <SelectItem value="none">No Plan Assigned</SelectItem>
                      {plans.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Website</Label>
                  <Input value={orgForm.website} onChange={(e) => setOrgForm({ ...orgForm, website: e.target.value })} placeholder="https://..." />
                </div>
                <div>
                  <Label>Location</Label>
                  <Input value={orgForm.location} onChange={(e) => setOrgForm({ ...orgForm, location: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>Founder (Existing Xplorwing User)</Label>
                <Select value={orgForm.founder_user_id || "none"} onValueChange={(v) => setOrgForm({ ...orgForm, founder_user_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select existing user (optional)" /></SelectTrigger>
                  <SelectContent className="z-[100]">
                    <SelectItem value="none">Unassigned / Link Later</SelectItem>
                    {profileResults.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.full_name || "User"} ({p.phone || p.id.slice(0, 8)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={handleSaveOrg} disabled={saving} className="w-full">
                {saving ? "Saving..." : "Save Organisation"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* View Organisation Details (Members, Bookings, Subscriptions) */}
        <Dialog open={!!viewOrg} onOpenChange={(o) => !o && setViewOrg(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" /> {viewOrg?.name}
              </DialogTitle>
            </DialogHeader>
            {viewOrg && (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 bg-muted/40 p-3 rounded-xl">
                  <div><span className="text-muted-foreground">ID:</span> {viewOrg.org_identifier}</div>
                  <div><span className="text-muted-foreground">Stage:</span> {viewOrg.startup_stage || "—"}</div>
                  <div><span className="text-muted-foreground">Website:</span> {viewOrg.website || "—"}</div>
                  <div><span className="text-muted-foreground">Plan:</span> {viewOrg.plan?.name || "—"}</div>
                </div>
                <div>
                  <h4 className="font-semibold mb-2">Associated Members ({members.filter((m) => m.organisation_id === viewOrg.id).length})</h4>
                  <div className="space-y-1.5">
                    {members
                      .filter((m) => m.organisation_id === viewOrg.id)
                      .map((m) => (
                        <div key={m.id} className="flex justify-between items-center border rounded-lg px-3 py-2 text-xs">
                          <span>{m.profile?.full_name || m.user_id} ({m.member_role})</span>
                          {statusBadge(m.membership_status)}
                        </div>
                      ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold mb-2">Subscription History</h4>
                  <div className="space-y-1.5">
                    {subscriptions
                      .filter((s) => s.organisation_id === viewOrg.id)
                      .map((s) => (
                        <div key={s.id} className="flex justify-between items-center border rounded-lg px-3 py-2 text-xs">
                          <span>{s.plan?.name} · {s.billing_cycle} · ₹{s.amount}</span>
                          {statusBadge(s.status)}
                        </div>
                      ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold mb-2">Associated Bookings (Existing Xplorwing Bookings)</h4>
                  <div className="space-y-1.5">
                    {orgBookings.slice(0, 8).map((b) => (
                      <div key={b.id} className="flex justify-between items-center border rounded-lg px-3 py-2 text-xs">
                        <span className="capitalize">{b.listing_type} · {new Date(b.created_at).toLocaleDateString("en-IN")}</span>
                        <span className="font-semibold">₹{Number(b.total_price || 0).toLocaleString("en-IN")} ({b.booking_status})</span>
                      </div>
                    ))}
                    {orgBookings.length === 0 && <p className="text-xs text-muted-foreground">No bookings yet.</p>}
                  </div>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ==================== C. MEMBERS ====================
  if (tab === "members") {
    const filteredMembers = members.filter((m) =>
      `${m.profile?.full_name || ""} ${m.profile?.phone || ""} ${m.organisation?.name || ""} ${m.member_role}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
            <Input
              placeholder="Search members by name, phone, org..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Button
            onClick={() => {
              setSelectedProfile(null);
              setMemberForm({
                organisation_id: "none",
                plan_id: plans[0]?.id || "",
                member_role: "founder",
                persona_type: "founder",
                membership_status: "active",
                invited_email: "",
              });
              setMemberModalOpen(true);
            }}
            className="gap-1.5"
          >
            <UserPlus className="h-4 w-4" /> Link Existing User
          </Button>
        </div>

        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Xplorwing User Ref</TableHead>
                  <TableHead>Organisation</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Tier</TableHead>
                  <TableHead>Verification</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMembers.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <p className="font-semibold text-sm">{m.profile?.full_name || "Xplorwing User"}</p>
                      <p className="text-xs text-muted-foreground">{m.profile?.phone || m.invited_email || "—"}</p>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">
                      {m.user_id.slice(0, 10)}…
                    </TableCell>
                    <TableCell className="text-xs">{m.organisation?.name || "Individual Founder"}</TableCell>
                    <TableCell className="capitalize text-xs">{m.member_role.replace("_", " ")}</TableCell>
                    <TableCell className="text-xs">{m.plan?.name || m.membership_tier || "—"}</TableCell>
                    <TableCell>{statusBadge(m.verification_status)}</TableCell>
                    <TableCell>{statusBadge(m.membership_status)}</TableCell>
                    <TableCell className="text-right space-x-1 whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => openViewMember(m)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleMemberAction(
                            m,
                            m.membership_status === "suspended" ? "activate" : "suspend"
                          )
                        }
                      >
                        {m.membership_status === "suspended" ? "Activate" : "Suspend"}
                      </Button>
                      {m.organisation_id && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => handleMemberAction(m, "remove_org")}
                        >
                          Unlink Org
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {filteredMembers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                      No Startup Community members yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Link Existing User Modal */}
        <Dialog open={memberModalOpen} onOpenChange={setMemberModalOpen}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Link Existing Xplorwing User</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Search Existing Xplorwing Users (by name or phone)</Label>
                <Input
                  value={profileSearch}
                  onChange={(e) => setProfileSearch(e.target.value)}
                  placeholder="Type name or phone..."
                />
                <div className="mt-2 max-h-40 overflow-y-auto border rounded-lg divide-y">
                  {profileResults.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => setSelectedProfile(p)}
                      className={`w-full text-left px-3 py-2 text-xs flex justify-between hover:bg-muted/50 ${
                        selectedProfile?.id === p.id ? "bg-primary/10 font-semibold" : ""
                      }`}
                    >
                      <span>{p.full_name || "Unnamed User"}</span>
                      <span className="text-muted-foreground">{p.phone || p.id.slice(0, 8)}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Organisation</Label>
                  <Select value={memberForm.organisation_id} onValueChange={(v) => setMemberForm({ ...memberForm, organisation_id: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className="z-[100] pointer-events-auto">
                      <SelectItem value="none">Individual Founder (No Org)</SelectItem>
                      {organisations.map((o) => (
                        <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Membership Plan</Label>
                  <Select value={memberForm.plan_id || "none"} onValueChange={(v) => setMemberForm({ ...memberForm, plan_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Select plan" /></SelectTrigger>
                    <SelectContent className="z-[100] pointer-events-auto">
                      <SelectItem value="none">No Plan Assigned</SelectItem>
                      {plans.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Role</Label>
                  <Select value={memberForm.member_role} onValueChange={(v: any) => setMemberForm({ ...memberForm, member_role: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className="z-[100] pointer-events-auto">
                      <SelectItem value="founder">Founder / Lead</SelectItem>
                      <SelectItem value="org_admin">Organisation Admin</SelectItem>
                      <SelectItem value="member">Team Member</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Ecosystem Persona</Label>
                  <Select value={memberForm.persona_type} onValueChange={(v: MemberPersonaType) => setMemberForm({ ...memberForm, persona_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className="z-[100] pointer-events-auto">
                      {(Object.entries(PERSONA_TYPE_LABELS) as [MemberPersonaType, string][]).map(([k, lbl]) => (
                        <SelectItem key={k} value={k}>{lbl}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Membership Status</Label>
                <Select value={memberForm.membership_status} onValueChange={(v: any) => setMemberForm({ ...memberForm, membership_status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="z-[100] pointer-events-auto">
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="trial">Free Trial</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={handleLinkMember} disabled={saving} className="w-full">
                {saving ? "Linking..." : "Link User to Startup Community"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* View Member History Modal */}
        <Dialog open={!!viewMember} onOpenChange={(o) => !o && setViewMember(null)}>
          <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{viewMember?.profile?.full_name || "Member Profile"}</DialogTitle>
            </DialogHeader>
            {viewMember && (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-2 bg-muted/40 p-3 rounded-xl text-xs">
                  <div><span className="text-muted-foreground">User ID:</span> {viewMember.user_id}</div>
                  <div><span className="text-muted-foreground">Joined:</span> {new Date(viewMember.joined_at).toLocaleDateString("en-IN")}</div>
                  <div><span className="text-muted-foreground">Role:</span> {viewMember.member_role}</div>
                  <div><span className="text-muted-foreground">Org:</span> {viewMember.organisation?.name || "Individual"}</div>
                </div>
                <div>
                  <h4 className="font-semibold mb-2">Booking History (Existing Bookings)</h4>
                  <div className="space-y-1.5">
                    {memberBookings.map((b) => (
                      <div key={b.id} className="flex justify-between border rounded-lg px-3 py-2 text-xs">
                        <span className="capitalize">{b.listing_type} · {new Date(b.created_at).toLocaleDateString("en-IN")}</span>
                        <span className="font-semibold">₹{Number(b.total_price || 0).toLocaleString("en-IN")} ({b.booking_status})</span>
                      </div>
                    ))}
                    {memberBookings.length === 0 && <p className="text-xs text-muted-foreground">No bookings yet.</p>}
                  </div>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ==================== F. VERIFICATION ====================
  if (tab === "verification") {
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-900 dark:text-primary" /> Startup Verification Queue
            </CardTitle>
            <CardDescription>
              Supports both incorporated startups and individual founders without incorporation.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Applicant</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Startup / Proof</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Admin Notes</TableHead>
                  <TableHead className="text-right">Review</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {verifications.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>
                      <p className="font-semibold text-sm">{v.profile?.full_name || "Founder"}</p>
                      <p className="text-xs text-muted-foreground">{v.profile?.phone || v.user_id.slice(0, 8)}</p>
                    </TableCell>
                    <TableCell className="capitalize text-xs">{v.applicant_type.replace("_", " ")}</TableCell>
                    <TableCell className="text-xs">
                      <p className="font-medium">{v.company_name || v.organisation?.name || "Individual Founder"}</p>
                      {v.website_or_linkedin && (
                        <a href={v.website_or_linkedin} target="_blank" rel="noreferrer" className="text-emerald-800 dark:text-primary underline">
                          Link ↗
                        </a>
                      )}
                    </TableCell>
                    <TableCell>{statusBadge(v.status)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                      {v.admin_notes || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setReviewVerif(v);
                          setVerifStatus(v.status);
                          setVerifAdminNotes(v.admin_notes || "");
                        }}
                      >
                        Review
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {verifications.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No verification requests submitted yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={!!reviewVerif} onOpenChange={(o) => !o && setReviewVerif(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Review Verification Application</DialogTitle>
            </DialogHeader>
            {reviewVerif && (
              <div className="space-y-3">
                <div className="bg-muted/40 p-3 rounded-xl text-xs space-y-1">
                  <p><strong>Applicant:</strong> {reviewVerif.profile?.full_name || reviewVerif.user_id}</p>
                  <p><strong>Type:</strong> {reviewVerif.applicant_type.replace("_", " ")}</p>
                  <p><strong>Startup:</strong> {reviewVerif.company_name || "Individual Founder"}</p>
                  {reviewVerif.supporting_notes && <p><strong>Notes:</strong> {reviewVerif.supporting_notes}</p>}
                </div>
                <div>
                  <Label>Decision Status</Label>
                  <Select value={verifStatus} onValueChange={(v: any) => setVerifStatus(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="submitted">Submitted</SelectItem>
                      <SelectItem value="under_review">Under Review</SelectItem>
                      <SelectItem value="info_required">Additional Information Required</SelectItem>
                      <SelectItem value="approved">Approved</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Internal Admin Notes</Label>
                  <Textarea
                    rows={3}
                    value={verifAdminNotes}
                    onChange={(e) => setVerifAdminNotes(e.target.value)}
                    placeholder="Verification remarks or requested info..."
                  />
                </div>
                <Button onClick={handleSaveVerification} disabled={saving} className="w-full">
                  {saving ? "Updating..." : "Save Verification Decision"}
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ==================== H. TEAM MANAGEMENT ====================
  const selectedOrg = organisations.find((o) => o.id === selectedTeamOrgId);
  const orgMembers = members.filter(
    (m) => m.organisation_id === selectedTeamOrgId && m.invite_status !== "removed"
  );
  const orgPlan = plans.find((p) => p.id === selectedOrg?.membership_plan_id);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Label className="shrink-0">Organisation:</Label>
          <Select value={selectedTeamOrgId} onValueChange={setSelectedTeamOrgId}>
            <SelectTrigger className="w-64"><SelectValue placeholder="Select organisation" /></SelectTrigger>
            <SelectContent>
              {organisations.map((o) => (
                <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedOrg && (
          <div className="flex items-center gap-2">
            <Badge variant="secondary">
              {orgMembers.length} / {orgPlan?.employee_limit ?? "∞"} Team Members
            </Badge>
            <Button
              size="sm"
              onClick={() => {
                setSelectedProfile(null);
                setMemberForm({
                  organisation_id: selectedOrg.id,
                  plan_id: selectedOrg.membership_plan_id || plans[0]?.id || "",
                  member_role: "member",
                  persona_type: "startup_team",
                  membership_status: "active",
                  invited_email: "",
                });
                setMemberModalOpen(true);
              }}
              className="gap-1.5"
            >
              <UserPlus className="h-4 w-4" /> Add / Invite Employee
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4" /> Organisation Team Members
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Controls</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orgMembers.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <p className="font-semibold text-sm">{m.profile?.full_name || "User"}</p>
                      <p className="text-xs text-muted-foreground">{m.profile?.phone || m.invited_email || "—"}</p>
                    </TableCell>
                    <TableCell className="capitalize text-xs">{m.member_role.replace("_", " ")}</TableCell>
                    <TableCell>{statusBadge(m.membership_status)}</TableCell>
                    <TableCell className="text-right space-x-1">
                      {m.member_role === "member" && (
                        <Button size="sm" variant="ghost" onClick={() => handleMemberAction(m, "make_admin")}>
                          Make Admin
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleMemberAction(
                            m,
                            m.membership_status === "suspended" ? "activate" : "suspend"
                          )
                        }
                      >
                        {m.membership_status === "suspended" ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive text-xs"
                        onClick={() => handleMemberAction(m, "remove_org")}
                      >
                        Remove
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {orgMembers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-muted-foreground">
                      No team members in this organisation.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Association History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {teamHistory.map((h) => (
              <div key={h.id} className="border-b pb-2 last:border-0">
                <p className="font-semibold capitalize">{h.action.replace(/_/g, " ")}</p>
                <p className="text-muted-foreground">
                  {h.profile?.full_name || "Member"} · {new Date(h.created_at).toLocaleDateString("en-IN")}
                </p>
              </div>
            ))}
            {teamHistory.length === 0 && <p className="text-muted-foreground">No history recorded yet.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
