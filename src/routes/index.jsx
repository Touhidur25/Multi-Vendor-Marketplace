import { createBrowserRouter } from 'react-router-dom'
import BuyerLayout from '@/layouts/BuyerLayout'
import AuthLayout from '@/layouts/AuthLayout'
import SellerLayout from '@/layouts/SellerLayout'
import AdminLayout from '@/layouts/AdminLayout'
import RouteError from '@/components/RouteError'
import {
  BlockRole,
  RequireAuth,
  RequireGuest,
  RequireMfa,
  RequireRole,
} from '@/features/auth/guards'
import HomePage from '@/features/home/HomePage'
import CategoryPage from '@/features/storefront/CategoryPage'
import SearchPage from '@/features/storefront/SearchPage'
import ProductPage from '@/features/storefront/ProductPage'
import StorePublicPage from '@/features/storefront/StorePublicPage'
import LoginPage from '@/features/auth/LoginPage'
import SignupPage from '@/features/auth/SignupPage'
import ForgotPasswordPage from '@/features/auth/ForgotPasswordPage'
import ResetPasswordPage from '@/features/auth/ResetPasswordPage'
import ForbiddenPage from '@/features/auth/ForbiddenPage'
import AccountPage from '@/features/account/AccountPage'
import SellerApplyPage from '@/features/seller/SellerApplyPage'
import SellerOverviewPage from '@/features/seller/SellerOverviewPage'
import StorePage from '@/features/seller/StorePage'
import ProductsPage from '@/features/seller/products/ProductsPage'
import NewProductPage from '@/features/seller/products/NewProductPage'
import ProductEditorPage from '@/features/seller/products/ProductEditorPage'
import AdminMfaPage from '@/features/admin/AdminMfaPage'
import AdminOverviewPage from '@/features/admin/AdminOverviewPage'
import UsersPage from '@/features/admin/UsersPage'
import SellerApplicationsPage from '@/features/admin/SellerApplicationsPage'
import AdminStoresPage from '@/features/admin/AdminStoresPage'
import AdminProductsPage from '@/features/admin/AdminProductsPage'
import CategoriesPage from '@/features/admin/CategoriesPage'
import BrandsPage from '@/features/admin/BrandsPage'

export const routes = [
  {
    errorElement: <RouteError />,
    children: [
      {
        path: '/',
        element: <BuyerLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'search', element: <SearchPage /> },
          { path: 'category/:slug', element: <CategoryPage /> },
          { path: 'product/:storeSlug/:productSlug', element: <ProductPage /> },
          { path: 'store/:slug', element: <StorePublicPage /> },
          { path: 'forbidden', element: <ForbiddenPage /> },
          {
            element: <RequireAuth />,
            children: [
              { path: 'account', element: <AccountPage /> },
              {
                // Admins can never be sellers, so they never see the application page
                element: <BlockRole role="admin" to="/admin" />,
                children: [{ path: 'become-a-seller', element: <SellerApplyPage /> }],
              },
            ],
          },
        ],
      },
      {
        element: <AuthLayout />,
        children: [
          {
            element: <RequireGuest />,
            children: [
              { path: 'login', element: <LoginPage /> },
              { path: 'signup', element: <SignupPage /> },
              { path: 'forgot-password', element: <ForgotPasswordPage /> },
            ],
          },
          // Not guest-only: a password-recovery link signs the user in first
          { path: 'reset-password', element: <ResetPasswordPage /> },
        ],
      },
      {
        path: '/seller',
        element: <RequireRole role="seller" />,
        children: [
          {
            element: <SellerLayout />,
            children: [
              { index: true, element: <SellerOverviewPage /> },
              { path: 'store', element: <StorePage /> },
              { path: 'products', element: <ProductsPage /> },
              { path: 'products/new', element: <NewProductPage /> },
              { path: 'products/:productId', element: <ProductEditorPage /> },
            ],
          },
        ],
      },
      {
        path: '/admin',
        element: <RequireRole role="admin" />,
        children: [
          // Reachable before the second factor is verified
          { element: <AuthLayout />, children: [{ path: 'mfa', element: <AdminMfaPage /> }] },
          {
            element: <RequireMfa />,
            children: [
              {
                element: <AdminLayout />,
                children: [
                  { index: true, element: <AdminOverviewPage /> },
                  { path: 'users', element: <UsersPage /> },
                  { path: 'seller-applications', element: <SellerApplicationsPage /> },
                  { path: 'stores', element: <AdminStoresPage /> },
                  { path: 'products', element: <AdminProductsPage /> },
                  { path: 'categories', element: <CategoriesPage /> },
                  { path: 'brands', element: <BrandsPage /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)