import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { formatMoney } from '../../../../shared/money.js'
import { reportSections } from './reportSections'
import ProductReport from './ProductReport'
import { productReport } from './productReportData'
import './Reports.css'

const cycles = { day: 'Ngày', month: 'Tháng', quarter: 'Quý', year: 'Năm' }
const paymentNames = { PAID: 'Đã thanh toán', UNPAID: 'Chưa thanh toán' }
const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 })
const money = (value, currency) => currency === 'VND' ? `${number.format(value)} đ` : formatMoney(value / 100)
const dayLabel = value => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : value
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0)
const optionName = item => `${item.code} · ${item.name}`

function formatCell(row, [key, , type]) {
    if (type === 'USD') return money(row[key], 'USD')
    if (type === 'currency') return money(row[key], row.currency)
    if (type === 'number') return number.format(row[key])
    if (key === 'date') return dayLabel(row[key])
    if (key === 'low') return row.low ? 'Cần nhập thêm' : 'Đủ mức tồn'
    return row[key]
}

function revenueTable(rows, from, to, cycle) {
    const periods = []
    const date = new Date(from + 'T00:00:00Z')
    const end = new Date(to + 'T00:00:00Z')
    const sameYear = from.slice(0, 4) === to.slice(0, 4)
    if (cycle !== 'day') date.setUTCDate(1)
    if (cycle === 'quarter') date.setUTCMonth(Math.floor(date.getUTCMonth() / 3) * 3)
    if (cycle === 'year') date.setUTCMonth(0)
    while (date <= end) {
        const day = date.toISOString().slice(0, 10)
        const year = day.slice(0, 4)
        const quarter = Math.ceil((date.getUTCMonth() + 1) / 3)
        const key = cycle === 'quarter' ? `${year} – Q${quarter}` : day.slice(0, cycle === 'year' ? 4 : cycle === 'month' ? 7 : 10)
        const label = cycle === 'quarter' ? `Quý ${quarter}${sameYear ? '' : '/' + year}` : cycle === 'month' ? `${day.slice(5, 7)}/${year}` : dayLabel(key)
        periods.push([key, label, 'USD'])
        if (cycle === 'day') date.setUTCDate(date.getUTCDate() + 1)
        else date.setUTCMonth(date.getUTCMonth() + (cycle === 'year' ? 12 : cycle === 'quarter' ? 3 : 1))
    }
    const values = new Map(rows.map(row => [row.date, row]))
    return {
        columns: [['name', sameYear ? from.slice(0, 4) : 'Chỉ tiêu'], ...periods, ['total', 'Tổng cộng', 'USD']],
        rows: [['amount', 'Tổng thu'], ['expenses', 'Tổng chi'], ['balance', 'Lợi nhuận']].map(([key, name]) => ({
            name, total: sum(rows, key), ...Object.fromEntries(periods.map(([period]) => [period, values.get(period)?.[key] || 0])),
        })),
    }
}

function summaries(section, data, columns) {
    const { rows } = data
    if (section === 'stock') return [['Dưới mức tối thiểu', number.format(rows.filter(row => row.low).length)]]
    if (section === 'cash-flow') return []
    if (section === 'purchases') {
        const currencies = new Set(['USD', ...rows.map(row => row.currency)])
        return [['Số phiếu đã xác nhận', number.format(rows.length)], ...[...currencies].map(currency => [
            `Tổng chi (${currency})`, money(sum(rows.filter(row => row.currency === currency), 'amount'), currency),
        ])]
    }
    const cards = columns.flatMap(([key, label, type]) => {
        if (type === 'USD') return [[label, money(sum(rows, key), 'USD')]]
        if (type === 'number') return [[label, number.format(sum(rows, key))]]
        return []
    })
    if (section === 'revenue') cards.push(['Giá trị đơn đang xử lý trong kỳ', money(data.processing, 'USD')])
    return cards
}

function periodTable(rows, periods, metric, label, field = 'year') {
    const type = metric === 'count' ? 'number' : 'USD'
    const keys = periods.map(([key]) => key)
    const groups = new Map()
    for (const row of rows) {
        if (!groups.has(row.id)) groups.set(row.id, { name: row.name, period: row[field], total: 0, ...Object.fromEntries(keys.map(key => [key, 0])) })
        const group = groups.get(row.id)
        if (row[field] > group.period) { group.name = row.name; group.period = row[field] }
        group[row[field]] += row[metric]
        group.total += row[metric]
    }
    const values = [...groups.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'))
    return {
        columns: [['name', label], ...periods.map(([key, title]) => [key, title, type]), ['total', 'Tổng cộng', type]],
        rows: [...values, { name: 'Tổng cộng', total: sum(values, 'total'), ...Object.fromEntries(keys.map(key => [key, sum(values, key)])) }],
    }
}

function RevenueDonut({ row, onClose }) {
    const total = row.income + row.expenses
    const share = total ? row.income / total * 100 : 0
    return <aside className="panel report-quarter-detail" id="report-quarter-detail" aria-label="Cơ cấu thu – chi của quý">
        <div className="panel-heading"><div><h2>Cơ cấu thu – chi</h2>
            <p>{row.label}{row.label.includes('/') ? '' : ' · ' + row.key.slice(0, 4)} · USD</p></div>
            <button type="button" className="button button-light" aria-label="Đóng biểu đồ tròn" onClick={onClose}>×</button>
        </div>
        <div className="report-quarter-body">
            <div className="report-donut" role="img"
                aria-label={`${row.label}: tổng thu ${money(row.income, 'USD')}, tổng chi ${money(row.expenses, 'USD')}, chênh lệch ${money(row.balance, 'USD')}`}
                style={{ background: total ? `conic-gradient(var(--report-income) 0% ${share}%, var(--report-expense) ${share}% 100%)` : '#ede9e5' }}>
                <div className="report-donut-center">
                    <strong className={row.balance < 0 ? 'report-loss' : total ? 'report-gain' : ''}>{money(row.balance, 'USD')}</strong>
                    <small>Chênh lệch</small>
                </div>
            </div>
            <dl className="report-quarter-values">
                {[['income', 'Tổng thu', share], ['expenses', 'Tổng chi', total ? 100 - share : 0]].map(([key, label, percent]) =>
                    <div key={key}><dt><i className={key === 'income' ? 'report-income' : 'report-expense'} />
                        <span>{label}<small>{percent.toFixed(2)}%</small></span></dt><dd>{money(row[key], 'USD')}</dd></div>)}
            </dl>
        </div>
    </aside>
}

function RevenueBarChart({ rows, cycle, selectedQuarter, onSelect }) {
    const quarterly = cycle === 'quarter'
    const period = cycles[cycle].toLowerCase()
    const maximum = rows.reduce((max, row) => Math.max(max, row.income, row.expenses), 100)
    const magnitude = 10 ** Math.floor(Math.log10(maximum / 5))
    const step = Math.max(1, Math.ceil(maximum / 5 / magnitude) * magnitude)
    const ceiling = step * 5
    const width = Math.max(1000, rows.length * 130 + 90)
    const plot = { left: 90, height: 220, bottom: 240 }
    const groupWidth = (width - plot.left - 20) / rows.length
    const barWidth = Math.min(48, groupWidth / 3)
    return <section className="panel">
        <div className="panel-heading"><h2>So sánh thu – chi theo {period}</h2>
            <div className="report-chart-legend"><span><i className="report-income" />Tổng thu (Hóa đơn)</span>
                <span><i className="report-expense" />Tổng chi (Phiếu nhập)</span></div>
        </div>
        <div className="report-bar-scroll">
            <div className="report-bar-content" style={{ minWidth: Math.max(640, rows.length * 90 + 90) }}>
                <svg className="report-bar-chart" viewBox={`0 0 ${width} ${quarterly ? 255 : 290}`} preserveAspectRatio="none"
                    role="img"
                    aria-label={`So sánh tổng thu và tổng chi theo ${period}. Số liệu chi tiết trong bảng bên dưới.`}>
                    {Array.from({ length: 6 }, (_, index) => {
                        const y = plot.bottom - index / 5 * plot.height
                        return <g key={index}>
                            <line x1={plot.left} x2={width - 20} y1={y} y2={y} className="report-grid-line" />
                            <text x={plot.left - 14} y={y + 5} textAnchor="end">{money(step * index, 'USD')}</text>
                        </g>
                    })}
                    {rows.map((row, index) => {
                        const center = plot.left + groupWidth * (index + 0.5)
                        return <g key={row.key} className={quarterly ? 'report-quarter-bars' : undefined}
                            onClick={quarterly ? () => onSelect(row.key) : undefined}>
                            {quarterly && <rect className={selectedQuarter === row.key ? 'report-quarter-highlight' : undefined}
                                x={plot.left + groupWidth * index} y="0" width={groupWidth} height={plot.bottom} rx="12" fill="transparent" />}
                            {[['income', 'Tổng thu', center - barWidth - 4], ['expenses', 'Tổng chi', center + 4]].map(([key, label, x]) => {
                                const height = row[key] / ceiling * plot.height
                                return <g key={key}>
                                    <rect className={key === 'income' ? 'report-income' : 'report-expense'} x={x} y={plot.bottom - height} width={barWidth} height={height} rx="6">
                                        <title>{row.label} · {label}: {money(row[key], 'USD')}</title>
                                    </rect>
                                    {quarterly && row[key] > 0 && <text className={`report-${key}-label`} x={x + barWidth / 2}
                                        y={Math.max(16, plot.bottom - height - 8)} textAnchor="middle">{money(row[key], 'USD')}</text>}
                                </g>
                            })}
                            {!quarterly && <text x={center} y={plot.bottom + 30} textAnchor="middle">{row.label}</text>}
                        </g>
                    })}
                </svg>
                {quarterly && <div className="report-quarter-buttons" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))`,
                    paddingLeft: `${plot.left / width * 100}%`, paddingRight: `${20 / width * 100}%` }}>
                    {rows.map(row => <button type="button" key={row.key} aria-pressed={selectedQuarter === row.key}
                        aria-controls="report-quarter-detail" onClick={() => onSelect(row.key)}>{row.label}</button>)}
                </div>}
            </div>
        </div>
        {quarterly && <p className="report-quarter-hint">Chọn một quý để xem cơ cấu thu – chi. Nhấn lại quý đang chọn để đóng.</p>}
    </section>
}

function ReportView({ section, url }) {
    const { title, columns, byYear, note } = reportSections[section]
    const stock = section === 'stock'
    const yearly = section === 'staff' || section === 'customers'
    const matrix = section === 'revenue' || section === 'products' || yearly
    const currentYear = Number(today().slice(0, 4))
    const [filters, setFilters] = useState(() => ({
        from: today().slice(0, section === 'revenue' ? 4 : 7) + (section === 'revenue' ? '-01-01' : '-01'),
        to: section === 'revenue' ? today().slice(0, 4) + '-12-31' : today(), year: today().slice(0, 4),
        top: '10', cycle: ['revenue', 'products'].includes(section) ? 'quarter' : 'day', status: '', supplier: '', ingredient: '',
        fromYear: String(Number(today().slice(0, 4)) - 2), toYear: today().slice(0, 4), metric: 'count',
    }))
    const [result, setResult] = useState(null)
    const [lookup, setLookup] = useState({ suppliers: [], ingredients: [] })
    const [refresh, setRefresh] = useState(0)
    const [exporting, setExporting] = useState(false)
    const [selectedQuarter, setSelectedQuarter] = useState('')
    const selectQuarter = key => setSelectedQuarter(previous => previous === key ? '' : key)
    const change = (key, value) => {
        setSelectedQuarter('')
        setFilters(previous => ({ ...previous, [key]: value }))
    }
    const yearValid = /^\d{4}$/.test(filters.year) && Number(filters.year) >= 1900
    let { from, to } = filters
    if (byYear) {
        from = `${filters.year}-01-01`
        to = `${filters.year}-12-31`
    }
    if (yearly) { from = filters.fromYear + '-01-01'; to = filters.toYear + '-12-31' }
    const valid = stock || (yearly ? [filters.fromYear, filters.toYear].every(year => /^\d{4}$/.test(year) && Number(year) >= 1900) && filters.fromYear <= filters.toYear : byYear ? yearValid : from && to && from <= to)
    const params = new URLSearchParams(stock ? {} : { from, to })
    if (section === 'revenue' || section === 'products') params.set('cycle', filters.cycle)
    if (section === 'invoices' && filters.status) params.set('status', filters.status)
    if (section === 'purchases') {
        if (filters.supplier) params.set('supplier', filters.supplier)
        if (filters.ingredient) params.set('ingredient', filters.ingredient)
    }
    const endpoint = `${url}/api/order/reports/${section}?${params}`
    const requestKey = `${endpoint}:${refresh}`
    const token = localStorage.getItem('token')

    useEffect(() => {
        if (!valid) return
        const controller = new AbortController()
        axios.get(endpoint, {
            headers: { Authorization: `Bearer ${token}` }, timeout: 15000, signal: controller.signal,
        }).then(({ data }) => {
            if (controller.signal.aborted) return
            setResult({ key: requestKey, data: data.data })
            if (data.data.suppliers) {
                const { suppliers, ingredients } = data.data
                setLookup({ suppliers, ingredients })
            }
        }).catch(error => {
            if (!controller.signal.aborted)
                setResult({ key: requestKey, error: error.response?.data?.message || 'Không tải được báo cáo. Vui lòng thử lại.' })
        })
        return () => controller.abort()
    }, [endpoint, requestKey, token, valid])

    const current = valid && result?.key === requestKey ? result : null
    const data = current?.data
    const productLimit = filters.top === 'all' ? null : Number(filters.top)
    const products = data && section === 'products' ? productReport(data.rows, productLimit, filters.cycle) : null
    const table = data && section === 'revenue' ? revenueTable(data.rows, from, to, filters.cycle) :
        products ? products.table :
        data && yearly ? periodTable(data.rows,
            Array.from({ length: Number(filters.toYear) - Number(filters.fromYear) + 1 }, (_, index) => {
                const year = String(Number(filters.fromYear) + index)
                return [year, year]
            }), filters.metric, section === 'staff' ? 'Nhân viên' : 'Khách hàng') : { columns, rows: data?.rows || [] }
    const revenueRows = data && section === 'revenue' ? table.columns.slice(1, -1).map(([key, label]) => ({
        key, label, income: table.rows[0][key], expenses: table.rows[1][key], balance: table.rows[2][key],
    })) : []
    const selected = section === 'revenue' && filters.cycle === 'quarter' && revenueRows.find(row => row.key === selectedQuarter)
    const cellClass = (row, key) => [
        selected?.key === key && 'report-selected-column',
        section === 'revenue' && row?.[key] < 0 && 'report-negative',
    ].filter(Boolean).join(' ') || undefined
    const cards = products ? [['Số lượng đã bán', number.format(products.quantity)], ['Tổng tiền bán món', money(products.amount, 'USD')]] :
        data ? summaries(section, data, columns) : []
    const scope = stock ? 'Tồn kho hiện tại' : [
        `Từ ${dayLabel(from)} đến ${dayLabel(to)}`,
        section === 'products' && `${products?.selection || ''} · Theo ${cycles[filters.cycle].toLowerCase()} · Hai chỉ số tổng quan tính trên toàn bộ sản phẩm trong năm`,
        section === 'revenue' && `Theo ${cycles[filters.cycle].toLowerCase()}`,
        section === 'invoices' && (paymentNames[filters.status] || 'Mọi trạng thái thanh toán'),
        yearly && (filters.metric === 'count' ? 'Số hóa đơn' : 'Tổng tiền hóa đơn (USD)'),
        filters.supplier && lookup.suppliers.find(item => item._id === filters.supplier)?.name,
        filters.ingredient && lookup.ingredients.find(item => item._id === filters.ingredient)?.name,
    ].filter(Boolean).join(' · ')

    const exportReport = async format => {
        if (exporting || !data) return
        if (!data.rows.length) toast.info('Báo cáo trống. File xuất vẫn có tiêu đề và cột dữ liệu.')
        setExporting(true)
        try {
            const { downloadReport } = await import('./reportExport')
            await downloadReport(format, {
                section, title: products ? `${title} · ${products.selection} · Theo ${cycles[filters.cycle].toLowerCase()} · Năm ${filters.year}` : title,
                scope, cards, note, ...table, formatCell,
            })
        } catch {
            toast.error('Không xuất được báo cáo. Vui lòng thử lại.')
        } finally {
            setExporting(false)
        }
    }

    return (
        <div className={`reports-page${section === 'revenue' ? ' report-revenue-page' : section === 'products' ? ' product-report-page' : ''}`}>
            <div className="page-heading">
                <h1>{title}</h1>
                <div className="toolbar">
                    <button className="button button-light" disabled={!valid || !current} onClick={() => setRefresh(value => value + 1)}>Làm mới</button>
                    <button className="button button-light" disabled={!data || exporting} onClick={() => exportReport('xlsx')}>Xuất Excel</button>
                    <button className="button" disabled={!data || exporting} onClick={() => exportReport('pdf')}>Xuất PDF</button>
                </div>
            </div>
            {!stock && (
                <div className="panel toolbar report-filters">
                    {yearly ? <>
                        <label className="field">Từ năm<input type="number" min="1900" max="9999" value={filters.fromYear} onChange={event => change('fromYear', event.target.value)} /></label>
                        <label className="field">Đến năm<input type="number" min="1900" max="9999" value={filters.toYear} onChange={event => change('toYear', event.target.value)} /></label>
                        <label className="field">Thống kê<select value={filters.metric} onChange={event => change('metric', event.target.value)}>
                            <option value="count">Số hóa đơn</option><option value="amount">Tổng tiền hóa đơn (USD)</option>
                        </select></label>
                    </> : section === 'products' ? <>
                        <label className="field">Năm<select value={filters.year} onChange={event => change('year', event.target.value)}>
                            {Array.from({ length: currentYear - 1899 }, (_, index) => {
                                const year = currentYear - index
                                return <option key={year} value={year}>{year}</option>
                            })}
                        </select></label>
                        <label className="field">Hiển thị<select value={filters.top} onChange={event => change('top', event.target.value)}>
                            <option value="5">Top 5</option><option value="10">Top 10</option><option value="all">Tất cả</option>
                        </select></label>
                        <label className="field">Kỳ báo cáo<select value={filters.cycle} onChange={event => change('cycle', event.target.value)}>
                            {['year', 'quarter', 'month', 'day'].map(cycle => <option key={cycle} value={cycle}>Theo {cycles[cycle].toLowerCase()}</option>)}
                        </select></label>
                    </> : byYear ? (
                        <label className="field">Năm
                            <input type="number" min="1900" max="9999" value={filters.year} onChange={event => change('year', event.target.value)} />
                        </label>
                    ) : (
                        <>
                            <label className="field">Từ ngày<input type="date" value={from} onChange={event => change('from', event.target.value)} /></label>
                            <label className="field">Đến ngày<input type="date" value={to} onChange={event => change('to', event.target.value)} /></label>
                        </>
                    )}
                    {section === 'revenue' && (
                        <label className="field">Chu kỳ
                            <select value={filters.cycle} onChange={event => change('cycle', event.target.value)}>
                                {Object.entries(cycles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                    )}
                    {section === 'invoices' && (
                        <label className="field">Trạng thái thanh toán
                            <select value={filters.status} onChange={event => change('status', event.target.value)}>
                                <option value="">Tất cả</option>
                                {Object.entries(paymentNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                    )}
                    {section === 'purchases' && (
                        <>
                            <label className="field">Nhà cung cấp
                                <select value={filters.supplier} onChange={event => change('supplier', event.target.value)}>
                                    <option value="">Tất cả</option>
                                    {lookup.suppliers.map(item => <option key={item._id} value={item._id}>{optionName(item)}</option>)}
                                </select>
                            </label>
                            <label className="field">Nguyên liệu
                                <select value={filters.ingredient} onChange={event => change('ingredient', event.target.value)}>
                                    <option value="">Tất cả</option>
                                    {lookup.ingredients.map(item => <option key={item._id} value={item._id}>{optionName(item)}</option>)}
                                </select>
                            </label>
                        </>
                    )}
                </div>
            )}
            {!valid && <p className="form-error" role="alert">Chọn kỳ báo cáo hợp lệ.</p>}
            {valid && !current && <p className="panel empty-state" role="status">Đang tải báo cáo…</p>}
            {current?.error && <p className="form-error" role="alert">{current.error}</p>}
            {data && (
                <>
                    {cards.length > 0 && (
                        <div className="stat-grid report-stats">
                            {cards.map(([label, value], index) => (
                                <section className={section === 'revenue' && index === 2 && sum(data.rows, 'balance') < 0 ? 'stat-card report-loss-card' : 'stat-card'} key={label}>
                                    <p>{label}</p><strong>{value}</strong>
                                    {products && <small>Toàn bộ sản phẩm · Năm {filters.year}</small>}
                                </section>
                            ))}
                        </div>
                    )}
                    {products ? <ProductReport report={products} limit={productLimit} year={filters.year} cycle={filters.cycle} /> : <>
                        {section === 'revenue' && <RevenueBarChart rows={revenueRows} cycle={filters.cycle} selectedQuarter={selectedQuarter} onSelect={selectQuarter} />}
                        <div className={section === 'revenue' ? `report-revenue-details${selected ? ' has-quarter' : ''}` : undefined}>
                            <section className="panel">
                                <div className="panel-heading"><h2>Số liệu chi tiết</h2></div>
                                <div className="table-scroll">
                                    <table className={`data-table${matrix ? ' report-matrix' : ''}`}>
                                        <thead><tr>{table.columns.map(([key, label]) => <th key={key} scope="col" className={cellClass(null, key)}>
                                            {section === 'revenue' && filters.cycle === 'quarter' && key !== 'name' && key !== 'total'
                                                ? <button type="button" className="report-quarter-heading" aria-pressed={selectedQuarter === key}
                                                    aria-controls="report-quarter-detail" onClick={() => selectQuarter(key)}>{label}</button> : label}
                                        </th>)}</tr></thead>
                                        <tbody>
                                            {table.rows.map((row, index) => (
                                                <tr key={index}>
                                                    {table.columns.map(column => (
                                                        matrix && column[0] === 'name' ? <th key="name" scope="row">{row.name}</th> : <td key={column[0]} className={cellClass(row, column[0])}>
                                                            {column[0] === 'low' && row.low
                                                                ? <span className="badge badge-amber">{formatCell(row, column)}</span>
                                                                : formatCell(row, column)}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {!data.rows.length && <p className="empty-state">Không có dữ liệu báo cáo trong kỳ đã chọn.</p>}
                            </section>
                            {selected && <RevenueDonut row={selected} onClose={() => setSelectedQuarter('')} />}
                        </div>
                    </>}
                    {note && <p className="muted report-note">{note}</p>}
                </>
            )}
        </div>
    )
}

export default function Reports({ url }) {
    const { section = 'revenue' } = useParams()
    if (!Object.hasOwn(reportSections, section)) return <Navigate to="/reports" replace />
    return <ReportView key={section} section={section} url={url} />
}
