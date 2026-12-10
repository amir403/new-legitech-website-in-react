import { useRouteLoaderData } from 'react-router'
import { get, type SiteSettings } from '@/lib/api'

/** Site settings for the header, footer and contact page. The site still renders if the API is down. */
export const rootLoader = ({ request }: { request: Request }) => get<SiteSettings>('/settings', request.signal).catch(() => ({}) as SiteSettings)

/** Settings from the root loader; empty on the loading and error screens, which render before it. */
export const useSiteSettings = () => (useRouteLoaderData('root') as SiteSettings | undefined) ?? {}
