import ProfileForm from './ProfileForm'
import AddressesSection from './AddressesSection'

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">My account</h1>

      <section className="rounded-lg border bg-card p-6">
        <h2 className="mb-4 text-lg font-semibold">Profile</h2>
        <ProfileForm />
      </section>

      <section className="rounded-lg border bg-card p-6">
        <h2 className="mb-4 text-lg font-semibold">Delivery addresses</h2>
        <AddressesSection />
      </section>
    </div>
  )
}