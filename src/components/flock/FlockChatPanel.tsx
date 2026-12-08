import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Lock, MessageCircle, Send, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  flockDb,
  type FlockMessage,
  type FlockPublicRosterMember,
  type FlockStatus,
} from "@/lib/flock";

interface FlockChatPanelProps {
  flockId: string;
  flockStatus: FlockStatus;
  currentUserId: string | null;
  canParticipate: boolean;
  senderRole: "explorer" | "organizer" | "admin";
  roster: FlockPublicRosterMember[];
}

export function FlockChatPanel({
  flockId,
  flockStatus,
  currentUserId,
  canParticipate,
  senderRole,
  roster,
}: FlockChatPanelProps) {
  const [messages, setMessages] = useState<FlockMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const isUnlocked =
    flockStatus === "confirmed" ||
    flockStatus === "in_progress" ||
    flockStatus === "completed";

  const loadMessages = useCallback(async () => {
    if (!isUnlocked || !canParticipate) return;
    const { data, error } = await flockDb
      .from<FlockMessage[]>("flock_messages")
      .select("*")
      .eq("flock_id", flockId)
      .order("created_at", { ascending: true });

    if (!error && data) {
      setMessages(data);
    }
  }, [flockId, isUnlocked, canParticipate]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!isUnlocked || !canParticipate) return;

    const channel = supabase
      .channel(`flock-chat-${flockId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "flock_messages",
          filter: `flock_id=eq.${flockId}`,
        },
        () => {
          void loadMessages();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [flockId, isUnlocked, canParticipate, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !currentUserId) return;

    setSending(true);
    try {
      const { error } = await flockDb.from("flock_messages").insert({
        flock_id: flockId,
        sender_user_id: currentUserId,
        sender_role: senderRole,
        message: clean,
      });
      if (error) throw new Error(error.message || "Failed to send message");
      setDraft("");
      await loadMessages();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  };

  const handleModerateDelete = async (msgId: string) => {
    const { error } = await flockDb
      .from("flock_messages")
      .update({ is_deleted: true, moderated_reason: "Removed by moderator" })
      .eq("id", msgId);
    if (error) {
      toast.error(error.message || "Moderation failed");
      return;
    }
    toast.success("Message removed");
    void loadMessages();
  };

  const rosterMap = new Map(roster.map((r) => [r.user_id, r]));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-[#005445]" />
          Flock Group Chat
        </CardTitle>
        <CardDescription className="text-xs">
          {isUnlocked
            ? "Trip coordination chat for confirmed members. Spam & outside solicitation are prohibited."
            : "Unlocks automatically once this Flock is Confirmed (minimum headcount paid by cutoff)."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {!isUnlocked ? (
          <div className="flex flex-col items-center justify-center py-8 text-center rounded-xl bg-muted/40 border border-dashed border-border px-4">
            <Lock className="h-6 w-6 text-muted-foreground mb-2" />
            <p className="text-sm font-semibold">Group Chat Locked</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              Per Part A3 of Flock Terms, the group chat opens automatically once minimum members have paid and the Flock is confirmed.
            </p>
          </div>
        ) : !canParticipate ? (
          <div className="flex flex-col items-center justify-center py-8 text-center rounded-xl bg-muted/40 border border-dashed border-border px-4">
            <ShieldAlert className="h-6 w-6 text-muted-foreground mb-2" />
            <p className="text-sm font-semibold">Confirmed Members Only</p>
            <p className="text-xs text-muted-foreground mt-1">
              Complete your Flock seat payment to access the group chat.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="h-72 overflow-y-auto space-y-2.5 p-3 rounded-xl border border-border bg-muted/20">
              {messages.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-12">
                  No messages yet. Say hello to your Flock!
                </p>
              ) : (
                messages.map((m) => {
                  const isMe = m.sender_user_id === currentUserId;
                  const memberInfo = rosterMap.get(m.sender_user_id);
                  const displayName =
                    m.sender_role === "admin"
                      ? "Xplorwing Support"
                      : m.sender_role === "organizer"
                        ? `${memberInfo?.first_name || "Organizer"}`
                        : memberInfo?.first_name || "Explorer";

                  return (
                    <div
                      key={m.id}
                      className={`flex gap-2.5 ${isMe ? "justify-end" : "justify-start"}`}
                    >
                      {!isMe && (
                        <Avatar className="h-7 w-7 shrink-0 mt-0.5">
                          <AvatarImage src={memberInfo?.profile_photo_url ?? undefined} />
                          <AvatarFallback className="text-[10px] bg-[#005445] text-[#E5F76D]">
                            {displayName.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      <div
                        className={`max-w-[78%] rounded-xl px-3 py-2 text-xs ${
                          isMe
                            ? "bg-[#005445] text-white"
                            : "bg-card border border-border text-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="font-semibold text-[11px]">{displayName}</span>
                          {memberInfo?.age_band && m.sender_role === "explorer" && (
                            <span className="opacity-70 text-[10px]">({memberInfo.age_band})</span>
                          )}
                          {m.sender_role !== "explorer" && (
                            <Badge variant="secondary" className="text-[9px] h-4 px-1 capitalize">
                              {m.sender_role}
                            </Badge>
                          )}
                          {senderRole === "admin" && !m.is_deleted && (
                            <button
                              type="button"
                              onClick={() => handleModerateDelete(m.id)}
                              className="ml-auto opacity-70 hover:opacity-100 text-red-400"
                              title="Moderate / remove message"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <p className={m.is_deleted ? "italic opacity-60" : "whitespace-pre-wrap"}>
                          {m.is_deleted ? "[Removed by moderator]" : m.message}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={handleSend} className="flex gap-2">
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Coordinate pickup, packing, or trip questions..."
                maxLength={500}
              />
              <Button
                type="submit"
                disabled={sending || !draft.trim()}
                className="bg-[#005445] text-[#E5F76D] hover:bg-[#005445]/90 shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
