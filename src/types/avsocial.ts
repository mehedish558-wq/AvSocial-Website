export type BadgeType = 'BLUE' | 'GOLD';

export interface AppUser {
  uid: string;
  name: string;
  handle: string;
  email: string;
  phone?: string;
  date_of_birth?: string;
  role: string;
  avatar_type: string;
  cover_type: string;
  avatar_path?: string | null;
  cover_path?: string | null;
  bio?: string;
  location?: string;
  website?: string;
  gender?: string;
  is_banned: boolean;
  ban_reason?: string;
  is_chat_banned?: boolean;
  is_call_banned?: boolean;
  verification_badge?: boolean;
  is_verified?: boolean;
  badge_type?: BadgeType | string;
  is_public?: boolean;
  allow_message_requests?: boolean;
  allow_story_sharing?: boolean;
  notification_settings?: Record<string, boolean>;
  registered_at?: number;
}

export interface PageGroupSummary {
  id: string;
  name: string;
  handle?: string;
  type: 'PAGE' | 'GROUP' | string;
  category?: string;
  privacy?: 'PUBLIC' | 'PRIVATE' | string;
  description?: string;
  rules?: string;
  location?: string;
  website?: string;
  avatar_url?: string;
  cover_url?: string;
  avatar_type?: string;
  avatar_path?: string | null;
  cover_type?: string;
  cover_path?: string | null;
  creator_uid?: string;
  owner_handle?: string;
  admin_handle?: string;
  is_verified?: boolean;
  badge_type?: BadgeType | string;
  is_suspended?: boolean;
  suspended_reason?: string;
  followers?: number;
  members?: number;
  members_count?: number;
  followers_count?: number;
  created_at?: string;
}

export interface GroupJoinRequestItem {
  id: string;
  group_id: string;
  requester_handle: string;
  requester_uid?: string;
  status: string;
  message?: string;
  created_at?: string;
}

export interface GroupMemberItem {
  page_group_id: string;
  user_handle: string;
  role?: string;
  created_at?: string;
}

export interface WalletSummary {
  user_handle: string;
  withdrawable_credits: number;
  withdrawable_usd: number;
  withdrawable_bdt: number;
  total_credits: number;
  credits_per_dollar: number;
  usd_to_bdt: number;
}

export interface SystemAnnouncement {
  id: string;
  title: string;
  message: string;
  action_url: string;
  is_popup_modal: boolean;
  is_active: boolean;
}

export interface AppSettings {
  maintenance_mode: boolean;
  maintenance_msg: string;
  registration_enabled: boolean;
  kill_post_uploads: boolean;
  kill_withdrawals: boolean;
  kill_signups: boolean;
  kill_reels_upload: boolean;
  enable_stories: boolean;
  enable_reels: boolean;
  enable_calls: boolean;
  enable_live_streaming: boolean;
  enable_chat: boolean;
  enable_monetization: boolean;
  usd_to_bdt: number;
  credits_per_dollar: number;
  privacy_url: string;
  terms_url: string;
  announcement_text: string;
  announcement_active: boolean;
}

export interface WebsiteSettings {
  id: string;
  site_title: string;
  meta_description: string;
  support_email: string;
  privacy_policy: string;
  terms_of_service: string;
  updated_at?: string;
}

export interface RemoteConfigState {
  app: AppSettings;
  website: WebsiteSettings;
  announcements: SystemAnnouncement[];
}

export type PostReactionCode = 'LIKE' | 'LOVE' | 'CARE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

export interface PostItem {
  id: number;
  remoteId: string;
  username: string;
  userHandle: string;
  userAvatarType: string;
  userAvatarPath?: string | null;
  actionText: string;
  postImageRes: string;
  storagePath?: string | null;
  thumbnailPath?: string | null;
  caption: string;
  likesCount: number;
  isLiked: boolean;
  userReaction: PostReactionCode | null;
  reactionSummary: string;
  isSaved: boolean;
  isReposted: boolean;
  repostsCount: number;
  commentsCount: number;
  isPublic: boolean;
  isReelPost: boolean;
  timeAgo: string;
  timestamp: number;
  mimeType?: string | null;
  groupId: string;
  audience: string;
  bgStyle: string;
  isPinned: boolean;
  isPinnedInGroup?: boolean;
  isFeatured: boolean;
  commentsLocked: boolean;
}

export interface CommentItem {
  id: number;
  remoteId: string;
  postId: number;
  parentId: number;
  username: string;
  userAvatarType: string;
  userAvatarPath?: string | null;
  text: string;
  likesCount: number;
  timeAgo: string;
  timestamp: number;
}

export interface StoryItem {
  remoteId: string;
  username: string;
  userAvatarType: string;
  userAvatarPath?: string | null;
  imageRes: string;
  storagePath?: string | null;
  caption: string;
  timestamp: number;
  expiresAt?: string | null;
  mediaType: string;
  mimeType?: string | null;
  visibility: string;
  isArchived: boolean;
}

export interface ReelItem {
  id: number;
  remoteId: string;
  author: string;
  handle: string;
  avatarType: string;
  userAvatarPath?: string | null;
  caption: string;
  music: string;
  audioUrl: string;
  imageRes: string;
  videoUrl: string;
  storagePath?: string | null;
  thumbnailPath?: string | null;
  effectName?: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  durationSecs: number;
  isLiked: boolean;
  userReaction: PostReactionCode | null;
  reactionSummary: string;
  isSaved: boolean;
  isReposted: boolean;
  isPublic: boolean;
  isFeatured: boolean;
  isAudioMuted: boolean;
  commentsLocked: boolean;
  timestamp: number;
  mimeType?: string | null;
  /** True when synthesized from a video post via ReelFeedDeduplicator */
  isVideoPostFallback?: boolean;
}

export interface NotificationItem {
  id: number;
  username: string;
  recipientHandle: string;
  actorHandle: string;
  avatarType: string;
  avatarPath?: string | null;
  actionText: string;
  timeAgo: string;
  isRead: boolean;
  timestamp: number;
  notificationType: string;
  postId: number;
  groupId: string;
}

export interface BlockedUserItem {
  id: string;
  blockerId: string;
  blockedId: string;
  blockType: string;
  targetHandle: string;
  targetName: string;
  targetAvatar?: string | null;
}

export type VanishModeKey = 'OFF' | 'INSTANT' | '1_HOUR' | '24_HOURS' | '7_DAYS' | '1_MONTH';

export interface ChatMessageItem {
  remoteId: string;
  roomId: string;
  senderName: string;
  senderHandle: string;
  receiverHandle: string;
  senderAvatar: string;
  senderAvatarPath?: string | null;
  messageText: string;
  originalText: string;
  isTranslated: boolean;
  translationLang: string;
  mediaUrl?: string | null;
  storagePath?: string | null;
  mediaType: 'text' | 'image' | 'video' | 'audio' | string;
  audioDurationSec: number;
  isFromMe: boolean;
  isRead: boolean;
  reactions: string;
  time: string;
  timestamp: number;
}

export interface ChatConversationSummary {
  roomId: string;
  partnerHandle: string;
  partnerName: string;
  partnerAvatar?: string | null;
  partnerVerified?: boolean;
  partnerBadgeType?: string | null;
  partnerOnline?: boolean;
  partnerLastSeenLabel?: string;
  lastMessageText: string;
  lastMessageTime: string;
  lastTimestamp: number;
  unreadCount: number;
}

export interface LiveStreamItem {
  id: string;
  hostId: string;
  hostHandle: string;
  hostName: string;
  hostAvatarPath?: string | null;
  pageId?: string | null;
  title: string;
  agoraChannel: string;
  viewersCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface LiveCommentItem {
  id: string;
  streamId: string;
  authorHandle: string;
  authorName: string;
  authorAvatar?: string | null;
  message: string;
  createdAt: string;
}

export type CallType = 'VOICE' | 'VIDEO';
export type CallSignalStatus = 'OFFERING' | 'ANSWERED' | 'DECLINED' | 'ENDED';

export interface CallSignalItem {
  id: string;
  callerHandle: string;
  callerName: string;
  callerAvatar?: string | null;
  receiverHandle: string;
  callType: CallType;
  status: CallSignalStatus;
  sdp: string;
  timestamp: number;
}

export interface ModerationReportItem {
  id: string;
  contentType: string;
  contentId: string;
  contentPreview: string;
  targetHandle: string;
  targetUid: string;
  reporterHandle: string;
  reason: string;
  details: string;
  status: string;
  reportCount: number;
  createdAt: number;
  reviewedBy: string;
  resolvedAt: number;
}

export interface ModerationWarningItem {
  id: string;
  userId: string;
  userHandle: string;
  reason: string;
  warnedBy: string;
  contentType: string;
  contentId: string;
  reportId: string;
  status: string;
  createdAt: number;
  removedBy: string;
  removedAt: number;
}

export interface ModerationActivityItem {
  id: string;
  actorHandle: string;
  action: string;
  targetHandle: string;
  targetType: string;
  contentId: string;
  reportId: string;
  reason: string;
  createdAt: number;
}

export interface AiModerationLogItem {
  id: string;
  contentType: string;
  contentId: string;
  userId: string;
  userHandle: string;
  status: string;
  nsfwScore: number;
  violenceScore: number;
  hateScore: number;
  flaggedLabels: string[];
  createdAt: number;
}




