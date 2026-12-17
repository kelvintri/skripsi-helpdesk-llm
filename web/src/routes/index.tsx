import { createFileRoute } from '@tanstack/react-router'
import { ShieldCheck, Ticket, Bot, Database } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  CATEGORY_LABELS,
  IMPACT_LEVELS,
  TICKET_CATEGORIES,
  URGENCY_LEVELS,
  computeItilPriority,
} from '@/domain/triage'

export const Route = createFileRoute('/')({
  component: HomePage,
})

const PRIORITY_BADGE_CLASS: Record<string, string> = {
  P1: 'bg-red-100 text-red-800 border-red-200',
  P2: 'bg-orange-100 text-orange-800 border-orange-200',
  P3: 'bg-amber-100 text-amber-800 border-amber-200',
  P4: 'bg-emerald-100 text-emerald-800 border-emerald-200',
}

function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col gap-2 border-b pb-6">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">PT XYZ — IT Support</Badge>
          <Badge variant="outline">Fase 1: Fondasi &amp; Domain</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight">
          Sistem Informasi Helpdesk dengan Triase Tiket Berbasis LLM
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Fondasi aplikasi TanStack Start, PostgreSQL + Drizzle ORM, Better Auth,
          dan mesin aturan prioritas deterministik ITIL 4 siap dilanjutkan ke
          integrasi Gemini API &amp; Telegram Bot (Fase 2) serta dasbor
          operasional (Fase 3).
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="size-4 text-muted-foreground" />
              Skema Relasional
            </CardTitle>
            <CardDescription>PostgreSQL 16 + Drizzle ORM</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Tabel Better Auth, undangan Telegram, pelapor, sesi klarifikasi,
            tiket, snapshot triase, audit koreksi, dan log galat sistem.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-muted-foreground" />
              Validasi &amp; ITIL 4
            </CardTitle>
            <CardDescription>Kontrak 7 Bidang Zod (Tabel 3.4)</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Prioritas P1–P4 dihitung deterministik di server dengan batas
            klarifikasi maksimal 2 putaran per sesi.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="size-4 text-muted-foreground" />
              Kategori Operasional
            </CardTitle>
            <CardDescription>5 Kelas Saling Lepas (Tabel 3.2)</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {TICKET_CATEGORIES.map((cat) => (
              <Badge key={cat} variant="secondary">
                {CATEGORY_LABELS[cat]}
              </Badge>
            ))}
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Ticket className="size-5 text-muted-foreground" />
            Matriks Prioritas Deterministik ITIL 4 (Tabel 2.2)
          </CardTitle>
          <CardDescription>
            Pemetaan langsung dari <code>computeItilPriority(dampak, urgensi)</code>{' '}
            pada modul domain server.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-2.5 text-left font-semibold">
                    Dampak \ Urgensi
                  </th>
                  {[...URGENCY_LEVELS].reverse().map((u) => (
                    <th key={u} className="p-2.5 text-center font-semibold">
                      Urgensi {u}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...IMPACT_LEVELS].reverse().map((d) => (
                  <tr key={d} className="border-b last:border-b-0">
                    <td className="p-2.5 font-medium">Dampak {d}</td>
                    {[...URGENCY_LEVELS].reverse().map((u) => {
                      const prio = computeItilPriority(d, u)
                      return (
                        <td key={u} className="p-2.5 text-center">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PRIORITY_BADGE_CLASS[prio]}`}
                          >
                            {prio}
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
