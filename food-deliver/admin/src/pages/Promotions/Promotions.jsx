import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { createPortal } from 'react-dom'
import PromotionDetails from './PromotionDetails'
import { toast } from 'react-toastify'
import { formatMoney } from '../../../../shared/money.js'
import './Promotions.css'

const dateDisplay = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
})
const toVietnamInput = (value) => value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : ''
const promotionValue = item => item.type === 'price' ? `Đồng giá ${formatMoney(item.value)}` : item.type === 'percent' ? `${item.value}%` : formatMoney(item.value)
const usageText = item => `${item.usedCount || 0}/${item.usageLimit == null ? 'Không giới hạn' : item.usageLimit}`
const errorMessage = (error) => error.response?.data?.message || 'Không kết nối được máy chủ. Vui lòng thử lại.'

function PromotionIcon({ name }) {
    const paths = {
        edit: 'm16 4 4 4M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1 1-5Z',
        power: 'M12 2v10M5 5a9 9 0 1 0 14 0',
        history: 'M3 11a9 9 0 1 1 2.6 7M3 4v7h7M12 7v5l3 2',
        more: 'M12 4v.01M12 12v.01M12 20v.01',
    }
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.7}
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

function PromotionActions({ item, compact, busy, onEdit, onToggle, onHistory }) {
    const [position, setPosition] = useState(null)
    const trigger = useRef(null)
    const menu = useRef(null)
    useEffect(() => {
        if (!position) return
        menu.current?.querySelector('button:not(:disabled)')?.focus()
        const outside = event => {
            if (!menu.current?.contains(event.target) && !trigger.current?.contains(event.target)) setPosition(null)
        }
        const close = () => setPosition(null)
        const keyboard = event => {
            if (event.key === 'Escape') { close(); trigger.current?.focus() }
        }
        document.addEventListener('pointerdown', outside)
        document.addEventListener('keydown', keyboard)
        window.addEventListener('resize', close)
        window.addEventListener('scroll', close, true)
        return () => {
            document.removeEventListener('pointerdown', outside)
            document.removeEventListener('keydown', keyboard)
            window.removeEventListener('resize', close)
            window.removeEventListener('scroll', close, true)
        }
    }, [position])
    const actions = [
        { icon: 'edit', label: 'Sửa chương trình', run: onEdit, disabled: busy },
        { icon: 'power', label: item.active ? 'Tắt chương trình' : 'Bật chương trình', run: onToggle, disabled: busy },
        { icon: 'history', label: 'Xem lịch sử', run: onHistory },
    ]
    const actionButtons = inMenu => actions.map(action => <button key={action.icon} type="button"
        className={`promotion-action${action.icon === 'history' ? ' promotion-action--history' : ''}`}
        role={inMenu ? 'menuitem' : undefined} title={action.label} aria-label={`${action.label} ${item.code}`} disabled={action.disabled}
        onClick={event => { event.stopPropagation(); setPosition(null); action.run() }}>
        <PromotionIcon name={action.icon} />{inMenu && <span>{action.label}</span>}
    </button>)
    return <div className="promotion-actions" onClick={event => event.stopPropagation()}>
        {compact ? <>
            <button ref={trigger} type="button" className="promotion-action promotion-menu-trigger" title="Thao tác chương trình"
                aria-label={`Thao tác ${item.code}`} aria-haspopup="menu" aria-expanded={Boolean(position)}
                onClick={() => {
                    if (position) { setPosition(null); return }
                    const rect = trigger.current.getBoundingClientRect()
                    setPosition({ left: Math.max(8, Math.min(rect.right - 208, window.innerWidth - 216)),
                        top: rect.bottom + 144 > window.innerHeight ? Math.max(8, rect.top - 138) : rect.bottom + 6 })
                }}><PromotionIcon name="more" /></button>
            {position && createPortal(<div ref={menu} className="promotion-overflow-menu" role="menu" aria-label={`Thao tác ${item.code}`}
                style={position} onClick={event => event.stopPropagation()} onKeyDown={event => {
                    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
                    event.preventDefault()
                    const buttons = [...menu.current.querySelectorAll('button:not(:disabled)')]
                    const index = buttons.indexOf(document.activeElement)
                    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
                        (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
                    buttons[next]?.focus()
                }}>{actionButtons(true)}</div>, document.body)}
        </> : actionButtons(false)}
    </div>
}

function PromotionForm({ item, url, busy, onClose, onSave }) {
    const automatic = item.mode === 'automatic'
    const [type, setType] = useState(item.type || 'percent')
    const [target, setTarget] = useState(item.target || 'categories')
    const [selected, setSelected] = useState({ categories: item.categories || [], productIds: item.productIds || [] })
    const [catalog, setCatalog] = useState(null)
    const [search, setSearch] = useState('')
    const [error, setError] = useState('')
    const [minimumRequired, setMinimumRequired] = useState(Boolean(item.minimum))
    const [limited, setLimited] = useState(item.usageLimit != null)
    const locked = item.hasBeenUsed
    const token = localStorage.getItem('token')
    useEffect(() => {
        if (!automatic) return
        const controller = new AbortController()
        axios.get(`${url}/api/promotions/catalog`, { signal: controller.signal, headers: { Authorization: `Bearer ${token}` } })
            .then(({ data }) => setCatalog(data.data))
            .catch(error => { if (!axios.isCancel(error)) setError(errorMessage(error)) })
        return () => controller.abort()
    }, [url, token, automatic])
    const selectionKey = target === 'categories' ? 'categories' : 'productIds'
    const choices = (catalog?.[target] || []).filter(option => `${option.name} ${option.code || ''}`.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')))
    const toggle = value => setSelected(previous => ({ ...previous, [selectionKey]: previous[selectionKey].includes(value)
        ? previous[selectionKey].filter(item => item !== value) : [...previous[selectionKey], value] }))
    const submit = event => {
        event.preventDefault()
        if (automatic && !selected[selectionKey].length) { setError('Chọn ít nhất một danh mục hoặc sản phẩm áp dụng.'); return }
        setError('')
        const data = Object.fromEntries(new FormData(event.currentTarget))
        onSave({
            ...data, mode: item.mode || 'voucher', type, target, ...selected,
            minimum: automatic && !minimumRequired ? 0 : data.minimum,
            usageLimit: automatic && !limited ? null : data.usageLimit,
            active: data.active === 'on', startsAt: `${data.startsAt}:00+07:00`, endsAt: `${data.endsAt}:00+07:00`,
        })
    }
    return <section className="panel">
        <div className="panel-heading"><h2>{item._id ? 'Sửa chương trình' : automatic ? 'Tạo chương trình khuyến mãi' : 'Tạo mã khuyến mãi'}</h2></div>
        <form className="panel-body" onSubmit={submit}>
            <div className="form-grid">
                <label className="field">Mã ưu đãi<input name="code" required maxLength={24} pattern={'[A-Za-z0-9_\\-]+'} defaultValue={item.code} /></label>
                <label className="field">Tên chương trình<input name="name" required maxLength={120} defaultValue={item.name} /></label>
                <label className="field full">Mô tả<textarea name="description" rows={2} maxLength={500} defaultValue={item.description} /></label>
                {automatic && <label className="field full">Loại khuyến mãi
                    <select aria-label="Loại khuyến mãi" value={type === 'price' ? 'price' : 'discount'} disabled={locked}
                        onChange={event => setType(event.target.value === 'price' ? 'price' : 'percent')}>
                        <option value="discount">Giảm giá sản phẩm</option><option value="price">Đồng giá</option>
                    </select>
                </label>}
                {type !== 'price' && <label className="field">Loại giảm
                    <select aria-label="Loại giảm" value={type} disabled={locked} onChange={event => setType(event.target.value)}>
                        <option value="percent">Theo phần trăm</option><option value="fixed">Số tiền cố định</option>
                    </select>
                </label>}
                <label className="field">{type === 'price' ? 'Giá đồng giá (USD)' : `Giá trị giảm (${type === 'percent' ? '%' : 'USD'})`}
                    <input name="value" type="number" min="0.01" max={type === 'percent' ? 100 : undefined}
                        step="0.01" required defaultValue={item.value} readOnly={locked} />
                </label>
                {automatic && <fieldset className="promotion-target full" disabled={locked}>
                    <legend>Sản phẩm áp dụng</legend>
                    <div className="toolbar">
                        {[['categories', 'Danh mục sản phẩm'], ['products', 'Sản phẩm']].map(([value, label]) =>
                            <label key={value}><input type="radio" name="targetChoice" checked={target === value} onChange={() => { setTarget(value); setSearch('') }} /> {label}</label>)}
                    </div>
                    <input type="search" aria-label="Tìm sản phẩm áp dụng" placeholder="Tìm theo tên" value={search} onChange={event => setSearch(event.target.value)} />
                    <div className="promotion-options">
                        {!catalog && !error && <p>Đang tải danh sách…</p>}
                        {catalog && !choices.length && <p>Không có kết quả phù hợp.</p>}
                        {choices.map(option => {
                            const value = target === 'categories' ? option.key : option._id
                            return <label key={value}><input type="checkbox" checked={selected[selectionKey].includes(value)} onChange={() => toggle(value)} /> {option.name}</label>
                        })}
                    </div>
                </fieldset>}
                {automatic && <fieldset className="promotion-target full" disabled={locked}>
                    <legend>Điều kiện tối thiểu</legend>
                    <div className="toolbar">
                        <label><input type="radio" name="minimumChoice" checked={!minimumRequired} onChange={() => setMinimumRequired(false)} /> Không yêu cầu</label>
                        <label><input type="radio" name="minimumChoice" checked={minimumRequired} onChange={() => setMinimumRequired(true)} /> Giá trị mua tối thiểu</label>
                    </div>
                    <small className="muted">Tính trên tổng tiền món theo giá gốc, chưa gồm phí giao hàng.</small>
                </fieldset>}
                {(!automatic || minimumRequired) && <label className={automatic ? 'field full' : 'field'}>{automatic ? 'Giá trị mua tối thiểu (USD)' : 'Tiền món tối thiểu (USD)'}
                    <input name="minimum" type="number" min="0" step="0.01" required defaultValue={item.minimum ?? 0} readOnly={locked} />
                </label>}
                {type === 'percent' && <label className={automatic ? 'field full' : 'field'}>Mức giảm tối đa{automatic ? ' / sản phẩm' : ''} (USD)
                    <input name="maximumDiscount" type="number" min="0.01" step="0.01" defaultValue={item.maximumDiscount ?? ''}
                        placeholder="Để trống nếu không giới hạn" readOnly={locked} />
                </label>}
                <label className="field">Bắt đầu (giờ Việt Nam)<input name="startsAt" type="datetime-local" required defaultValue={toVietnamInput(item.startsAt)} /></label>
                <label className="field">Kết thúc (giờ Việt Nam)<input name="endsAt" type="datetime-local" required defaultValue={toVietnamInput(item.endsAt)} /></label>
                {automatic && <label className="full"><input type="checkbox" checked={limited} onChange={event => setLimited(event.target.checked)} /> Giới hạn tổng số lượt sử dụng</label>}
                {(!automatic || limited) && <label className="field">Số lượt tối đa
                    <input name="usageLimit" type="number" required min={item.usedCount ?? 0} step="1" defaultValue={item.usageLimit ?? ''} />
                </label>}
                {!item._id && <label><input name="active" type="checkbox" /> Bật chương trình</label>}
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            {locked && <p className="muted">Điều kiện giảm giá đã khóa vì chương trình từng được áp dụng.</p>}
            <div className="form-actions">
                <button type="button" className="button button-light" onClick={onClose} disabled={busy}>Đóng</button>
                <button className="button" disabled={busy || (automatic && !catalog)}>Lưu chương trình</button>
            </div>
        </form>
    </section>
}

export default function Promotions({ url }) {
    const [promotions, setPromotions] = useState([])
    const [form, setForm] = useState(null)
    const [historyId, setHistoryId] = useState('')
    const [selectedPromotionId, setSelectedPromotionId] = useState('')
    const [history, setHistory] = useState(null)
    const [search, setSearch] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)
    const endpoint = `${url}/api/promotions`
    const token = localStorage.getItem('token')
    const list = useCallback(async (signal) => {
        setLoading(true)
        setError('')
        try {
            const { data } = await axios.get(endpoint, { signal, headers: { Authorization: `Bearer ${token}` } })
            setPromotions(data.data)
            setSelectedPromotionId(previous => data.data.some(item => item._id === previous) ? previous : '')
        } catch (error) {
            if (!axios.isCancel(error)) setError(errorMessage(error))
        } finally {
            if (!signal?.aborted) setLoading(false)
        }
    }, [endpoint, token])

    useEffect(() => {
        const controller = new AbortController()
        list(controller.signal)
        return () => controller.abort()
    }, [list])

    useEffect(() => {
        if (!historyId) return
        const controller = new AbortController()
        axios.get(`${endpoint}/${historyId}/history`, {
            signal: controller.signal, headers: { Authorization: `Bearer ${token}` },
        })
            .then(({ data }) => setHistory({ orders: data.data.orders, usedCount: data.data.usedCount }))
            .catch((error) => { if (!axios.isCancel(error)) setHistory({ error: errorMessage(error) }) })
        return () => controller.abort()
    }, [endpoint, historyId, token])

    const save = async (method, suffix, values, closeForm = false) => {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            const { data } = await axios({ method, url: endpoint + suffix, data: values,
                headers: { Authorization: `Bearer ${token}` } })
            setPromotions((previous) => previous.some((item) => item._id === data.data._id)
                ? previous.map((item) => item._id === data.data._id ? data.data : item)
                : [data.data, ...previous])
            if (closeForm) setForm(null)
            toast.success('Đã lưu chương trình.')
        } catch (error) {
            setError(errorMessage(error))
        } finally {
            setBusy(false)
        }
    }
    const historyPromotion = promotions.find(item => item._id === historyId)
    const selectedPromotion = promotions.find(item => item._id === selectedPromotionId)
    const compact = Boolean(selectedPromotion)
    const keyword = search.trim().toLocaleLowerCase('vi')
    const visible = promotions.filter((item) => [item.code, item.name].some((value) => value.toLocaleLowerCase('vi').includes(keyword)))
    const changeHistory = (id) => {
        if (id === historyId) return
        setHistory(null)
        setHistoryId(id)
    }
    return (
        <div className="promotions-page">
            <div className="page-heading">
                <h1>Ưu đãi và mã giảm giá</h1>
                <div className="toolbar">
                    <button className="button button-light" disabled={loading || busy} onClick={() => { changeHistory(''); list() }}>Làm mới</button>
                    <button className="button" disabled={busy} onClick={() => { setError(''); setForm({ mode: 'choose' }) }}>Tạo chương trình</button>
                </div>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            {form?.mode === 'choose' && <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="promotion-choice-title">
                <div className="panel-heading"><h2 id="promotion-choice-title">Tạo khuyến mãi</h2>
                    <button className="button button-light" onClick={() => setForm(null)}>Đóng</button></div>
                <div className="panel-body promotion-choices">
                    <button onClick={() => setForm({ mode: 'voucher' })}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 4h18v5a3 3 0 0 0 0 6v5H3v-5a3 3 0 0 0 0-6V4ZM8 8h8v8H8Z" /></svg>
                        <strong>Tạo mã khuyến mãi</strong><span>Khách đăng nhập nhập mã để được giảm giá đơn hàng.</span></button>
                    <button onClick={() => setForm({ mode: 'automatic' })}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 8h18v4H3ZM5 12v9h14v-9M12 8v13M12 8H8a3 3 0 1 1 3-3l1 3Zm0 0h4a3 3 0 1 0-3-3l-1 3Z" /></svg>
                        <strong>Tạo chương trình khuyến mãi</strong><span>Tự động giảm giá các sản phẩm hoặc danh mục được chọn.</span></button>
                </div>
            </section></div>}
            {form && form.mode !== 'choose' && <PromotionForm key={form._id || form.mode} item={form} url={url} busy={busy}
                onClose={() => setForm(null)}
                onSave={(values) => save(form._id ? 'put' : 'post', form._id ? `/${form._id}` : '', values, true)} />}
            <div className={`promotion-layout${compact ? ' promotion-layout--expanded' : ''}`}>
                <section className="panel promotions-list-panel">
                    <div className="promotion-search">
                        <input type="search" aria-label="Tìm chương trình" placeholder="Tìm mã hoặc tên chương trình…" value={search}
                            onChange={event => setSearch(event.target.value)} />
                    </div>
                    {loading ? <p className="empty-state">Đang tải…</p> : visible.length === 0 ?
                        <p className="empty-state">Chưa có chương trình phù hợp.</p> : (
                            <div className="table-scroll promotion-table-wrap">
                                <table className="data-table promotions-table">
                                    <colgroup>{(compact ? [43, 18, 30, 9] : [32, 11, 20, 10, 12, 15]).map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
                                    <thead><tr>{(compact ? ['Chương trình', 'Ưu đãi', 'Hiệu lực', 'Thao tác'] :
                                        ['Chương trình', 'Giá trị giảm', 'Thời gian áp dụng', 'Lượt dùng', 'Trạng thái', 'Thao tác']).map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                                    <tbody>{visible.map(item => {
                                        const expired = Date.parse(item.endsAt) <= Date.now()
                                        const status = expired ? 'Hết hạn' : item.active ? 'Đã bật' : 'Đã tắt'
                                        const badge = <span className={`promotion-status promotion-status--${expired ? 'expired' : item.active ? 'active' : 'inactive'}`}>{status}</span>
                                        return <tr key={item._id} tabIndex={0} aria-selected={item._id === selectedPromotionId}
                                            className={item._id === selectedPromotionId ? 'promotion-selected-row' : undefined}
                                            onClick={() => setSelectedPromotionId(item._id)} onKeyDown={event => {
                                                if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {
                                                    event.preventDefault(); setSelectedPromotionId(item._id)
                                                }
                                            }}>
                                            <td data-label="Chương trình"><div className="promotion-program">
                                                <strong className="promotion-code">{item.code}</strong>
                                                <span className="promotion-name">{item.name}</span>
                                                <small>{item.mode === 'automatic' ? 'Giảm giá sản phẩm tự động' :
                                                    item.type === 'fixed' ? 'Khuyến mãi theo hóa đơn' : 'Mã khuyến mãi'}</small>
                                            </div></td>
                                            <td data-label={compact ? 'Ưu đãi' : 'Giá trị giảm'} className="promotion-discount"><strong>{promotionValue(item)}</strong>
                                                {compact && <small className="promotion-compact-usage">{usageText(item)} lượt</small>}</td>
                                            <td data-label={compact ? 'Hiệu lực' : 'Thời gian áp dụng'} className="promotion-dates">
                                                <time dateTime={item.startsAt}>{dateDisplay.format(new Date(item.startsAt))}</time>
                                                <time dateTime={item.endsAt}>{dateDisplay.format(new Date(item.endsAt))}</time>
                                                {compact && badge}
                                            </td>
                                            {!compact && <><td data-label="Lượt dùng"><strong className="promotion-usage">{usageText(item)}</strong></td>
                                                <td data-label="Trạng thái">{badge}</td></>}
                                            <td data-label="Thao tác"><PromotionActions item={item} compact={compact} busy={busy}
                                                onEdit={() => { setError(''); setForm(item) }}
                                                onToggle={() => save('patch', `/${item._id}/status`, { active: !item.active })}
                                                onHistory={() => changeHistory(item._id)} /></td>
                                        </tr>
                                    })}</tbody>
                                </table>
                            </div>
                        )}
                </section>
                {selectedPromotion && <PromotionDetails key={selectedPromotion._id} promotion={selectedPromotion} discount={promotionValue(selectedPromotion)}
                    url={url} token={token} onClose={() => setSelectedPromotionId('')} />}
            </div>
            {historyPromotion && (
                <section className="panel">
                    <div className="panel-heading">
                        <div><h2>Lịch sử {historyPromotion.code}</h2><p>{usageText({ ...historyPromotion, usedCount: history?.usedCount ?? historyPromotion.usedCount })} lượt đã dùng</p></div>
                        <button className="button button-light" onClick={() => changeHistory('')}>Đóng</button>
                    </div>
                    {!history ? <p className="empty-state">Đang tải lịch sử…</p> : history.error ?
                        <p className="panel-body form-error" role="alert">{history.error}</p> : !history.orders.length ?
                            <p className="empty-state">Chưa có đơn áp dụng.</p> : (
                                <div className="table-scroll">
                                    <table className="data-table">
                                        <thead><tr><th>Mã đơn</th><th>Thời điểm áp dụng</th><th>Giảm giá</th><th>Phải thu</th><th>Lượt sử dụng</th></tr></thead>
                                        <tbody>{history.orders.map((order) => (
                                            <tr key={order._id}>
                                                <td>{order.orderCode || order._id}</td><td>{dateDisplay.format(new Date(order.date))}</td>
                                                <td>{formatMoney(order.discountAmount)}</td><td>{formatMoney(order.amount)}</td>
                                                <td>{order.status === 'CANCELLED' ? 'Đã hoàn lượt' : 'Đã sử dụng'}</td>
                                            </tr>
                                        ))}</tbody>
                                    </table>
                                </div>
                            )}
                </section>
            )}
        </div>
    )
}
