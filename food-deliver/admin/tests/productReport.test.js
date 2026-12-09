import assert from 'node:assert/strict'
import { test } from 'node:test'
import { productReport } from '../src/pages/Reports/productReportData.js'

const sale = (id, quarter, amount, quantity = 1, name = id) => ({ id, quarter: String(quarter), amount, quantity, name })

test('annual Top N and quarterly Top N are independent; overview covers all products', () => {
    const rows = Array.from({ length: 10 }, (_, index) => sale(`p${index}`, 1, 20000 - index * 100))
    rows.push(sale('quarter-winner', 2, 15000, 3))
    const report = productReport(rows, 10)
    assert.equal(report.table.rows.length, 11)
    assert.ok(!report.table.rows.some(row => row.id === 'quarter-winner'))
    assert.equal(report.quarters[1].rows[0].id, 'quarter-winner')
    assert.equal(report.quantity, 13)
    assert.equal(report.amount, rows.reduce((total, row) => total + row.amount, 0))
    assert.equal(report.table.rows.at(-1).total, report.amount - 15000)
    assert.equal(productReport(rows, 5).table.rows.length, 6)
    assert.equal(productReport(rows, 5).amount, report.amount)
})

test('each quarter ranks all products and limits to 5 or 10', () => {
    const rows = [1, 2, 3, 4].flatMap(quarter => Array.from({ length: 12 }, (_, index) =>
        sale(`p${String(index).padStart(2, '0')}`, quarter, (quarter % 2 ? 12 - index : index + 1) * 123, index + 1)))
    for (const limit of [5, 10]) {
        const report = productReport(rows, limit)
        for (const group of report.quarters) {
            assert.equal(group.rows.length, limit)
            assert.ok(group.rows.every((row, index, items) => !index || row.amount <= items[index - 1].amount))
        }
        for (const key of ['1', '2', '3', '4', 'total']) {
            assert.equal(report.table.rows.at(-1)[key], report.table.rows.slice(0, -1).reduce((sum, row) => sum + row[key], 0))
        }
    }
})

test('ties use product ID and are stable regardless of API order', () => {
    const rows = [sale('b', 1, 100), sale('a', 1, 100)]
    assert.deepEqual(productReport(rows, 5), productReport(rows.slice().reverse(), 5))
    assert.deepEqual(productReport(rows, 5).quarters[0].rows.map(row => row.id), ['a', 'b'])
})

test('fewer products, empty quarter and empty year do not add fake products', () => {
    for (const limit of [5, 10]) {
        const report = productReport([sale('only', 2, 2345)], limit)
        assert.equal(report.table.rows.length, 2)
        assert.deepEqual(report.quarters.map(group => group.rows.length), [0, 1, 0, 0])
        const empty = productReport([], limit)
        assert.equal(empty.quantity, 0)
        assert.equal(empty.amount, 0)
        assert.equal(empty.table.rows.length, 1)
        assert.equal(empty.table.rows[0].total, 0)
        assert.ok(empty.quarters.every(group => !group.rows.length))
    }
})

test('integer cents preserve large exact amounts, quantities, IDs and full historical names', () => {
    const name = 'Historical discontinued dish with a long full name '.repeat(5)
    const report = productReport([sale('old', 1, 100000001, 3, name), sale('old', 4, 222222222, 2, name)], 10)
    assert.equal(report.amount, 322222223)
    assert.equal(report.quantity, 5)
    assert.equal(report.table.rows[0].name, `1. ${name}`)
    assert.equal(report.table.rows[0].total, 322222223)
    assert.equal(report.quarters[0].rows[0].quantity, 3)
})

test('All includes every annual and quarterly product without an artificial limit', () => {
    const rows = Array.from({ length: 14 }, (_, index) => sale(`p${index}`, index % 4 + 1, (index + 1) * 100))
    const report = productReport(rows, null)
    assert.equal(report.selection, 'Tất cả')
    assert.equal(report.productCount, 14)
    assert.equal(report.table.rows.length, 15)
    assert.equal(report.table.rows.at(-1).total, report.amount)
    assert.equal(report.quarters.reduce((sum, quarter) => sum + quarter.rows.length, 0), 14)
})

test('year/month/day tables preserve annual selection, exact period totals and all-product cards', () => {
    for (const [cycle, periods, labels] of [
        ['year', ['2026', '2026'], ['2026']],
        ['month', ['2026-01', '2026-04'], ['01/2026', '04/2026']],
        ['day', ['2026-03-31', '2026-04-01'], ['31/03/2026', '01/04/2026']],
    ]) {
        const rows = [
            { ...sale('a', 1, 101, 2), period: periods[0] },
            { ...sale('a', 2, 202, 3), period: periods[1] },
            { ...sale('b', 1, 50), period: periods[0] },
        ]
        const report = productReport(rows, 1, cycle)
        assert.deepEqual(report.quarters, [])
        assert.equal(report.productCount, 1)
        assert.equal(report.amount, 353)
        assert.equal(report.quantity, 6)
        assert.deepEqual(report.table.rows.slice(0, -1).map(row => row.period), labels)
        assert.equal(report.table.rows.at(-1).amount, 303)
        assert.equal(report.table.rows.at(-1).quantity, 5)
        const all = productReport(rows, null, cycle)
        assert.equal(all.productCount, 2)
        assert.equal(all.table.rows.at(-1).amount, 353)
        assert.equal(productReport([], null, cycle).table.rows.at(-1).amount, 0)
    }
})
