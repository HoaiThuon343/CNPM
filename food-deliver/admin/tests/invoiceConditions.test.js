import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changeInvoiceComparison, dayKey, matchesInvoiceConditions, normalizeInvoiceConditions } from '../src/pages/Invoices/invoiceConditions.js'

const invoices = [
    { _id: 'paid-small', paymentStatus: 'PAID', amount: 10.25, discountAmount: 0, createdAt: '2026-12-22T16:59:00Z' },
    { _id: 'unpaid-large', paymentStatus: 'UNPAID', amount: 100, discountAmount: 5, createdAt: '2026-12-22T17:00:00Z' },
    { _id: 'paid-large', paymentStatus: 'PAID', amount: 100, discountAmount: 10, createdAt: '2026-12-23T10:00:00Z' },
    { _id: 'unpaid-small', paymentStatus: 'UNPAID', amount: 10, discountAmount: 0, createdAt: '2026-12-23T10:00:00Z' },
]
const select = (conditions, mode) => invoices
    .filter(invoice => matchesInvoiceConditions(invoice, conditions, mode))
    .map(invoice => invoice._id)

test('AND requires every condition and remains the default for existing filters', () => {
    const conditions = [
        { field: 'paymentStatus', operator: 'eq', value: 'PAID' },
        { field: 'amount', operator: 'gte', value: '100' },
    ]
    assert.deepEqual(select(conditions), ['paid-large'])
    assert.deepEqual(select(conditions, 'and'), ['paid-large'])
    assert.deepEqual(select(conditions, 'or'), ['paid-small', 'unpaid-large', 'paid-large'])
})

test('OR can select either of two values of the same field', () => {
    const conditions = [
        { field: 'amount', operator: 'eq', value: '10.25' },
        { field: 'amount', operator: 'eq', value: '100.00' },
    ]
    assert.deepEqual(select(conditions, 'and'), [])
    assert.deepEqual(select(conditions, 'or'), ['paid-small', 'unpaid-large', 'paid-large'])
})

test('no conditions includes every invoice in both modes, including after removing all rules', () => {
    for (const mode of ['and', 'or']) {
        assert.deepEqual(select([], mode), invoices.map(invoice => invoice._id))
    }
})

test('one condition behaves identically in AND and OR; no match stays empty', () => {
    for (const mode of ['and', 'or']) {
        assert.deepEqual(select([{ field: 'amount', operator: 'lt', value: '11' }], mode), ['paid-small', 'unpaid-small'])
        assert.deepEqual(select([{ field: 'amount', operator: 'gt', value: '100' }], mode), [])
    }
})

test('OR compares dates using the Vietnam calendar day and supports payment inequality', () => {
    assert.equal(dayKey(invoices[0].createdAt), '2026-12-22')
    assert.equal(dayKey(invoices[1].createdAt), '2026-12-23')
    const conditions = [
        { field: 'createdAt', operator: 'eq', value: '2026-12-22' },
        { field: 'paymentStatus', operator: 'ne', value: 'PAID' },
    ]
    assert.deepEqual(select(conditions, 'or'), ['paid-small', 'unpaid-large', 'unpaid-small'])
    assert.deepEqual(select(conditions, 'and'), [])
})

test('money comparisons preserve cents and inclusive range boundaries', () => {
    const conditions = [
        { field: 'amount', operator: 'gte', value: '10.25' },
        { field: 'amount', operator: 'lte', value: '10.25' },
    ]
    assert.deepEqual(select(conditions, 'and'), ['paid-small'])
    assert.deepEqual(select([{ field: 'amount', operator: 'ne', value: '10.25' }], 'or'),
        ['unpaid-large', 'paid-large', 'unpaid-small'])
    assert.deepEqual(select([{ field: 'discountAmount', operator: 'gt', value: '5' }], 'or'), ['paid-large'])
})

test('each row can join the previous conditions with OR or AND', () => {
    const conditions = [
        { field: 'amount', operator: 'eq', value: '10.25' },
        { field: 'amount', operator: 'gte', value: '100', join: 'or' },
    ]
    assert.deepEqual(select(conditions), ['paid-small', 'unpaid-large', 'paid-large'])
    assert.deepEqual(select([{ ...conditions[0] }, { ...conditions[1], join: 'and' }]), [])
})

test('AND is evaluated before OR, including a matching first branch', () => {
    const conditions = [
        { field: 'amount', operator: 'eq', value: '10.25' },
        { field: 'amount', operator: 'gte', value: '100', join: 'or' },
        { field: 'paymentStatus', operator: 'eq', value: 'UNPAID', join: 'and' },
    ]
    assert.deepEqual(select(conditions), ['paid-small', 'unpaid-large'])
    assert.deepEqual(select([
        { field: 'paymentStatus', operator: 'eq', value: 'PAID' },
        { field: 'amount', operator: 'gte', value: '100', join: 'and' },
        { field: 'amount', operator: 'eq', value: '10', join: 'or' },
    ]), ['paid-large', 'unpaid-small'])
})

test('old URL filters preserve results when converted to per-row comparisons and serialized', () => {
    const conditions = [
        { field: 'paymentStatus', operator: 'eq', value: 'PAID' },
        { field: 'amount', operator: 'gte', value: '100' },
    ]
    for (const mode of ['and', 'or']) {
        const normalized = normalizeInvoiceConditions(conditions, mode)
        assert.equal(normalized[0].join, 'and')
        assert.equal(normalized[1].join, mode)
        assert.deepEqual(select(JSON.parse(JSON.stringify(normalized))), select(conditions, mode))
    }
    assert.deepEqual(conditions.map(rule => rule.join), [undefined, undefined])
})

test('removing or reordering the first row resets its join and keeps the remaining comparisons', () => {
    const conditions = [
        { field: 'amount', operator: 'eq', value: '10.25', join: 'and' },
        { field: 'amount', operator: 'gte', value: '100', join: 'or' },
        { field: 'paymentStatus', operator: 'eq', value: 'PAID', join: 'and' },
    ]
    const remaining = normalizeInvoiceConditions(conditions.slice(1))
    assert.equal(remaining[0].join, 'and')
    assert.deepEqual(select(remaining), ['paid-large'])
    assert.deepEqual(select(normalizeInvoiceConditions([conditions[1]])), ['unpaid-large', 'paid-large'])
    assert.deepEqual(normalizeInvoiceConditions([], 'or'), [])
})

test('selecting OR in the first comparison adds an editable OR branch without replacing the original', () => {
    const original = [{ field: 'amount', operator: 'eq', value: '10.25', join: 'and' }]
    const draft = changeInvoiceComparison(original, 0, 'or', 'eq')
    assert.deepEqual(draft[0], original[0])
    assert.deepEqual(draft[1], { field: 'amount', operator: 'eq', value: '', join: 'or' })
    assert.equal(original.length, 1)
    const applied = normalizeInvoiceConditions([draft[0], { ...draft[1], value: '100' }])
    assert.deepEqual(select(applied), ['paid-small', 'unpaid-large', 'paid-large'])
    assert.deepEqual(select(changeInvoiceComparison(applied, 1, 'and', 'eq')), [])
})

test('adding OR from the first row preserves subsequent rules, payment values and the rule limit', () => {
    const first = { field: 'paymentStatus', operator: 'eq', value: 'PAID' }
    const last = { field: 'amount', operator: 'gte', value: '100', join: 'and' }
    const draft = changeInvoiceComparison([first, last], 0, 'or', 'eq')
    assert.equal(draft[1].value, 'UNPAID')
    assert.deepEqual(draft[2], last)
    const full = Array.from({ length: 12 }, () => ({ ...first }))
    assert.equal(changeInvoiceComparison(full, 0, 'or', 'eq'), full)
})
