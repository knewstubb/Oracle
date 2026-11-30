import { spokenName } from './names'
export function NameCell({ name, backName, tag }: { name: string; backName?: string; tag?: string }) {
  return (
    <div className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]" aria-label={spokenName(name, backName)}>
      {tag && <span className="mb-0.5 block text-[length:var(--fs-xs)] uppercase tracking-wide text-muted-foreground">{tag}</span>}
      <span className="text-[length:var(--fs-md)] font-medium">{name}</span>
      {backName && <span className="text-muted-foreground"> {`// ${backName}`}</span>}
    </div>
  )
}
