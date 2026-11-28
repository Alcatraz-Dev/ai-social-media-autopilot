import {
  BarChart3,
  CalendarDays,
  Clapperboard,
  Images,
  Layers,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  PenLine,
  Settings,
  Share2,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  group: "Workspace" | "Create" | "Engage" | "Measure" | "Library";
  badgeKey?: "inbox" | "scheduled";
  keywords: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, group: "Workspace", keywords: "home dashboard summary", },
  { label: "Accounts", href: "/dashboard/accounts", icon: Share2, group: "Workspace", keywords: "connections social platforms oauth" },
  { label: "Content studio", href: "/dashboard/studio", icon: Sparkles, group: "Create", keywords: "ai write caption ideas hashtags" },
  { label: "Video studio", href: "/dashboard/video-studio", icon: Clapperboard, group: "Create", keywords: "edit video timeline motion captions export" },
  { label: "Post studio", href: "/dashboard/post-studio", icon: Layers, group: "Create", keywords: "graphic design canvas image carousel thumbnail" },
  { label: "AI ad creator", href: "/dashboard/ad-creator", icon: Megaphone, group: "Create", keywords: "advert campaign concept storyboard ad" },
  { label: "Publisher", href: "/dashboard/publisher", icon: PenLine, group: "Create", keywords: "compose post preview draft publish" },
  { label: "Calendar", href: "/dashboard/calendar", icon: CalendarDays, group: "Create", badgeKey: "scheduled", keywords: "schedule queue month week" },
  { label: "Inbox", href: "/dashboard/inbox", icon: MessageSquare, group: "Engage", badgeKey: "inbox", keywords: "comments replies sentiment" },
  { label: "Automation", href: "/dashboard/automation", icon: Workflow, group: "Engage", keywords: "rules keywords auto reply like" },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3, group: "Measure", keywords: "performance metrics reports" },
  { label: "Media library", href: "/dashboard/media", icon: Images, group: "Library", keywords: "images video upload assets" },
  { label: "Settings", href: "/dashboard/settings", icon: Settings, group: "Library", keywords: "profile brand ai notifications" },
];

export const NAV_GROUPS: NavItem["group"][] = ["Workspace", "Create", "Engage", "Measure", "Library"];

export const SETTINGS_LINKS = [
  { label: "Profile & workspace", href: "/dashboard/settings/profile", description: "Your account, plan and workspace name" },
  { label: "AI & brand voice", href: "/dashboard/settings/ai", description: "Model, budget, brand facts the AI may use" },
  { label: "Notifications", href: "/dashboard/settings/notifications", description: "What SchedulAl should tell you about" },
];
