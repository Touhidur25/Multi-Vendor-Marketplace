export default function OrDivider() {
  return (
    <div className="relative my-6 text-center text-xs uppercase text-muted-foreground">
      <div className="absolute inset-x-0 top-1/2 border-t" aria-hidden="true" />
      <span className="relative bg-background px-3">or</span>
    </div>
  )
}