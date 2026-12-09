import { Fragment } from 'react'
import { formatMoney } from '../../../../shared/money.js'

const colors = ['#c65a2e', '#278c82', '#8670b5', '#b38c35', '#a94d7d', '#4383b0', '#8f7653', '#64758b', '#d08064', '#60977e']
const rankColor = index => colors[index] || `hsl(${Math.round(index * 137.5) % 360} 45% 45%)`
const number = new Intl.NumberFormat('vi-VN')
const money = cents => formatMoney(cents / 100)
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const compactMoney = cents => '$' + compact.format(cents / 100)

function Money({ cents }) {
    const groups = money(cents).split(',')
    return groups.map((group, index) => <Fragment key={index}>
        <span className="product-money-group">{group}{index < groups.length - 1 ? ',' : ''}</span><wbr />
    </Fragment>)
}

function ProductChart({ quarters, limit, year, selection }) {
    const maximum = Math.max(100, ...quarters.flatMap(group => group.rows.map(row => row.amount)))
    const magnitude = 10 ** Math.floor(Math.log10(maximum / 5))
    const step = Math.ceil(maximum / 5 / magnitude) * magnitude
    const ceiling = step * 5
    const plot = { left: 78, right: 628, top: 20, bottom: 300, height: 280 }
    const groupWidth = (plot.right - plot.left) / 4
    const count = limit ?? Math.max(1, ...quarters.map(group => group.rows.length))
    const slot = groupWidth * 0.82 / count
    const barWidth = slot * 0.75
    return <div className="product-report-chart">
        <h2>{selection} sản phẩm theo quý · {year}</h2>
        <p className="muted">Xếp theo tiền bán từng quý · USD</p>
        <svg viewBox="0 0 640 340" className="product-ranking-chart" role="group" aria-label={`${selection} sản phẩm theo bốn quý năm ${year}`}>
            {Array.from({ length: 6 }, (_, index) => {
                const y = plot.bottom - index / 5 * plot.height
                return <g key={index}>
                    <line x1={plot.left} x2={plot.right} y1={y} y2={y} className="report-grid-line" />
                    <text x={plot.left - 10} y={y + 5} textAnchor="end">{compactMoney(step * index)}</text>
                </g>
            })}
            {quarters.map((group, quarterIndex) => {
                const left = plot.left + quarterIndex * groupWidth
                return <g key={group.quarter}>
                    {group.rows.map((row, index) => {
                        const height = row.amount / ceiling * plot.height
                        const tooltip = `${row.name}\n${group.label} · Năm ${year} · Hạng ${index + 1}\nSố lượng bán: ${row.quantity}\nTiền bán: ${money(row.amount)}`
                        return <rect key={row.id} className="product-ranking-bar" tabIndex={0} role="img" aria-label={tooltip}
                            x={left + groupWidth * 0.09 + index * slot} y={plot.bottom - height} width={barWidth} height={height}
                            rx="2" fill={rankColor(index)}><title>{tooltip}</title></rect>
                    })}
                    <text x={left + groupWidth / 2} y={plot.bottom + 28} textAnchor="middle">{group.label}</text>
                </g>
            })}
        </svg>
        <div className="product-quarter-legends">
            {quarters.map(group => <div key={group.quarter}>
                <h3>{group.label}</h3>
                {group.rows.length ? <ol>{group.rows.map((row, index) => <li key={row.id}>
                    <i style={{ background: rankColor(index) }} aria-hidden="true" />
                    <span>{index + 1}. {row.name}</span>
                </li>)}</ol> : <p className="muted">Không có doanh số</p>}
            </div>)}
        </div>
    </div>
}

export default function ProductReport({ report, limit, year, cycle = 'quarter' }) {
    const { columns, rows } = report.table
    const products = rows.slice(0, -1)
    const total = rows.at(-1)
    const quarterly = cycle === 'quarter'
    const cell = (row, [key, , type]) => type === 'USD' ? <Money cents={row[key]} /> : type === 'number' ? number.format(row[key]) : row[key]
    const cells = row => columns.map((column, index) => index === 0 ? <th key={column[0]} scope="row">{cell(row, column)}</th> :
        <td key={column[0]} className={!column[2] ? 'product-report-text' : undefined} title={column[2] === 'USD' ? money(row[column[0]]) : undefined}>{cell(row, column)}</td>)
    return <section className={`panel product-report-panel${quarterly ? '' : ' product-report-table-only'}`} aria-label={`Doanh thu ${report.selection} sản phẩm năm ${year}`}>
        <div className="product-report-table-block">
            <table className="data-table product-report-table">
                <colgroup>{(quarterly ? [30, 13, 13, 13, 13, 18] : [15, 45, 15, 25]).map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
                <thead>
                    {quarterly ? <>
                        <tr><th rowSpan={2} scope="col" className="product-report-text">{report.selection} sản phẩm</th><th colSpan={5} scope="colgroup">Năm {year}</th></tr>
                        <tr>{columns.slice(1).map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr>
                    </> : <>
                        <tr><th colSpan={columns.length} scope="colgroup" className="product-report-title">Doanh thu sản phẩm · {report.selection} · Năm {year}</th></tr>
                        <tr>{columns.map(([key, label, type]) => <th key={key} scope="col" className={!type ? 'product-report-text' : undefined}>{label}</th>)}</tr>
                    </>}
                </thead>
                <tbody>{products.map(row => <tr key={row.id}>{cells(row)}</tr>)}</tbody>
                <tfoot><tr>{cells(total)}</tr></tfoot>
            </table>
            <p className="product-report-caption">Hiển thị {report.productCount} sản phẩm · Xếp theo tổng tiền bán cả năm</p>
            {!products.length && <p className="empty-state">Không có doanh số trong năm đã chọn.</p>}
        </div>
        {quarterly && <ProductChart quarters={report.quarters} limit={limit} year={year} selection={report.selection} />}
    </section>
}
