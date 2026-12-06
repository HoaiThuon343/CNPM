import { useContext, useState } from 'react'
import './ProductItem.css'
import { assets } from '../../assets/assets'
import { StoreContext } from '../../context/storeContext'
import { toast } from 'react-toastify'
import { formatMoney } from '../../../../shared/money.js'

const ProductItem = ({ id, name, price, description, image, setSelectedProduct, item }) => {
    const { addToCart, url } = useContext(StoreContext)
    const [localQuantity, setLocalQuantity] = useState(1)

    const isAvailable = item?.status !== 'out_of_stock' && item?.status !== 'inactive' && item?.stock !== 0
    const discounted = item?.originalPrice > price
    const savings = discounted ? Number(((item.originalPrice - price) / item.originalPrice * 100).toFixed(1)) : 0

    const handleSelectProduct = () => {
        if (setSelectedProduct) {
            setSelectedProduct(item)
        }
    }

    const handleUpdateCart = async () => {
        if (!isAvailable) {
            toast.info('This product is currently unavailable.')
            return
        }

        try {
            await addToCart(id, localQuantity)
            toast.success(`Added ${localQuantity} ${name} to cart!`)
            setLocalQuantity(1)
        } catch (error) {
            console.error('Failed to add item to cart:', error)
            toast.error(error.response?.data?.message || error.message || 'Failed to add item to cart.')
        }
    }

    return (
        <article className="food-item">
            <button
                type="button"
                className="food-item-preview"
                onClick={handleSelectProduct}
                aria-label={`View details: ${name}`}
            >
                <span className="food-item-img-container">
                    {discounted && <span className="food-item-sale">{savings ? `Save ${savings}%` : 'Sale'}</span>}
                    {image ? <img className="food-item-image" src={`${url}/images/${image}`} alt={name} /> :
                        <span className="food-item-image" style={{ display: 'grid', placeItems: 'center' }}>No image available</span>}
                </span>
                <span className="food-item-summary">
                    <strong className="food-item-name">{name}</strong>
                    <span className="food-item-desc">{description}</span>
                </span>
            </button>
            <div className="food-item-info">
                <div className="food-item-counter">
                    <button
                        type="button"
                        aria-label={`Decrease quantity: ${name}`}
                        disabled={!isAvailable || localQuantity <= 1}
                        onClick={() => setLocalQuantity((previous) => Math.max(1, previous - 1))}
                    >
                        <img src={assets.remove_icon_red} alt="" />
                    </button>
                    <span>{localQuantity}</span>
                    <button
                        type="button"
                        aria-label={`Increase quantity: ${name}`}
                        disabled={!isAvailable || (item.stock != null && localQuantity >= item.stock)}
                        onClick={() => setLocalQuantity((previous) => previous + 1)}
                    >
                        <img src={assets.add_icon_green} alt="" />
                    </button>
                </div>
                <div className="food-item-price-counter">
                    <p className="food-item-price">
                        <span className="food-item-price-row"><span>{formatMoney(price)}</span>
                            {discounted && <small>{savings ? `-${savings}%` : 'Sale'}</small>}
                        </span>
                        {discounted && <del>{formatMoney(item.originalPrice)}</del>}
                    </p>
                    <button
                        type="button"
                        className="add-cart-btn"
                        onClick={handleUpdateCart}
                        disabled={!isAvailable}
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
                            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2 3h3l3 13h11l3-10H6M9 21h.01M18 21h.01" />
                        </svg>
                        {isAvailable ? 'Add to Cart' : 'Out of Stock'}
                    </button>
                </div>
            </div>
        </article>
    )
}

export default ProductItem
