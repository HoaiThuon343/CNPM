const count = ['count', 'Số hóa đơn', 'number']
const amount = ['amount', 'Tổng tiền', 'USD']

export const reportSections = {
    revenue: {
        title: 'Doanh thu',
        columns: [['date', 'Kỳ'], ['amount', 'Tổng thu', 'USD'], ['expenses', 'Tổng chi', 'USD'], ['balance', 'Lợi nhuận', 'USD']],
        note: 'Tổng thu lấy từ hóa đơn đã thanh toán của đơn hoàn thành, theo thời điểm điều kiện sau cùng được đáp ứng. Tổng chi lấy từ phiếu nhập USD đã xác nhận theo ngày xác nhận. Lợi nhuận = Tổng thu − Tổng chi nhập hàng, chưa trừ chi phí vận hành khác.',
    },
    invoices: {
        title: 'Thống kê hóa đơn',
        columns: [['date', 'Ngày lập'], ['status', 'Trạng thái'], count, amount],
    },
    staff: {
        title: 'Hóa đơn theo nhân viên',
        columns: [['name', 'Nhân viên lập hóa đơn'], count, amount],
        note: 'Thống kê theo năm lập hóa đơn. Mỗi hàng là một nhân viên, mỗi cột là một năm; chọn số hóa đơn hoặc tổng tiền hóa đơn.',
    },
    customers: {
        title: 'Hóa đơn theo khách hàng',
        columns: [['name', 'Khách hàng'], ['type', 'Loại khách'], count, amount],
        note: 'Thống kê theo năm lập hóa đơn, chọn số hóa đơn hoặc tổng tiền hóa đơn. Khách có tài khoản được nhóm theo tài khoản; khách vãng lai được nhóm theo số điện thoại khi có.',
    },
    products: {
        title: 'Doanh thu sản phẩm',
        byYear: true,
        columns: [['name', 'Món ăn'], ['quantity', 'Số lượng', 'number'], ['amount', 'Thành tiền món', 'USD']],
        note: 'Tiền bán món = số lượng × đơn giá đã lưu trên hóa đơn thuộc doanh thu chính thức: sau giảm giá trực tiếp theo sản phẩm, trước giảm voucher và chưa gồm phí giao hàng. Hai chỉ số tổng quan tính trên toàn bộ sản phẩm trong năm. Bảng chọn Top N theo tổng năm hoặc tất cả sản phẩm, rồi chia theo kỳ đã chọn. Chỉ kỳ quý có biểu đồ, xếp hạng độc lập từng quý.',
    },
    discounts: {
        title: 'Trước và sau giảm giá',
        columns: [count, ['before', 'Tổng trước giảm', 'USD'], ['discount', 'Tổng giảm giá', 'USD'], ['amount', 'Tổng sau giảm', 'USD']],
    },
    purchases: {
        title: 'Chi phí nhập nguyên liệu',
        columns: [['code', 'Mã phiếu'], ['date', 'Ngày xác nhận'], ['name', 'Nhà cung cấp'],
            ['currency', 'Tiền tệ'], ['amount', 'Tổng tiền phiếu', 'currency']],
        note: 'Khi lọc theo nguyên liệu, báo cáo tính toàn bộ giá trị các phiếu có nguyên liệu đã chọn.',
    },
    stock: {
        title: 'Thống kê tồn kho',
        columns: [['code', 'Mã nguyên liệu'], ['name', 'Nguyên liệu'], ['unit', 'Đơn vị'],
            ['stock', 'Tồn hiện tại', 'number'], ['minimum', 'Tồn tối thiểu', 'number'], ['low', 'Cảnh báo']],
    },
    'cash-flow': {
        title: 'Thu – chi nhập hàng',
        columns: [['currency', 'Tiền tệ'], ['income', 'Doanh thu', 'currency'],
            ['expenses', 'Chi nhập hàng', 'currency'], ['balance', 'Chênh lệch', 'currency']],
        note: 'Chênh lệch chưa gồm chi phí vận hành khác. Số liệu được tính riêng theo từng đồng tiền.',
    },
}
