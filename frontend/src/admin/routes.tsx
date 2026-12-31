import { createElement } from 'react'
import { Outlet, redirect, useOutletContext, type RouteObject } from 'react-router'

function AdminPageOutlet() {
  return createElement(Outlet, { context: useOutletContext() })
}

const admin = () => import('./modules')
export const loginRoute: RouteObject = {
  path: 'login',
  lazy: async () => { const { login } = await admin(); return { loader: login.loader, Component: login.Login } },
}

/** Signed-out pages next to /login: request a reset link, and set a password from a reset or invite link. */
export const passwordRoutes: RouteObject[] = [
  { path: 'forgot-password', lazy: async () => { const { passwordReset } = await admin(); return { loader: passwordReset.loader, Component: passwordReset.ForgotPassword } } },
  { path: 'reset-password', lazy: async () => { const { passwordReset } = await admin(); return { loader: passwordReset.loader, Component: passwordReset.ResetPassword } } },
]

export const adminRoute: RouteObject = {
  path: 'admin',
  children: [
    { path: 'login', loader: () => redirect('/login') },
    {
      lazy: async () => {
        const { layout } = await admin()
        return { loader: layout.loader, Component: layout.AdminLayout, errorElement: createElement(layout.AdminError) }
      },
      children: [{
        Component: AdminPageOutlet,
        lazy: async () => ({ errorElement: createElement((await admin()).layout.AdminError) }),
        children: [
          { index: true, loader: () => redirect('/admin/dashboard') },
          { path: 'dashboard', lazy: async () => { const { dashboard } = await admin(); return { loader: dashboard.loader, Component: dashboard.Dashboard } } },
          { path: 'users', lazy: async () => { const { access } = await admin(); return { loader: access.usersLoader, Component: access.Users } } },
          { path: 'roles', lazy: async () => { const { access } = await admin(); return { loader: access.rolesLoader, Component: access.Roles } } },
          { path: 'profile', lazy: async () => ({ Component: (await admin()).account.Account }) },
          { path: 'password', lazy: async () => ({ Component: (await admin()).account.Account }) },
          { path: 'settings', lazy: async () => { const { settings } = await admin(); return { loader: settings.loader, Component: settings.SettingsPage } } },
          { path: 'media', lazy: async () => { const { media } = await admin(); return { loader: media.loader, Component: media.MediaLibrary } } },
          { path: 'activity', lazy: async () => { const { activity } = await admin(); return { loader: activity.loader, Component: activity.ActivityPage } } },
          { path: 'enquiries', lazy: async () => { const { enquiries } = await admin(); return { loader: enquiries.loader, Component: enquiries.Enquiries } } },
          { path: 'orders', lazy: async () => { const { orders } = await admin(); return { loader: orders.loader, Component: orders.Orders } } },
          { path: 'subscriptions', lazy: async () => { const { subscriptions } = await admin(); return { loader: subscriptions.loader, Component: subscriptions.Subscriptions } } },
          { path: ':type', lazy: async () => { const { contentList } = await admin(); return { loader: contentList.loader, Component: contentList.ContentList } } },
          { path: ':type/new', lazy: async () => { const { contentForm } = await admin(); return { loader: contentForm.loader, Component: contentForm.ContentForm } } },
          { path: ':type/:id', lazy: async () => { const { contentForm } = await admin(); return { loader: contentForm.loader, Component: contentForm.ContentForm } } },
        ],
      }],
    },
  ],
}