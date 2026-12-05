import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { formatMoney } from '../../../../shared/money.js'

const dateDisplay = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
})
const toVietnamInput = (value) => value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : ''
const promotionValue = item => item.type === 'price' ? `Đồng giá ${formatMoney(item.value)}` : item.type === 'percent' ? `${item.value}%` : formatMoney(item.value)
const usageText = item => `${item.usedCount || 0}/${item.usageLimit == null ? 'Không giới hạn' : item.usageLimit}`
const errorMessage = (error) => error.response?.data?.message || 'Không kết nối được máy chủ. Vui lòng thử lại.'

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
    const selected = promotions.find((item) => item._id === historyId)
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
            <section className="panel">
                <div className="panel-heading toolbar">
                    <input type="search" aria-label="Tìm chương trình" placeholder="Tìm mã hoặc tên" value={search}
                        onChange={(event) => setSearch(event.target.value)} />
                </div>
                {loading ? <p className="empty-state">Đang tải…</p> : visible.length === 0 ?
                    <p className="empty-state">Chưa có chương trình phù hợp.</p> : (
                        <div className="table-scroll">
                            <table className="data-table">
                                <thead><tr><th>Chương trình</th><th>Giá trị giảm</th><th>Thời gian áp dụng</th><th>Lượt dùng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                                <tbody>{visible.map((item) => (
                                    <tr key={item._id}>
                                        <td><strong>{item.code}</strong><br />{item.name}<br /><small>{item.mode === 'automatic' ? 'Giảm giá sản phẩm tự động' : 'Mã khuyến mãi'}</small></td>
                                        <td>{promotionValue(item)}</td>
                                        <td>{dateDisplay.format(new Date(item.startsAt))}<br />{dateDisplay.format(new Date(item.endsAt))}</td>
                                        <td>{usageText(item)}</td>
                                        <td>{Date.parse(item.endsAt) <= Date.now() ? 'Hết hạn' : item.active ? 'Đã bật' : 'Đã tắt'}</td>
                                        <td>
                                            <div className="toolbar">
                                                <button className="button button-light" disabled={busy} onClick={() => { setError(''); setForm(item) }}>Sửa</button>
                                                <button className="button button-light" disabled={busy}
                                                    onClick={() => save('patch', `/${item._id}/status`, { active: !item.active })}>{item.active ? 'Tắt' : 'Bật'}</button>
                                                <button className="button button-link" onClick={() => changeHistory(item._id)}>Lịch sử</button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        </div>
                    )}
            </section>
            {selected && (
                <section className="panel">
                    <div className="panel-heading">
                        <div><h2>Lịch sử {selected.code}</h2><p>{usageText({ ...selected, usedCount: history?.usedCount ?? selected.usedCount })} lượt đã dùng</p></div>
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
