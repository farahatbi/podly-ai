export type NavTab =
  | "dashboard"
  | "chat"
  | "projects"
  | "templates"
  | "settings"
  | "help";

export type CaptionStyle =
  | "bold-pop"
  | "minimal-clean"
  | "neon-glow"
  | "karaoke-box";

export type AspectRatio = "9:16" | "1:1" | "16:9";
export type TargetPlatform = "TikTok" | "Instagram Reels" | "YouTube Shorts";

export interface CaptionSegment {
  start: number;
  end: number;
  text: string;
}

export interface ClipItem {
  id: string;
  project_id: string;
  clip_index: number;
  title: string;
  hook_reason: string;
  category: string;
  start_time: number;
  end_time: number;
  duration: number;
  captions_json: CaptionSegment[];
  is_selected: number | boolean;
  hooks_json: string[];
  social_title: string;
  social_description: string;
  hashtags_json: string[];
  video_path?: string | null;
  thumbnail_path?: string | null;
  status: "pending_review" | "rendering" | "completed" | "error";
  created_at: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  source_filename: string;
  source_path: string;
  file_size: number;
  duration_seconds: number;
  media_type: "video" | "audio";
  status:
    | "uploaded"
    | "transcribing"
    | "analyzing"
    | "review_ready"
    | "rendering"
    | "completed"
    | "error";
  progress_message: string;
  processing_time_seconds: number;
  thumbnail_path?: string | null;
  transcript_json?: CaptionSegment[] | null;
  caption_style: CaptionStyle;
  caption_font_size: number;
  aspect_ratio: AspectRatio;
  target_platform: TargetPlatform;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
  clip_count?: number;
  clips?: ClipItem[];
}

export interface ChatMessage {
  id: string;
  project_id?: string | null;
  role: "user" | "assistant" | "system";
  content: string;
  attachment_json?: {
    filename: string;
    file_size: number;
    duration_seconds: number;
    media_type: string;
  } | null;
  action_json?: {
    type?: string;
    instruction?: string;
  } | null;
  created_at: string;
}

export interface DashboardStats {
  total_projects: number;
  clips_generated: number;
  processing_time_seconds: number;
}

export interface SystemStatus {
  ffmpeg_ready: boolean;
  ffmpeg_binary: string | null;
  whisper_configured: boolean;
  whisper_provider: string | null;
  llm_configured: boolean;
  llm_provider: string | null;
  local_whisper_installed: boolean;
  audd_configured: boolean;
}

export interface DiscoveryRecommendation {
  id: string;
  kind: "podcast" | "music";
  title: string;
  creator: string;
  url: string;
  source: string;
  artwork_url?: string;
  preview_url?: string;
  duration_label?: string;
  genre?: string;
  reason?: string;
}

export interface DiscoverMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  action_json?: {
    recommendations?: DiscoveryRecommendation[];
    suggestions?: string[];
    playlist_mood?: string | null;
  } | null;
  created_at: string;
}

export interface DiscoverSession {
  id: string;
  title: string;
  mode: "all" | "music" | "podcast";
  created_at: string;
  updated_at: string;
}

export interface DiscoverFavorite {
  id: string;
  item_key: string;
  kind: "podcast" | "music";
  title: string;
  creator: string;
  url: string;
  source: string;
  artwork_url: string;
  preview_url: string;
  duration_label: string;
  reason: string;
  created_at: string;
}

export interface DiscoverPlaylist {
  id: string;
  title: string;
  mood: string;
  items: DiscoveryRecommendation[];
  created_at: string;
}

export interface MusicRecognitionResult {
  matched: boolean;
  message?: string;
  title?: string;
  artist?: string;
  album?: string;
  release_date?: string;
  artwork_url?: string;
  song_link?: string;
  source?: string;
}
