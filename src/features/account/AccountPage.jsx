import PageHeader from '@/components/PageHeader'
import { useAuth } from '@/features/auth/useAuth'
import ProfileForm from './ProfileForm'
import AddressesSection from './AddressesSection'

const ROLE_LABELS = { buyer: 'Buyer', seller: 'Seller', admin: 'Admin', support: 'Support', finance: 'Finance' }
const ROLE_STYLES = {
  buyer: 'bg-secondary text-primary',
  seller: 'bg-marigold/20 text-marigold-foreground',
  admin: 'bg-primary text-primary-foreground',
  support: 'bg-muted text-foreground',
  finance: 'bg-muted text-foreground',
}

const SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'addresses', label: 'Addresses' },
]

export default function AccountPage() {
  const { roles } = useAuth()

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageHeader
        title="My account"
        description="Manage your details and delivery addresses."
        actions={
          <ul className="flex gap-2" aria-label="Account type">
            {roles.map((role) => (
              <li
                key={role}
                className={`rounded px-2.5 py-1 text-xs font-medium ${ROLE_STYLES[role] ?? 'bg-muted'}`}
              >
                {ROLE_LABELS[role] ?? role}
              </li>
            ))}
          </ul>
        }
      />

      <div className="mt-8 grid gap-8 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label="Account sections" className="hidden lg:block">
          <ul className="sticky top-24 space-y-1 text-sm">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-8">
          <section id="profile" className="scroll-mt-24 rounded-lg border bg-card p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Profile</h2>
            <p className="mb-5 text-sm text-muted-foreground">Your name and contact details.</p>
            <ProfileForm />
          </section>

          <section id="addresses" className="scroll-mt-24 rounded-lg border bg-card p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Delivery addresses</h2>
            <p className="mb-5 text-sm text-muted-foreground">
              Save addresses to check out faster. Your default address is used first.
            </p>
            <AddressesSection />
          </section>
        </div>
      </div>
    </div>
  )
}