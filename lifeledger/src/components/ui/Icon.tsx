// Icons are stored by name in the database (e.g. a category's "car"), so we map names to lucide components.
import {
  ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Baby, BadgeCheck, Banknote, Bell, Briefcase, CalendarDays, Car,
  ChartPie, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CircleDashed, CirclePlus, CircleQuestionMark, Clapperboard,
  Clock, CreditCard, Download, Eye, Gift, Globe, GraduationCap, HandHeart, Heart, HeartPulse, House, LayoutGrid, Landmark,
  Languages, Laptop, LoaderCircle, Lock, LogOut, MessagesSquare, Pencil, Phone, Plus, RefreshCw, Scale, Search, Settings, Shield,
  ShieldCheck, Shirt, ShoppingBag, ShoppingCart, Smartphone, Star, Store, Target, ThumbsUp, Trash, TrendingUp,
  TriangleExclamationPoint, Tv, Upload, Users, Utensils, Video, Wallet, Wifi, X, Zap, MessageSquare, Info, Flag, Copy, MapPin, ExternalLink, UserCheck, Inbox,
  Receipt, LockOpen, Printer, Pause, ListChecks, FileText, PiggyBank, SlidersHorizontal, Undo2,
  Activity, Bot, Building2, Calculator, CalendarClock, CalendarHeart, Coins, HandCoins, HeartHandshake, Lightbulb, Mail,
  Menu, Mic, MicOff, Milestone, Minus, Moon, Square, Percent, Plane, Send, ThumbsDown, TrendingDown, Trophy, UserPlus, type LucideIcon,
} from "lucide-react";
import { AiMark } from "./AiMark";

const ICONS: Record<string, LucideIcon> = {
  "arrow-down-left": ArrowDownLeft, "arrow-left-right": ArrowLeftRight, "arrow-right": ArrowRight, "arrow-up-right": ArrowUpRight,
  baby: Baby, "badge-check": BadgeCheck, banknote: Banknote, bell: Bell, briefcase: Briefcase, calendar: CalendarDays, car: Car,
  "chart-pie": ChartPie, check: Check, "chevron-down": ChevronDown, "chevron-left": ChevronLeft, "chevron-right": ChevronRight,
  "circle-check": CircleCheck, "circle-dashed": CircleDashed, "circle-plus": CirclePlus, help: CircleQuestionMark, clapperboard: Clapperboard,
  clock: Clock, "credit-card": CreditCard, download: Download, eye: Eye, gift: Gift, globe: Globe, "graduation-cap": GraduationCap,
  "hand-heart": HandHeart, heart: Heart, "heart-pulse": HeartPulse, house: House, dashboard: LayoutGrid, landmark: Landmark,
  languages: Languages, laptop: Laptop, loader: LoaderCircle, lock: Lock, "log-out": LogOut, community: MessagesSquare, pencil: Pencil,
  phone: Phone, plus: Plus, refresh: RefreshCw, scale: Scale, search: Search, settings: Settings, shield: Shield, "shield-check": ShieldCheck,
  shirt: Shirt, "shopping-bag": ShoppingBag, "shopping-cart": ShoppingCart, smartphone: Smartphone, star: Star,
  store: Store, target: Target, "thumbs-up": ThumbsUp, trash: Trash, "trending-up": TrendingUp, alert: TriangleExclamationPoint, tv: Tv,
  upload: Upload, users: Users, utensils: Utensils, video: Video, wallet: Wallet, wifi: Wifi, x: X, zap: Zap, message: MessageSquare, info: Info,
  flag: Flag, copy: Copy, "map-pin": MapPin, "external-link": ExternalLink, "user-check": UserCheck, inbox: Inbox,
  receipt: Receipt, unlock: LockOpen, printer: Printer, pause: Pause, "list-checks": ListChecks, "file-text": FileText,
  "piggy-bank": PiggyBank, sliders: SlidersHorizontal, undo: Undo2,
  activity: Activity, bot: Bot, building: Building2, calculator: Calculator, "calendar-clock": CalendarClock,
  "calendar-heart": CalendarHeart, coins: Coins, "hand-coins": HandCoins, "heart-handshake": HeartHandshake, lightbulb: Lightbulb, mail: Mail,
  menu: Menu, milestone: Milestone, minus: Minus, moon: Moon, percent: Percent, plane: Plane, send: Send, "thumbs-down": ThumbsDown,
  "trending-down": TrendingDown, trophy: Trophy, "user-plus": UserPlus, mic: Mic, "mic-off": MicOff, stop: Square,
};

export function Icon({ name, size = 20, className, strokeWidth = 1.75 }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  if (name === "ai") return <AiMark size={size} className={className} strokeWidth={strokeWidth} />; // our own AI mark, not a lucide icon
  const Component = ICONS[name] ?? CircleDashed;
  return <Component size={size} className={className} strokeWidth={strokeWidth} aria-hidden />;
}
