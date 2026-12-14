import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'

const headers = ['Mã nguyên liệu', 'Tên nguyên liệu', 'Đơn vị', 'Tồn tối thiểu']
const excel = async () => (await import('exceljs/dist/exceljs.min.js')).default
const errorText = error => error.response?.data?.message || error.message || 'Không xử lý được tệp Excel.'

export default function IngredientImport({ endpoint, token, onClose, onImported }) {
    const dialog = useRef(null)
    const [rows, setRows] = useState([])
    const [errors, setErrors] = useState([])
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [confirming, setConfirming] = useState(false)
    const config = { headers: { Authorization: `Bearer ${token}` } }

    useEffect(() => {
        const element = dialog.current
        element.showModal()
        return () => element.close()
    }, [])

    const downloadTemplate = async () => {
        setBusy(true)
        setError('')
        try {
            const ExcelJS = await excel()
            const workbook = new ExcelJS.Workbook()
            const sheet = workbook.addWorksheet('Nguyên liệu')
            sheet.addRow(headers).font = { bold: true }
            sheet.columns.forEach((column, index) => { column.width = [22, 35, 18, 20][index] })
            const link = document.createElement('a')
            const url = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            }))
            link.href = url
            link.download = 'Mau-nguyen-lieu.xlsx'
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
        } catch (error) { setError(errorText(error)) }
        finally { setBusy(false) }
    }

    const readFile = async event => {
        const file = event.target.files?.[0]
        setRows([])
        setErrors([])
        setError('')
        setConfirming(false)
        if (!file) return
        setBusy(true)
        try {
            if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
                throw new Error('Chọn tệp .xlsx không quá 5 MB.')
            }
            const ExcelJS = await excel()
            const workbook = new ExcelJS.Workbook()
            await workbook.xlsx.load(await file.arrayBuffer())
            const sheet = workbook.worksheets[0]
            if (!sheet || headers.slice(0, 3).some((label, index) => sheet.getRow(1).getCell(index + 1).text.trim() !== label)
                || (sheet.getRow(1).getCell(4).text.trim() && sheet.getRow(1).getCell(4).text.trim() !== headers[3])) {
                throw new Error('Tiêu đề cột không đúng. Hãy sử dụng tệp mẫu.')
            }
            const parsed = []
            sheet.eachRow((row, number) => {
                if (number === 1 || !row.values.some(value => value != null && String(value).trim() !== '')) return
                if (parsed.length >= 100) throw new Error('Mỗi tệp tối đa 100 dòng nguyên liệu.')
                if (row.cellCount > 4 && row.values.slice(5).some(value => value != null && String(value).trim() !== '')) {
                    throw new Error(`Dòng ${number}: chỉ sử dụng bốn cột trong tệp mẫu.`)
                }
                const values = [1, 2, 3, 4].map(index => {
                    const value = row.getCell(index).value ?? ''
                    if (!['string', 'number'].includes(typeof value)) throw new Error(`Dòng ${number}: dùng văn bản hoặc số, không dùng công thức.`)
                    return value
                })
                if (values.some((value, index) => String(value).length > [25, 150, 25, 20][index])) {
                    throw new Error(`Dòng ${number}: nội dung ô quá dài.`)
                }
                parsed.push({ row: number, code: String(values[0]).trim().toUpperCase(),
                    name: String(values[1]).trim(), unit: String(values[2]).trim(), minimum: values[3] })
            })
            if (!parsed.length) throw new Error('Tệp chưa có dữ liệu nguyên liệu.')
            setRows(parsed)
            const { data } = await axios.post(`${endpoint}/ingredients/import`, { rows: parsed }, config)
            setErrors(data.data.errors)
        } catch (error) {
            setError(errorText(error))
            setErrors([{ index: -1, message: 'Chưa kiểm tra được dữ liệu.' }])
        } finally { setBusy(false) }
    }

    const save = async () => {
        if (busy || !confirming || !rows.length || errors.length) return
        setBusy(true)
        setError('')
        try {
            const { data } = await axios.post(`${endpoint}/ingredients/import`, { rows, confirmed: true }, config)
            toast.success(`Đã thêm ${data.data.created} nguyên liệu.`)
            onImported()
        } catch (error) {
            setError(errorText(error))
            setConfirming(false)
        } finally { setBusy(false) }
    }

    return <dialog className="modal ingredient-import" ref={dialog} aria-labelledby="ingredient-import-title"
        onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
        <div className="panel-heading">
            <h2 id="ingredient-import-title">Nhập nguyên liệu từ Excel</h2>
            <button className="button button-light" aria-label="Đóng" disabled={busy} onClick={onClose}>×</button>
        </div>
        <div className="panel-body">
            <div className="toolbar ingredient-import-toolbar">
                <label className="field">Chọn tệp Excel
                    <input type="file" accept=".xlsx" disabled={busy || confirming} onChange={readFile} />
                </label>
                <button className="button button-light" disabled={busy || confirming} onClick={downloadTemplate}>Tải tệp mẫu</button>
            </div>
            <p className="ingredient-import-note">Tối đa 100 nguyên liệu/tệp · .xlsx, tối đa 5 MB. Tồn tối thiểu để trống sẽ là 0.</p>
            {busy && <p role="status">Đang xử lý…</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            {rows.length > 0 && <>
                <p role="status">Xem trước {rows.length} nguyên liệu · {errors.filter(item => item.index >= 0).length} dòng lỗi. Dữ liệu chưa được lưu.</p>
                <div className="ingredient-import-preview">
                    <table className="data-table">
                        <thead><tr>{['Dòng', ...headers, 'Kiểm tra'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                        <tbody>{rows.map((row, index) => {
                            const issue = errors.find(item => item.index === index)
                            return <tr key={row.row} className={issue ? 'ingredient-import-invalid' : undefined}>
                                <td>{row.row}</td><td>{row.code}</td><td>{row.name}</td><td>{row.unit}</td>
                                <td>{row.minimum === '' ? 0 : row.minimum}</td>
                                <td>{issue ? issue.message : busy ? 'Đang xử lý…' : errors.some(item => item.index < 0) ? 'Chưa kiểm tra' : 'Hợp lệ'}</td>
                            </tr>
                        })}</tbody>
                    </table>
                </div>
            </>}
            {confirming ? <div className="ingredient-import-confirm" role="group" aria-label="Xác nhận nhập nguyên liệu">
                <p>Bạn có chắc chắn muốn thêm {rows.length} nguyên liệu từ tệp Excel vào hệ thống?</p>
                <div className="form-actions">
                    <button className="button button-light" disabled={busy} onClick={() => setConfirming(false)}>Hủy</button>
                    <button className="button" disabled={busy} onClick={save}>Xác nhận lưu</button>
                </div>
            </div> : <div className="form-actions">
                <button className="button button-light" disabled={busy} onClick={onClose}>Hủy</button>
                <button className="button" disabled={busy || !rows.length || errors.length > 0} onClick={() => setConfirming(true)}>Lưu vào database</button>
            </div>}
        </div>
    </dialog>
}
