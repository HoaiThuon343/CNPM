import { toCents } from './money.js';

// Both the menu and checkout use the same rounding and choose the lowest eligible price.
export const promotionalProducts = (products, promotions, subtotalCents = 0, now = Date.now()) => {
    const offers = promotions.filter(promo => promo.mode === 'automatic' && promo.active &&
        Date.parse(promo.startsAt) <= now && Date.parse(promo.endsAt) > now &&
        (promo.usageLimit == null || promo.usedCount < promo.usageLimit) &&
        toCents(promo.minimum || 0) <= subtotalCents)
        .sort((a, b) => String(a._id).localeCompare(String(b._id)));
    return products.map(product => {
        const original = toCents(product.price);
        let price = original, selected;
        for (const promo of offers) {
            const matches = promo.target === 'products'
                ? promo.productIds?.some(id => String(id) === String(product._id))
                : promo.target === 'categories' && promo.categories?.includes(product.category.trim().toLocaleLowerCase('vi'));
            if (!matches) continue;
            const value = toCents(promo.value);
            let next;
            if (promo.type === 'price') next = value;
            else {
                const discount = promo.type === 'percent'
                    ? Number((BigInt(original) * BigInt(value) + 5000n) / 10000n) : value;
                next = original - Math.min(original, discount, promo.maximumDiscount == null ? original : toCents(promo.maximumDiscount));
            }
            if (next < price) { price = next; selected = promo; }
        }
        return selected ? { ...product, price: price / 100, originalPrice: original / 100,
            automaticPromotionId: selected._id, automaticPromotionCode: selected.code } : product;
    });
};
