import { toCents } from '../../../../shared/money.js'

export const dayKey = (value) =>
    new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })

const compare = (left, operator, right) =>
    ({
        eq: left === right,
        ne: left !== right,
        gt: left > right,
        lt: left < right,
        gte: left >= right,
        lte: left <= right,
    })[operator]

export const normalizeInvoiceConditions = (conditions, mode = 'and') => conditions.map((rule, index) => ({
    ...rule,
    join: index === 0 ? 'and' : rule.join || (mode === 'or' ? 'or' : 'and'),
}))

export const changeInvoiceComparison = (conditions, index, join, operator) => {
    if (index === 0 && join === 'or') {
        if (conditions.length >= 12) return conditions
        const first = conditions[0]
        return [first, {
            ...first,
            join: 'or',
            operator,
            value: first.field === 'paymentStatus' ? 'UNPAID' : '',
        }, ...conditions.slice(1)]
    }
    return conditions.map((rule, i) => i === index ? { ...rule, join, operator } : rule)
}

export const matchesInvoiceConditions = (invoice, conditions, mode = 'and') => {
    if (!conditions.length) return true

    const matches = ({ field, operator, value }) => {
        const left = field === 'createdAt' ? dayKey(invoice.createdAt)
            : field === 'paymentStatus' ? invoice[field] : toCents(invoice[field])
        const right = field === 'createdAt' || field === 'paymentStatus' ? value : toCents(value)
        return compare(left, operator, right)
    }

    let groupMatches = matches(conditions[0])
    for (const rule of conditions.slice(1)) {
        if ((rule.join || mode) === 'or') {
            if (groupMatches) return true
            groupMatches = matches(rule)
        } else {
            groupMatches = groupMatches && matches(rule)
        }
    }
    return groupMatches
}
