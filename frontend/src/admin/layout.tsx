import { BellIcon, HistoryIcon, ImageIcon, SettingsIcon, BoxesIcon, BriefcaseIcon, ChevronDownIcon, ExternalLinkIcon, FactoryIcon, InboxIcon, KeyRoundIcon, LayersIcon, LayoutDashboardIcon, LogOutIcon, NewspaperIcon, PuzzleIcon, ReceiptIcon, RepeatIcon, ShieldCheckIcon, ShoppingBagIcon, TagIcon, TicketPercentIcon, UserRoundIcon, UsersIcon, type LucideIcon } from 'lucide-react'
import { DropdownMenu, Popover } from 'radix-ui'
import { Link, NavLink, Outlet, isRouteErrorResponse, redirect, useLoaderData, useNavigate, useNavigation, useRouteError } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { adminFetch, apiError, canAccess, getMe, type Admin } from './api'
import { contentTypes } from './content-types'
import './portal.css'

type Notice = { label: string; to: string; date: string }

export async function loader() {
  const me = await getMe()
  if (!me) throw redirect('/login')
  const { data: notifications, unread } = await adminFetch<{ data: Notice[]; unread: number }>('GET', '/notifications')
  return { me, notifications, unread }
}

const icons: Record<string, LucideIcon> = { services: LayersIcon, insights: NewspaperIcon, 'work-concepts': BriefcaseIcon, industries: FactoryIcon, team: UsersIcon, 'pricing-packages': TagIcon, 'pricing-addons': PuzzleIcon, 'pricing-bundles': BoxesIcon, 'pricing-categories': LayersIcon, 'pricing-plans': RepeatIcon, 'shop-products': ShoppingBagIcon, 'shop-discounts': TicketPercentIcon }

const contentGroup = (label: string, group?: 'pricing' | 'shop') => ({
  label,
  items: contentTypes.filter((type) => type.group === group)
    .map((type) => ({ key: type.key, label: type.label, icon: icons[type.key] })),
})

// Daily work first, then what is edited often, then setup the team rarely opens.
const groups = [
  { label: 'Daily', items: [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboardIcon },
    { key: 'orders', label: 'Orders', icon: ReceiptIcon },
    { key: 'subscriptions', label: 'Subscriptions', icon: RepeatIcon },
    { key: 'enquiries', label: 'Enquiries', icon: InboxIcon },
  ] },
  contentGroup('Shop', 'shop'),
  contentGroup('Pricing', 'pricing'),
  (({ label, items }) => ({ label, items: [...items, { key: 'media', label: 'Media library', icon: ImageIcon }] }))(contentGroup('Website content')),
  { label: 'Settings', items: [
    { key: 'settings', label: 'Site settings', icon: SettingsIcon },
    { key: 'users', label: 'Users', icon: UsersIcon },
    { key: 'roles', label: 'Roles & Rights', icon: ShieldCheckIcon },
    { key: 'activity', label: 'Activity log', icon: HistoryIcon },
  ] },
]

function AdminSidebar({ me, unread }: { me: Admin; unread: number }) {
  const { setOpenMobile } = useSidebar()
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link to="/admin/dashboard" className="flex h-12 items-center gap-2 px-2 font-heading text-lg font-extrabold group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-sm text-primary-foreground">L</span>
          <span className="group-data-[collapsible=icon]:hidden">LegiTech<span className="text-[#0a5fc4] dark:text-primary">.io</span></span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => {
          const visible = group.items.filter((item) => item.key === 'dashboard' || canAccess(me, item.key))
          if (!visible.length) return null
          return <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {visible.map(({ key, label, icon: Icon }) => <SidebarMenuItem key={key}>
                <SidebarMenuButton asChild tooltip={label} className="transition-colors [&[aria-current=page]]:bg-sidebar-primary [&[aria-current=page]]:text-sidebar-primary-foreground">
                  <NavLink to={'/admin/' + key} onClick={() => setOpenMobile(false)}><Icon /><span>{label}</span>{key === 'enquiries' && unread > 0 && <span className="sr-only">, {unread} new</span>}</NavLink>
                </SidebarMenuButton>
                {key === 'enquiries' && unread > 0 && <SidebarMenuBadge aria-hidden="true" className="rounded-full bg-primary px-1.5 text-primary-foreground">{unread > 99 ? '99+' : unread}</SidebarMenuBadge>}
              </SidebarMenuItem>)}
            </SidebarMenu>
          </SidebarGroup>
        })}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu><SidebarMenuItem><SidebarMenuButton asChild tooltip="View site"><Link to="/"><ExternalLinkIcon /><span>View site</span></Link></SidebarMenuButton></SidebarMenuItem></SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

const menuItem = 'flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none hover:bg-accent focus:bg-accent'
const popup = 'z-50 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95'

export function AdminLayout() {
  const { me, notifications, unread } = useLoaderData<typeof loader>()
  const navigate = useNavigate()
  const busy = useNavigation().state !== 'idle'
  const initials = me.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')

  async function logout() {
    try {
      await adminFetch('POST', '/logout')
      navigate('/login', { replace: true })
    } catch (error) {
      toast.error(apiError(error))
    }
  }

  return (
    <TooltipProvider>
      <SidebarProvider>
        <title>Admin | LegiTech.io</title>
        <meta name="robots" content="noindex" />
        <AdminSidebar me={me} unread={unread} />
        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 border-b bg-background/90 px-3 backdrop-blur-sm sm:px-6">
            <div className="flex items-center gap-2"><SidebarTrigger /><span className="hidden text-sm font-medium text-muted-foreground sm:inline">Admin portal</span></div>
            <div className="flex min-w-0 items-center gap-2">
              <Popover.Root>
                <Popover.Trigger asChild><Button aria-label={'Notifications (' + notifications.length + ')'} variant="ghost" size="icon" className="relative"><BellIcon />{notifications.length > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-[#0a5fc4] dark:bg-primary" />}</Button></Popover.Trigger>
                <Popover.Portal><Popover.Content sideOffset={8} align="end" className={cn(popup, 'w-64')}>
                  <h2 className="px-3 py-2 font-heading text-sm font-bold">Notifications</h2>
                  {notifications.length === 0 && <p className="px-3 pb-3 text-sm text-muted-foreground">You’re all caught up.</p>}
                  {notifications.map((notice) => <Popover.Close asChild key={notice.label}><Link className={menuItem} to={notice.to}>{notice.label}</Link></Popover.Close>)}
                </Popover.Content></Popover.Portal>
              </Popover.Root>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild><Button variant="outline" className="h-10 min-w-0 gap-2 px-2" aria-label={'Account menu for ' + me.name}><span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">{initials || <UserRoundIcon />}</span><span className="max-w-28 truncate sm:max-w-44">{me.name}</span><ChevronDownIcon className="size-3 shrink-0" /></Button></DropdownMenu.Trigger>
                <DropdownMenu.Portal><DropdownMenu.Content sideOffset={8} align="end" className={cn(popup, 'min-w-48')}>
                  <DropdownMenu.Item asChild className={menuItem}><Link to="/admin/profile"><UserRoundIcon className="size-4" />My profile</Link></DropdownMenu.Item>
                  <DropdownMenu.Item asChild className={menuItem}><Link to="/admin/password"><KeyRoundIcon className="size-4" />Change password</Link></DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 border-t" />
                  <DropdownMenu.Item className={menuItem} onSelect={() => void logout()}><LogOutIcon className="size-4" />Log out</DropdownMenu.Item>
                </DropdownMenu.Content></DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </header>
          <div className={cn('portal-main mx-auto w-full max-w-screen-2xl px-4 py-6 transition-opacity sm:px-7 sm:py-8', busy && 'opacity-60')}>
            <Outlet context={me} />
          </div>
        </SidebarInset>
        <Toaster position="bottom-right" />
      </SidebarProvider>
    </TooltipProvider>
  )
}

export function AdminError() {
  const error = useRouteError()
  const forbidden = isRouteErrorResponse(error) && error.status === 403
  return <div className="grid min-h-[45vh] place-items-center p-6 text-center">
    <div><h1 className="text-2xl font-bold">{forbidden ? 'Access denied' : 'Something went wrong'}</h1>
      <p className="mt-2 text-muted-foreground">{forbidden ? 'Your role does not have access to this page.' : 'Refresh the page or return to the dashboard.'}</p>
      <Button asChild className="mt-6"><Link to="/admin/dashboard">Dashboard</Link></Button>
    </div>
  </div>
}