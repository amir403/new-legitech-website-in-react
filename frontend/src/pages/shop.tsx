import { useState } from 'react'
import { Link, useLoaderData, useNavigate, type LoaderFunctionArgs } from 'react-router'
import { RichText } from '@/components/rich-text'
import { gbp, get, type Product } from '@/lib/api'
import { cart, useCart } from '@/lib/cart'

export const loader = ({ request }: LoaderFunctionArgs) => get<Product[]>('/shop', request.signal)

export const productLoader = ({ params, request }: LoaderFunctionArgs) => get<Product & { related: Product[] }>(`/shop/${params.slug}`, request.signal)

/** Shortest delivery among the options, e.g. "1 – 2 days". Options are ordered cheapest first by the team. */
const fastest = (p: Product) => p.options[0]?.delivery_time

function ProductCard({ product }: { product: Product }) {
  return (
    <article className="package-card product-card">
      <Link to={`/shop/${product.slug}`} className="product-image" tabIndex={-1} aria-hidden="true">
        {product.image ? <img src={product.image} alt="" loading="lazy" /> : <span>{product.name.slice(0, 1)}</span>}
      </Link>
      <div className="package-head">
        <h3>
          <Link to={`/shop/${product.slug}`}>{product.name}</Link>
        </h3>
        {product.is_featured && <span className="badge">Popular</span>}
      </div>
      <p className="package-desc">{product.summary}</p>
      <p className="product-price">
        {product.options.length > 1 ? 'From ' : ''}
        <strong>{gbp(product.options[0] ? Math.min(...product.options.map((o) => o.price)) : 0)}</strong>
        <span className="package-price-note"> · {fastest(product)}</span>
      </p>
    </article>
  )
}

export default function Shop() {
  const products = useLoaderData<typeof loader>()
  const categories = [...new Set(products.map((p) => p.category))]
  const [category, setCategory] = useState<string | null>(null)
  const shown = category ? products.filter((p) => p.category === category) : products

  return (
    <>
      <title>Shop | LegiTech.io</title>
      <meta name="description" content="Logos, business cards, letterheads, email signatures and more, designed for your brand at a fixed price." />
      <section className="page-hero section shop-hero">
        <p className="eyebrow">SHOP</p>
        <h1>
          Design for your brand,
          <br />
          <span>at a fixed price.</span>
        </h1>
        <p className="intro">Pick a product and an option, tell us about your business, and we deliver the finished files.</p>
      </section>

      <section className="section shop-list">
        {categories.length > 1 && (
          <div className="topic-filter" role="group" aria-label="Filter products by category">
            <button type="button" aria-pressed={!category} onClick={() => setCategory(null)}>
              All
            </button>
            {categories.map((c) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        )}
        {shown.length ? (
          <div key={category ?? 'all'} className="package-grid shop-grid">
            {shown.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <p className="intro">New products are on the way. In the meantime, <Link to="/contact">tell us what you need</Link>.</p>
        )}
      </section>
    </>
  )
}

export function ProductPage() {
  const product = useLoaderData<typeof productLoader>()
  const inCart = useCart().find((i) => i.type === 'product' && i.id === product.id)
  // Start from what is already in the cart, so "Add to cart" updates that line.
  const [optionId, setOptionId] = useState(inCart?.option_id ?? product.options[0]?.id)
  const option = product.options.find((o) => o.id === optionId) ?? product.options[0]
  const [quantity, setQuantity] = useState(inCart?.quantity ?? 1)
  const [more, setMore] = useState(quantity > 1)
  const count = more ? quantity : 1
  const navigate = useNavigate()
  const line = { type: 'product' as const, id: product.id, option_id: option?.id, quantity: count }
  const saved = inCart?.option_id === option?.id && (inCart?.quantity ?? 1) === count
  const [notice, setNotice] = useState('')
  const add = () => setNotice(cart.add(line, null).length ? 'Added. The pricing items in your cart were removed: shop items and packages need separate orders.' : 'Added to your cart.')
  const buy = () => navigate('/checkout', { state: { replaced: cart.add(line, null) } })
  const asks = product.brief_fields.filter((f) => f.kind !== 'upload_note')

  return (
    <>
      <title>{`${product.name} | Shop | LegiTech.io`}</title>
      <meta name="description" content={product.summary} />
      <section className="page-hero section">
        <p className="eyebrow">
          <Link to="/shop">SHOP</Link> / {product.category.toUpperCase()}
        </p>
        <h1>{product.name}</h1>
        <p className="intro">{product.summary}</p>
      </section>

      <section className="section product-layout">
        <div>
          <div className="product-image product-image-large">
            {product.image ? <img src={product.image} alt={product.name} /> : <span aria-hidden="true">{product.name.slice(0, 1)}</span>}
          </div>
          <RichText className="large-copy" text={product.description} />
        </div>

        <div className="package-card product-buy">
          <fieldset className="option-picker">
            <legend className="pricing-subhead">Choose an option</legend>
            {product.options.map((o) => (
              <label key={o.id} className="option-card">
                <input type="radio" name="option" value={o.id} checked={o.id === option?.id} onChange={() => setOptionId(o.id)} />
                <span className="option-name">{o.name}</span>
                <span className="option-meta">
                  {[!/revision/i.test(o.name) && `${o.revisions} revisions`, `${o.delivery_time} delivery`].filter(Boolean).join(' · ')}
                </span>
                <strong className="option-price">{gbp(o.price)}</strong>
              </label>
            ))}
          </fieldset>
          <fieldset className="option-picker quantity-picker">
            <legend className="pricing-subhead">Need more than one?</legend>
            <div className="quantity-choice">
              <label className="option-card">
                <input type="radio" name="more" checked={!more} onChange={() => setMore(false)} />
                <span className="option-name">No</span>
              </label>
              <label className="option-card">
                <input type="radio" name="more" checked={more} onChange={() => (setMore(true), setQuantity((q) => Math.max(q, 2)))} />
                <span className="option-name">Yes</span>
              </label>
            </div>
            {more && (
              <label className="quantity-field">
                How many?
                <input type="number" min={2} max={10} value={quantity} onChange={(e) => setQuantity(Math.min(10, Math.max(2, e.target.valueAsNumber || 2)))} />
              </label>
            )}
          </fieldset>
          {option && (
            <>
              <p className="product-total">
                <span>Total</span>
                <strong>{gbp(option.price * count)}</strong>
              </p>
              <button type="button" className="pill package-cta" onClick={buy}>
                Buy now <span aria-hidden="true">↗</span>
              </button>
              {saved ? (
                <Link className="outline-button package-cta" to="/checkout">
                  In your cart ✓ · Go to checkout
                </Link>
              ) : (
                <button type="button" className="outline-button package-cta" onClick={add}>
                  {inCart ? 'Update cart' : 'Add to cart'}
                </button>
              )}
              <p className="small-copy" role="status">
                {notice}
              </p>
            </>
          )}
        </div>
      </section>

      <section className="section two-col">
        <div>
          <p className="eyebrow">WHAT YOU GET</p>
          <ul className="product-list">
            {product.includes.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
        {asks.length > 0 && (
          <div>
            <p className="eyebrow">WHAT WE NEED FROM YOU</p>
            <ul className="product-list">
              {asks.map((f) => (
                <li key={f.label}>{f.label}</li>
              ))}
            </ul>
            {product.brief_fields.some((f) => f.kind === 'upload_note') && <p className="pricing-note">{product.brief_fields.find((f) => f.kind === 'upload_note')!.label}</p>}
          </div>
        )}
      </section>

      {product.related.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <p className="eyebrow">YOU MAY ALSO NEED</p>
            <div>
              <h2>More for your brand.</h2>
            </div>
          </div>
          <div className="package-grid shop-grid">
            {product.related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}
