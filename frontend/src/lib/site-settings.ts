import { useRouteLoaderData } from 'react-router'
import { get, type Service, type SiteSettings } from '@/lib/api'

export type NavService = Pick<Service, 'slug' | 'number' | 'name' | 'summary'>
type RootData = { settings: SiteSettings; services: NavService[] }

/** Site settings for the header, footer and contact page, plus the services for the header's menu. The site still renders if the API is down. */
export const rootLoader = async ({ request }: { request: Request }): Promise<RootData> => {
  const [settings, services] = await Promise.all([
    get<SiteSettings>('/settings', request.signal).catch(() => ({}) as SiteSettings),
    get<NavService[]>('/services', request.signal).catch(() => []),
  ])
  return { settings, services }
}

const useRoot = () => useRouteLoaderData('root') as RootData | undefined

/** Settings from the root loader; empty on the loading and error screens, which render before it. */
export const useSiteSettings = () => useRoot()?.settings ?? {}

/** Services for the header's Services menu; empty on the loading and error screens. */
export const useNavServices = () => useRoot()?.services ?? []
