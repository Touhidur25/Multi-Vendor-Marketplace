import { Outlet } from 'react-router-dom'

export default function BuyerLayout() {
  return (
    <div className="min-h-screen">
      <header className="border-b p-4 font-semibold">Marketplace</header>
      <main className="p-4"><Outlet /></main>
    </div>
  )
}