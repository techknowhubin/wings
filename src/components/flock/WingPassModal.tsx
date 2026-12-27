import { useEffect, useRef, useState } from "react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, Upload, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { uploadDocument, uploadImage } from "@/lib/r2-upload";
import { formatWingPassId, getWingPassSettings } from "@/lib/wing-pass";
import { flockDb, validateWingPassInput, type FlockWingPass } from "@/lib/flock";

interface WingPassModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  existingPass: FlockWingPass | null;
  defaultPhone?: string;
  defaultName?: string;
  defaultPhoto?: string;
  onSubmitted: (pass: FlockWingPass) => void;
}

export function WingPassModal({
  open,
  onOpenChange,
  userId,
  existingPass,
  defaultPhone = "",
  defaultName = "",
  defaultPhoto = "",
  onSubmitted,
}: WingPassModalProps) {
  const [fullName, setFullName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<FlockWingPass["gender"]>("prefer_not_to_say");
  const [ageBand, setAgeBand] = useState<FlockWingPass["age_band"]>("25-34");
  const [phone, setPhone] = useState("");
  const [govtIdType, setGovtIdType] = useState<FlockWingPass["govt_id_type"]>("aadhaar");
  const [govtIdLast4, setGovtIdLast4] = useState("");
  const [govtIdDocUrl, setGovtIdDocUrl] = useState("");
  const [profilePhotoUrl, setProfilePhotoUrl] = useState("");
  const [shortBio, setShortBio] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [emergencyRelation, setEmergencyRelation] = useState("");
  const [healthNotes, setHealthNotes] = useState("");

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [saving, setSaving] = useState(false);

  const photoRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (existingPass) {
      setFullName(existingPass.full_name);
      setFirstName(existingPass.first_name);
      setDob(existingPass.date_of_birth);
      setGender(existingPass.gender);
      setAgeBand(existingPass.age_band);
      setPhone(existingPass.phone);
      setGovtIdType(existingPass.govt_id_type);
      setGovtIdLast4(existingPass.govt_id_last4);
      setGovtIdDocUrl(existingPass.govt_id_doc_url ?? "");
      setProfilePhotoUrl(existingPass.profile_photo_url || defaultPhoto);
      setShortBio(existingPass.short_bio ?? "");
      setEmergencyName(existingPass.emergency_contact_name);
      setEmergencyPhone(existingPass.emergency_contact_phone);
      setEmergencyRelation(existingPass.emergency_contact_relation ?? "");
      setHealthNotes(existingPass.health_notes ?? "");
    } else {
      setFullName(defaultName);
      setFirstName(defaultName.split(" ")[0] || "");
      setDob("");
      setGender("prefer_not_to_say");
      setAgeBand("25-34");
      setPhone(defaultPhone);
      setGovtIdType("aadhaar");
      setGovtIdLast4("");
      setGovtIdDocUrl("");
      setProfilePhotoUrl(defaultPhoto);
      setShortBio("");
      setEmergencyName("");
      setEmergencyPhone("");
      setEmergencyRelation("");
      setHealthNotes("");
    }
  }, [open, existingPass, defaultName, defaultPhone, defaultPhoto]);

  const handleUpload = async (
    file: File,
    folder: string,
    onDone: (val: string) => void,
    setBusy: (b: boolean) => void,
    isPrivateKycDoc = false
  ) => {
    setBusy(true);
    try {
      if (isPrivateKycDoc) {
        const { key } = await uploadDocument(file, folder);
        onDone(key);
      } else {
        const { publicUrl } = await uploadImage(file, folder);
        onDone(publicUrl);
      }
      toast.success("Uploaded to Cloudflare R2 successfully");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateWingPassInput({
      fullName,
      dob,
      phone,
      govtIdLast4,
      emergencyName,
      emergencyPhone,
    });
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const wpSettings = getWingPassSettings();
    const normalizedDocUrl = govtIdDocUrl.trim() || null;
    if (wpSettings.requireDocUpload && !normalizedDocUrl) {
      toast.error("Please upload your Government ID document (stored securely in R2) to submit KYC.");
      return;
    }
    const identityChanged =
      !existingPass ||
      existingPass.full_name.trim() !== fullName.trim() ||
      existingPass.date_of_birth !== dob ||
      existingPass.govt_id_type !== govtIdType ||
      existingPass.govt_id_last4.trim() !== govtIdLast4.trim() ||
      (existingPass.govt_id_doc_url ?? null) !== normalizedDocUrl;

    setSaving(true);
    try {
      const payload: FlockWingPass = {
        user_id: userId,
        full_name: fullName.trim(),
        first_name: firstName.trim() || fullName.trim().split(" ")[0],
        date_of_birth: dob,
        gender,
        age_band: ageBand,
        phone: phone.trim(),
        phone_verified: Boolean(phone.trim()),
        govt_id_type: govtIdType,
        govt_id_last4: govtIdLast4.trim(),
        govt_id_doc_url: normalizedDocUrl,
        profile_photo_url: profilePhotoUrl.trim() || null,
        short_bio: shortBio.trim() || null,
        emergency_contact_name: emergencyName.trim(),
        emergency_contact_phone: emergencyPhone.trim(),
        emergency_contact_relation: emergencyRelation.trim() || null,
        health_notes: healthNotes.trim() || null,
        verification_status:
          existingPass?.verification_status === "verified" && !identityChanged
            ? "verified"
            : "pending",
      };

      const { data, error } = await flockDb
        .from<FlockWingPass>("flock_wing_pass")
        .upsert({ ...payload, updated_at: new Date().toISOString() })
        .select("*")
        .single<FlockWingPass>();

      if (error || !data) {
        throw new Error(error?.message || "Failed to save Wing Pass");
      }

      toast.success(
        data.verification_status === "verified"
          ? "Wing Pass updated!"
          : "KYC submitted for verification. Your XW-PASS will be issued once an admin verifies your documents."
      );
      onSubmitted(data);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save Wing Pass");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#005445]" />
            Wing Pass KYC Verification (18+)
          </DialogTitle>
          <DialogDescription>
            Submit your Government ID for manual verification. Your Wing Pass (XW-PASS) is issued once verified.
          </DialogDescription>
        </DialogHeader>

        {existingPass && (() => {
          const wingPassId = formatWingPassId(existingPass);
          return existingPass.verification_status === "verified" && wingPassId ? (
            <div className="p-3.5 rounded-xl bg-[#005445] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-[#E5F76D] shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-white/75 font-semibold">
                    Verified Wing Pass
                  </p>
                  <p className="text-base font-black tracking-wide text-[#E5F76D]">
                    {wingPassId}
                  </p>
                </div>
              </div>
              <Badge className="bg-[#E5F76D] text-[#005445] font-bold border-0">Verified</Badge>
            </div>
          ) : (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted text-xs">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>KYC status:</span>
              <Badge variant="outline" className="capitalize">
                {existingPass.verification_status}
              </Badge>
              {existingPass.verification_status === "pending" && (
                <span className="text-muted-foreground">· Wing Pass issued after document approval</span>
              )}
              {existingPass.rejection_reason && (
                <span className="text-destructive ml-1">{existingPass.rejection_reason}</span>
              )}
            </div>
          );
        })()}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Full Legal Name *</Label>
              <Input
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (!firstName) setFirstName(e.target.value.split(" ")[0] || "");
                }}
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">First Name (shown in Flock) *</Label>
              <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Date of Birth (18+) *</Label>
              <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Gender *</Label>
              <Select
                value={gender}
                onValueChange={(v) => setGender(v as FlockWingPass["gender"])}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="woman">Woman</SelectItem>
                  <SelectItem value="man">Man</SelectItem>
                  <SelectItem value="non_binary">Non-binary</SelectItem>
                  <SelectItem value="prefer_not_to_say">Prefer not to say</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Age Band *</Label>
              <Select
                value={ageBand}
                onValueChange={(v) => setAgeBand(v as FlockWingPass["age_band"])}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="18-24">18–24</SelectItem>
                  <SelectItem value="25-34">25–34</SelectItem>
                  <SelectItem value="35-44">35–44</SelectItem>
                  <SelectItem value="45+">45+</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Verified Phone *</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9876543210"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Government ID Type *</Label>
              <Select
                value={govtIdType}
                onValueChange={(v) => setGovtIdType(v as FlockWingPass["govt_id_type"])}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="aadhaar">Aadhaar</SelectItem>
                  <SelectItem value="passport">Passport</SelectItem>
                  <SelectItem value="driving_licence">Driving Licence</SelectItem>
                  <SelectItem value="voter_id">Voter ID</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">ID Last 4 Digits *</Label>
              <Input
                value={govtIdLast4}
                onChange={(e) => setGovtIdLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="1234"
                maxLength={4}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Profile Photo (Upload / URL)</Label>
              <div className="flex gap-2">
                <Input
                  value={profilePhotoUrl}
                  onChange={(e) => setProfilePhotoUrl(e.target.value)}
                  placeholder="https://..."
                />
                <input
                  ref={photoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUpload(f, "profiles", setProfilePhotoUrl, setUploadingPhoto);
                    e.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  disabled={uploadingPhoto}
                  onClick={() => photoRef.current?.click()}
                >
                  {uploadingPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Government ID Document (Private · R2) *</Label>
              <div className="flex gap-2">
                <Input
                  value={govtIdDocUrl}
                  readOnly
                  placeholder="Upload ID image or PDF"
                />
                <input
                  ref={docRef}
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    const r2Folder = getWingPassSettings().r2FolderPrefix;
                    if (f) void handleUpload(f, `${r2Folder}/${userId}/${govtIdType}`, setGovtIdDocUrl, setUploadingDoc, true);
                    e.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  disabled={uploadingDoc}
                  onClick={() => docRef.current?.click()}
                >
                  {uploadingDoc ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Short Bio (visible to Flock members)</Label>
            <Textarea
              rows={2}
              value={shortBio}
              onChange={(e) => setShortBio(e.target.value)}
              placeholder="Love slow travel, photography, and early morning treks."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Emergency Contact Name *</Label>
              <Input
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Emergency Phone *</Label>
              <Input
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Relation</Label>
              <Input
                value={emergencyRelation}
                onChange={(e) => setEmergencyRelation(e.target.value)}
                placeholder="Parent / Sibling / Friend"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Health / Accessibility Notes (optional, private)</Label>
            <Input
              value={healthNotes}
              onChange={(e) => setHealthNotes(e.target.value)}
              placeholder="Allergies, motion sickness, etc."
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || uploadingPhoto || uploadingDoc}
              className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90"
            >
              {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Submit Wing Pass
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
