import {
  Activity, BadgeCheck, BellRing, BookOpen, Bot, Building2, CalendarCheck, ChartColumn, ClipboardCheck, ClipboardList, Cloud, Code,
  Component, CreditCard, Database, FilePenLine, FileText, FlaskConical, Gauge, GitBranch, Globe, LayoutDashboard, LayoutGrid, Layers,
  ListChecks, Map, Monitor, MonitorSmartphone, MousePointerClick, Network, Package, Palette, PanelsTopLeft, PenTool, Plug, Receipt,
  RefreshCw, Rocket, Route, Search, Server, ShieldCheck, ShoppingBag, Smartphone, Store, UserCheck, UserCog, Users, Workflow, Wrench,
  type LucideIcon,
} from 'lucide-react'

/** Icons a service tile can use, by the name stored in its `icon` field. A curated set keeps the bundle small. */
export const tileIcons: Record<string, LucideIcon> = {
  activity: Activity, 'badge-check': BadgeCheck, 'bell-ring': BellRing, 'book-open': BookOpen, bot: Bot, 'building-2': Building2,
  'calendar-check': CalendarCheck, 'chart-column': ChartColumn, 'clipboard-check': ClipboardCheck, 'clipboard-list': ClipboardList,
  cloud: Cloud, code: Code, component: Component, 'credit-card': CreditCard, database: Database, 'file-pen-line': FilePenLine,
  'file-text': FileText, 'flask-conical': FlaskConical, gauge: Gauge, 'git-branch': GitBranch, globe: Globe,
  'layout-dashboard': LayoutDashboard, 'layout-grid': LayoutGrid, layers: Layers, 'list-checks': ListChecks, map: Map, monitor: Monitor,
  'monitor-smartphone': MonitorSmartphone, 'mouse-pointer-click': MousePointerClick, network: Network, package: Package, palette: Palette,
  'panels-top-left': PanelsTopLeft, 'pen-tool': PenTool, plug: Plug, receipt: Receipt, 'refresh-cw': RefreshCw, rocket: Rocket,
  route: Route, search: Search, server: Server, 'shield-check': ShieldCheck, 'shopping-bag': ShoppingBag, smartphone: Smartphone,
  store: Store, 'user-check': UserCheck, 'user-cog': UserCog, users: Users, workflow: Workflow, wrench: Wrench,
}
