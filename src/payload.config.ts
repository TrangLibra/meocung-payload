import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

function formatSlug(val: string): string {
  return val
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default buildConfig({
  admin: {
    user: 'users',
    livePreview: {
      url: ({ globalConfig }) => {
        const base = process.env.STOREFRONT_URL || 'https://meocung-ecommerce-seven.vercel.app';
        if (globalConfig?.slug === 'page-products') return `${base}/products`;
        if (globalConfig?.slug === 'page-news') return `${base}/tin-tuc`;
        return base;
      },
      globals: ['site-settings', 'home-hero', 'home-products', 'home-news', 'page-products', 'page-news'],
      breakpoints: [
        { label: 'Mobile', name: 'mobile', width: 375, height: 667 },
        { label: 'Desktop', name: 'desktop', width: 1440, height: 900 },
      ],
    },
    meta: {
      titleSuffix: '- Mèo Cưng CMS',
      favicon: '/favicon.ico',
    },
  },
  collections: [
    // 1. NGƯỜI DÙNG & TÀI KHOẢN (Auth Collection)
    {
      slug: 'users',
      labels: {
        singular: 'Tài khoản quản trị',
        plural: 'Quản lý Tài khoản (Users)',
      },
      auth: true,
      access: {
        read: () => true,
      },
      fields: [
        {
          name: 'role',
          type: 'select',
          label: 'Phân quyền',
          options: [
            { label: 'Super Admin', value: 'admin' },
            { label: 'Biên tập viên (Editor)', value: 'editor' },
            { label: 'Khách hàng', value: 'customer' },
          ],
          defaultValue: 'admin',
        },
      ],
    },

    // 2. CẨM NANG NUÔI MÈO (Posts)
    {
      slug: 'posts',
      labels: {
        singular: 'Bài viết cẩm nang',
        plural: 'Cẩm nang nuôi mèo (100+ bài)',
      },
      admin: {
        useAsTitle: 'title',
        defaultColumns: ['coverImage', 'title', 'vendor_id', 'status', 'submitted_by', 'publishedAt'],
      },
      access: {
        read: ({ req }) => {
          if (!req.user) {
            return { status: { equals: 'published' } };
          }
          const role = String((req.user as any).role || '').toLowerCase();
          if (role === 'seller') {
            return { submitted_by: { equals: req.user.email } };
          }
          return true;
        },
        create: ({ req }) => Boolean(req.user),
        update: ({ req }) => {
          if (!req.user) return false;
          const role = String((req.user as any).role || '').toLowerCase();
          if (role === 'seller') {
            return { submitted_by: { equals: req.user.email } };
          }
          return true;
        },
        delete: ({ req }) => {
          if (!req.user) return false;
          const role = String((req.user as any).role || '').toLowerCase();
          return role === 'admin' || role === 'editor';
        },
      },
      hooks: {
        beforeChange: [
          ({ data, req, originalDoc }) => {
            if (!req.user || !data) return data;
            const role = String((req.user as any).role || '').toLowerCase();
            if (role === 'seller') {
              data.submitted_by = req.user.email;
              if (data.status === 'published') {
                data.status = 'pending';
              }
              data.review_note = originalDoc?.review_note || data.review_note;
              data.approved_by = originalDoc?.approved_by || null;
              data.approved_at = originalDoc?.approved_at || null;
            } else if ((role === 'admin' || role === 'editor') && data.status === 'published' && originalDoc?.status !== 'published') {
              data.approved_by = req.user.email;
              data.approved_at = new Date().toISOString();
            }
            return data;
          },
        ],
      },
      fields: [
        {
          name: 'title',
          type: 'text',
          label: 'Tiêu đề bài viết',
          required: true,
        },
        {
          name: 'slug',
          type: 'text',
          label: 'Đường dẫn (Slug URL - Tự sinh từ tiêu đề)',
          admin: {
            position: 'sidebar',
          },
          hooks: {
            beforeValidate: [
              ({ value, data }) => {
                if (!value && data?.title) {
                  return formatSlug(data.title);
                }
                return value ? formatSlug(value) : value;
              },
            ],
          },
        },
        {
          name: 'category',
          type: 'select',
          label: 'Chuyên mục cẩm nang',
          options: [
            { label: 'Thức ăn hạt dinh dưỡng', value: 'thuc-an-hat' },
            { label: 'Pate & Súp thưởng', value: 'pate-cho-meo' },
            { label: 'Cát vệ sinh & Khử mùi', value: 'cat-ve-sinh' },
            { label: 'Kinh nghiệm nuôi mèo', value: 'kinh-nghiem' },
            { label: 'Giống mèo', value: 'giong-meo' },
          ],
          defaultValue: 'kinh-nghiem',
          required: true,
        },
        {
          name: 'coverImage',
          type: 'text',
          label: 'Ảnh bìa',
          defaultValue: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=800&auto=format&fit=crop&q=80',
          admin: {
            description: 'Dán link ảnh hoặc chọn từ Thư viện Media để làm ảnh bìa.',
          },
        },
        {
          name: 'publishedAt',
          type: 'date',
          label: 'Ngày xuất bản (Datetime)',
          admin: {
            date: {
              pickerAppearance: 'dayAndTime',
            },
          },
          defaultValue: () => new Date().toISOString(),
        },
        {
          name: 'summary',
          type: 'textarea',
          label: 'Tóm tắt bài viết',
        },
        {
          name: 'status',
          type: 'select',
          label: 'Trạng thái kiểm duyệt / xuất bản',
          options: [
            { label: 'Chờ Admin duyệt (Pending)', value: 'pending' },
            { label: 'Cần chỉnh sửa / Từ chối (Needs Revision)', value: 'needs_revision' },
            { label: 'Bản nháp (Draft)', value: 'draft' },
            { label: 'Đã duyệt & Xuất bản (Published)', value: 'published' },
          ],
          defaultValue: 'pending',
        },
        {
          name: 'vendor_id',
          type: 'text',
          label: 'Mã Gian Hàng (Vendor ID)',
          admin: { position: 'sidebar' },
        },
        {
          name: 'submitted_by',
          type: 'text',
          label: 'Người gửi duyệt (Email Seller)',
          admin: { position: 'sidebar' },
        },
        {
          name: 'review_note',
          type: 'textarea',
          label: 'Ghi chú phản hồi từ Admin (khi yêu cầu chỉnh sửa / từ chối)',
          admin: { position: 'sidebar' },
        },
        {
          name: 'approved_by',
          type: 'text',
          label: 'Admin duyệt bài',
          admin: { position: 'sidebar', readOnly: true },
        },
        {
          name: 'approved_at',
          type: 'date',
          label: 'Thời điểm duyệt',
          admin: {
            position: 'sidebar',
            readOnly: true,
            date: { pickerAppearance: 'dayAndTime' },
          },
        },
      ],
    },

    // 4. BANNER & SLIDER KHUYẾN MÃI (Banners)
    {
      slug: 'banners',
      labels: {
        singular: 'Banner quảng cáo',
        plural: 'Banner khuyến mãi & Slider',
      },
      admin: {
        useAsTitle: 'title',
        defaultColumns: ['title', 'position', 'isActive', 'linkUrl'],
      },
      access: {
        read: () => true,
      },
      fields: [
        {
          name: 'title',
          type: 'text',
          label: 'Tên chiến dịch / Tiêu đề Banner',
          required: true,
        },
        {
          name: 'imageUrl',
          type: 'text',
          label: 'URL Hình ảnh Banner',
          required: true,
        },
        {
          name: 'linkUrl',
          type: 'text',
          label: 'Đường dẫn liên kết khi click',
          defaultValue: '/san-pham',
        },
        {
          name: 'position',
          type: 'select',
          label: 'Vị trí hiển thị',
          options: [
            { label: 'Slider đầu trang chủ', value: 'home_slider' },
            { label: 'Banner giữa trang', value: 'home_middle' },
            { label: 'Popup khuyến mãi', value: 'popup' },
          ],
          defaultValue: 'home_slider',
        },
        {
          name: 'isActive',
          type: 'checkbox',
          label: 'Đang hiển thị',
          defaultValue: true,
        },
      ],
    },

    // 5. MÃ GIẢM GIÁ & VOUCHER (Coupons)
    {
      slug: 'coupons',
      labels: {
        singular: 'Mã giảm giá',
        plural: 'Mã giảm giá & Voucher',
      },
      admin: {
        useAsTitle: 'code',
        defaultColumns: ['code', 'discountPercent', 'minOrderValue', 'isActive'],
      },
      access: {
        read: () => true,
      },
      fields: [
        {
          name: 'code',
          type: 'text',
          label: 'Mã khuyến mãi (VD: MEOCUNG10, FREESHIP)',
          required: true,
          unique: true,
        },
        {
          name: 'discountPercent',
          type: 'number',
          label: 'Tỷ lệ giảm giá (%)',
          required: true,
        },
        {
          name: 'minOrderValue',
          type: 'number',
          label: 'Giá trị đơn tối thiểu (VNĐ)',
          defaultValue: 0,
        },
        {
          name: 'expiryDate',
          type: 'date',
          label: 'Hạn sử dụng',
          admin: {
            date: {
              pickerAppearance: 'dayAndTime',
            },
          },
        },
        {
          name: 'isActive',
          type: 'checkbox',
          label: 'Kích hoạt mã',
          defaultValue: true,
        },
      ],
    },

    // 6. ĐƠN HÀNG (Orders)
    {
      slug: 'orders',
      labels: {
        singular: 'Đơn hàng',
        plural: 'Quản lý đơn hàng (Orders)',
      },
      admin: {
        useAsTitle: 'customerName',
        defaultColumns: ['customerName', 'customerPhone', 'totalAmount', 'orderStatus', 'createdAt'],
      },
      access: {
        read: () => true,
      },
      fields: [
        {
          name: 'customerName',
          type: 'text',
          label: 'Họ tên khách hàng',
          required: true,
        },
        {
          name: 'customerPhone',
          type: 'text',
          label: 'Số điện thoại',
          required: true,
        },
        {
          name: 'shippingAddress',
          type: 'textarea',
          label: 'Địa chỉ giao hàng',
          required: true,
        },
        {
          name: 'totalAmount',
          type: 'number',
          label: 'Tổng tiền (VNĐ)',
          required: true,
        },
        {
          name: 'orderStatus',
          type: 'select',
          label: 'Trạng thái đơn',
          options: [
            { label: 'Chờ xác nhận', value: 'pending' },
            { label: 'Đang đóng gói', value: 'processing' },
            { label: 'Đang vận chuyển', value: 'shipping' },
            { label: 'Đã hoàn thành', value: 'delivered' },
            { label: 'Đã hủy', value: 'cancelled' },
          ],
          defaultValue: 'pending',
        },
        {
          name: 'notes',
          type: 'textarea',
          label: 'Ghi chú đơn hàng',
        },
      ],
    },

    // 7. ĐÁNH GIÁ & PHẢN HỒI (Reviews)
    {
      slug: 'reviews',
      labels: {
        singular: 'Đánh giá sản phẩm',
        plural: 'Đánh giá & Phản hồi (Reviews)',
      },
      admin: {
        useAsTitle: 'reviewerName',
        defaultColumns: ['reviewerName', 'rating', 'comment', 'isApproved'],
      },
      access: {
        read: () => true,
      },
      fields: [
        {
          name: 'reviewerName',
          type: 'text',
          label: 'Tên khách đánh giá',
          required: true,
        },
        {
          name: 'rating',
          type: 'number',
          label: 'Số sao (1 - 5)',
          min: 1,
          max: 5,
          defaultValue: 5,
          required: true,
        },
        {
          name: 'comment',
          type: 'textarea',
          label: 'Nội dung nhận xét',
          required: true,
        },
        {
          name: 'isApproved',
          type: 'checkbox',
          label: 'Duyệt hiển thị ra web',
          defaultValue: true,
        },
      ],
    },

    // 8. KHO MEDIA / TỆP TIN & HÌNH ẢNH (Media)
    {
      slug: 'media',
      labels: {
        singular: 'Tệp tin hình ảnh',
        plural: 'Thư viện hình ảnh (Media)',
      },
      admin: {
        useAsTitle: 'alt',
        defaultColumns: ['alt', 'url', 'createdAt'],
      },
      access: {
        read: () => true,
      },
      fields: [
        {
          name: 'alt',
          type: 'text',
          label: 'Mô tả hình ảnh (Alt text)',
          required: true,
        },
        {
          name: 'url',
          type: 'text',
          label: 'Đường dẫn URL ảnh',
          required: true,
        },
      ],
    },
  ],

  // GLOBALS: Phân hệ Cấu hình toàn trang (Đặc trưng của Payload CMS)
  globals: [
    {
      slug: 'site-settings',
      label: '1. Chung (Logo, Header & Footer)',
      admin: { group: 'Tùy Chỉnh Trang Web' },
      access: {
        read: () => true,
      },
      fields: [
        {
          name: 'siteName',
          type: 'text',
          label: 'Tên cửa hàng',
          defaultValue: 'Mèo Cưng Pet Shop - Thức Ăn & Cẩm Nang Nuôi Mèo',
        },
        {
          name: 'tagline',
          type: 'text',
          label: 'Khẩu hiệu (Tagline)',
          defaultValue: 'Thức ăn & Cẩm nang mèo',
        },
        {
          name: 'primaryColor',
          type: 'radio',
          label: 'Màu chủ đạo',
          defaultValue: '#ff7f5c',
          admin: { layout: 'horizontal' },
          options: [
            { label: '🧡 Cam San Hô', value: '#ff7f5c' },
            { label: '❤️ Đỏ Tươi', value: '#ef4444' },
            { label: '💛 Vàng Nắng', value: '#f59e0b' },
            { label: '💚 Xanh Lá', value: '#10b981' },
            { label: '🩵 Xanh Ngọc', value: '#06b6d4' },
            { label: '💙 Xanh Dương', value: '#3b82f6' },
            { label: '💜 Tím Pastel', value: '#8b5cf6' },
            { label: '🖤 Đen Sang Trọng', value: '#111827' },
          ],
        },
        {
          name: 'topNotice',
          type: 'text',
          label: 'Thông báo đầu trang (Top Notice)',
          defaultValue: 'Mèo Cưng - Hệ thống phân phối thức ăn & cẩm nang chăm sóc mèo hàng đầu TP.HCM • Giao hàng hỏa tốc 2H!',
        },
        {
          name: 'shippingBadge',
          type: 'text',
          label: 'Nhãn giao hàng bên phải Navbar',
          defaultValue: 'Giao nhanh 2h tại TP.HCM',
        },
        {
          name: 'navbarLinks',
          type: 'array',
          label: 'Các mục trên thanh Navbar',
          fields: [
            { name: 'label', type: 'text', label: 'Tên hiển thị', required: true },
            { name: 'href', type: 'text', label: 'Đường dẫn (VD: /products)', required: true },
          ],
        },
        {
          name: 'hotline',
          type: 'text',
          label: 'Số điện thoại Hotline',
          defaultValue: '0382 542 737',
        },
        {
          name: 'address',
          type: 'textarea',
          label: 'Địa chỉ cửa hàng',
          defaultValue: '123 Đường Cầu Giấy, Quận Cầu Giấy, TP. Hà Nội',
        },
        {
          name: 'facebookUrl',
          type: 'text',
          label: 'Link Fanpage Facebook',
          defaultValue: 'https://facebook.com/meocung',
        },
        {
          name: 'footerAbout',
          type: 'textarea',
          label: 'Giới thiệu ở Footer',
          defaultValue: 'Mèo Cưng - Địa chỉ tin cậy chuyên cung cấp thức ăn hạt, pate dinh dưỡng, cát vệ sinh và cẩm nang nuôi dưỡng thú cưng hàng đầu tại TP. Hồ Chí Minh.',
        },
        {
          name: 'footerCopyright',
          type: 'text',
          label: 'Bản quyền Footer',
          defaultValue: '© 2026 Mèo Cưng. Bản quyền thuộc về Mèo Cưng Storefront.',
        },
        {
          name: 'footerColumns',
          type: 'array',
          label: 'Các cột Footer (Kéo thả để đổi vị trí trái/phải)',
          fields: [
            { name: 'title', type: 'text', label: 'Tiêu đề cột', required: true },
            {
              name: 'type',
              type: 'select',
              label: 'Loại cột',
              defaultValue: 'links',
              options: [
                { label: 'Thông tin Shop & Liên hệ', value: 'brand' },
                { label: 'Danh sách liên kết', value: 'links' },
                { label: 'Đăng ký nhận tin (Newsletter)', value: 'newsletter' },
              ],
            },
            {
              name: 'links',
              type: 'array',
              label: 'Các đường dẫn trong cột',
              fields: [
                { name: 'label', type: 'text', label: 'Tên hiển thị', required: true },
                { name: 'href', type: 'text', label: 'Đường dẫn', required: true },
              ],
            },
          ],
        },
      ],
    },
    {
      slug: 'home-hero',
      label: '2. Trang Chủ: Hero & Banner',
      admin: { group: 'Tùy Chỉnh Trang Web' },
      access: { read: () => true },
      fields: [
        { name: 'heroBadge', type: 'text', label: 'Nhãn nhỏ (Badge)', defaultValue: '🐾 Mèo Cưng Pet Shop TP.HCM' },
        { name: 'heroTitle', type: 'text', label: 'Tiêu đề lớn Hero', defaultValue: 'Thức Ăn & Cẩm Nang Chăm Sóc Mèo Cưng Hoàn Hảo' },
        { name: 'heroSubtitle', type: 'textarea', label: 'Mô tả phụ dưới Hero' },
        { name: 'heroBtnText', type: 'text', label: 'Chữ trên nút bấm', defaultValue: 'Khám phá sản phẩm' },
        { name: 'heroBtnLink', type: 'text', label: 'Đường dẫn nút bấm', defaultValue: '/products' },
      ],
    },
    {
      slug: 'home-products',
      label: '3. Trang Chủ: Sản Phẩm & Danh Mục',
      admin: { group: 'Tùy Chỉnh Trang Web' },
      access: { read: () => true },
      fields: [
        { name: 'catTitle', type: 'text', label: 'Tiêu đề mục Danh mục', defaultValue: 'Khám Phá Danh Mục' },
        { name: 'catSubtitle', type: 'text', label: 'Mô tả ngắn mục Danh mục' },
        { name: 'productsPerCat', type: 'number', label: 'Số SP hiển thị / mỗi danh mục (1-20)', defaultValue: 4 },
        { name: 'hideEmptyCats', type: 'checkbox', label: 'Ẩn danh mục chưa có sản phẩm', defaultValue: false },
      ],
    },
    {
      slug: 'home-news',
      label: '4. Trang Chủ: Tin Tức & Quảng Cáo',
      admin: { group: 'Tùy Chỉnh Trang Web' },
      access: { read: () => true },
      fields: [
        { name: 'blogTitle', type: 'text', label: 'Tiêu đề mục Cẩm nang', defaultValue: 'Kiến Thức & Kinh Nghiệm Nuôi Mèo' },
        { name: 'blogCount', type: 'number', label: 'Số bài viết hiển thị trên Trang chủ (1-12)', defaultValue: 4 },
        { name: 'showPromoBanner', type: 'checkbox', label: 'Hiện Banner Quảng Cáo cuối mục Tin tức', defaultValue: true },
        { name: 'promoTitle', type: 'text', label: 'Tiêu đề Banner Quảng Cáo', defaultValue: 'Săn Deal Hạt, Pate & Phụ Kiện Chính Hãng — Giao Hỏa Tốc 2H!' },
        { name: 'promoBtnText', type: 'text', label: 'Chữ nút Banner Quảng Cáo', defaultValue: 'Khám phá ưu đãi →' },
      ],
    },
    {
      slug: 'page-products',
      label: '5. Trang Sản Phẩm & Chi Tiết SP',
      admin: { group: 'Tùy Chỉnh Trang Web' },
      access: { read: () => true },
      fields: [
        { name: 'listTitle', type: 'text', label: 'Tiêu đề trang /products', defaultValue: 'Tất Cả Sản Phẩm Chó Mèo' },
        { name: 'showFilters', type: 'checkbox', label: 'Hiện thanh lọc Danh mục & Sắp xếp', defaultValue: true },
        { name: 'showShopBox', type: 'checkbox', label: 'Chi Tiết SP: Hiện Khung Shop & SP của Shop', defaultValue: true },
        { name: 'showSpecsTable', type: 'checkbox', label: 'Chi Tiết SP: Hiện Bảng Thông Số & Mô Tả', defaultValue: true },
        { name: 'showReviews', type: 'checkbox', label: 'Chi Tiết SP: Hiện Đánh Giá Sản Phẩm', defaultValue: true },
        { name: 'showSimilarOtherShops', type: 'checkbox', label: 'Chi Tiết SP: Hiện SP Tương Tự Shop Khác', defaultValue: true },
      ],
    },
    {
      slug: 'page-news',
      label: '6. Trang Tin Tức & Chi Tiết Tin',
      admin: { group: 'Tùy Chỉnh Trang Web' },
      access: { read: () => true },
      fields: [
        { name: 'newsTitle', type: 'text', label: 'Tiêu đề trang /tin-tuc', defaultValue: 'Cẩm Nang Nuôi Mèo' },
        { name: 'showCover', type: 'checkbox', label: 'Chi Tiết Tin: Hiện ảnh bìa bài viết', defaultValue: true },
        { name: 'showMeta', type: 'checkbox', label: 'Chi Tiết Tin: Hiện ngày đăng & chuyên mục', defaultValue: true },
        { name: 'showRelated', type: 'checkbox', label: 'Chi Tiết Tin: Hiện Bài viết liên quan', defaultValue: true },
        { name: 'showCta', type: 'checkbox', label: 'Chi Tiết Tin: Hiện Khung CTA cuối bài', defaultValue: true },
      ],
    },
  ],

  editor: lexicalEditor({}),
  secret: process.env.PAYLOAD_SECRET || 'meocung_payload_secret_key_2026_super_secure',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_X7DysxtaILK5@ep-hidden-morning-bigw8w9g-pooler.c-5.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
      ssl: {
        rejectUnauthorized: false,
      },
    },
    push: true,
  }),
})
