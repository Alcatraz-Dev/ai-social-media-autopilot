
export const PLATFORMS = [
  "instagram",
  "facebook",
  "tiktok",
  "youtube",
  "linkedin",
  "threads",
  "whatsapp",
] as const;

export type Platform = (typeof PLATFORMS)[number];

/**
 * What we have actually verified about a platform. "requires-approval" means the
 * provider gates the capability behind an app review, a business account or a
 * paid tier; the UI disables the action and explains why instead of faking it.
 */
export type CapabilityState = "supported" | "requires-approval" | "unsupported";

export interface PlatformCapabilities {
  publish: CapabilityState;
  readComments: CapabilityState;
  reply: CapabilityState;
  like: CapabilityState;
  webhooks: CapabilityState;
}

export interface PlatformLimits {
  caption: number;
  hashtags: number;
  maxImages: number;
  maxVideoSeconds: number;
  aspectRatios: string[];
  imageTypes: string[];
  videoTypes: string[];
}

export interface PlatformSpec {
  key: Platform;
  label: string;
  organization: string;
  /** Official app mark, served from /public/platforms (Composio logo set). */
  logo: string;
  accent: string;
  tagline: string;
  accountRequirements: string[];
  limits: PlatformLimits;
  capabilities: PlatformCapabilities;
  /** Composio action slugs. These are configuration, not guarantees: the runtime
   *  uses the provider response to decide whether an action really happened. */
  actions: {
    publish: string;
    listComments: string | null;
    reply: string | null;
    like: string | null;
  };
  notes: string[];
  preview: {
    kind: "photo" | "video" | "document" | "thread";
    truncateAt: number;
    showHandle: boolean;
  };
}

export const PLATFORM_SPECS: Record<Platform, PlatformSpec> = {
  instagram: {
    key: "instagram",
    label: "Instagram",
    organization: "Meta",
    logo: "/platforms/instagram.svg",
    accent: "#c13584",
    tagline: "Feed posts, carousels and Reels",
    accountRequirements: [
      "Instagram Business or Creator account",
      "Linked to a Facebook Page you manage",
      "Instagram Graph API permissions granted during connect",
    ],
    limits: {
      caption: 2200,
      hashtags: 30,
      maxImages: 10,
      maxVideoSeconds: 900,
      aspectRatios: ["1:1", "4:5", "1.91:1", "9:16"],
      imageTypes: ["image/jpeg", "image/png"],
      videoTypes: ["video/mp4", "video/quicktime"],
    },
    capabilities: {
      publish: "supported",
      readComments: "requires-approval",
      reply: "requires-approval",
      like: "unsupported",
      webhooks: "requires-approval",
    },
    actions: {
      publish: "INSTAGRAM_CREATE_POST",
      listComments: "INSTAGRAM_GET_POST_COMMENTS",
      reply: "INSTAGRAM_REPLY_TO_COMMENT",
      like: null,
    },
    notes: [
      "Instagram does not expose a public API to like a comment, so auto-like is disabled for this platform by design.",
      "Comment access requires the instagram_basic, instagram_manage_comments and pages_read_engagement scopes, which Meta reviews per app.",
      "Publishing needs a public image or video URL and can take up to a minute to finish processing.",
    ],
    preview: { kind: "photo", truncateAt: 125, showHandle: true },
  },
  facebook: {
    key: "facebook",
    label: "Facebook Pages",
    organization: "Meta",
    logo: "/platforms/facebook.svg",
    accent: "#1877f2",
    tagline: "Page posts, photos, links and video",
    accountRequirements: [
      "A Facebook Page with an admin role",
      "pages_manage_posts and pages_read_engagement permissions",
      "pages_manage_engagement for replies and likes",
    ],
    limits: {
      caption: 63206,
      hashtags: 30,
      maxImages: 10,
      maxVideoSeconds: 14400,
      aspectRatios: ["1.91:1", "1:1", "4:5", "9:16"],
      imageTypes: ["image/jpeg", "image/png", "image/webp"],
      videoTypes: ["video/mp4", "video/quicktime"],
    },
    capabilities: {
      publish: "supported",
      readComments: "supported",
      reply: "supported",
      like: "supported",
      webhooks: "requires-approval",
    },
    actions: {
      publish: "FACEBOOK_CREATE_POST",
      listComments: "FACEBOOK_GET_POST_COMMENTS",
      reply: "FACEBOOK_REPLY_TO_COMMENT",
      like: "FACEBOOK_LIKE_COMMENT",
    },
    notes: [
      "Page comments can only be read and moderated for Pages the connected user administers.",
      "Webhook delivery requires configuring the Meta app's callback URL and verification token.",
    ],
    preview: { kind: "photo", truncateAt: 220, showHandle: true },
  },
  tiktok: {
    key: "tiktok",
    label: "TikTok",
    organization: "ByteDance",
    logo: "/platforms/tiktok.svg",
    accent: "#111111",
    tagline: "Short-form video posts",
    accountRequirements: [
      "TikTok for Developers app with Content Posting API access",
      "Direct Post requires an audited app; otherwise posts land in the inbox as drafts",
      "video.publish scope granted by the creator",
    ],
    limits: {
      caption: 2200,
      hashtags: 30,
      maxImages: 35,
      maxVideoSeconds: 600,
      aspectRatios: ["9:16"],
      imageTypes: ["image/jpeg", "image/png", "image/webp"],
      videoTypes: ["video/mp4", "video/quicktime", "video/webm"],
    },
    capabilities: {
      publish: "requires-approval",
      readComments: "requires-approval",
      reply: "requires-approval",
      like: "unsupported",
      webhooks: "unsupported",
    },
    actions: {
      publish: "TIKTOK_PUBLISH_VIDEO",
      listComments: "TIKTOK_LIST_COMMENTS",
      reply: "TIKTOK_REPLY_TO_COMMENT",
      like: null,
    },
    notes: [
      "Direct Post is only available to audited apps; unaudited apps can only upload to the creator's inbox.",
      "Comment listing needs the Comment API, which TikTok grants separately and only for approved apps.",
      "TikTok has no comment-like endpoint in its public API.",
    ],
    preview: { kind: "video", truncateAt: 100, showHandle: true },
  },
  youtube: {
    key: "youtube",
    label: "YouTube",
    organization: "Google",
    logo: "/platforms/youtube.svg",
    accent: "#ff0033",
    tagline: "Video uploads and community comments",
    accountRequirements: [
      "Google Cloud project with YouTube Data API v3 enabled",
      "OAuth verification for uploads beyond test users",
      "youtube.upload and youtube.force-ssl scopes",
    ],
    limits: {
      caption: 5000,
      hashtags: 15,
      maxImages: 1,
      maxVideoSeconds: 43200,
      aspectRatios: ["16:9", "9:16", "1:1"],
      imageTypes: ["image/jpeg", "image/png"],
      videoTypes: ["video/mp4", "video/quicktime", "video/webm"],
    },
    capabilities: {
      publish: "requires-approval",
      readComments: "supported",
      reply: "supported",
      like: "unsupported",
      webhooks: "requires-approval",
    },
    actions: {
      publish: "YOUTUBE_UPLOAD_VIDEO",
      listComments: "YOUTUBE_LIST_COMMENT_THREADS",
      reply: "YOUTUBE_REPLY_TO_COMMENT",
      like: null,
    },
    notes: [
      "Each upload costs 1600 of the 10,000 daily quota units, so bulk scheduling is quota-bound.",
      "Unverified OAuth clients can only upload private videos and are limited to test users.",
      "Comment likes are not exposed through the Data API; only moderation and replies are.",
    ],
    preview: { kind: "video", truncateAt: 100, showHandle: true },
  },
  linkedin: {
    key: "linkedin",
    label: "LinkedIn",
    organization: "Microsoft",
    logo: "/platforms/linkedin.svg",
    accent: "#0a66c2",
    tagline: "Member and organization page posts",
    accountRequirements: [
      "LinkedIn app with the Share on LinkedIn product approved",
      "w_member_social for member posts, w_organization_social for pages",
      "Community Management API for comment access (partner program)",
    ],
    limits: {
      caption: 3000,
      hashtags: 30,
      maxImages: 20,
      maxVideoSeconds: 1800,
      aspectRatios: ["1.91:1", "1:1", "4:5", "9:16"],
      imageTypes: ["image/jpeg", "image/png"],
      videoTypes: ["video/mp4"],
    },
    capabilities: {
      publish: "requires-approval",
      readComments: "requires-approval",
      reply: "requires-approval",
      like: "unsupported",
      webhooks: "unsupported",
    },
    actions: {
      publish: "LINKEDIN_CREATE_LINKED_IN_POST",
      listComments: "LINKEDIN_LIST_POST_COMMENTS",
      reply: "LINKEDIN_REPLY_TO_COMMENT",
      like: null,
    },
    notes: [
      "Posting needs the app to be approved for a share product; personal accounts work before page posting does.",
      "Comment read and reply endpoints belong to the Community Management API, which requires partner approval.",
      "LinkedIn exposes no API to like a comment.",
    ],
    preview: { kind: "document", truncateAt: 210, showHandle: true },
  },
  threads: {
    key: "threads",
    label: "Threads",
    organization: "Meta",
    logo: "/platforms/threads.svg",
    accent: "#000000",
    tagline: "Text-first posts and replies",
    accountRequirements: [
      "Threads API access through a Meta app",
      "threads_basic and threads_content_publish scopes",
      "threads_manage_replies to answer replies on your own posts",
    ],
    limits: {
      caption: 500,
      hashtags: 1,
      maxImages: 20,
      maxVideoSeconds: 300,
      aspectRatios: ["1:1", "4:5", "9:16"],
      imageTypes: ["image/jpeg", "image/png", "image/webp"],
      videoTypes: ["video/mp4", "video/quicktime"],
    },
    capabilities: {
      publish: "supported",
      readComments: "requires-approval",
      reply: "supported",
      like: "unsupported",
      webhooks: "requires-approval",
    },
    actions: {
      publish: "THREADS_CREATE_AND_SHARE_POST",
      listComments: "THREADS_LIST_REPLIES",
      reply: "THREADS_REPLY_TO_POST",
      like: null,
    },
    notes: [
      "Threads caps posts at 500 characters and one topic tag.",
      "Only one hashtag/topic tag is allowed per post, so hashtag generation is limited to 1.",
      "Replies are published as new posts with reply_to_id; there is no comment-like endpoint.",
    ],
    preview: { kind: "thread", truncateAt: 500, showHandle: true },
  },
  whatsapp: {
    key: "whatsapp",
    label: "WhatsApp",
    organization: "Meta",
    logo: "/platforms/whatsapp.svg",
    accent: "#25d366",
    tagline: "Business messages and media to customers",
    accountRequirements: [
      "WhatsApp Business Account (WABA) with a verified display name",
      "A number registered to the Cloud API, identified by its phone_number_id",
      "Recipients who opted in; outbound templates approved by Meta",
    ],
    limits: {
      caption: 4096,
      hashtags: 0,
      maxImages: 1,
      maxVideoSeconds: 90,
      aspectRatios: ["1:1", "4:5", "16:9"],
      imageTypes: ["image/jpeg", "image/png"],
      videoTypes: ["video/mp4", "video/3gpp"],
    },
    capabilities: {
      publish: "requires-approval",
      readComments: "requires-approval",
      reply: "requires-approval",
      like: "unsupported",
      webhooks: "requires-approval",
    },
    actions: {
      publish: "WHATSAPP_SEND_MEDIA",
      listComments: "WHATSAPP_GET_MESSAGE_HISTORY",
      reply: "WHATSAPP_SEND_MESSAGE",
      like: null,
    },
    notes: [
      "WhatsApp has no feed: each publish is a Cloud API message. Save the recipient number under Message settings on the WhatsApp card in Accounts and the post is sent there; the sender's phone_number_id is discovered from the business account.",
      "Outside the 24-hour customer service window, outbound text must use a template Meta has already approved — set the template name and language on the same card.",
      "One media file per message, captions capped at 1024 characters, and hashtags are not a WhatsApp convention.",
    ],
    preview: { kind: "document", truncateAt: 1024, showHandle: true },
  },
};

export const PLATFORM_LIST: PlatformSpec[] = PLATFORMS.map((key) => PLATFORM_SPECS[key]);

/**
 * Composio has no managed OAuth app for these toolkits (their
 * `composio_managed_auth_schemes` is empty), so connecting them needs an OAuth
 * app you own, turned into a custom auth config from its client id and secret.
 * Read from the project's Composio workspace; recheck if Composio adds apps.
 */
export const COMPOSIO_NEEDS_OWN_OAUTH: Platform[] = ["tiktok", "threads"];

export function isPlatform(value: string): value is Platform {
  return (PLATFORMS as readonly string[]).includes(value);
}

export function getPlatform(value: string): PlatformSpec | null {
  return isPlatform(value) ? PLATFORM_SPECS[value] : null;
}

/** Human label for a capability, used by badges and tooltips. */
export function capabilityLabel(state: CapabilityState): string {
  switch (state) {
    case "supported":
      return "Supported";
    case "requires-approval":
      return "Needs approval";
    default:
      return "Not available";
  }
}

/** Platforms where an automatic like is legal and technically possible. */
export function canLikeComments(platform: Platform): boolean {
  return PLATFORM_SPECS[platform].capabilities.like === "supported";
}

/**
 * Validates a caption against the platform's real constraints. Returns blocking
 * problems first, then advisories.
 */
export function validateCaption(platform: Platform, caption: string) {
  const spec = PLATFORM_SPECS[platform];
  const errors: string[] = [];
  const warnings: string[] = [];
  const hashtags = caption.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0;

  if (!caption.trim()) errors.push("Caption is empty.");
  if (caption.length > spec.limits.caption) {
    errors.push(`${caption.length} characters — ${spec.label} allows ${spec.limits.caption}.`);
  }
  if (hashtags > spec.limits.hashtags) {
    errors.push(`${hashtags} hashtags — ${spec.label} allows ${spec.limits.hashtags}.`);
  }
  if (caption.length > spec.preview.truncateAt) {
    warnings.push(`Truncated after ${spec.preview.truncateAt} characters in the feed.`);
  }
  if (spec.preview.kind === "video" && !caption.trim()) {
    warnings.push("Video posts usually need a hook in the first line.");
  }

  return { errors, warnings, hashtags };
}
