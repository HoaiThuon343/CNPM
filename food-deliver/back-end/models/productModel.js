import mongoose from "mongoose";
import { toCents } from '../../shared/money.js';

const productSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true, uppercase: true, unique: true, sparse: true },
    image: { type: String, default: '' },
    attributes: { type: String, trim: true, default: '' },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0.01, set: value => toCents(value) / 100 },
    stock: { type: Number, min: 0, default: null, validate: value => value == null || Number.isSafeInteger(value) },
    status: {
        type: String,
        enum: ["active", "out_of_stock", "inactive"],
        default: "active"
    }
}, { timestamps: true });

productSchema.pre('validate', function () {
    if (this.stock === 0 && this.status === 'active') this.status = 'out_of_stock';
});

const productModel = mongoose.models.Product ||
    mongoose.model("Product", productSchema, "foods");

export default productModel;
