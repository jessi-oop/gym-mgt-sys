// shortcut: placeholder content only; task 11 builds Staff, Devices, Activity log and Station.
export function Placeholder({ title }: { title: string }) {
  return (
    <section className="space-y-2">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="text-muted-foreground">Coming soon.</p>
    </section>
  )
}
