import { createBrowserRouter } from 'react-router-dom'
import BuyerLayout from '@/layouts/BuyerLayout'
import AuthLayout from '@/layouts/AuthLayout'
import SellerLayout from '@/layouts/SellerLayout'
import AdminLayout from '@/layouts/AdminLayout'
import RouteError from '@/components/RouteError'
import { RequireAuth, RequireGuest, RequireRole } from '@/features/auth/guards'
import HomePage from '@/features/home/HomePage'
import LoginPage from '@/features/auth/LoginPage'
import SignupPage from '@/features/auth/SignupPage'
import ForgotPasswordPage from '@/features/auth/ForgotPasswordPage'
import ResetPasswordPage from '@/features/auth/ResetPasswordPage'
import ForbiddenPage from '@/features/auth/ForbiddenPage'
import AccountPage from '@/features/account/AccountPage'
import SellerApplyPage from '@/features/seller/SellerApplyPage'
import SellerApplicationsPage from '@/features/admin/SellerApplicationsPage'

export const routes = [
  {
    errorElement: <RouteError />,
    children: [
      {
        path: '/',
        element: <BuyerLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'forbidden', element: <ForbiddenPage /> },
          {
            element: <RequireAuth />,
            children: [
              { path: 'account', element: <AccountPage /> },
              { path: 'become-a-seller', element: <SellerApplyPage /> },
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
          { element: <SellerLayout />, children: [{ index: true, element: <p className="p-8">Seller home</p> }] },
        ],
      },
      {
        path: '/admin',
        element: <RequireRole role="admin" />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { index: true, element: <p className="p-8">Admin home</p> },
              { path: 'seller-applications', element: <SellerApplicationsPage /> },
            ],
          },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)