import "server-only";

import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  mediaAssets,
  notifications,
  postMedia,
  postPlatforms,
  posts,
  publicationAttempts,
  socialConnections,
} from "@/db/schema";
import { getPlatform, type Platform } from "@/lib/platforms";
import { executeTool, extractProviderId, ComposioError, type ToolExecution } from "@/lib/composio";
import { signedObjectUrl } from "@/lib/storage";
import { isComposioConfigured } from "@/lib/env";
import { openToken, sealToken } from "@/lib/token-vault";
import { publishThreadPost, refreshThreadsToken } from "@/lib/threads";
import {
  publishTikTokPhotos,
  publishTikTokVideo,
  refreshTikTokToken,
  tiktokCredentials,
} from "@/lib/tiktok";

export interface PublishOutcome {
  targetId: string;
  platform: string;
  ok: boolean;
  providerRef?: string;
  error?: string;
}

const PUBLIC_URL_PLATFORMS: Platform[] = [
  "instagram",
  "facebook",
  "tiktok",
  "youtube",
  "linkedin",
  "threads",
  "whatsapp",
];

/** First matching string/number for one of `keys`, anywhere in the payload. */
function pickString(data: unknown, keys: string[]): string | null {
  const seen = new Set<unknown>();
  const stack: unknown[] = [data];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    const record = current as Record<string, unknown>;
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value) return value;
      if (typeof value === "number") return String(value);
    }
    for (const value of Object.values(record)) {
      if (value && typeof value === "object") stack.push(value);
    }
  }
  return null;
}

async function rememberConnection(
  connection: typeof socialConnections.$inferSelect,
  patch: Record<string, unknown>,
) {
  await db
    .update(socialConnections)
    .set({ metadata: { ...connection.metadata, ...patch }, updatedAt: new Date() })
    .where(eq(socialConnections.id, connection.id));
}

/** Instagram needs the IG business account id for every publish call. */
async function instagramUserId(
  connection: typeof socialConnections.$inferSelect,
  userId: string,
): Promise<string> {
  const cached = connection.metadata?.igUserId;
  if (typeof cached === "string" && cached) return cached;

  const result = await executeTool("INSTAGRAM_GET_USER_INFO", {
    userId,
    connectedAccountId: connection.composioAccountId,
    args: {},
  });
  if (!result.successful) {
    throw new Error(result.error ?? "Instagram did not report the connected account.");
  }
  const id = pickString(result.data, ["ig_user_id", "user_id", "id"]);
  if (!id) throw new Error("Instagram did not return an account id.");
  await rememberConnection(connection, { igUserId: id });
  return id;
}

async function instagramContainer(params: {
  userId: string;
  connectedAccountId: string | null;
  igUserId: string;
  payload: Record<string, unknown>;
}): Promise<string> {
  const result = await executeTool("INSTAGRAM_CREATE_MEDIA_CONTAINER", {
    userId: params.userId,
    connectedAccountId: params.connectedAccountId,
    args: { ig_user_id: params.igUserId, ...params.payload },
  });
  if (!result.successful) {
    throw new Error(result.error ?? "Instagram did not create the media container.");
  }
  const id = pickString(result.data, ["creation_id", "id"]);
  if (!id) throw new Error("Instagram did not return a creation id.");
  return id;
}

/** Instagram publishing is two steps: build a container, then publish its id. */
async function publishInstagram(params: {
  connection: typeof socialConnections.$inferSelect;
  userId: string;
  caption: string;
  media: Array<{ mimeType: string; url: string }>;
}): Promise<ToolExecution> {
  const { connection, userId, caption, media } = params;
  const igUserId = await instagramUserId(connection, userId);
  const images = media.filter((item) => item.mimeType.startsWith("image/")).slice(0, 10);
  const video = media.find((item) => item.mimeType.startsWith("video/"));
  const base = { userId, connectedAccountId: connection.composioAccountId, igUserId };

  let creationId: string;
  if (video) {
    creationId = await instagramContainer({
      ...base,
      payload: { content_type: "reel", media_type: "REELS", video_url: video.url, caption },
    });
  } else if (images.length > 1) {
    const children: string[] = [];
    for (const image of images) {
      children.push(
        await instagramContainer({
          ...base,
          payload: { content_type: "carousel_item", is_carousel_item: true, image_url: image.url },
        }),
      );
    }
    const carousel = await executeTool("INSTAGRAM_CREATE_CAROUSEL_CONTAINER", {
      userId,
      connectedAccountId: connection.composioAccountId,
      args: { ig_user_id: igUserId, children, caption },
    });
    if (!carousel.successful) {
      throw new Error(carousel.error ?? "Instagram did not create the carousel container.");
    }
    const id = pickString(carousel.data, ["creation_id", "id"]);
    if (!id) throw new Error("Instagram did not return a carousel creation id.");
    creationId = id;
  } else if (images[0]) {
    creationId = await instagramContainer({
      ...base,
      payload: { content_type: "photo", image_url: images[0].url, caption },
    });
  } else {
    throw new Error("Instagram needs an image or a video for this post.");
  }

  return executeTool("INSTAGRAM_CREATE_POST", {
    userId,
    connectedAccountId: connection.composioAccountId,
    args: { ig_user_id: igUserId, creation_id: creationId },
  });
}

/** First object carrying a Cloud API phone number; its id is the phone_number_id. */
function findPhoneNumberId(data: unknown): string | null {
  const seen = new Set<unknown>();
  const stack: unknown[] = [data];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    const record = current as Record<string, unknown>;
    if (
      typeof record.id === "string" &&
      (typeof record.display_phone_number === "string" || typeof record.verified_name === "string")
    ) {
      return record.id;
    }
    for (const value of Object.values(record)) {
      if (value && typeof value === "object") stack.push(value);
    }
  }
  return null;
}

/**
 * WhatsApp sends need the Meta phone_number_id. It can be saved on the account
 * card; otherwise it is discovered from the business account once and cached.
 */
async function whatsappPhoneNumberId(
  connection: typeof socialConnections.$inferSelect,
  userId: string,
): Promise<string> {
  const cached = connection.metadata?.waPhoneNumberId;
  if (typeof cached === "string" && cached) return cached;

  const result = await executeTool("WHATSAPP_GET_PHONE_NUMBERS", {
    userId,
    connectedAccountId: connection.composioAccountId,
    args: {},
  });
  if (!result.successful) {
    throw new Error(result.error ?? "WhatsApp did not list a business phone number for this account.");
  }
  const id = findPhoneNumberId(result.data);
  if (!id) {
    throw new Error(
      "WhatsApp listed no business phone number for this account. Add and verify a number in Meta Business Suite, then retry.",
    );
  }
  await rememberConnection(connection, { waPhoneNumberId: id });
  return id;
}

/** LinkedIn posts require the author URN, which is not on the grant itself. */
async function linkedinAuthor(
  connection: typeof socialConnections.$inferSelect,
  userId: string,
): Promise<string> {
  const cached = connection.metadata?.authorUrn;
  if (typeof cached === "string" && cached) return cached;

  const result = await executeTool("LINKEDIN_GET_MY_INFO", {
    userId,
    connectedAccountId: connection.composioAccountId,
    args: {},
  });
  if (!result.successful) {
    throw new Error(result.error ?? "LinkedIn did not report the connected member.");
  }
  const raw = pickString(result.data, ["author", "urn", "sub", "id"]);
  if (!raw) throw new Error("LinkedIn did not return a member id.");
  const urn = raw.startsWith("urn:li:") ? raw : `urn:li:person:${raw}`;
  await rememberConnection(connection, { authorUrn: urn });
  return urn;
}

/**
 * Facebook publishes as a Page, so every post needs a page_id. Composio's
 * FACEBOOK_CREATE_POST rejects the call without it, so the Page the connected
 * user administers is resolved once and cached on the connection.
 */
async function facebookPageId(
  connection: typeof socialConnections.$inferSelect,
  userId: string,
): Promise<{ pageId: string; pageName: string } | null> {
  const cachedId = connection.metadata?.pageId;
  if (typeof cachedId === "string" && cachedId) {
    const cachedName = connection.metadata?.pageName;
    return { pageId: cachedId, pageName: typeof cachedName === "string" ? cachedName : "" };
  }

  const result = await executeTool("FACEBOOK_GET_USER_PAGES", {
    userId,
    connectedAccountId: connection.composioAccountId,
    args: { fields: "id,name" },
  });
  if (!result.successful) {
    throw new Error(result.error ?? "Facebook did not list the Pages this account manages.");
  }

  const [page] = extractFacebookPages(result.data);
  if (!page) return null;

  await db
    .update(socialConnections)
    .set({
      metadata: { ...connection.metadata, pageId: page.id, pageName: page.name },
      displayName: page.name || connection.displayName,
      updatedAt: new Date(),
    })
    .where(eq(socialConnections.id, connection.id));

  return { pageId: page.id, pageName: page.name };
}

function extractFacebookPages(data: unknown): Array<{ id: string; name: string }> {
  const collected: unknown[] = [];
  const collect = (value: unknown) => {
    if (Array.isArray(value)) collected.push(...value);
  };

  if (Array.isArray(data)) collect(data);
  else if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    collect(record.data);
    collect(record.pages);
    collect(record.items);
    collect(record.result);
    const nested = record.data;
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const inner = nested as Record<string, unknown>;
      collect(inner.data);
      collect(inner.pages);
    }
  }

  return collected
    .map((item) => {
      const record = item as { id?: unknown; name?: unknown } | null;
      if (!record || record.id === undefined || record.id === null) return null;
      return { id: String(record.id), name: typeof record.name === "string" ? record.name : "" };
    })
    .filter((page): page is { id: string; name: string } => page !== null);
}

/**
 * Reads the sealed Threads token for a connection the app authenticated itself,
 * refreshing it when it is close to expiry. Threads only extends tokens that
 * are more than 24 hours old, so a failed refresh is not fatal here: the publish
 * call reports the real provider error instead.
 */
async function threadsAccessToken(
  connection: typeof socialConnections.$inferSelect,
): Promise<{ token: string; userId: string } | null> {
  if (!connection.accessTokenCipher) return null;

  const userId = connection.metadata?.threadsUserId;
  if (typeof userId !== "string" || !userId) {
    throw new Error(
      "The Threads connection has no account id recorded. Reconnect Threads, then retry.",
    );
  }

  let token: string;
  try {
    token = openToken(connection.accessTokenCipher);
  } catch {
    throw new Error(
      "The stored Threads token can no longer be decrypted, which happens after the app secret is rotated. Reconnect Threads, then retry.",
    );
  }

  const expiresAt = connection.tokenExpiresAt?.getTime() ?? 0;
  if (expiresAt && expiresAt - Date.now() < 24 * 60 * 60 * 1000) {
    try {
      const refreshed = await refreshThreadsToken({ accessToken: token });
      token = refreshed.accessToken;
      await db
        .update(socialConnections)
        .set({
          accessTokenCipher: sealToken(refreshed.accessToken),
          tokenExpiresAt: refreshed.expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(socialConnections.id, connection.id));
    } catch {
      // Keep the current token; publishing will surface any real expiry error.
    }
  }

  return { token, userId };
}

/**
 * Reads the sealed TikTok token, refreshing it when the 24-hour access token is
 * near expiry. TikTok rotates the refresh token on every refresh, so both are
 * written back together.
 */
async function tiktokAccessToken(
  connection: typeof socialConnections.$inferSelect,
): Promise<string | null> {
  if (!connection.accessTokenCipher) return null;

  let token: string;
  let refreshToken: string | null = null;
  try {
    token = openToken(connection.accessTokenCipher);
    if (connection.refreshTokenCipher) refreshToken = openToken(connection.refreshTokenCipher);
  } catch {
    throw new Error(
      "The stored TikTok token can no longer be decrypted, which happens after the app secret is rotated. Reconnect TikTok, then retry.",
    );
  }

  const credentials = tiktokCredentials();
  const expiresAt = connection.tokenExpiresAt?.getTime() ?? 0;
  const needsRefresh = !expiresAt || expiresAt - Date.now() < 60 * 60 * 1000;
  if (!needsRefresh || !refreshToken || !credentials) return token;

  const refreshed = await refreshTikTokToken({ refreshToken, credentials });
  await db
    .update(socialConnections)
    .set({
      accessTokenCipher: sealToken(refreshed.accessToken),
      refreshTokenCipher: refreshed.refreshToken
        ? sealToken(refreshed.refreshToken)
        : connection.refreshTokenCipher,
      tokenExpiresAt: refreshed.expiresAt,
      updatedAt: new Date(),
    })
    .where(eq(socialConnections.id, connection.id));
  return refreshed.accessToken;
}

/** The Page post tool changes with the media type. */
function buildFacebookCall(params: {
  pageId: string;
  caption: string;
  title: string;
  media: Array<{ mimeType: string; url: string }>;
}): { tool: string; args: Record<string, unknown> } {
  const image = params.media.find((item) => item.mimeType.startsWith("image/"));
  const video = params.media.find((item) => item.mimeType.startsWith("video/"));

  if (video) {
    return {
      tool: "FACEBOOK_CREATE_VIDEO_POST",
      args: {
        page_id: params.pageId,
        file_url: video.url,
        description: params.caption,
        ...(params.title ? { title: params.title.slice(0, 100) } : {}),
      },
    };
  }
  if (image) {
    return {
      tool: "FACEBOOK_CREATE_PHOTO_POST",
      args: { page_id: params.pageId, url: image.url, message: params.caption },
    };
  }
  return {
    tool: "FACEBOOK_CREATE_POST",
    args: { page_id: params.pageId, message: params.caption, published: true },
  };
}

async function collectMedia(postId: string) {
  const rows = await db
    .select({
      mimeType: mediaAssets.mimeType,
      storageKey: mediaAssets.storageKey,
      driver: mediaAssets.storageDriver,
      url: mediaAssets.storageUrl,
      fileId: mediaAssets.storageFileId,
    })
    .from(postMedia)
    .innerJoin(mediaAssets, eq(postMedia.mediaId, mediaAssets.id))
    .where(eq(postMedia.postId, postId))
    .orderBy(postMedia.position);

  return Promise.all(
    rows.map(async (row) => ({
      mimeType: row.mimeType,
      url: await signedObjectUrl({
        key: row.storageKey,
        driver: row.driver,
        url: row.url,
        fileId: row.fileId,
      }),
    })),
  );
}

/** Publishes one platform target exactly once. */
export async function publishTarget(targetId: string): Promise<PublishOutcome> {
  const [target] = await db
    .select()
    .from(postPlatforms)
    .where(eq(postPlatforms.id, targetId))
    .limit(1);

  if (!target) {
    return { targetId, platform: "unknown", ok: false, error: "Post target not found." };
  }

  const spec = getPlatform(target.platform);
  if (!spec) {
    return { targetId, platform: target.platform, ok: false, error: "Unsupported platform." };
  }

  const [post] = await db.select().from(posts).where(eq(posts.id, target.postId)).limit(1);
  if (!post) {
    return { targetId, platform: target.platform, ok: false, error: "Post not found." };
  }

  const [connection] = target.connectionId
    ? await db
        .select()
        .from(socialConnections)
        .where(eq(socialConnections.id, target.connectionId))
        .limit(1)
    : [];

  const fail = async (message: string): Promise<PublishOutcome> => {
    await db
      .update(postPlatforms)
      .set({ status: "failed", error: message, updatedAt: new Date() })
      .where(eq(postPlatforms.id, target.id));
    await db.insert(publicationAttempts).values({
      postPlatformId: target.id,
      attempt: 1,
      status: "failed",
      error: message,
    });
    await db.insert(notifications).values({
      workspaceId: post.workspaceId,
      userId: post.authorId,
      type: "publish_failed",
      title: `${spec.label} publish failed`,
      body: message,
      href: "/dashboard/publisher",
    });
    await db.insert(activityLogs).values({
      workspaceId: post.workspaceId,
      actorId: post.authorId,
      type: "publish_failed",
      message: `Could not publish to ${spec.label}: ${message}`,
    });
    return { targetId, platform: target.platform, ok: false, error: message };
  };

  if (spec.capabilities.publish === "unsupported") {
    return fail(`${spec.label} publishing is not available through a supported API.`);
  }
  if (!connection || connection.status !== "active") {
    return fail(
      `No active ${spec.label} connection. Reconnect the account before publishing, then retry from the calendar.`,
    );
  }
  // Threads and TikTok grants this app holds itself publish straight to the
  // provider; every other network still needs Composio to reach it.
  const nativeGrant =
    (spec.key === "threads" || spec.key === "tiktok") && Boolean(connection.accessTokenCipher);
  if (!isComposioConfigured && !nativeGrant) {
    return fail(
      "Composio is not configured (COMPOSIO_API_KEY missing), so nothing was sent to the provider.",
    );
  }

  const media = await collectMedia(post.id);
  if (PUBLIC_URL_PLATFORMS.includes(spec.key) && media.length > 0) {
    const needsPublic = media.some((item) => item.url.includes("localhost") || item.url.includes("127.0.0.1"));
    if (needsPublic) {
      return fail(
        "Media is served from localhost, which the provider cannot fetch. Configure ImageKit or set a public app URL, then retry.",
      );
    }
  }
  if (["instagram", "tiktok", "youtube"].includes(spec.key) && media.length === 0) {
    return fail(`${spec.label} requires a media attachment for this post type.`);
  }

  const caption = target.caption || post.content;
  const userId = connection.composioUserId ?? post.authorId;
  const connectedAccountId = connection.composioAccountId;
  const image = media.find((item) => item.mimeType.startsWith("image/"));
  const video = media.find((item) => item.mimeType.startsWith("video/"));

  let result: ToolExecution;
  try {
    switch (spec.key) {
      case "facebook": {
        const page = await facebookPageId(connection, userId);
        if (!page) {
          return fail(
            "The connected Facebook account does not administer a Page. Connect an account with a Page admin role, then retry.",
          );
        }
        const call = buildFacebookCall({ pageId: page.pageId, caption, title: post.title, media });
        result = await executeTool(call.tool, { userId, connectedAccountId, args: call.args });
        break;
      }
      case "instagram": {
        result = await publishInstagram({ connection, userId, caption, media });
        break;
      }
      case "threads": {
        const native = await threadsAccessToken(connection);
        if (native) {
          const published = await publishThreadPost({
            userId: native.userId,
            accessToken: native.token,
            caption,
            ...(video ? { videoUrl: video.url } : image ? { imageUrl: image.url } : {}),
          });
          result = { successful: true, data: published, error: null, raw: published };
          break;
        }
        result = await executeTool("THREADS_CREATE_AND_SHARE_POST", {
          userId,
          connectedAccountId,
          args: {
            media_type: video ? "VIDEO" : image ? "IMAGE" : "TEXT",
            text: caption,
            user_id: "me",
            ...(video ? { video_url: video.url } : image ? { image_url: image.url } : {}),
          },
        });
        break;
      }
      case "linkedin": {
        if (media.length > 0) {
          return fail(
            "The LinkedIn tool connected to this workspace publishes text only, so the media was not attached. Remove the media to publish text, then retry.",
          );
        }
        const author = await linkedinAuthor(connection, userId);
        result = await executeTool("LINKEDIN_CREATE_LINKED_IN_POST", {
          userId,
          connectedAccountId,
          args: { author, commentary: caption, visibility: "PUBLIC" },
        });
        break;
      }
      case "tiktok": {
        const native = await tiktokAccessToken(connection);
        if (native) {
          // Content Posting API: PULL_FROM_URL, so a public media URL is enough.
          if (video) {
            const published = await publishTikTokVideo({
              accessToken: native,
              caption,
              videoUrl: video.url,
            });
            result = { successful: true, data: published, error: null, raw: published };
          } else if (media.length > 0) {
            const images = media.filter((item) => item.mimeType.startsWith("image/")).slice(0, 35);
            if (images.length === 0) {
              return fail(
                "TikTok accepts video or JPG/JPEG/WEBP photos, so the attached files were not sent.",
              );
            }
            const published = await publishTikTokPhotos({
              accessToken: native,
              caption,
              imageUrls: images.map((item) => item.url),
            });
            result = { successful: true, data: published, error: null, raw: published };
          } else {
            return fail("TikTok needs a video or photos for this post.");
          }
          break;
        }
        // Composio's Content Posting tools pull the asset from a public URL, so a
        // signed media URL is enough — no direct file upload step is needed.
        if (video) {
          result = await executeTool("TIKTOK_PUBLISH_VIDEO", {
            userId,
            connectedAccountId,
            args: {
              video_url: video.url,
              caption: caption.slice(0, 2200),
              privacy_level: "PUBLIC_TO_EVERYONE",
            },
          });
        } else if (media.length > 0) {
          const images = media
            .filter((item) => item.mimeType.startsWith("image/"))
            .slice(0, 35);
          if (images.length === 0) {
            return fail(
              "TikTok accepts video or JPG/JPEG/WEBP photos, so the attached files were not sent.",
            );
          }
          result = await executeTool("TIKTOK_POST_PHOTO", {
            userId,
            connectedAccountId,
            args: {
              photo_images: images.map((item) => item.url),
              photo_cover_index: 0,
              post_mode: "DIRECT_POST",
              title: (post.title || caption.split("\n")[0] || "New post").slice(0, 90),
              description: caption.slice(0, 4000),
              privacy_level: "PUBLIC_TO_EVERYONE",
            },
          });
        } else {
          return fail("TikTok needs a video or photos for this post.");
        }
        break;
      }
      case "whatsapp": {
        // WhatsApp has no feed: a publish is a Cloud API message to one recipient.
        // The recipient (and an optional approved template) is saved per account.
        const meta = connection.metadata ?? {};
        const recipient = typeof meta.waRecipient === "string" ? meta.waRecipient : "";
        if (!recipient) {
          return fail(
            "WhatsApp needs a recipient number. Open Accounts, open Message settings on the WhatsApp card and save one, then retry.",
          );
        }
        const phoneNumberId =
          typeof meta.waPhoneNumberId === "string" && meta.waPhoneNumberId
            ? meta.waPhoneNumberId
            : await whatsappPhoneNumberId(connection, userId);
        const templateName = typeof meta.waTemplateName === "string" ? meta.waTemplateName : "";
        const templateLanguage =
          typeof meta.waTemplateLanguage === "string" && meta.waTemplateLanguage
            ? meta.waTemplateLanguage
            : "en_US";

        if (templateName) {
          // Only template messages are allowed outside the 24-hour session window.
          result = await executeTool("WHATSAPP_SEND_MARKETING_MESSAGE", {
            userId,
            connectedAccountId,
            args: {
              phone_number_id: phoneNumberId,
              messaging_product: "whatsapp",
              recipient_type: "individual",
              type: "template",
              to: recipient,
              template: { name: templateName, language: { code: templateLanguage } },
            },
          });
        } else if (media[0]) {
          result = await executeTool("WHATSAPP_SEND_MEDIA", {
            userId,
            connectedAccountId,
            args: {
              phone_number_id: phoneNumberId,
              media_type: media[0].mimeType.startsWith("video/") ? "video" : "image",
              to_number: recipient,
              link: media[0].url,
              ...(caption ? { caption: caption.slice(0, 1024) } : {}),
            },
          });
        } else {
          result = await executeTool("WHATSAPP_SEND_MESSAGE", {
            userId,
            connectedAccountId,
            args: {
              phone_number_id: phoneNumberId,
              to_number: recipient,
              text: caption.slice(0, 4096),
            },
          });
        }
        break;
      }
      case "youtube": {
        result = {
          successful: false,
          data: null,
          raw: null,
          error:
            "The YouTube upload tool requires a video file it can read; media URLs are not accepted. Upload the file to the provider first.",
        };
        break;
      }
      default: {
        result = {
          successful: false,
          data: null,
          raw: null,
          error: `${spec.label} publishing is not implemented.`,
        };
      }
    }
  } catch (error) {
    const message =
      error instanceof ComposioError
        ? error.message
        : error instanceof Error
          ? error.message
          : "The provider request failed.";
    return fail(message);
  }

  if (!result.successful) {
    return fail(result.error ?? "The provider did not confirm the publish.");
  }

  const providerRef = extractProviderId(result.data);
  const permalink =
    (result.data as { permalink?: string; url?: string } | null)?.permalink ??
    (result.data as { url?: string } | null)?.url ??
    null;

  await db
    .update(postPlatforms)
    .set({
      status: "published",
      error: null,
      externalPostId: providerRef,
      permalink,
      publishedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(postPlatforms.id, target.id));

  await db.insert(publicationAttempts).values({
    postPlatformId: target.id,
    attempt: 1,
    status: "success",
    providerRef,
  });

  await db.insert(activityLogs).values({
    workspaceId: post.workspaceId,
    actorId: post.authorId,
    type: "published",
    message: `Published to ${spec.label}${providerRef ? ` (${providerRef})` : ""}.`,
    metadata: { platform: spec.key },
  });

  return { targetId, platform: target.platform, ok: true, providerRef: providerRef ?? undefined };
}

/** Recomputes the parent post status from its targets. */
export async function reconcilePostStatus(postId: string) {
  const targets = await db
    .select({ status: postPlatforms.status })
    .from(postPlatforms)
    .where(eq(postPlatforms.postId, postId));

  if (targets.length === 0) return;
  const statuses = targets.map((target) => target.status);
  const published = statuses.filter((status) => status === "published").length;
  const failed = statuses.filter((status) => status === "failed").length;
  const pending = statuses.filter((status) => status === "scheduled" || status === "publishing").length;

  let next: string;
  if (published === statuses.length) next = "published";
  else if (published > 0 && failed + pending === 0) next = "partial";
  else if (published > 0) next = "partial";
  else if (failed > 0 && pending === 0) next = "failed";
  else if (pending > 0) next = "scheduled";
  else next = "draft";

  await db.update(posts).set({ status: next, updatedAt: new Date() }).where(eq(posts.id, postId));
}

/** Claims and publishes every target that is due for this workspace. */
export async function dispatchDuePublications(workspaceId: string) {
  const now = new Date();
  const due = await db
    .select({ id: postPlatforms.id })
    .from(postPlatforms)
    .innerJoin(posts, eq(postPlatforms.postId, posts.id))
    .where(
      and(
        eq(posts.workspaceId, workspaceId),
        eq(postPlatforms.status, "scheduled"),
        lte(posts.scheduledAt, now),
        inArray(posts.status, ["scheduled", "partial"]),
      ),
    )
    .limit(25);

  const outcomes: PublishOutcome[] = [];
  for (const target of due) {
    // Atomic claim prevents double publishing if two workers race.
    const claimed = await db.execute(sql`
      update ${postPlatforms}
      set status = 'publishing', updated_at = now()
      where id = ${target.id} and status = 'scheduled'
      returning id
    `);
    const rows = claimedRows(claimed);
    if (rows.length === 0) continue;

    const outcome = await publishTarget(target.id);
    outcomes.push(outcome);
    const [row] = await db
      .select({ postId: postPlatforms.postId })
      .from(postPlatforms)
      .where(eq(postPlatforms.id, target.id))
      .limit(1);
    if (row) await reconcilePostStatus(row.postId);
  }

  return {
    claimed: due.length,
    published: outcomes.filter((outcome) => outcome.ok).length,
    failed: outcomes.filter((outcome) => !outcome.ok).length,
    outcomes,
  };
}

/**
 * Publishes every queued target of a single post. Scheduled posts are only
 * sent once their time has arrived, so an Inngest event left behind by a
 * reschedule cannot publish early. Pass `force` for an explicit retry/replay.
 */
/**
 * Drizzle's postgres-js driver returns the row array directly; other drivers
 * wrap rows in `{ rows }`. Reading only one shape makes a successful atomic
 * claim look like a no-op, so the target stays `publishing` and never sends.
 */
function claimedRows(result: unknown): Array<{ id?: string }> {
  if (Array.isArray(result)) return result as Array<{ id?: string }>;
  const rows = (result as { rows?: unknown[] } | null)?.rows;
  return Array.isArray(rows) ? (rows as Array<{ id?: string }>) : [];
}

export async function publishQueuedPost(postId: string, options?: { force?: boolean }) {
  const [post] = await db
    .select({ scheduledAt: posts.scheduledAt })
    .from(posts)
    .where(eq(posts.id, postId))
    .limit(1);

  if (!post) return { published: 0, failed: 0, outcomes: [], skipped: true };

  // Inngest may deliver a scheduled event after the user moved the post later.
  // Waiting here keeps that stale event a harmless no-op.
  if (!options?.force && post.scheduledAt && post.scheduledAt.getTime() > Date.now() + 5_000) {
    return { published: 0, failed: 0, outcomes: [], skipped: true };
  }

  const due = await db
    .select({ id: postPlatforms.id })
    .from(postPlatforms)
    .where(and(eq(postPlatforms.postId, postId), eq(postPlatforms.status, "scheduled")));

  const outcomes: PublishOutcome[] = [];
  for (const target of due) {
    const claimed = await db.execute(sql`
      update ${postPlatforms}
      set status = 'publishing', updated_at = now()
      where id = ${target.id} and status = 'scheduled'
      returning id
    `);
    const rows = claimedRows(claimed);
    if (rows.length === 0) continue;
    outcomes.push(await publishTarget(target.id));
  }

  await reconcilePostStatus(postId);
  return {
    published: outcomes.filter((outcome) => outcome.ok).length,
    failed: outcomes.filter((outcome) => !outcome.ok).length,
    outcomes,
    skipped: false,
  };
}

/**
 * Global sweep used by the scheduled dispatcher. Targets left in `publishing`
 * by a crashed run are recovered after 15 minutes; the atomic claim keeps the
 * normal path exactly-once.
 */
export async function dispatchAllDue(limit = 200) {
  await db.execute(sql`
    update ${postPlatforms}
    set status = 'scheduled', updated_at = now()
    where status = 'publishing' and updated_at < now() - interval '15 minutes'
  `);

  const due = await db
    .select({ id: postPlatforms.id, postId: postPlatforms.postId })
    .from(postPlatforms)
    .innerJoin(posts, eq(postPlatforms.postId, posts.id))
    .where(
      and(
        eq(postPlatforms.status, "scheduled"),
        lte(posts.scheduledAt, new Date()),
        inArray(posts.status, ["scheduled", "partial"]),
      ),
    )
    .limit(limit);

  const postIds = [...new Set(due.map((row) => row.postId))];
  let published = 0;
  let failed = 0;

  for (const postId of postIds) {
    const claimed = await db.execute(sql`
      update ${postPlatforms}
      set status = 'publishing', updated_at = now()
      where post_id = ${postId} and status = 'scheduled'
      returning id
    `);
    const rows = claimedRows(claimed);
    for (const row of rows) {
      const id = (row as { id: string }).id;
      const outcome = await publishTarget(id);
      if (outcome.ok) published += 1;
      else failed += 1;
    }
    await reconcilePostStatus(postId);
  }

  return { posts: postIds.length, published, failed };
}

/** Puts a post back in the queue so Inngest can replay it. */
export async function markPostScheduled(postId: string) {
  await db.update(posts).set({ status: "scheduled", updatedAt: new Date() }).where(eq(posts.id, postId));
  await db
    .update(postPlatforms)
    .set({ status: "scheduled", error: null, updatedAt: new Date() })
    .where(and(eq(postPlatforms.postId, postId), inArray(postPlatforms.status, ["draft", "failed"])));
}
