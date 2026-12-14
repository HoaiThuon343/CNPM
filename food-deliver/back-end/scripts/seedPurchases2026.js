import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Ingredient, Supplier, Purchase } from '../models/inventoryModel.js';
import User from '../models/userModel.js';
import { toCents, formatMoney } from '../../shared/money.js';

// Sample quantities and USD prices for testing the 2026 expense reports.
const groups = [
    { supplier: 'BA-01', items: [
        ['Bột mì đa dụng', 'kg', 25, 1.2], ['Bơ lạt', 'kg', 6, 7.5],
        ['Trứng gà', 'Quả', 120, 0.15], ['Sô-cô-la đen', 'kg', 4, 8],
        ['Kem tươi', 'lít', 8, 4],
    ] },
    { supplier: 'NCC04', items: [
        ['Dâu tây đông lạnh', 'kg', 5, 4.5], ['Bánh mì burger', 'cái', 60, 0.18],
        ['Thịt bò', 'kg', 8, 7], ['Cà chua', 'kg', 8, 1.2], ['Xà lách', 'kg', 5, 1],
    ] },
    { supplier: 'NCC03', items: [
        ['Hạt cà phê Arabica', 'kg', 3, 9], ['Bột cacao nguyên chất', 'kg', 2, 5],
        ['Sữa tươi', 'lít', 24, 1.2], ['Trà xanh', 'kg', 1, 6], ['Đường trắng', 'kg', 10, 0.9],
    ] },
    { supplier: 'NCC02', items: [
        ['Đùi cừu', 'kg', 6, 13], ['Thịt gà', 'kg', 10, 3.2],
        ['Phô mai', 'kg', 3, 6], ['Khoai tây', 'kg', 15, 0.8], ['Hành tây', 'kg', 5, 1],
    ] },
];
const prefix = 'PN-MAU26-';
const normalize = value => value.normalize('NFC').trim().toLocaleLowerCase('vi');

try {
    await connectDB();
    await Promise.all([Ingredient.init(), Purchase.init()]);
    await Purchase.initializeCodeCounter();
    await Purchase.upgradeLegacyCodes();
    const admin = await User.findOne({ role: 'admin', status: 'active' }).sort({ _id: 1 }).lean();
    if (!admin) throw new Error('Cần một tài khoản Admin đang hoạt động.');

    const result = await mongoose.connection.transaction(async session => {
        const suppliers = await Supplier.find({ status: 'active' }).session(session).lean();
        const ingredients = await Ingredient.find().session(session).lean();
        let ingredientSequence = ingredients.reduce((max, item) => /^NL\d+$/.test(item.code)
            ? Math.max(max, Number(item.code.slice(2))) : max, 0);
        const sampleFilter = { $or: [{ code: { $regex: '^' + prefix } }, { legacyCode: { $regex: '^' + prefix } }] };
        const existing = await Purchase.find(sampleFilter).select('+legacyCode').session(session).lean();
        if (existing.some(purchase => purchase.status !== 'CONFIRMED' || purchase.currency !== 'USD')) {
            throw new Error('Phiếu mẫu đã thay đổi trạng thái hoặc tiền tệ. Cần kiểm tra trước khi tạo thêm.');
        }
        const codes = new Set(existing.map(purchase => purchase.legacyCode || purchase.code));
        let createdIngredients = 0;
        let createdPurchases = 0;
        for (const [groupIndex, group] of groups.entries()) {
            const supplier = suppliers.find(item => item.code === group.supplier);
            if (!supplier) throw new Error(`Nhà cung cấp ${group.supplier} chưa có hoặc đã ngừng sử dụng.`);
            for (let month = 1; month <= 12; month++) {
                const legacyCode = `${prefix}${String(month).padStart(2, '0')}${groupIndex + 1}`;
                if (codes.has(legacyCode)) continue;
                const createdAt = new Date(Date.UTC(2026, month - 1, 3 + groupIndex * 7, 2));
                const confirmedAt = new Date(+createdAt + 30 * 60000);
                const items = [];
                for (const [name, unit, baseQuantity, unitPrice] of group.items) {
                    let ingredient = ingredients.find(item => normalize(item.name) === normalize(name)
                        && normalize(item.unit) === normalize(unit));
                    if (!ingredient) {
                        if (++ingredientSequence > 999) throw new Error('Đã hết mã nguyên liệu NLXXX.');
                        [ingredient] = await Ingredient.create([{
                            code: `NL${String(ingredientSequence).padStart(3, '0')}`, name, unit,
                            minimum: 2000,
                            createdAt, updatedAt: createdAt,
                        }], { session });
                        ingredients.push(ingredient);
                        createdIngredients++;
                    }
                    if (ingredient.status !== 'active') throw new Error(`Nguyên liệu ${name} đã ngừng sử dụng.`);
                    const quantity = Math.round(baseQuantity * (100 + (month % 3) * 10 + Math.floor((month - 1) / 3) * 15)) / 100;
                    const amount = Math.round(Math.round(quantity * 1000) * toCents(unitPrice) / 1000) / 100;
                    items.push({ ingredientId: ingredient._id, name: ingredient.name, unit: ingredient.unit,
                        quantity, unitPrice, amount });
                    await Ingredient.updateOne({ _id: ingredient._id }, {
                        $inc: { stock: Math.round(quantity * 1000) },
                    }, { session });
                }
                await Purchase.create([{
                    code: await Purchase.nextCode(session), legacyCode,
                    supplierId: supplier._id, supplierName: supplier.name, items,
                    total: items.reduce((sum, item) => sum + toCents(item.amount), 0) / 100,
                    currency: 'USD', status: 'CONFIRMED', revision: 1,
                    createdBy: admin._id, createdByName: admin.name,
                    confirmedBy: admin._id, confirmedByName: admin.name, confirmedAt,
                    createdAt, updatedAt: confirmedAt,
                }], { session });
                createdPurchases++;
            }
        }
        return { createdIngredients, createdPurchases };
    });
    const purchases = await Purchase.find({ legacyCode: { $regex: '^' + prefix } }).lean();
    console.log(JSON.stringify({ ...result, totalSamplePurchases: purchases.length,
        totalSampleExpenses: formatMoney(purchases.reduce((sum, item) => sum + toCents(item.total), 0) / 100),
        quarters: Array.from({ length: 4 }, (_, quarter) => {
            const rows = purchases.filter(item => Math.floor(item.confirmedAt.getUTCMonth() / 3) === quarter);
            return { quarter: quarter + 1, purchases: rows.length,
                expenses: formatMoney(rows.reduce((sum, item) => sum + toCents(item.total), 0) / 100) };
        }),
    }, null, 2));
} catch (error) {
    console.error('Không tạo được phiếu nhập mẫu:', error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[MongoDB]'));
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
