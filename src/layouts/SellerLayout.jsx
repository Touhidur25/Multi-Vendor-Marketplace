import { Outlet } from 'react-router-dom'

export default function SellerLayout() {
  return (
    <div className="min-h-screen">
      <header className="border-b p-4 font-semibold">Seller Dashboard</header>
      <main className="p-4"><Outlet /></main>
    </div>
  )
}
