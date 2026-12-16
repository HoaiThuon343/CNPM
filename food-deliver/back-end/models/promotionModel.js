import mongoose from 'mongoose';

const discount = {
    type: { type: String, enum: ['percent', 'fixed', 'price'], required: true },
    value: { type: Number, required: true }, minimum: { type: Number, default: 0 }, maximumDiscount: Number,
};
const productRule = new mongoose.Schema({ ...discount, target: String, categories: [String],
    productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }] }, { _id: false });
const invoiceRule = new mongoose.Schema(discount, { _id: false });
const voucherRule = new mongoose.Schema({ ...discount, code: { type: String, required: true },
    usageLimit: { type: Number, default: null }, usedCount: { type: Number, default: 0 } });
const schema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: String,
    mode: { type: String, enum: ['voucher', 'automatic', 'campaign'], default: 'voucher' },
    type: { type: String, enum: ['percent', 'fixed', 'price'], required() { return this.mode !== 'campaign'; } },
    target: { type: String, enum: ['categories', 'products'] },
    categories: [String],
    productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    value: { type: Number, required() { return this.mode !== 'campaign'; } },
    products: { type: [productRule], default: undefined },
    invoices: { type: [invoiceRule], default: undefined },
    vouchers: { type: [voucherRule], default: undefined },
    redemptionCodes: { type: [String], default: undefined },
    minimum: { type: Number, default: 0 },
    maximumDiscount: Number,
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    usageLimit: { type: Number, default: null },
    usedCount: { type: Number, default: 0 },
    hasBeenUsed: { type: Boolean, default: false },
    active: { type: Boolean, default: false },
}, { timestamps: true });

schema.index({ redemptionCodes: 1 }, { unique: true, sparse: true });
schema.pre('validate', function () {
    this.redemptionCodes = this.mode === 'campaign' ? (this.vouchers || []).map(rule => rule.code)
        : this.mode === 'voucher' ? [this.code] : undefined;
    if (!this.redemptionCodes?.length) this.redemptionCodes = undefined;
});
schema.statics.initializeRedemptionCodes = async function () {
    const legacy = await this.find({ mode: { $nin: ['automatic', 'campaign'] }, redemptionCodes: { $exists: false } }).lean();
    if (legacy.length) await this.bulkWrite(legacy.map(promo => ({ updateOne: {
        filter: { _id: promo._id, redemptionCodes: { $exists: false } },
        update: { $set: { redemptionCodes: [promo.code] } },
        timestamps: false,
    } })));
};

export default mongoose.model('Promotion', schema);
