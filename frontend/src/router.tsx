import { createBrowserRouter, data, redirect } from 'react-router'
import { adminRoute, loginRoute, passwordRoutes } from '@/admin/routes'
import { LoadingShell, RootLayout, RouteError } from '@/layouts/root-layout'
import { rootLoader } from '@/lib/site-settings'
import * as account from '@/pages/account'
import * as about from '@/pages/about'
import * as checkout from '@/pages/checkout'
import * as order from '@/pages/order'
import * as contact from '@/pages/contact'
import * as home from '@/pages/home'
import * as industries from '@/pages/industries'
import * as insightDetail from '@/pages/insight-detail'
import * as insights from '@/pages/insights'
import { Privacy, Terms } from '@/pages/legal'
import * as serviceDetail from '@/pages/service-detail'
import * as pricing from '@/pages/pricing'
import * as services from '@/pages/services'
import * as shop from '@/pages/shop'
import * as subscribe from '@/pages/subscribe'
import * as work from '@/pages/work'

/** Old static URLs (legacy-static/*.html) → new routes, so existing links and search results keep working. */
const legacyRedirects = [
  ['index.html', '/'],
  ...['services', 'work', 'about', 'industries', 'insights', 'contact', 'privacy', 'terms'].map((p) => [`${p}.html`, `/${p}`]),
  ...['custom-software', 'web-development', 'mobile-apps', 'saas-products', 'product-design', 'ai-automation', 'ecommerce', 'cloud-support'].map((s) => [`service-${s}.html`, `/services/${s}`]),
  ...['planning-your-mvp', 'design-before-development', 'practical-automation'].map((s) => [`insight-${s}.html`, `/insights/${s}`]),
  // The hash (e.g. work.html#operations) never reaches the loader's request, so carry it over explicitly.
].map(([from, to]) => ({ path: from, loader: () => redirect(to + window.location.hash) }))

const noBand = { contactBand: false }

export const router = createBrowserRouter([
  loginRoute,
  ...passwordRoutes,
  adminRoute,
  {
    id: 'root',
    loader: rootLoader,
    Component: RootLayout,
    HydrateFallback: LoadingShell,
    errorElement: <RouteError />,
    children: [
      { index: true, Component: home.default, loader: home.loader, handle: noBand },
      { path: 'services', Component: services.default, loader: services.loader },
      { path: 'services/:slug', Component: serviceDetail.default, loader: serviceDetail.loader },
      { path: 'pricing', Component: pricing.default, loader: pricing.loader },
      { path: 'shop', Component: shop.default, loader: shop.loader },
      { path: 'shop/:slug', Component: shop.ProductPage, loader: shop.productLoader },
      { path: 'work', Component: work.default, loader: work.loader },
      { path: 'about', Component: about.default, loader: about.loader },
      { path: 'industries', Component: industries.default, loader: industries.loader },
      { path: 'insights', Component: insights.default, loader: insights.loader },
      { path: 'insights/:slug', Component: insightDetail.default, loader: insightDetail.loader },
      { path: 'checkout/success', Component: checkout.CheckoutSuccess, loader: checkout.successLoader, handle: noBand },
      { path: 'checkout/cancelled', Component: checkout.CheckoutCancelled, handle: noBand },
      { path: 'checkout', Component: checkout.default, loader: checkout.loader, handle: noBand },
      { path: 'checkout/:type/:id', loader: checkout.addLoader },
      { path: 'subscribe/:id', Component: subscribe.default, loader: subscribe.loader, handle: noBand },
      { path: 'order/:reference?', Component: order.default, loader: order.loader, handle: noBand },
      { path: 'account', Component: account.default, loader: account.loader, handle: noBand },
      { path: 'contact', Component: contact.default, loader: contact.loader, handle: noBand },
      { path: 'privacy', Component: Privacy, handle: noBand },
      { path: 'terms', Component: Terms, handle: noBand },
      ...legacyRedirects,
      {
        path: '*',
        loader: () => {
          throw data(null, { status: 404 })
        },
      },
    ],
  },
])
