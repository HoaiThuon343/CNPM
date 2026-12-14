import mongoose from 'mongoose';

const { Schema } = mongoose;
const requiredText = { type: String, required: true, trim: true };
const status = { type: String, enum: ['active', 'inactive'], default: 'active' };
const code = { ...requiredText, uppercase: true, unique: true };

export const Ingredient = mongoose.model('Ingredient', new Schema({
    code, name: requiredText, unit: requiredText, description: String, status,
    minimum: { type: Number, default: 0 },
    stock: { type: Number, default: 0 }, // Thousandths of the ingredient's unit.
}, { timestamps: true }));

export const Supplier = mongoose.model('Supplier', new Schema({
    code, name: requiredText, contact: String, phone: requiredText,
    email: String, address: requiredText, note: String, status,
}, { timestamps: true }));

const purchaseLine = new Schema({
    ingredientId: { type: Schema.Types.ObjectId, required: true },
    name: requiredText, unit: requiredText, quantity: Number, unitPrice: Number, amount: Number,
}, { _id: false });

const purchaseSchema = new Schema({
    code,
    legacyCode: { type: String, unique: true, sparse: true, select: false },
    supplierId: { type: Schema.Types.ObjectId, required: true },
    supplierName: requiredText,
    items: [purchaseLine],
    total: Number,
    currency: { type: String, enum: ['VND', 'USD'] },
    note: String,
    status: { type: String, enum: ['DRAFT', 'CONFIRMED', 'CANCELLED'], default: 'DRAFT' },
    revision: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, required: true },
    createdByName: requiredText,
    confirmedBy: Schema.Types.ObjectId,
    confirmedByName: String,
    confirmedAt: Date,
}, { timestamps: true });

purchaseSchema.statics.initializeCodeCounter = async function () {
    const latest = await this.findOne({ code: /^PN-\d{4}$/ }).sort({ code: -1 }).select('code').lean();
    await this.db.collection('counters').updateOne({ _id: 'purchase-code' }, {
        $max: { sequence: latest ? Number(latest.code.slice(3)) : 0 },
    }, { upsert: true });
};

purchaseSchema.statics.nextCode = async function (session) {
    const counter = await this.db.collection('counters').findOneAndUpdate(
        { _id: 'purchase-code' }, { $inc: { sequence: 1 } },
        { upsert: true, returnDocument: 'after', session },
    );
    if (counter.sequence > 9999) {
        throw Object.assign(new Error('Đã dùng hết mã phiếu nhập bốn chữ số.'), { status: 409 });
    }
    return `PN-${String(counter.sequence).padStart(4, '0')}`;
};

purchaseSchema.statics.upgradeLegacyCodes = function () {
    return this.db.transaction(async session => {
        const purchases = await this.find({ code: { $not: /^PN-\d{4}$/ } })
            .select('code +legacyCode').sort({ createdAt: 1, _id: 1 }).session(session).lean();
        if (!purchases.length) return 0;
        const counter = await this.db.collection('counters').findOneAndUpdate(
            { _id: 'purchase-code' }, { $inc: { sequence: purchases.length } },
            { upsert: true, returnDocument: 'after', session },
        );
        if (counter.sequence > 9999) throw new Error('Không đủ mã phiếu nhập bốn chữ số để chuyển đổi.');
        await this.bulkWrite(purchases.map((purchase, index) => ({ updateOne: {
            filter: { _id: purchase._id },
            update: { $set: {
                code: `PN-${String(counter.sequence - purchases.length + index + 1).padStart(4, '0')}`,
                legacyCode: purchase.legacyCode || purchase.code,
            } }, timestamps: false,
        } })), { session });
        return purchases.length;
    });
};

export const Purchase = mongoose.model('Purchase', purchaseSchema);
