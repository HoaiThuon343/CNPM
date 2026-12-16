import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { formatMoney } from '../../../../shared/money.js'
import { StoreContext } from '../../context/storeContext.js'
import './Offers.css'

const expiry = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
})
const discountText = rule => rule.type === 'price' ? `Special price: ${formatMoney(rule.value)}`
    : `${rule.type === 'percent' ? rule.value + '%' : formatMoney(rule.value)} off${rule.type === 'percent' && rule.maximumDiscount != null ? ` (up to ${formatMoney(rule.maximumDiscount)})` : ''}`

export default function Offers() {
    const { url } = useContext(StoreContext)
    const [result, setResult] = useState(null)

    useEffect(() => {
        const controller = new AbortController()
        axios.get(`${url}/api/promotions/available`, { signal: controller.signal, timeout: 10000 })
            .then(({ data }) => setResult({ offers: data.data }))
            .catch((error) => {
                if (!axios.isCancel(error)) setResult({ error: 'Could not load offers. Please try again.' })
            })
        return () => controller.abort()
    }, [url])

    return (
        <section className="offers-page">
            <header><h1>Offers &amp; Coupons</h1><Link to="/menu">View menu →</Link></header>
            {result?.offers?.some(offer => offer.mode === 'campaign' ? offer.vouchers?.length : offer.mode !== 'automatic') && <p className="offers-promo-hint">Enter a promo code at checkout to apply the discount.</p>}
            {!result && <p>Loading offers…</p>}
            {result?.error && <p role="alert">{result.error}</p>}
            {result?.offers?.length === 0 && <p>No offers are available right now.</p>}
            <div className="offers-grid">
                {result?.offers?.map((offer) => (
                    <article key={offer.code}>
                        <h2>{offer.name}</h2>
                        {offer.mode === 'campaign' ? <>
                            {(offer.products || []).map((rule, index) => <p key={`product-${index}`}><strong>{discountText(rule)}</strong> on selected products{rule.minimum > 0 ? ` · Minimum original food subtotal: ${formatMoney(rule.minimum)}` : ''}</p>)}
                            {(offer.invoices || []).map((rule, index) => <p key={`invoice-${index}`}><strong>{discountText(rule)}</strong> orders from {formatMoney(rule.minimum)} after product discounts</p>)}
                            {(offer.vouchers || []).map(rule => <p key={rule.code}>Code: <code>{rule.code}</code> · {discountText(rule)} · Minimum remaining food subtotal: {formatMoney(rule.minimum)}</p>)}
                        </> : <strong>{discountText(offer)}</strong>}
                        {offer.description && <p>{offer.description}</p>}
                        {offer.mode !== 'campaign' && <p>Minimum food subtotal: {formatMoney(offer.minimum)}</p>}
                        {offer.maximumDiscount != null && <p>Maximum discount{offer.mode === 'automatic' ? ' per product' : ''}: {formatMoney(offer.maximumDiscount)}</p>}
                        <p>Ends {expiry.format(new Date(offer.endsAt))} (Vietnam time)</p>
                        {offer.mode === 'campaign' ? <p>Product and order discounts apply automatically when eligible.{offer.vouchers?.length > 0 ? ' Enter one voucher code at checkout for an additional discount.' : ''}</p> :
                            offer.mode === 'automatic' ? <p>Applied automatically to selected products when your cart qualifies.</p> : <p>Code: <code>{offer.code}</code></p>}
                    </article>
                ))}
            </div>
        </section>
    )
}
