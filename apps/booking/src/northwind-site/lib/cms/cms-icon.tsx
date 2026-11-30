import {
  Award,
  Baby,
  BadgeCheck,
  Banknote,
  Building2,
  Bus,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Car,
  CarFront,
  CarTaxiFront,
  Caravan,
  Check,
  CircleCheck,
  Clock,
  CreditCard,
  Fuel,
  Gauge,
  Gift,
  Handshake,
  Heart,
  Hotel,
  House,
  IdCard,
  Key,
  KeyRound,
  Leaf,
  Luggage,
  Mail,
  MapPin,
  MapPinned,
  MessageCircle,
  Mountain,
  Navigation,
  Percent,
  Phone,
  Plane,
  PlaneLanding,
  Receipt,
  Route,
  ShieldCheck,
  Signpost,
  Smartphone,
  Smile,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Tag,
  ThumbsUp,
  Timer,
  TrainFront,
  Truck,
  Umbrella,
  Users,
  Wallet,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react-nw';

/**
 * The icons an operator can pick from in the editor. A short list that suits
 * a car rental site, not the whole library, so every pick still looks like
 * the design. The portal's picker (components/cms-v2/cms-icon-picker.tsx)
 * lists the same names; keep the two in step.
 */
export const CMS_ICONS = {
  MapPin, MapPinned, Navigation, Route, Signpost, Plane, PlaneLanding, Building2, House, Hotel, TrainFront, Bus,
  Car, CarFront, CarTaxiFront, Truck, Caravan, Key, KeyRound, Fuel, Gauge, Zap, Wrench,
  CalendarDays, Calendar, CalendarCheck, CalendarClock, Clock, Timer,
  IdCard, CreditCard, Wallet, Banknote, Receipt, Percent, Tag, Gift,
  ShieldCheck, BadgeCheck, Check, CircleCheck, Award, Star, Heart, ThumbsUp, Smile, Handshake,
  Phone, Mail, MessageCircle, Smartphone, Luggage, Baby, Users, Snowflake, Sun, Umbrella, Mountain, Leaf, Sparkles,
} satisfies Record<string, LucideIcon>;

export type CmsIconName = keyof typeof CMS_ICONS;

const known = (name: string | undefined): name is CmsIconName => !!name && name in CMS_ICONS;

/**
 * An icon whose choice is a CMS field. `name` is the stored pick, `fallback`
 * the design's own icon (used when nothing, or an unknown name, is stored).
 * In the editor the icon itself is the button: clicking it opens the picker.
 */
export function CmsIcon({
  path,
  name,
  fallback,
  className,
  strokeWidth,
}: {
  path: string;
  name: string | undefined;
  fallback: CmsIconName;
  className?: string;
  strokeWidth?: number;
}) {
  const shown = known(name) ? name : fallback;
  const Icon = CMS_ICONS[shown];
  return (
    <Icon
      aria-hidden
      data-cms-icon={path}
      data-cms-icon-value={shown}
      data-cms-icon-default={fallback}
      data-cms-icon-stored={known(name) ? name : ''}
      className={className}
      strokeWidth={strokeWidth}
    />
  );
}
