import 'dotenv/config';
import { createHash, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Order from '../models/orderModel.js';
import Invoice from '../models/invoiceModel.js';
import Product from '../models/productModel.js';
import User from '../models/userModel.js';
import Role from '../models/roleModel.js';
import { toCents, formatMoney } from '../../shared/money.js';

const marker = 'sample-2026-';
const minute = 60000;
const customerNames = [
    'Minh Anh', 'Tuấn Anh', 'Ngọc Mai', 'Thu Hà', 'Gia Huy',
    'Bảo Ngọc', 'Hoàng Nam', 'Lan Anh', 'Minh Khang', 'Khánh Linh',
    'Đức Anh', 'Ngọc Hân', 'Thanh Tâm', 'Quang Huy', 'Thảo Vy',
    'Hải Yến', 'Anh Tuấn', 'Phương Anh', 'Hoài An', 'Kim Ngân',
];

function sampleOrders(products, admin, couriers) {
    let seed = 2026;
    const random = max => {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        return (seed >>> 0) % max;
    };
    const orders = [];
    for (let month = 0; month < 12; month++) {
        const quarter = Math.floor(month / 3);
        const days = new Date(Date.UTC(2026, month + 1, 0)).getUTCDate();
        for (let day = 1; day <= days; day++) {
            const key = `2026-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const date = new Date(Date.UTC(2026, month, day, 3 + random(9), random(60)));
            const completedAt = new Date(+date + 45 * minute);
            const courier = couriers[orders.length % couriers.length];
            const count = Math.min(products.length, 2 + random(4));
            const chosen = new Map();
            while (chosen.size < count) {
                const index = random(3) === 0 ? random(products.length) : (quarter * 4 + random(Math.min(5, products.length))) % products.length;
                const product = products[index];
                if (!chosen.has(String(product._id))) chosen.set(String(product._id), {
                    productId: product._id, name: product.name, image: product.image,
                    price: toCents(product.price) / 100, quantity: 1 + random(3), reservedQuantity: 0,
                });
            }
            const items = [...chosen.values()];
            const subtotalCents = items.reduce((total, item) => total + toCents(item.price) * item.quantity, 0);
            orders.push({
                _id: new mongoose.Types.ObjectId(), requestKey: marker + key,
                trackingHash: createHash('sha256').update(randomUUID()).digest('hex'),
                items, subtotal: subtotalCents / 100, deliveryFee: 5, amount: (subtotalCents + 500) / 100, discountAmount: 0,
                address: { name: customerNames[orders.length % customerNames.length],
                    phone: `000000${String(orders.length % customerNames.length + 1).padStart(4, '0')}`, address: 'Địa chỉ dữ liệu mẫu, TP. Hồ Chí Minh' },
                note: `[DỮ LIỆU MẪU 2026] ${key} — dùng kiểm tra báo cáo, không trừ số lượng món hiện tại.`,
                status: 'COMPLETED', paymentMethod: 'COD', paymentStatus: 'PAID', date,
                confirmedAt: new Date(+date + 5 * minute), confirmedBy: admin._id, confirmedByName: admin.name,
                preparingAt: new Date(+date + 8 * minute), preparingBy: admin._id,
                assignedAt: new Date(+date + 10 * minute), assignedBy: admin._id,
                deliveryStaffId: courier._id, deliveryStaffName: courier.name,
                deliveringAt: new Date(+date + 20 * minute), deliveringBy: courier._id,
                completedAt, completedBy: courier._id, paidAt: completedAt, paidBy: courier._id,
                createdAt: date, updatedAt: completedAt,
            });
        }
    }
    return orders;
}

async function reserveCodes(key, count, session) {
    const counter = await mongoose.connection.collection('counters').findOneAndUpdate(
        { _id: key }, { $inc: { sequence: count } }, { upsert: true, returnDocument: 'after', session },
    );
    if (counter.sequence > 9999) throw new Error('Không đủ mã bốn chữ số để tạo dữ liệu mẫu.');
    return counter.sequence - count + 1;
}

try {
    await connectDB();
    const products = await Product.find({ price: { $gt: 0 } }).select('name price image').sort({ _id: 1 }).lean();
    const admin = await User.findOne({ role: 'admin', status: 'active' }).sort({ _id: 1 }).select('name').lean();
    const roles = await Role.find({ status: 'active', deletedAt: null, permissions: 'order.deliver' }).select('_id').lean();
    const couriers = await User.find({ role: 'staff', status: 'active', roleId: { $in: roles.map(role => role._id) } })
        .select('name').sort({ _id: 1 }).lean();
    if (!products.length || !admin || !couriers.length) throw new Error('Cần món ăn, tài khoản Admin và nhân viên có quyền giao hàng đang hoạt động.');
    await Promise.all([Order.init(), Invoice.init()]);
    await Order.initializeCodeCounter();
    await Invoice.initializeCodeCounter();
    const samples = sampleOrders(products, admin, couriers);
    const created = await mongoose.connection.transaction(async session => {
        const existing = await Order.find({ requestKey: { $regex: '^' + marker } }).select('+requestKey').session(session).lean();
        const invoiceCount = await Invoice.countDocuments({ orderId: { $in: existing.map(order => order._id) } }).session(session);
        if (invoiceCount !== existing.length) throw new Error('Đơn mẫu hiện có bị thiếu hóa đơn. Kiểm tra dữ liệu trước khi tạo thêm.');
        const keys = new Set(existing.map(order => order.requestKey));
        const orders = samples.filter(order => !keys.has(order.requestKey));
        if (!orders.length) return 0;
        const orderStart = await reserveCodes('order-code', orders.length, session);
        const invoiceStart = await reserveCodes('invoice-code', orders.length, session);
        const invoices = orders.map((order, index) => {
            order.orderCode = `FD-${String(orderStart + index).padStart(4, '0')}`;
            return {
                invoiceCode: `HD-${String(invoiceStart + index).padStart(4, '0')}`, orderId: order._id, orderCode: order.orderCode,
                items: order.items, address: order.address, subtotal: order.subtotal, deliveryFee: order.deliveryFee,
                totalBeforeDiscount: order.amount, discountAmount: 0, amount: order.amount, currency: 'USD',
                paymentMethod: 'COD', paymentStatus: 'PAID', paidAmount: order.amount, paidAt: order.paidAt,
                createdBy: admin._id, createdByName: admin.name, paidBy: order.paidBy, paidByName: order.deliveryStaffName,
                createdAt: order.confirmedAt, updatedAt: order.paidAt,
            };
        });
        await Order.insertMany(orders, { session });
        await Invoice.insertMany(invoices, { session });
        return orders.length;
    });
    const orders = await Order.find({ requestKey: { $regex: '^' + marker } }).select('date amount').lean();
    console.log(JSON.stringify({ createdOrders: created, createdInvoices: created, totalSampleOrders: orders.length,
        months: Array.from({ length: 12 }, (_, month) => ({ month: month + 1,
            orders: orders.filter(order => new Date(+order.date + 7 * 3600000).getUTCMonth() === month).length })),
        totalCOD: formatMoney(orders.reduce((total, order) => total + toCents(order.amount), 0) / 100),
    }, null, 2));
} catch (error) {
    console.error('Không tạo được dữ liệu mẫu:', error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[MongoDB]'));
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
