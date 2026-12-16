import { toCents } from './money.js';

export const discountCents = (subtotal, rule) => Math.max(0, Math.min(subtotal,
    rule.type === 'percent' ? Number((BigInt(subtotal) * BigInt(toCents(rule.value)) + 5000n) / 10000n) : toCents(rule.value),
    rule.maximumDiscount == null ? subtotal : toCents(rule.maximumDiscount)));

const available = (promo, now) => promo.active && Date.parse(promo.startsAt) <= now && Date.parse(promo.endsAt) > now &&
    (promo.usageLimit == null || promo.usedCount < promo.usageLimit);

export const invoicePromotion = (promotions, subtotal, now = Date.now()) => {
    let selected = { discountAmount: 0 };
    for (const promo of [...promotions].sort((a, b) => String(a._id).localeCompare(String(b._id)))) {
        if (promo.mode !== 'campaign' || !available(promo, now)) continue;
        for (const rule of promo.invoices || []) {
            if (subtotal < toCents(rule.minimum || 0)) continue;
            const amount = discountCents(subtotal, rule);
            if (amount > toCents(selected.discountAmount)) selected = { promotionId: promo._id, promotionCode: promo.code, discountAmount: amount / 100 };
        }
    }
    return selected;
};

// Both the menu and checkout use the same rounding and choose the lowest eligible price.
export const promotionalProducts = (products, promotions, subtotalCents = 0, now = Date.now()) => {
    const rules = promotions.flatMap(promo => promo.mode === 'campaign'
        ? (promo.products || []).map(rule => ({ ...promo, ...rule, mode: 'automatic' })) : [promo]);
    const offers = rules.filter(promo => promo.mode === 'automatic' && promo.active &&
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
