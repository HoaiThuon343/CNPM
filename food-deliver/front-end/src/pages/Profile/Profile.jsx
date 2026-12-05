import { useContext, useEffect, useState } from 'react'
import axios from 'axios'
import { StoreContext } from '../../context/storeContext'
import './Profile.css'

const emptyAddress = { name: '', phone: '', address: '', ward: '', city: '', note: '', isDefault: false }
const fields = { name: 'Recipient name', phone: 'Phone number', address: 'Street address', ward: 'Ward', city: 'City / province', note: 'Note' }
const icons = {
    user: ['M20 21v-2a7 7 0 0 0-14 0v2Z', 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'],
    phone: ['M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z'],
    mail: ['M3 4h18v16H3Z', 'm3 5 9 7 9-7'],
    pin: ['M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z', 'M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'],
    home: ['m3 10 9-7 9 7', 'M5 9v12h14V9', 'M9 21v-8h6v8'],
    plus: ['M12 5v14', 'M5 12h14'],
    edit: ['m16 3 5 5-12 12-6 1 1-6Z', 'm14 5 5 5'],
    trash: ['M3 6h18', 'M9 6V3h6v3', 'm5 6 1 15h12l1-15', 'M10 10v7', 'M14 10v7'],
    save: ['M19 21H5a2 2 0 0 1-2-2V3h14l4 4v12a2 2 0 0 1-2 2Z', 'M7 3v6h10V3', 'M7 21v-8h10v8'],
}
function Icon({ name }) {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icons[name].map((path, index) => <path key={index} d={path} />)}
    </svg>
}

export function AddressFields({ value, onChange }) {
    return <>
        {Object.entries(fields).map(([key, name]) => <label key={key}>{name}
            <input name={key} type={key === 'phone' ? 'tel' : 'text'} value={value[key] || ''}
                onChange={event => onChange({ ...value, [key]: event.target.value })}
                required={key !== 'note'} maxLength={key === 'name' ? 120 : 250} />
        </label>)}
        <label className="profile-checkbox"><input type="checkbox" name="isDefault" checked={Boolean(value.isDefault)}
            onChange={event => onChange({ ...value, isDefault: event.target.checked })} /> Default address</label>
    </>
}

export default function Profile() {
    const { url, token } = useContext(StoreContext)
    const [profile, setProfile] = useState(null)
    const [address, setAddress] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    useEffect(() => {
        if (!token) return
        const controller = new AbortController()
        axios.get(`${url}/api/user/profile`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
            .then(({ data }) => setProfile(data.data))
            .catch(error => { if (!axios.isCancel(error)) setError(error.response?.data?.message || 'Could not load profile.') })
        return () => controller.abort()
    }, [url, token])
    const save = async (method, path, values, kind) => {
        if (busy) return
        setBusy(true)
        setError('')
        setMessage('')
        try {
            const { data } = await axios({ method, url: `${url}/api/user/${path}`, data: values,
                headers: { Authorization: `Bearer ${token}` }, timeout: 10000 })
            setProfile(previous => kind === 'addresses' ? { ...previous, addresses: data.data } : { ...previous, ...data.data })
            setAddress(null)
            setMessage('Saved successfully.')
        } catch (error) {
            setError(error.response?.data?.message || 'Could not save. Please try again.')
        } finally { setBusy(false) }
    }
    if (!token) return <section className="profile-page"><h1>Profile & addresses</h1><p>Please sign in to manage your profile and addresses.</p></section>
    return (
        <section className="profile-page">
            <header className="profile-title">
                <h1>Profile & addresses</h1>
                <svg className="profile-food-art" viewBox="0 0 240 100" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <g transform="rotate(-10 55 62)"><path d="M15 58a40 30 0 0 1 80 0ZM15 68h80M19 79h72a4 4 0 0 1 0 10H19a4 4 0 0 1 0-10ZM34 44l2-2m15-3 2-2m16 6 2 2" /></g>
                    <path d="m119 29 5 61h32l5-61ZM115 23h50v7h-50Zm23 0 5-17 19-4 2 6-15 4-3 11M122 48c15-11 20 14 36 0" />
                    <path d="m181 62 5 29h27l5-29ZM181 62c-10-12 10-20 13-18-3-9 13-16 16-4 18 0 19 22 8 22ZM197 72v10m9-10v10m15-53 7-4m-11-6 1-9m11 35 8 2" />
                </svg>
            </header>
            {error && <p role="alert" className="profile-error">{error}</p>}
            {message && <p role="status" className="profile-success">{message}</p>}
            {!profile ? !error && <p>Loading profile…</p> : <div className="profile-layout">
                <form className="profile-panel profile-personal" onSubmit={event => {
                    event.preventDefault()
                    save('put', 'profile', Object.fromEntries(new FormData(event.currentTarget)), 'profile')
                }}>
                    <div className="profile-heading"><span className="profile-icon profile-section-icon"><Icon name="user" /></span><h2>Personal information</h2></div>
                    <div className="profile-fields">
                        {['name', 'phone', 'email'].map(key => <div className="profile-field-row" key={key}>
                            <span className="profile-icon"><Icon name={key === 'name' ? 'user' : key === 'phone' ? 'phone' : 'mail'} /></span>
                            <label><span>{key === 'name' ? 'Full name' : key === 'phone' ? 'Phone number' : 'Email'}</span>
                                <input name={key} type={key === 'phone' ? 'tel' : key === 'email' ? 'email' : 'text'}
                                    autoComplete={key === 'phone' ? 'tel' : key} placeholder={key === 'name' ? 'Enter full name' : key === 'phone' ? 'Enter phone number' : 'Enter email'}
                                    defaultValue={profile[key]} required maxLength={120} />
                            </label>
                        </div>)}
                    </div>
                    <button className="profile-primary" disabled={busy}><Icon name="save" />{busy ? 'Saving…' : 'Save profile'}</button>
                </form>
                <div className="profile-panel profile-delivery">
                    <div className="profile-heading">
                        <span className="profile-icon profile-section-icon"><Icon name="pin" /></span><h2>Delivery addresses</h2>
                        <button className="profile-add" disabled={busy} onClick={() => setAddress({ ...emptyAddress, name: profile.name, phone: profile.phone })}><Icon name="plus" />Add address</button>
                    </div>
                    {profile.addresses.length === 0 && <p className="profile-empty">No saved addresses. Add one for your next delivery.</p>}
                    <div className="profile-address-list">{profile.addresses.map(item => <article className={`profile-address${item.isDefault ? ' is-default' : ''}`} key={item._id}>
                        <span className="profile-icon"><Icon name="home" /></span>
                        <div className="profile-address-info">
                            <div className="profile-recipient"><strong>{item.name} · {item.phone}</strong>
                                {item.isDefault && <span className="profile-default">Default</span>}
                            </div>
                            <p>{[item.address, item.ward, item.city].filter(Boolean).join(', ')}</p>
                            {item.note && <p>{item.note}</p>}
                            {!item.isDefault && <button className="profile-default-action" disabled={busy} onClick={() => save('put', 'addresses/' + item._id, { ...item, isDefault: true }, 'addresses')}>Set as default</button>}
                        </div>
                        <div className="profile-actions">
                            <button className="profile-icon-button" aria-label={`Edit address for ${item.name}`} title="Edit address" disabled={busy} onClick={() => setAddress(item)}><Icon name="edit" /></button>
                            <button className="profile-icon-button profile-delete" aria-label={`Delete address for ${item.name}`} title="Delete address" disabled={busy} onClick={() => {
                                if (window.confirm(item.isDefault ? 'Delete this default address? You can choose another default afterwards.' : 'Delete this address?'))
                                    save('delete', 'addresses/' + item._id, {}, 'addresses')
                            }}><Icon name="trash" /></button>
                        </div>
                    </article>)}</div>
                    {address && <form key={address._id || 'new'} className="profile-fields profile-address-form" onSubmit={event => {
                        event.preventDefault()
                        const form = new FormData(event.currentTarget)
                        save(address._id ? 'put' : 'post', 'addresses' + (address._id ? '/' + address._id : ''),
                            { ...Object.fromEntries(form), isDefault: form.has('isDefault') }, 'addresses')
                    }}>
                        <h3>{address._id ? 'Edit address' : 'New address'}</h3>
                        <AddressFields value={address} onChange={setAddress} />
                        <div className="profile-actions">
                            <button type="button" disabled={busy} onClick={() => setAddress(null)}>Cancel</button>
                            <button className="profile-primary" disabled={busy}><Icon name="save" />{busy ? 'Saving…' : 'Save address'}</button>
                        </div>
                    </form>}
                </div>
            </div>}
        </section>
    )
}
