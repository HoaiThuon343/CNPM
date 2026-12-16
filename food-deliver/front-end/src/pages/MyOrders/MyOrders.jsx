import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { StoreContext } from '../../context/storeContext'
import { formatMoney } from '../../../../shared/money.js'
import './MyOrders.css'

const statuses = {
    PENDING: 'Awaiting confirmation',
    CONFIRMED: 'Confirmed',
    PREPARING: 'Preparing',
    DELIVERING: 'Out for delivery',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
}
const dateText = value => value ? new Date(value).toLocaleString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'Not recorded'
const orderError = (error, fallback) => ({
    400: 'Check your order details and try again.',
    401: 'Please sign in again to access your orders.',
    403: 'You do not have permission to access this order.',
    404: 'Order not found. Check your order code and tracking code.',
    409: 'The order status has changed. Refresh the order. Only orders awaiting confirmation can be cancelled.',
})[error.response?.status] || fallback

const MyOrders = () => {
    const { url, token } = useContext(StoreContext)
    const location = useLocation()
    const receipt = location.state
    const [credentials, setCredentials] = useState({
        orderCode: receipt?.order?.orderCode || '',
        trackingCode: receipt?.trackingCode || '',
    })
    const [selected, setSelected] = useState(receipt?.order || null)
    const [history, setHistory] = useState([])
    const [memberId, setMemberId] = useState(receipt?.memberOrderId || '')
    const memberRef = useRef(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [saved, setSaved] = useState(() => {
        try {
            const data = JSON.parse(localStorage.getItem('guestOrders') || '[]')
            return Array.isArray(data)
                ? data.filter(
                      (item) =>
                          item && typeof item.orderCode === 'string' && typeof item.trackingCode === 'string',
                  )
                : []
        } catch {
            return []
        }
    })
    const loadHistory = useCallback(async () => {
        if (!token) {
            setHistory([])
            return
        }
        try {
            const { data } = await axios.post(
                `${url}/api/order/userorders`,
                {},
                { headers: { Authorization: `Bearer ${token}` } },
            )
            setHistory(data.data || [])
        } catch (error) {
            toast.error(orderError(error, 'Could not load your orders. Please try again.'))
        }
    }, [url, token])
    useEffect(() => {
        loadHistory()
    }, [loadHistory])
    const memberOrder = history.find(order => order._id === memberId)
    const memberKey = memberOrder?._id
    useEffect(() => {
        if (memberKey) memberRef.current?.scrollIntoView({ block: 'start' })
    }, [memberKey])

    const lookup = useCallback(
        async (values) => {
            setBusy(true)
            setError('')
            setSelected(null)
            setCredentials(values)
            try {
                const { data } = await axios.post(`${url}/api/order/lookup`, values)
                setSelected(data.order)
                const current = { orderCode: data.order.orderCode, trackingCode: values.trackingCode }
                setCredentials(current)
                setSaved((previous) =>
                    previous.map((item) => (item.trackingCode === values.trackingCode ? current : item)),
                )
                try {
                    const stored = JSON.parse(localStorage.getItem('guestOrders') || '[]')
                    if (Array.isArray(stored))
                        localStorage.setItem(
                            'guestOrders',
                            JSON.stringify(
                                stored.map((item) =>
                                    item?.trackingCode === values.trackingCode ? current : item,
                                ),
                            ),
                        )
                } catch {
                    /* The codes can still be copied from the form. */
                }
            } catch (error) {
                setError(orderError(error, 'Could not track your order. Please try again.'))
            } finally {
                setBusy(false)
            }
        },
        [url],
    )
    useEffect(() => {
        if (receipt?.order?.orderCode && receipt?.trackingCode) {
            lookup({
                orderCode: receipt.order.orderCode,
                trackingCode: receipt.trackingCode,
            })
        }
    }, [receipt, lookup])

    const cancel = async (order, guest) => {
        if (!window.confirm('Cancel this order?')) return
        setBusy(true)
        setError('')
        try {
            const { data } = await axios.post(
                `${url}/api/order/${guest ? 'guest/cancel' : 'cancel'}`,
                guest ? credentials : { orderId: order._id },
                token && !guest ? { headers: { Authorization: `Bearer ${token}` } } : {},
            )
            if (guest) setSelected(data.order)
            else await loadHistory()
            toast.success('Order cancelled.')
        } catch (error) {
            setError(orderError(error, 'Could not cancel your order. Please try again.'))
            if (guest) {
                try {
                    const { data } = await axios.post(`${url}/api/order/lookup`, credentials)
                    setSelected(data.order)
                } catch {
                    setSelected(null)
                }
            } else await loadHistory()
        } finally {
            setBusy(false)
        }
    }
    const copyCodes = async () => {
        try {
            await navigator.clipboard.writeText(
                `Order code: ${credentials.orderCode}\nTracking code: ${credentials.trackingCode}`,
            )
            toast.success('Order and tracking codes copied.')
        } catch {
            toast.info('Please select and copy the order and tracking codes from the fields above.')
        }
    }
    const renderOrder = (order, guest) => (
        <article className="order-card" key={order.orderId || order._id}>
            <div className="order-card-heading">
                <strong>{order.orderCode || order._id}</strong>
                <span className={`order-status status-${order.status}`}>
                    {statuses[order.status] || order.status}
                </span>
                {guest && <button type="button" className="order-close" aria-label="Close order details"
                    disabled={busy} onClick={() => setSelected(null)}>X</button>}
            </div>
            <p>
                {order.address?.name} · {order.address?.phone}
            </p>
            <p className="order-muted">{order.address?.address}</p>
            {order.note && <p className="order-note"><strong>Order note</strong><br />{order.note}</p>}
            <div className="order-lines">
                {order.items.map((item, index) => (
                    <div key={item.productId || index}>
                        <span>
                            {item.name} × {item.quantity}
                            <small className="order-muted">Unit price {formatMoney(item.price)}</small>
                        </span>
                        <span>{formatMoney(item.price * item.quantity)}</span>
                    </div>
                ))}
            </div>
            <div className="order-card-footer">
                <div>
                    <small>Food subtotal {formatMoney(order.subtotal)} · Delivery fee {formatMoney(order.deliveryFee)}</small>
                    <strong>{formatMoney(order.amount)}</strong>
                    {order.invoiceDiscountAmount > 0 && <small>Order discount: −{formatMoney(order.invoiceDiscountAmount)}</small>}
                    {order.promotionCode && <small>Promo code {order.promotionCode}: −{formatMoney(order.voucherDiscountAmount ?? order.discountAmount)}</small>}
                    <small>Payment COD · {dateText(order.date)}</small>
                    <small>
                        {order.paymentStatus === 'PAID' ? 'COD paid' : 'COD unpaid'}
                    </small>
                    {order.completedAt && (
                        <small>Delivered on {dateText(order.completedAt)}</small>
                    )}
                </div>
                {order.status === 'PENDING' && (
                    <button disabled={busy} onClick={() => cancel(order, guest)}>
                        Cancel order
                    </button>
                )}
            </div>
            <ol className="customer-order-timeline" aria-label="Order timeline">
                {[
                    ['PENDING', order.date], ['CONFIRMED', order.confirmedAt],
                    ['PREPARING', order.preparingAt], ['DELIVERING', order.deliveringAt],
                    ['COMPLETED', order.completedAt], ...(order.status === 'CANCELLED' ? [['CANCELLED', order.cancelledAt]] : []),
                ].filter(([step, time]) => order.status !== 'CANCELLED' || step === 'PENDING' || step === 'CANCELLED' || time)
                    .map(([step, time]) => <li key={step} aria-current={order.status === step ? 'step' : undefined}>
                        <strong>{statuses[step]}</strong>
                        <small>{time ? dateText(time) : Object.keys(statuses).indexOf(step) <= Object.keys(statuses).indexOf(order.status)
                            ? 'Time not recorded' : 'Not yet reached'}</small>
                    </li>)}
            </ol>
        </article>
    )

    return (
        <section className="my-orders">
            <h2>{receipt ? 'Order placed successfully' : 'Track an order'}</h2>
            <p className="order-muted">
                Enter your order code and private tracking code to view your order. You can cancel while it is awaiting confirmation.
            </p>
            {receipt?.trackingCode && (
                <p className="order-notice">
                    Save both codes below to track your order on another device. Only share your tracking code with someone you trust.
                </p>
            )}
            <form
                className="order-lookup"
                onSubmit={(event) => {
                    event.preventDefault()
                    lookup(credentials)
                }}
            >
                <label>
                    Order code
                    <input
                        required
                        name="orderCode"
                        value={credentials.orderCode}
                        onChange={(event) => {
                            setCredentials((previous) => ({
                                ...previous,
                                orderCode: event.target.value,
                            }))
                            setSelected(null)
                        }}
                        placeholder="FD-0001"
                    />
                </label>
                <label>
                    Tracking code
                    <input
                        required
                        name="trackingCode"
                        value={credentials.trackingCode}
                        onChange={(event) => {
                            setCredentials((previous) => ({
                                ...previous,
                                trackingCode: event.target.value,
                            }))
                            setSelected(null)
                        }}
                        autoComplete="off"
                    />
                </label>
                <button disabled={busy}>{busy ? 'Loading...' : 'Track order'}</button>
            </form>
            {error && (
                <p className="order-error" role="alert">
                    {error}
                </p>
            )}
            {selected && renderOrder(selected, true)}
            {selected && <button onClick={copyCodes}>Copy both codes</button>}
            {saved.length > 0 && (
                <div className="saved-orders">
                    <h3>Orders saved on this device</h3>
                    {saved.map((item) => (
                        <button key={item.orderCode} disabled={busy} onClick={() => lookup(item)}>
                            {item.orderCode}
                        </button>
                    ))}
                </div>
            )}
            {token && (
                <>
                    <div className="order-history-heading">
                        <h3>My orders</h3>
                        <button onClick={loadHistory}>Refresh</button>
                    </div>
                    <div className="customer-orders-scroll"><table className="customer-orders-table">
                        <thead><tr><th>Order code</th><th>Placed on</th><th>Total</th><th>Status</th></tr></thead>
                        <tbody>{history.map(order => (
                            <tr key={order._id} className={memberId === order._id ? 'selected-order' : ''}
                                tabIndex={0}
                                onKeyDown={event => {
                                    if (event.key === 'Enter' || event.key === ' ') {
                                        event.preventDefault()
                                        setMemberId(order._id)
                                    }
                                }}
                                onClick={() => setMemberId(order._id)}>
                                <td>{order.orderCode || order._id}</td><td>{dateText(order.date)}</td>
                                <td>{formatMoney(order.amount)}</td><td>{statuses[order.status]}</td>
                            </tr>
                        ))}</tbody>
                    </table></div>
                    {history.length === 0 && <p className="order-muted">You have no orders yet.</p>}
                    {memberOrder && <section ref={memberRef} className="customer-order-detail" aria-label="My order details">
                        <div className="order-history-heading"><h3>Order details</h3><button type="button" className="order-close"
                            aria-label="Close order details" onClick={() => setMemberId('')}>X</button></div>
                        {renderOrder(memberOrder, false)}
                    </section>}
                </>
            )}
        </section>
    )
}

export default MyOrders
