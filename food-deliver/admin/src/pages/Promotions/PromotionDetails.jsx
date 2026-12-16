import { useEffect, useState } from 'react'
import axios from 'axios'
import { formatMoney } from '../../../../shared/money.js'

const sections = [
    { key: 'products', title: 'KM theo sản phẩm', columns: ['Sản phẩm', 'Giảm giá'], widths: [75, 25],
        empty: 'Không có sản phẩm áp dụng', icon: 'M4 3v7a3 3 0 0 0 6 0V3M7 3v19M18 22V3c-4 3-4 9 0 10' },
    { key: 'invoices', title: 'KM theo hóa đơn', columns: ['Mức tiền HĐ', 'Giảm giá'], widths: [60, 40],
        empty: 'Không có khuyến mãi theo hóa đơn', icon: 'M5 3h14v19l-3-2-4 2-4-2-3 2V3ZM8 7h8M8 11h8M8 15h5' },
    { key: 'vouchers', title: 'KM theo Voucher', columns: ['Mã voucher', 'Giảm giá'], widths: [65, 35],
        empty: 'Không có voucher áp dụng', icon: 'M3 4h18v5a3 3 0 0 0 0 6v5H3v-5a3 3 0 0 0 0-6V4ZM9 8v8M15 8v8' },
]

export default function PromotionDetails({ promotion, discount, url, token, onClose }) {
    const [result, setResult] = useState(null)
    const campaign = promotion.mode === 'campaign'
    const automatic = promotion.mode === 'automatic' || (campaign && promotion.products?.length > 0)
    useEffect(() => {
        if (!automatic) return
        const controller = new AbortController()
        axios.get(`${url}/api/promotions/catalog`, {
            signal: controller.signal, timeout: 15000, headers: { Authorization: `Bearer ${token}` },
        }).then(({ data }) => {
            if (!Array.isArray(data.data?.products)) throw new Error('Dữ liệu sản phẩm không hợp lệ.')
            if (!controller.signal.aborted) setResult({ promotion, products: data.data.products })
        }).catch(error => {
            if (!controller.signal.aborted) setResult({ promotion, error: error.response?.data?.message || 'Không tải được dữ liệu áp dụng. Vui lòng thử Làm mới.' })
        })
        return () => controller.abort()
    }, [automatic, promotion, url, token])

    const current = result?.promotion === promotion ? result : null
    const loading = automatic && !current
    const value = rule => rule.type === 'price' ? `Đồng giá ${formatMoney(rule.value)}` : rule.type === 'percent' ? `${rule.value}%` : formatMoney(rule.value)
    const productRules = campaign ? promotion.products || [] : promotion.mode === 'automatic' ? [promotion] : []
    const products = productRules.flatMap((rule, index) => (current?.products || []).filter(product => rule.target === 'products'
        ? rule.productIds?.includes(product._id)
        : rule.target === 'categories' && rule.categories?.includes(product.category?.trim().toLocaleLowerCase('vi')))
        .map(product => ({ id: `${index}-${product._id}`, name: product.name, code: product.code, discount: value(rule) })))
    const rows = {
        products,
        invoices: (campaign ? promotion.invoices || [] : []).map((rule, index) => ({ id: index,
            name: rule.minimum > 0 ? `Từ ${formatMoney(rule.minimum)}` : 'Không yêu cầu',
            title: 'Tính trên tiền món sau giảm sản phẩm, chưa gồm phí giao hàng.', discount: value(rule) })),
        vouchers: (campaign ? promotion.vouchers || [] : promotion.mode !== 'automatic' ? [promotion] : [])
            .map(rule => ({ id: rule._id || rule.code, name: rule.code, discount: value(rule) })),
    }
    return <>
        <div className="promotion-details-heading">
            <h2 id="promotion-details-title">Chi tiết áp dụng — {promotion.code}</h2>
            <button type="button" className="button button-light promotion-details-close" title="Đóng chi tiết áp dụng" aria-label="Đóng chi tiết áp dụng" onClick={onClose}>×</button>
        </div>
        {sections.map(section => {
            const pending = section.key === 'products' && loading
            const error = section.key === 'products' && current?.error
            return <section key={section.key} className={`panel promotion-subform promotion-subform--${section.key}`} aria-label={section.title}>
            <div className="promotion-subform-heading">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={section.icon} /></svg>
                <h3>{section.title}</h3>
            </div>
            <div className="promotion-subform-content" aria-busy={pending}>
                <table className="data-table promotion-subtable">
                    <colgroup>{section.widths.map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
                    <thead><tr>{section.columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                    <tbody>{!pending && !error && rows[section.key].map(row => <tr key={row.id}>
                        <td><strong title={row.title} className={section.key === 'vouchers' ? 'promotion-code' : 'promotion-product-name'}>{row.name}</strong>
                            {row.code && <small className="promotion-product-code" title={row.code}>{row.code}</small>}</td>
                        <td className="promotion-discount"><strong>{row.discount || discount}</strong></td>
                    </tr>)}</tbody>
                </table>
                {pending ? <p className="promotion-substate" role="status">Đang tải dữ liệu…</p> : error ?
                    <p className="promotion-substate form-error" role="alert">{error}</p> : rows[section.key].length === 0 &&
                    <p className="promotion-substate">{section.empty}</p>}
            </div>
        </section>})}
    </>
}
