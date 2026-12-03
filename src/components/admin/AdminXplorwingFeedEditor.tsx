import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Bookmark,
  Facebook,
  Heart,
  Image as ImageIcon,
  Instagram,
  Link as LinkIcon,
  Linkedin,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pipette,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { uploadImage } from "@/lib/r2-upload";
import { DynamicLogo } from "@/components/DynamicLogo";
import igIcon from "@/assets/social/instagram.png";
import fbIcon from "@/assets/social/facebook.png";
import liIcon from "@/assets/social/linkedin.png";
import waIcon from "@/assets/social/whatsapp.png";
import {
  CAROUSEL_RATIO_OPTIONS,
  CarouselAspectRatio,
  MobileCarouselConfig,
  MobileCarouselSlide,
  XPLORWING_THEME_COLORS,
  XplorwingFeedConfig,
  XplorwingFeedPost,
  detectClosestInstagramRatio,
  getAspectClass,
  getContrastTextColor,
  getResolvedFeedPosts,
  optimizeExistingImageUrl,
  parseFormattedText,
  wrapSelectionBold,
} from "@/lib/exclusiveFeatures";

function readImageDimensions(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

interface AdminXplorwingFeedEditorProps {
  feed: XplorwingFeedConfig;
  featuredCarousel: MobileCarouselConfig;
  onChange: (next: XplorwingFeedConfig) => void;
  onSaveFeed?: (next: XplorwingFeedConfig) => Promise<void>;
  onPromoteToFeatured?: (post: XplorwingFeedPost) => Promise<void>;
  saving?: boolean;
}

export default function AdminXplorwingFeedEditor({
  feed,
  featuredCarousel,
  onChange,
  onSaveFeed,
  onPromoteToFeatured,
  saving = false,
}: AdminXplorwingFeedEditorProps) {
  const { toast } = useToast();
  const [uploadingPostId, setUploadingPostId] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [optimizingAll, setOptimizingAll] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const updateFeed = (partial: Partial<XplorwingFeedConfig>) => {
    onChange({ ...feed, ...partial });
  };

  const addPost = () => {
    const newPost: XplorwingFeedPost = {
      id: crypto.randomUUID(),
      title: "",
      aspectRatio: "4:5",
      autoPlay: false,
      autoPlaySeconds: 4.5,
      caption: "",
      linkUrl: "",
      linkLabel: "",
      buttonColor: "#065f46",
      slides: [],
    };
    updateFeed({
      enabled: feed.posts.length === 0 ? true : feed.enabled,
      posts: [newPost, ...feed.posts],
    });
    setEditingPostId(newPost.id);
  };

  const updatePost = (postId: string, partial: Partial<XplorwingFeedPost>) => {
    updateFeed({
      posts: feed.posts.map((p) => (p.id === postId ? { ...p, ...partial } : p)),
    });
  };

  const movePost = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= feed.posts.length) return;
    const next = [...feed.posts];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    updateFeed({ posts: next });
  };

  const removePost = (postId: string) => {
    updateFeed({ posts: feed.posts.filter((p) => p.id !== postId) });
  };

  const appendSlideToPost = async (post: XplorwingFeedPost, imageUrl: string) => {
    const slide: MobileCarouselSlide = { id: crypto.randomUUID(), imageUrl };
    let ratio: CarouselAspectRatio = post.aspectRatio;
    if (post.slides.length === 0) {
      const dims = await readImageDimensions(imageUrl);
      if (dims) ratio = detectClosestInstagramRatio(dims.width, dims.height);
    }
    updatePost(post.id, {
      aspectRatio: ratio,
      slides: [...post.slides, slide],
    });
  };

  const handleUploadForPost = async (post: XplorwingFeedPost, files: FileList | null) => {
    const list = Array.from(files ?? []);
    if (list.length === 0) return;
    setUploadingPostId(post.id);
    try {
      let current = post;
      for (const file of list) {
        const { publicUrl } = await uploadImage(file, "exclusive-features");
        const slide: MobileCarouselSlide = { id: crypto.randomUUID(), imageUrl: publicUrl };
        let ratio = current.aspectRatio;
        if (current.slides.length === 0) {
          const dims = await readImageDimensions(publicUrl);
          if (dims) ratio = detectClosestInstagramRatio(dims.width, dims.height);
        }
        current = { ...current, aspectRatio: ratio, slides: [...current.slides, slide] };
      }
      updatePost(post.id, { aspectRatio: current.aspectRatio, slides: current.slides });
      toast({ title: "Feed images uploaded", description: "Click Save Changes to publish." });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Upload failed", description: err?.message || "Could not upload image." });
    } finally {
      setUploadingPostId(null);
      const input = fileRefs.current[post.id];
      if (input) input.value = "";
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Feed settings & multiple posts */}
      <div className="xl:col-span-7 space-y-6">
        <Card>
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base">Xplorwing Feed (Mobile Only)</CardTitle>
                <CardDescription>
                  Dedicated Instagram-style multi-post feed page at <code className="text-xs">/feed</code> with a small button below the homepage carousel.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="xf-enabled" className="text-xs font-medium text-slate-600">
                  {feed.enabled ? "Active" : "Disabled"}
                </Label>
                <Switch
                  id="xf-enabled"
                  checked={feed.enabled}
                  onCheckedChange={(checked) => updateFeed({ enabled: checked })}
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Feed Profile Logo Icon & Heading/Subheading */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-emerald-700 via-teal-500 to-lime-400 p-[2px] shrink-0">
                    {feed.avatarUrl ? (
                      <img
                        src={feed.avatarUrl}
                        alt="Xplorwing avatar"
                        className="w-full h-full rounded-full object-cover bg-white border border-white/80"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-emerald-950 text-white text-sm font-extrabold flex items-center justify-center border border-white/80">
                        X
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Xplorwing Feed Logo Icon</p>
                    <p className="text-[11px] text-slate-500">Circular profile icon shown on every feed post</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingAvatar(true);
                      try {
                        const { publicUrl } = await uploadImage(file, "exclusive-features");
                        updateFeed({ avatarUrl: publicUrl });
                        toast({ title: "Logo icon updated", description: "Click Save Changes to publish." });
                      } catch (err: any) {
                        toast({ variant: "destructive", title: "Upload failed", description: err?.message || "Could not upload icon." });
                      } finally {
                        setUploadingAvatar(false);
                        if (avatarInputRef.current) avatarInputRef.current.value = "";
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="h-8 gap-1.5 text-xs"
                  >
                    {uploadingAvatar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    Upload Icon
                  </Button>
                  {feed.avatarUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => updateFeed({ avatarUrl: "" })}
                      className="h-8 text-xs text-slate-500"
                    >
                      Reset
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">Feed Heading</Label>
                  <Input
                    value={feed.feedHeading ?? "Xplorwing Feed"}
                    onChange={(e) => updateFeed({ feedHeading: e.target.value })}
                    placeholder="Xplorwing Feed"
                    className="h-9 text-xs bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">Feed Subheading / Brief</Label>
                  <Textarea
                    rows={3}
                    value={feed.feedSubheading ?? ""}
                    onChange={(e) => updateFeed({ feedSubheading: e.target.value })}
                    placeholder="Curated travel stories, hidden stays..."
                    className="text-xs bg-white resize-y min-h-[68px]"
                  />
                </div>

                {/* Social Media Links (Link-in-Bio style below subheading) */}
                <div className="space-y-2 pt-2 border-t border-slate-200/80">
                  <Label className="text-[11px] font-semibold">Social Media Links (shown below subheading)</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="relative">
                      <Instagram className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        value={feed.socialLinks?.instagram ?? ""}
                        onChange={(e) =>
                          updateFeed({ socialLinks: { ...feed.socialLinks, instagram: e.target.value } })
                        }
                        placeholder="Instagram URL"
                        className="h-8 pl-8 text-xs bg-white"
                      />
                    </div>
                    <div className="relative">
                      <Facebook className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        value={feed.socialLinks?.facebook ?? ""}
                        onChange={(e) =>
                          updateFeed({ socialLinks: { ...feed.socialLinks, facebook: e.target.value } })
                        }
                        placeholder="Facebook URL"
                        className="h-8 pl-8 text-xs bg-white"
                      />
                    </div>
                    <div className="relative">
                      <Linkedin className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        value={feed.socialLinks?.linkedin ?? ""}
                        onChange={(e) =>
                          updateFeed({ socialLinks: { ...feed.socialLinks, linkedin: e.target.value } })
                        }
                        placeholder="LinkedIn URL"
                        className="h-8 pl-8 text-xs bg-white"
                      />
                    </div>
                    <div className="relative">
                      <MessageCircle className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        value={feed.socialLinks?.whatsapp ?? ""}
                        onChange={(e) =>
                          updateFeed({ socialLinks: { ...feed.socialLinks, whatsapp: e.target.value } })
                        }
                        placeholder="WhatsApp URL (https://wa.me/...)"
                        className="h-8 pl-8 text-xs bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Auto-Sync with Featured Carousel */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-emerald-950">
                    Auto-Sync Featured Carousel ({featuredCarousel.slides.length}{" "}
                    {featuredCarousel.slides.length === 1 ? "slide" : "slides"})
                  </p>
                  <p className="text-[11px] text-emerald-800/80 mt-0.5 leading-snug">
                    Featured Carousel always appears first in Xplorwing Feed, followed by your custom posts below.
                  </p>
                </div>
                <Switch
                  checked={feed.includeFeaturedCarousel}
                  onCheckedChange={(checked) => updateFeed({ includeFeaturedCarousel: checked })}
                />
              </div>

              {feed.includeFeaturedCarousel && featuredCarousel.slides.length > 0 && (
                <div className="flex items-center justify-end pt-1 border-t border-emerald-200/70">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-[11px] bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                    onClick={() => {
                      const snapshot: XplorwingFeedPost = {
                        id: crypto.randomUUID(),
                        title: featuredCarousel.title || "Featured Highlights",
                        aspectRatio: featuredCarousel.aspectRatio,
                        slides: featuredCarousel.slides.map((s) => ({
                          ...s,
                          id: crypto.randomUUID(),
                        })),
                      };
                      updateFeed({ posts: [snapshot, ...feed.posts] });
                      setEditingPostId(snapshot.id);
                      toast({
                        title: "Copied to Custom Posts",
                        description: "You can now edit and save this copy independently.",
                      });
                    }}
                  >
                    Duplicate as Custom Post
                  </Button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={addPost} className="w-full sm:w-auto bg-[#005445] hover:bg-[#005445]/90 text-white gap-1.5">
                <Plus className="h-4 w-4" /> Add Custom Feed Post
              </Button>
              {feed.posts.some((p) => p.slides.length > 0) && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={optimizingAll}
                  onClick={async () => {
                    setOptimizingAll(true);
                    try {
                      let count = 0;
                      const nextPosts = await Promise.all(
                        feed.posts.map(async (p) => ({
                          ...p,
                          slides: await Promise.all(
                            p.slides.map(async (s) => {
                              const res = await optimizeExistingImageUrl(s.imageUrl);
                              if (res.optimized) count += 1;
                              return { ...s, imageUrl: res.url };
                            })
                          ),
                        }))
                      );
                      updateFeed({ posts: nextPosts });
                      toast({
                        title: count > 0 ? `Compressed ${count} feed image(s) to WebP` : "Images already optimized",
                        description: count > 0 ? "Click Save Changes to publish the lighter images." : "All feed images are already lightweight.",
                      });
                    } finally {
                      setOptimizingAll(false);
                    }
                  }}
                  className="w-full sm:w-auto gap-1.5"
                >
                  {optimizingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Compress Existing Images
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {feed.posts.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No feed posts yet. Click <strong>Add Feed Post</strong> above to create your first multi-image Instagram-style post.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {feed.posts.map((post, pIdx) => {
              const isEditing = editingPostId === post.id;
              return (
              <Card key={post.id} className={isEditing ? "ring-1 ring-emerald-600/30" : ""}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {!isEditing && post.slides[0] && (
                        <img
                          src={post.slides[0].imageUrl}
                          alt=""
                          className="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <CardTitle className="text-sm font-bold truncate">
                          Post #{pIdx + 1} {post.title ? `· ${post.title}` : ""} ({post.slides.length}{" "}
                          {post.slides.length === 1 ? "image" : "images"})
                        </CardTitle>
                        {!isEditing && post.caption && (
                          <p className="text-xs text-slate-500 truncate mt-0.5">{post.caption}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant={isEditing ? "secondary" : "outline"}
                        size="sm"
                        className="h-8 px-2.5 text-xs gap-1"
                        onClick={() => setEditingPostId(isEditing ? null : post.id)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {isEditing ? "Done" : "Edit"}
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={pIdx === 0} onClick={() => movePost(pIdx, -1)}>
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={pIdx === feed.posts.length - 1} onClick={() => movePost(pIdx, 1)}>
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => removePost(post.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                {isEditing && (
                <CardContent className="space-y-4">
                  {/* Location/Subtitle & Uniform Aspect Ratio */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold">Location / Subtitle (optional)</Label>
                      <Input
                        value={post.title ?? ""}
                        onChange={(e) => updatePost(post.id, { title: e.target.value })}
                        placeholder="e.g. Coorg, Karnataka"
                        className="h-9 text-sm sm:text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold">Post Aspect Ratio</Label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {CAROUSEL_RATIO_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updatePost(post.id, { aspectRatio: opt.value })}
                            className={`py-1.5 px-2 rounded-lg border text-xs font-bold transition-all ${
                              post.aspectRatio === opt.value
                                ? "border-emerald-700 bg-emerald-50 text-emerald-800"
                                : "border-slate-200 bg-white text-slate-600"
                            }`}
                          >
                            {opt.value}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Upload & URL add for this post */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      ref={(el) => { fileRefs.current[post.id] = el; }}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => void handleUploadForPost(post, e.target.files)}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingPostId === post.id}
                      onClick={() => fileRefs.current[post.id]?.click()}
                      className="h-9 gap-1.5 border-emerald-700/30 text-emerald-800 hover:bg-emerald-50 shrink-0"
                    >
                      {uploadingPostId === post.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      Upload Images
                    </Button>
                    <div className="flex gap-2 flex-1 min-w-0">
                      <Input
                        value={urlDrafts[post.id] ?? ""}
                        onChange={(e) => setUrlDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                        placeholder="Or paste image URL..."
                        className="h-9 text-sm sm:text-xs min-w-0 flex-1"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-9 shrink-0"
                        disabled={!(urlDrafts[post.id] ?? "").trim()}
                        onClick={async () => {
                          const url = (urlDrafts[post.id] ?? "").trim();
                          if (!url) return;
                          await appendSlideToPost(post, url);
                          setUrlDrafts((prev) => ({ ...prev, [post.id]: "" }));
                        }}
                      >
                        Add
                      </Button>
                    </div>
                  </div>

                  {/* Post slides strip */}
                  {post.slides.length > 0 && (
                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                      {post.slides.map((s, sIdx) => (
                        <div key={s.id} className="relative w-20 shrink-0 rounded-lg border border-slate-200 overflow-hidden bg-slate-100">
                          <div className={`${getAspectClass(post.aspectRatio)} w-full`}>
                            <img src={s.imageUrl} alt={`Slide ${sIdx + 1}`} className="w-full h-full object-cover" />
                          </div>
                          <button
                            type="button"
                            onClick={() => updatePost(post.id, { slides: post.slides.filter((x) => x.id !== s.id) })}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center text-[10px]"
                            title="Remove image"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Caption (bold + multi-line) & CTA Link */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={Boolean(post.autoPlay)}
                        onCheckedChange={(checked) => updatePost(post.id, { autoPlay: checked })}
                      />
                      <span className="text-xs font-medium text-slate-700">Auto-slide carousel</span>
                    </div>
                    {post.autoPlay && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">Timing (s):</span>
                        <Input
                          type="number"
                          min={1.5}
                          max={30}
                          step={0.5}
                          value={post.autoPlaySeconds ?? 4.5}
                          onChange={(e) =>
                            updatePost(post.id, {
                              autoPlaySeconds: Math.max(1.5, Number(e.target.value) || 4.5),
                            })
                          }
                          className="w-20 h-7 text-xs bg-white text-right"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-500">
                        Post Caption
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          const ta = e.currentTarget
                            .closest(".space-y-1")
                            ?.querySelector("textarea") as HTMLTextAreaElement | null;
                          updatePost(post.id, {
                            caption: wrapSelectionBold(ta, post.caption ?? ""),
                          });
                        }}
                        className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-extrabold text-slate-700"
                        title="Bold selected text"
                      >
                        B
                      </button>
                    </div>
                    <Textarea
                      rows={2}
                      value={post.caption ?? ""}
                      onChange={(e) => updatePost(post.id, { caption: e.target.value })}
                      placeholder="Post caption (e.g. Discover misty hills & coffee trails in Coorg)"
                      className="text-sm sm:text-xs bg-white resize-y min-h-[56px]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="relative">
                      <LinkIcon className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        value={post.linkUrl ?? ""}
                        onChange={(e) => updatePost(post.id, { linkUrl: e.target.value })}
                        placeholder="CTA link (e.g. /experiences)"
                        className="h-9 pl-8 text-sm sm:text-xs"
                      />
                    </div>
                    <Input
                      value={post.linkLabel ?? ""}
                      onChange={(e) => updatePost(post.id, { linkLabel: e.target.value })}
                      placeholder="Button text (default: Learn more)"
                      className="h-9 text-sm sm:text-xs"
                    />
                  </div>

                  {/* Button color swatches */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[11px] font-medium text-slate-500">Button color:</span>
                    {XPLORWING_THEME_COLORS.map((swatch) => {
                      const active = post.buttonColor?.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          title={swatch.name}
                          onClick={() => updatePost(post.id, { buttonColor: swatch.hex })}
                          style={{ backgroundColor: swatch.hex }}
                          className={`w-5 h-5 rounded-full border transition-transform ${
                            active ? "ring-2 ring-emerald-700 ring-offset-1 scale-110 border-slate-400" : "border-slate-300"
                          }`}
                        />
                      );
                    })}
                    <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] cursor-pointer">
                      <input
                        type="color"
                        value={post.buttonColor || "#065f46"}
                        onChange={(e) => updatePost(post.id, { buttonColor: e.target.value })}
                        className="w-3.5 h-3.5 p-0 border-0 bg-transparent cursor-pointer"
                      />
                      Custom
                    </label>
                    {typeof window !== "undefined" && "EyeDropper" in window && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-[11px] gap-1"
                        onClick={async () => {
                          try {
                            const picker = new (window as any).EyeDropper();
                            const res = await picker.open();
                            if (res?.sRGBHex) updatePost(post.id, { buttonColor: res.sRGBHex });
                          } catch {}
                        }}
                      >
                        <Pipette className="w-3 h-3" /> Pick
                      </Button>
                    )}
                  </div>

                  {/* Save Post & Post as Featured Carousel action bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    {onPromoteToFeatured ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving || post.slides.length === 0}
                        onClick={() => void onPromoteToFeatured(post)}
                        className="h-8 text-xs gap-1.5 border-[#005445]/30 text-[#005445] hover:bg-emerald-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Post as Featured Carousel
                      </Button>
                    ) : <span />}

                    <Button
                      type="button"
                      size="sm"
                      disabled={saving}
                      onClick={async () => {
                        if (onSaveFeed) {
                          await onSaveFeed(feed);
                        }
                        setEditingPostId(null);
                      }}
                      className="bg-[#005445] hover:bg-[#005445]/90 text-white gap-1.5 h-8 text-xs"
                    >
                      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Save Post
                    </Button>
                  </div>
                </CardContent>
                )}
              </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Mobile Feed Live Preview */}
      <div className="xl:col-span-5 flex flex-col items-center">
        <div className="w-full max-w-[340px] rounded-[2rem] border-[6px] border-slate-900 bg-white shadow-2xl overflow-hidden">
          <div className="h-6 bg-slate-900 flex items-center justify-center">
            <div className="w-16 h-1.5 rounded-full bg-slate-700" />
          </div>

          <div className="bg-white max-h-[540px] overflow-y-auto">
            <div className="sticky top-0 z-10 px-3.5 h-11 border-b border-slate-200 bg-white/95 backdrop-blur-sm flex items-center justify-center relative">
              <DynamicLogo lightHeightClass="h-5" forceTheme="light" />
            </div>
            <div className="px-4 py-3.5 border-b border-slate-100 bg-slate-50/50 text-center">
              <h3 className="text-[18px] font-extrabold tracking-[-0.02em] text-slate-900 leading-tight">
                {feed.feedHeading || "Xplorwing Feed"}
              </h3>
              <p className="text-[11.5px] font-normal text-slate-500 mt-1 max-w-[260px] mx-auto leading-[1.4] whitespace-pre-line">
                {feed.feedSubheading || "Curated travel stories, hidden stays, and weekend escapes across India."}
              </p>
              {(feed.socialLinks?.instagram ||
                feed.socialLinks?.facebook ||
                feed.socialLinks?.linkedin ||
                feed.socialLinks?.whatsapp) && (
                <div className="flex items-center justify-center gap-2.5 mt-2.5">
                  {feed.socialLinks.instagram && (
                    <span className="w-7 h-7 rounded-full flex items-center justify-center drop-shadow-sm">
                      <img src={igIcon} alt="Instagram" className="w-full h-full object-contain" />
                    </span>
                  )}
                  {feed.socialLinks.facebook && (
                    <span className="w-7 h-7 rounded-full flex items-center justify-center drop-shadow-sm">
                      <img src={fbIcon} alt="Facebook" className="w-full h-full object-contain" />
                    </span>
                  )}
                  {feed.socialLinks.linkedin && (
                    <span className="w-7 h-7 rounded-full flex items-center justify-center drop-shadow-sm">
                      <img src={liIcon} alt="LinkedIn" className="w-full h-full object-contain" />
                    </span>
                  )}
                  {feed.socialLinks.whatsapp && (
                    <span className="w-7 h-7 rounded-full flex items-center justify-center drop-shadow-sm">
                      <img src={waIcon} alt="WhatsApp" className="w-full h-full object-contain" />
                    </span>
                  )}
                </div>
              )}
            </div>

            {(() => {
              const previewPosts = getResolvedFeedPosts({
                mobileCarousel: featuredCarousel,
                xplorwingFeed: feed,
              });
              if (previewPosts.length === 0) {
                return (
                  <div className="py-20 px-4 text-center text-slate-400 space-y-2">
                    <ImageIcon className="w-7 h-7 mx-auto" />
                    <p className="text-xs">Enable Featured Carousel sync or add a custom post to preview Xplorwing Feed</p>
                  </div>
                );
              }
              return (
                <div className="divide-y divide-slate-200">
                  {previewPosts.map((post) => {
                    const firstSlide = post.slides[0];
                    const bg = firstSlide?.buttonColor?.trim() || post.buttonColor?.trim() || "#065f46";
                    const fg = getContrastTextColor(bg);
                    const linkUrl = firstSlide?.linkUrl?.trim() || post.linkUrl?.trim();
                    const linkLabel = firstSlide?.linkLabel?.trim() || post.linkLabel?.trim() || "Learn more";
                    const caption = firstSlide?.caption?.trim() || post.caption?.trim();
                    return (
                      <div key={post.id} className="pb-2.5">
                        <div className="flex items-center justify-between gap-2 px-3 py-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#005445] via-emerald-600 to-[#c8e64c] p-[1.5px] shrink-0">
                              {feed.avatarUrl ? (
                                <img
                                  src={feed.avatarUrl}
                                  alt="Xplorwing"
                                  className="w-full h-full rounded-full object-cover bg-white border border-white/80"
                                />
                              ) : (
                                <div className="w-full h-full rounded-full bg-[#005445] text-white text-[9px] font-bold flex items-center justify-center">
                                  X
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <p className="text-[11px] font-bold text-slate-900 leading-tight">Xplorwing</p>
                                <BadgeCheck className="w-3 h-3 text-[#0095F6] shrink-0" />
                              </div>
                              {post.title && <p className="text-[10px] text-slate-500 truncate">{post.title}</p>}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {post.isFeaturedSync && (
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Featured #1
                              </span>
                            )}
                            <MoreHorizontal className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                        </div>
                        <div className={`${getAspectClass(post.aspectRatio)} w-full bg-slate-200 relative`}>
                          <img src={firstSlide.imageUrl} alt="" className="w-full h-full object-cover" />
                          {post.slides.length > 1 && (
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px]">
                              1/{post.slides.length}
                            </span>
                          )}
                        </div>
                        {linkUrl && (
                          <div style={{ backgroundColor: bg, color: fg }} className="px-3 py-2 text-[11px] font-semibold flex items-center justify-between">
                            <span className="truncate">{linkLabel}</span>
                            <span>›</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between px-3 pt-2 pb-1 text-slate-700">
                          <div className="flex items-center gap-3">
                            <Heart className="w-4 h-4" />
                            <MessageCircle className="w-4 h-4" />
                            <Send className="w-4 h-4" />
                          </div>
                          {post.slides.length > 1 && (
                            <div className="flex items-center gap-1">
                              {post.slides.map((s, idx) => (
                                <span
                                  key={s.id}
                                  className={`w-1 h-1 rounded-full ${idx === 0 ? "bg-[#0095F6]" : "bg-slate-300"}`}
                                />
                              ))}
                            </div>
                          )}
                          <Bookmark className="w-4 h-4" />
                        </div>
                        {caption && (
                          <p className="px-3 pt-1 text-[11px] text-slate-800 whitespace-pre-line line-clamp-3">
                            <strong className="mr-1">Xplorwing</strong>
                            {parseFormattedText(caption).map((seg, i) =>
                              seg.bold ? <strong key={i} className="font-bold">{seg.text}</strong> : <span key={i}>{seg.text}</span>
                            )}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}
