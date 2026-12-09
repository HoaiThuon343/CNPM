const quarters = [1, 2, 3, 4]
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0)
const rank = key => (a, b) => b[key] - a[key] || a.id.localeCompare(b.id)

export function productReport(rows, limit, cycle = 'quarter') {
    const selection = limit == null ? 'Tất cả' : `Top ${limit}`
    const groups = new Map()
    for (const row of rows) {
        if (!groups.has(row.id)) groups.set(row.id, {
            id: row.id, name: row.name, latestQuarter: 0, total: 0, quantity: 0,
            quantities: {}, periods: new Map(), ...Object.fromEntries(quarters.map(quarter => [quarter, 0])),
        })
        const item = groups.get(row.id)
        if (Number(row.quarter) > item.latestQuarter) {
            item.name = row.name
            item.latestQuarter = Number(row.quarter)
        }
        item[row.quarter] += row.amount
        item.quantities[row.quarter] = (item.quantities[row.quarter] || 0) + row.quantity
        item.total += row.amount
        item.quantity += row.quantity
        const period = row.period || row.year
        if (!item.periods.has(period)) item.periods.set(period, { amount: 0, quantity: 0 })
        const entry = item.periods.get(period)
        entry.amount += row.amount
        entry.quantity += row.quantity
    }
    const products = [...groups.values()]
    const annual = products.slice().sort(rank('total')).slice(0, limit ?? Infinity)
    const overview = { selection, productCount: annual.length, quantity: sum(products, 'quantity'), amount: sum(products, 'total') }
    if (cycle !== 'quarter') {
        const entries = annual.flatMap((item, index) => [...item.periods].map(([period, values]) => ({
            id: item.id, period, name: `${index + 1}. ${item.name}`, ...values,
        }))).sort((a, b) => a.period.localeCompare(b.period) || rank('amount')(a, b))
        return { ...overview, quarters: [], table: {
            columns: [['period', cycle === 'year' ? 'Năm' : cycle === 'month' ? 'Tháng' : 'Ngày'],
                ['name', 'Sản phẩm'], ['quantity', 'Số lượng', 'number'], ['amount', 'Tiền bán', 'USD']],
            rows: [...entries.map(row => ({ ...row, id: `${row.id}:${row.period}`, period: row.period.split('-').reverse().join('/') })),
                { id: 'total', period: 'Tổng cộng', name: `Tổng tiền ${selection}`, quantity: sum(annual, 'quantity'), amount: sum(annual, 'total') }],
        } }
    }
    return {
        ...overview,
        table: {
            columns: [['name', `${selection} sản phẩm`], ...quarters.map(quarter => [String(quarter), `Quý ${quarter}`, 'USD']), ['total', 'Tổng cộng', 'USD']],
            rows: [
                ...annual.map((item, index) => ({ ...item, name: `${index + 1}. ${item.name}` })),
                { id: 'total', name: `Tổng tiền ${selection}`, total: sum(annual, 'total'),
                    ...Object.fromEntries(quarters.map(quarter => [quarter, sum(annual, quarter)])) },
            ],
        },
        quarters: quarters.map(quarter => ({
            quarter, label: `Quý ${quarter}`,
            rows: products.filter(item => item[quarter] > 0).sort(rank(quarter)).slice(0, limit ?? Infinity)
                .map(item => ({ id: item.id, name: item.name, amount: item[quarter], quantity: item.quantities[quarter] })),
        })),
    }
}
