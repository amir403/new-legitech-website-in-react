/** `?preview` on a service or article page loads it through the admin API, so signed-in admins can see a draft. */
export const isPreview = (request: Request) => new URL(request.url).searchParams.has('preview')

export const contentPath = (request: Request, type: 'services' | 'insights', slug: string | undefined) =>
  (isPreview(request) ? `/admin/preview/${type}/` : `/${type}/`) + slug

export function PreviewNotice({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <>
      <meta name="robots" content="noindex" />
      <p className="preview-notice" role="status">
        Preview: this shows the last saved version. Visitors only see it once it is published.
      </p>
    </>
  )
}
