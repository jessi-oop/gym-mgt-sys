// Dashboard (numbers come with later plans) and the not-found page.
export function Placeholder({ title }: { title: string }) {
  return (
    <section className="space-y-2">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="text-muted-foreground">Coming soon.</p>
    </section>
  )
}
