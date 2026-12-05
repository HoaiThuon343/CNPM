import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { formatMoney } from '../../../../shared/money.js'
import './Product.css'

const iconPaths = {
    edit: 'm16 3 5 5-12 12-6 1 1-6zM14 5l5 5',
    delete: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
    add: 'M12 4v16M4 12h16',
    all: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c-4 4-4 10 0 10',
    available: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
    unavailable: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM8 12h8',
}
const MenuIcon = ({ name }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconPaths[name]} /></svg>

const List = ({ url, user }) => {
    const can = permission => user?.role === 'admin' || user?.permissions?.includes(permission)
    const [list, setList] = useState([])
    const [categories, setCategories] = useState([])
    const [search, setSearch] = useState('')
    const [category, setCategory] = useState('')
    const [filter, setFilter] = useState('all')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [saving, setSaving] = useState('')
    const token = localStorage.getItem('token')
    const load = useCallback(async () => {
        try {
            const [foods, groups] = await Promise.all([
                axios.get(`${url}/api/product/list`, { headers: { Authorization: `Bearer ${token}` } }),
                axios.get(`${url}/api/product/categories/manage`, { headers: { Authorization: `Bearer ${token}` } }),
            ])
            setList(foods.data.data)
            setCategories(groups.data.data)
            setError('')
        } catch (error) {
            setError(error.response?.data?.message || 'Không tải được thực đơn.')
        } finally {
            setLoading(false)
        }
    }, [url, token])
    useEffect(() => {
        load()
        const refresh = () => { if (document.visibilityState === 'visible') load() }
        const timer = setInterval(refresh, 15000)
        window.addEventListener('focus', refresh)
        return () => { clearInterval(timer); window.removeEventListener('focus', refresh) }
    }, [load])
    const changeStatus = async (item, status) => {
        setSaving(item._id)
        try {
            await axios.post(
                `${url}/api/product/update`,
                { id: item._id, status },
                { headers: { Authorization: `Bearer ${token}` } },
            )
            toast.success('Đã cập nhật tình trạng món.')
            await load()
        } catch (error) {
            toast.error(error.response?.data?.message || 'Không cập nhật được món.')
        } finally {
            setSaving('')
        }
    }
    const remove = async item => {
        if (!window.confirm('Xóa món này? Món đã có đơn hoặc hóa đơn sẽ chuyển sang ngừng kinh doanh.')) return
        setSaving(item._id)
        try {
            const { data } = await axios.post(`${url}/api/product/remove`, { id: item._id },
                { headers: { Authorization: `Bearer ${token}` } })
            toast.success(data.data.message)
            await load()
        } catch (error) { toast.error(error.response?.data?.message || 'Không xóa được món.') }
        finally { setSaving('') }
    }
    const available = list.filter((item) => item.status === 'active').length
    const rows = list.filter(
        (item) =>
            (filter === 'all' ||
                (filter === 'available' ? item.status === 'active' : item.status !== 'active')) &&
            (!category || item.category?.toLocaleLowerCase('vi') === category) &&
            `${item.name} ${item.description}`
                .toLocaleLowerCase('vi')
                .includes(search.trim().toLocaleLowerCase('vi')),
    )
    return (
        <div className="menu-admin-page">
            <div className="page-heading">
                <div>
                    <h1>Món ăn</h1>
                    <p>Quản lý món, giá bán và tình trạng phục vụ.</p>
                </div>
                {can('product.create') && <Link className="button" to="/products/add">
                    <MenuIcon name="add" /> Thêm món
                </Link>}
            </div>
            {error && (
                <p className="form-error" role="alert">
                    {error}
                </p>
            )}
            <section className="panel">
                <div className="menu-admin-filters">
                    <div className="menu-status-tabs">
                        {[
                            ['all', 'Tất cả', list.length],
                            ['available', 'Đang bán', available],
                            ['unavailable', 'Không sẵn có', list.length - available],
                        ].map(([value, label, count]) => (
                            <button
                                key={value}
                                className={filter === value ? 'active' : ''}
                                data-state={value}
                                aria-pressed={filter === value}
                                onClick={() => setFilter(value)}
                            >
                                <MenuIcon name={value} />{label}
                                <span>{count}</span>
                            </button>
                        ))}
                    </div>
                    <div className="toolbar">
                        <input
                            aria-label="Tìm món ăn"
                            placeholder="Tìm món ăn…"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                        <select
                            aria-label="Lọc danh mục"
                            value={category}
                            onChange={(event) => setCategory(event.target.value)}
                        >
                            <option value="">Tất cả danh mục</option>
                            {categories.map((item) => (
                                <option key={item._id} value={item.key}>
                                    {item.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
                {loading ? (
                    <div className="empty-state">Đang tải thực đơn…</div>
                ) : rows.length === 0 ? (
                    <div className="empty-state">Không có món ăn phù hợp.</div>
                ) : (
                    <div className="table-scroll">
                        <table className="data-table menu-admin-table">
                            <thead>
                                <tr>
                                    <th>Món ăn</th>
                                    <th>Danh mục</th>
                                    <th>Giá bán</th>
                                    <th>Số lượng <span className="menu-column-subtitle">còn bán</span></th>
                                    <th>Đơn đặt <span className="menu-column-subtitle">(30 ngày)</span></th>
                                    <th>Đang bán</th>
                                    <th>Chỉnh sửa</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((item) => (
                                    <tr key={item._id}>
                                        <td>
                                            <div className="menu-food-name">
                                                {item.image && <img src={`${url}/images/${item.image}`} alt="" />}
                                                <div>
                                                    <strong title={item.name}>{item.name}</strong>
                                                    <small title={item.code || 'SP-' + item._id}>{item.code || 'SP-' + item._id}</small>
                                                    {item.status === 'inactive' && <small>Ngừng bán</small>}
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className="menu-category">{categories.find(
                                                (group) =>
                                                    group.key === item.category?.toLocaleLowerCase('vi'),
                                            )?.label || item.category}</span>
                                        </td>
                                        <td className="menu-food-price">
                                            <strong>{formatMoney(item.price)}</strong>
                                        </td>
                                        <td>{item.stock ?? <span className="menu-stock-unset">Chưa thiết lập</span>}</td>
                                        <td>{item.orderCount30 || 0}</td>
                                        <td>
                                            <div className="menu-status-select" data-status={item.status}>
                                            <i aria-hidden="true" /><select
                                                aria-label={`Trạng thái: ${item.name}`}
                                                value={item.status}
                                                disabled={Boolean(saving) || !can('product.update')}
                                                onChange={event => changeStatus(item, event.target.value)}
                                            >
                                                <option value="active">Đang kinh doanh</option>
                                                <option value="out_of_stock">Tạm hết hàng</option>
                                                <option value="inactive">Ngừng kinh doanh</option>
                                            </select>
                                            </div>
                                        </td>
                                        <td>
                                            <div className="menu-edit-actions">{can('product.update') && <Link
                                                className="button button-light menu-action-icon"
                                                aria-label={`Sửa món: ${item.name}`} title="Sửa món"
                                                to="/products/update"
                                                state={{ product: item }}
                                            >
                                                <MenuIcon name="edit" />
                                            </Link>}
                                            {can('product.delete') && <button className="button button-light menu-action-icon menu-action-delete"
                                                aria-label={`Xóa món: ${item.name}`} title="Xóa món"
                                                disabled={Boolean(saving)} onClick={() => remove(item)}><MenuIcon name="delete" /></button>}</div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    )
}

export default List
