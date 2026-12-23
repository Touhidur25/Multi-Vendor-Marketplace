// "live" modules exist today. Everything else is on the roadmap.
export const MODULES = [
  { name: 'Seller applications', text: 'Review, approve or reject new sellers.', live: true, to: '/admin/seller-applications' },
  { name: 'Users', text: 'See every account and the roles it holds.', live: true, to: '/admin/users' },
  { name: 'Stores', text: 'See every seller store and suspend or reactivate it.', live: true, to: '/admin/stores' },
  { name: 'Product moderation', text: 'Publish, reject or take down products.', live: true, to: '/admin/products' },
  { name: 'Categories', text: 'Organise the catalog into parent and child categories.', live: true, to: '/admin/categories' },
  { name: 'Brands', text: 'Manage the brands products can belong to.', live: true, to: '/admin/brands' },
  { name: 'Orders and payments', text: 'Monitor orders and payment status.', live: false },
  { name: 'Commissions, refunds and payouts', text: 'Settings, review and processing.', live: false },
]