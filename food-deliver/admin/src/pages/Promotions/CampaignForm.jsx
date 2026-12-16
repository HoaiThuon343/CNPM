import { useEffect, useState } from 'react'
import axios from 'axios'

const labels = { products: 'Khuyến mãi theo sản phẩm', invoices: 'Khuyến mãi theo hóa đơn', vouchers: 'Khuyến mãi theo voucher' }
const dateInput = value => value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : ''
const newRule = group => ({ type: group === 'invoices' ? 'fixed' : 'percent', value: '', minimum: 0,
    maximumDiscount: '', ...(group === 'products' && { target: 'products', productIds: [], categories: [] }),
    ...(group === 'vouchers' && { code: '', usageLimit: '' }) })

export default function CampaignForm({ item, url, busy, onClose, onSave }) {
    const [rules, setRules] = useState(() => Object.fromEntries(Object.keys(labels).map(group =>
        [group, item[group] || (item._id ? [] : [newRule(group)])])))
    const [catalog, setCatalog] = useState(null)
    const [error, setError] = useState('')
    const locked = item.hasBeenUsed
    const token = localStorage.getItem('token')
    useEffect(() => {
        const controller = new AbortController()
        axios.get(`${url}/api/promotions/catalog`, { signal: controller.signal, headers: { Authorization: `Bearer ${token}` } })
            .then(({ data }) => setCatalog(data.data))
            .catch(error => { if (!axios.isCancel(error)) setError('Không tải được danh sách món và danh mục. Vui lòng thử lại.') })
        return () => controller.abort()
    }, [url, token])
    const change = (group, index, key, value) => setRules(previous => ({ ...previous,
        [group]: previous[group].map((rule, i) => i === index ? { ...rule, [key]: value } : rule) }))
    const submit = event => {
        event.preventDefault()
        if (!Object.values(rules).some(rows => rows.length)) { setError('Chọn ít nhất một hình thức khuyến mãi.'); return }
        if (rules.products.some(rule => !(rule.target === 'products' ? rule.productIds : rule.categories).length)) {
            setError('Chọn sản phẩm hoặc danh mục cho từng dòng khuyến mãi.'); return
        }
        const values = Object.fromEntries(new FormData(event.currentTarget))
        setError('')
        onSave({ ...values, ...rules, mode: 'campaign', active: values.active === 'on',
            usageLimit: values.usageLimit === '' ? null : values.usageLimit,
            vouchers: rules.vouchers.map(rule => ({ ...rule, usageLimit: rule.usageLimit === '' ? null : rule.usageLimit })),
            startsAt: `${values.startsAt}:00+07:00`, endsAt: `${values.endsAt}:00+07:00` })
    }
    return <section className="panel campaign-form">
        <div className="panel-heading"><h2>{item._id ? 'Chỉnh sửa chương trình' : 'Tạo chương trình khuyến mãi'}</h2>
            <button type="button" className="button button-light" aria-label="Đóng biểu mẫu" disabled={busy} onClick={onClose}>×</button></div>
        <form className="panel-body" onSubmit={submit}>
            <fieldset disabled={busy}>
                <div className="form-grid">
                    <label className="field">Mã chương trình<input name="code" required maxLength={24} pattern={'[A-Za-z0-9_\\-]+'} defaultValue={item.code} /></label>
                    <label className="field">Tên chương trình<input name="name" required maxLength={120} defaultValue={item.name} /></label>
                    <label className="field full">Mô tả<textarea name="description" rows={2} maxLength={500} defaultValue={item.description} /></label>
                    <label className="field">Bắt đầu (giờ Việt Nam)<input name="startsAt" type="datetime-local" required defaultValue={dateInput(item.startsAt)} /></label>
                    <label className="field">Kết thúc (giờ Việt Nam)<input name="endsAt" type="datetime-local" required defaultValue={dateInput(item.endsAt)} /></label>
                    <label className="field">Giới hạn lượt toàn chương trình<input name="usageLimit" type="number" min={item.usedCount || 0} step="1"
                        placeholder="Để trống nếu không giới hạn" defaultValue={item.usageLimit ?? ''} /></label>
                    {!item._id && <label><input type="checkbox" name="active" /> Bật chương trình</label>}
                </div>
                {Object.entries(labels).map(([group, label]) => <section className="campaign-rule-group" key={group}>
                    <h3><label><input type="checkbox" checked={rules[group].length > 0} disabled={locked}
                        onChange={event => setRules(previous => ({ ...previous, [group]: event.target.checked ? [newRule(group)] : [] }))} /> {label}</label></h3>
                    {rules[group].map((rule, index) => <fieldset className="campaign-rule" disabled={locked} key={index}>
                        <legend>Dòng {index + 1}</legend>
                        {group === 'products' && <>
                            <label className="field">Sản phẩm áp dụng<select aria-label={`Phạm vi sản phẩm dòng ${index + 1}`} value={rule.target}
                                onChange={event => change(group, index, 'target', event.target.value)}>
                                <option value="products">Sản phẩm</option><option value="categories">Danh mục sản phẩm</option>
                            </select></label>
                            <div className="promotion-options">
                                {(catalog?.[rule.target] || []).map(option => {
                                    const key = rule.target === 'products' ? 'productIds' : 'categories'
                                    const id = rule.target === 'products' ? option._id : option.key
                                    return <label key={id}><input type="checkbox" checked={rule[key].includes(id)}
                                        onChange={event => change(group, index, key, event.target.checked ? [...rule[key], id] : rule[key].filter(value => value !== id))} /> {option.name}</label>
                                })}
                            </div>
                        </>}
                        <div className="campaign-rule-fields">
                            {group === 'vouchers' && <label className="field">Mã voucher<input aria-label={`Mã voucher dòng ${index + 1}`} value={rule.code} required
                                maxLength={24} pattern={'[A-Za-z0-9_\\-]+'} onChange={event => change(group, index, 'code', event.target.value)} /></label>}
                            <label className="field">Loại giảm<select aria-label={`${label} - loại giảm dòng ${index + 1}`} value={rule.type} onChange={event => change(group, index, 'type', event.target.value)}>
                                <option value="percent">Theo phần trăm</option><option value="fixed">Số tiền cố định</option>
                                {group === 'products' && <option value="price">Đồng giá</option>}
                            </select></label>
                            <label className="field">{rule.type === 'price' ? 'Giá đồng giá (USD)' : `Giá trị giảm (${rule.type === 'percent' ? '%' : 'USD'})`}
                                <input aria-label={`${label} - giá trị dòng ${index + 1}`} type="number" required min="0.01" max={rule.type === 'percent' ? 100 : undefined}
                                    step="0.01" value={rule.value} onChange={event => change(group, index, 'value', event.target.value)} /></label>
                            <label className="field">Tiền món tối thiểu (USD)<input aria-label={`${label} - tối thiểu dòng ${index + 1}`} type="number" min="0" step="0.01" required
                                value={rule.minimum} onChange={event => change(group, index, 'minimum', event.target.value)} /></label>
                            {rule.type === 'percent' && <label className="field">Mức giảm tối đa{group === 'products' ? ' / món' : ''} (USD)
                                <input type="number" min="0.01" step="0.01" placeholder="Không giới hạn" value={rule.maximumDiscount ?? ''}
                                    onChange={event => change(group, index, 'maximumDiscount', event.target.value)} /></label>}
                            {group === 'vouchers' && <label className="field">Giới hạn lượt của mã<input aria-label={`Giới hạn voucher dòng ${index + 1}`} type="number" min={rule.usedCount || 0} step="1"
                                placeholder="Không giới hạn" value={rule.usageLimit ?? ''} onChange={event => change(group, index, 'usageLimit', event.target.value)} /></label>}
                        </div>
                        <button type="button" className="button-link button-danger" onClick={() => setRules(previous => ({ ...previous, [group]: previous[group].filter((_, i) => i !== index) }))}>Bỏ dòng</button>
                    </fieldset>)}
                    {rules[group].length > 0 && <>
                        <p className="muted">{group === 'products' ? 'Điều kiện tối thiểu tính trên tiền món theo giá gốc. Chọn giá tốt nhất cho từng món.' :
                            group === 'invoices' ? 'Tự động chọn mức giảm tốt nhất trên tiền món sau giảm sản phẩm.' :
                                'Khách nhập một mã. Điều kiện tính trên tiền món còn lại sau giảm hóa đơn.'}</p>
                        <button type="button" className="button button-light" disabled={locked || rules[group].length >= 50}
                            onClick={() => setRules(previous => ({ ...previous, [group]: [...previous[group], newRule(group)] }))}>＋ Thêm dòng</button>
                    </>}
                </section>)}
            </fieldset>
            {error && <p className="form-error" role="alert">{error}</p>}
            {locked && <p className="muted">Điều kiện giảm giá đã khóa vì chương trình từng được áp dụng.</p>}
            <div className="form-actions"><button type="button" className="button button-light" disabled={busy} onClick={onClose}>Hủy</button>
                <button className="button" disabled={busy || (!catalog && rules.products.length > 0)}>Lưu chương trình</button></div>
        </form>
    </section>
}
