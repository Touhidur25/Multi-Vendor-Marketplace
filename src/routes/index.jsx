import { createBrowserRouter } from 'react-router-dom'
import BuyerLayout from '@/layouts/BuyerLayout'
import SellerLayout from '@/layouts/SellerLayout'
import AdminLayout from '@/layouts/AdminLayout'

export const routes = [
  { path: '/', element: <BuyerLayout />, children: [{ index: true, element: <p>Buyer home</p> }] },
  { path: '/seller', element: <SellerLayout />, children: [{ index: true, element: <p>Seller home</p> }] },
  { path: '/admin', element: <AdminLayout />, children: [{ index: true, element: <p>Admin home</p> }] },
]

export const router = createBrowserRouter(routes)