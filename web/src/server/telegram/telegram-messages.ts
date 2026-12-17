import {
  TICKET_STATUS_LABELS,
  type TicketStatus,
  type TriageMessageTurn,
} from '#/domain/ticket'
import {
  CATEGORY_LABELS,
  MANUAL_FALLBACK_PRIORITY,
  PRIORITY_LABELS,
  type ImpactLevel,
  type PriorityLevel,
  type TicketCategory,
  type UrgencyLevel,
} from '#/domain/triage'

export interface TelegramInlineKeyboardButton {
  text: string
  callback_data: string
}

export interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineKeyboardButton[][]
}

export type TriageCallbackAction =
  | 'confirm'
  | 'confirm_manual'
  | 'add_note'
  | 'cancel'

export interface ParsedTriageCallback {
  action: TriageCallbackAction
  sessionId: string
}

export type InvitationErrorReason =
  | 'invalid_code'
  | 'inactive'
  | 'expired'
  | 'exhausted'

export interface DraftConfirmationCardInput {
  sessionId: string
  ringkasanMasalah: string
  kategori: TicketCategory
  dampak: ImpactLevel
  urgensi: UrgencyLevel
  prioritas: PriorityLevel
  clarificationCappedByServer?: boolean
}

export interface ManualFallbackCardInput {
  sessionId: string
  ringkasanMasalah: string
}

export interface TicketCreatedForReporterInput {
  ticketCode: string
  ringkasanMasalah: string
  prioritas: PriorityLevel
  kategori: TicketCategory | null
  isManualFallback: boolean
}

export interface ItGroupNewTicketInput {
  ticketCode: string
  prioritas: PriorityLevel
  kategori: TicketCategory
  dampak: ImpactLevel
  urgensi: UrgencyLevel
  reporterName: string
  locationUnit: string
  ringkasanMasalah: string
}

export interface ItGroupManualFallbackInput {
  ticketCode: string
  prioritas: PriorityLevel
  reporterName: string
  locationUnit: string
  ringkasanMasalah: string
}

export interface ReporterTicketStatusItem {
  ticketCode: string
  status: TicketStatus
  prioritas: PriorityLevel
  kategori: TicketCategory | null
  ringkasanMasalah: string
  catatanPenyelesaian: string | null
  createdAt: Date
}

export interface TicketStatusUpdatePayload {
  ticketCode: string
  ringkasanMasalah: string
  oldStatus: TicketStatus
  newStatus: TicketStatus
  catatanPenyelesaian?: string | null
}

const VALID_CALLBACK_ACTIONS = new Set<TriageCallbackAction>([
  'confirm',
  'confirm_manual',
  'add_note',
  'cancel',
])

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function buildTriageCallbackData(
  action: TriageCallbackAction,
  sessionId: string,
): string {
  return `triage:${action}:${sessionId}`
}

/**
 * Mengurai payload callback_data tombol inline agar aksi dan sessionId tervalidasi di batas masuk.
 */
export function parseTriageCallbackData(
  data: string | undefined,
): ParsedTriageCallback | null {
  if (!data) return null

  const parts = data.split(':')
  if (parts.length !== 3 || parts[0] !== 'triage') {
    return null
  }

  const action = parts[1] as TriageCallbackAction
  const sessionId = parts[2]
  if (!VALID_CALLBACK_ACTIONS.has(action) || !UUID_PATTERN.test(sessionId)) {
    return null
  }

  return { action, sessionId }
}

export function formatDraftConfirmationCard(input: DraftConfirmationCardInput): {
  text: string
  replyMarkup: TelegramInlineKeyboardMarkup
} {
  const lines = [
    'Ringkasan Draf Tiket Helpdesk IT PT XYZ',
    '',
    `Ringkasan: ${input.ringkasanMasalah}`,
    `Kategori : ${CATEGORY_LABELS[input.kategori]}`,
    `Dampak   : ${input.dampak}`,
    `Urgensi  : ${input.urgensi}`,
    `Prioritas: ${PRIORITY_LABELS[input.prioritas]}`,
  ]

  if (input.clarificationCappedByServer) {
    lines.push(
      '',
      'Klarifikasi telah mencapai batas maksimal. Silakan periksa draf di atas sebelum mengirim tiket.',
    )
  } else {
    lines.push(
      '',
      'Silakan periksa ringkasan di atas, lalu pilih tindakan pada tombol di bawah ini:',
    )
  }

  return {
    text: lines.join('\n'),
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text: 'Konfirmasi Kirim',
            callback_data: buildTriageCallbackData('confirm', input.sessionId),
          },
        ],
        [
          {
            text: 'Tambah Keterangan',
            callback_data: buildTriageCallbackData('add_note', input.sessionId),
          },
          {
            text: 'Batalkan',
            callback_data: buildTriageCallbackData('cancel', input.sessionId),
          },
        ],
      ],
    },
  }
}

export function formatManualFallbackConfirmationCard(
  input: ManualFallbackCardInput,
): {
  text: string
  replyMarkup: TelegramInlineKeyboardMarkup
} {
  const text = [
    'Layanan triase otomatis sedang mengalami gangguan sementara.',
    'Laporan Anda tetap dapat dikirimkan sebagai laporan manual kepada Tim IT PT XYZ.',
    '',
    `Ringkasan Keluhan  : ${input.ringkasanMasalah}`,
    `Prioritas Sementara: ${PRIORITY_LABELS[MANUAL_FALLBACK_PRIORITY]}`,
    '',
    'Tim IT akan melengkapi kategori, dampak, dan urgensi secara manual setelah tiket diterima.',
  ].join('\n')

  return {
    text,
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text: 'Kirim sebagai Laporan Manual',
            callback_data: buildTriageCallbackData(
              'confirm_manual',
              input.sessionId,
            ),
          },
        ],
        [
          {
            text: 'Batalkan',
            callback_data: buildTriageCallbackData('cancel', input.sessionId),
          },
        ],
      ],
    },
  }
}

export function formatItGroupNewTicketNotification(
  input: ItGroupNewTicketInput,
): string {
  return [
    '[TIKET BARU]',
    `Nomor Tiket: ${input.ticketCode}`,
    `Prioritas  : ${PRIORITY_LABELS[input.prioritas]}`,
    `Kategori   : ${CATEGORY_LABELS[input.kategori]}`,
    `Dampak     : ${input.dampak}`,
    `Urgensi    : ${input.urgensi}`,
    `Pelapor    : ${input.reporterName}`,
    `Lokasi/Unit: ${input.locationUnit}`,
    `Ringkasan  : ${input.ringkasanMasalah}`,
  ].join('\n')
}

export function formatItGroupManualFallbackNotification(
  input: ItGroupManualFallbackInput,
): string {
  return [
    '[TRIASE MANUAL]',
    `Nomor Tiket        : ${input.ticketCode}`,
    `Prioritas Sementara: ${PRIORITY_LABELS[input.prioritas]}`,
    `Pelapor            : ${input.reporterName}`,
    `Lokasi/Unit        : ${input.locationUnit}`,
    `Ringkasan Keluhan  : ${input.ringkasanMasalah}`,
    '',
    'Catatan: Layanan triase LLM gagal saat pelaporan. Mohon lengkapi kategori, dampak, dan urgensi di dasbor web.',
  ].join('\n')
}

export function formatTicketCreatedForReporter(
  input: TicketCreatedForReporterInput,
): string {
  const kategoriLabel = input.kategori
    ? CATEGORY_LABELS[input.kategori]
    : 'Menunggu Triase Manual Tim IT'

  const lines = [
    'Tiket helpdesk Anda berhasil dibuat dan telah diteruskan ke Tim IT PT XYZ.',
    '',
    `Nomor Tiket: ${input.ticketCode}`,
    `Prioritas  : ${PRIORITY_LABELS[input.prioritas]}`,
    `Kategori   : ${kategoriLabel}`,
    `Ringkasan  : ${input.ringkasanMasalah}`,
  ]

  if (input.isManualFallback) {
    lines.push(
      '',
      'Klasifikasi detail tiket akan dilengkapi secara manual oleh staf IT Support.',
    )
  }

  lines.push(
    '',
    'Gunakan perintah /status kapan saja untuk memantau perkembangan tiket Anda.',
  )

  return lines.join('\n')
}

export function formatReporterTicketStatusList(
  items: readonly ReporterTicketStatusItem[],
): string {
  if (items.length === 0) {
    return [
      'Belum ada tiket aktif atas akun Anda saat ini.',
      'Kirimkan pesan keluhan IT secara langsung di chat ini untuk membuat tiket baru.',
    ].join('\n')
  }

  const lines: string[] = ['Daftar Tiket Terbaru Anda:']
  for (const item of items) {
    const statusLabel = TICKET_STATUS_LABELS[item.status]
    const kategoriLabel = item.kategori
      ? CATEGORY_LABELS[item.kategori]
      : 'Triase Manual'
    lines.push(
      '',
      `- ${item.ticketCode} [${statusLabel}]`,
      `  Prioritas: ${PRIORITY_LABELS[item.prioritas]} | Kategori: ${kategoriLabel}`,
      `  Ringkasan: ${item.ringkasanMasalah}`,
    )
    if (item.catatanPenyelesaian) {
      lines.push(`  Catatan IT: ${item.catatanPenyelesaian}`)
    }
  }

  return lines.join('\n')
}

export function formatTicketStatusUpdateMessage(
  payload: TicketStatusUpdatePayload,
): string {
  const lines = [
    'Pembaruan Status Tiket Helpdesk IT PT XYZ',
    '',
    `Nomor Tiket: ${payload.ticketCode}`,
    `Ringkasan  : ${payload.ringkasanMasalah}`,
    `Status     : ${TICKET_STATUS_LABELS[payload.oldStatus]} -> ${TICKET_STATUS_LABELS[payload.newStatus]}`,
  ]

  const note = payload.catatanPenyelesaian?.trim()
  if (note) {
    lines.push(`Catatan IT : ${note}`)
  }

  return lines.join('\n')
}

export function formatActivationSuccessMessage(
  fullName: string,
  locationUnit: string,
): string {
  return [
    `Halo ${fullName}, akun Telegram Helpdesk IT PT XYZ Anda telah aktif.`,
    `Lokasi/Unit: ${locationUnit}`,
    '',
    'Anda dapat langsung mengetikkan keluhan atau permintaan bantuan IT di chat ini.',
    'Perintah tersedia: /status (cek status tiket) dan /batal (batalkan sesi pelaporan aktif).',
  ].join('\n')
}

export function formatWelcomeBackMessage(
  fullName: string,
  locationUnit: string,
): string {
  return [
    `Halo ${fullName} (${locationUnit}), selamat datang kembali di Bot Helpdesk IT PT XYZ.`,
    '',
    'Silakan langsung kirim pesan untuk melaporkan kendala IT Anda.',
    'Perintah tersedia: /status untuk melihat tiket terbaru dan /batal untuk membatalkan draf aktif.',
  ].join('\n')
}

export function formatAskFullNameMessage(locationUnit: string): string {
  return [
    `Tautan undangan lokasi "${locationUnit}" berhasil diverifikasi.`,
    'Sebelum melaporkan kendala IT, silakan balas pesan ini dengan Nama Lengkap Anda (cukup sekali saja).',
  ].join('\n')
}

export function formatInvalidFullNameMessage(): string {
  return 'Nama lengkap tidak valid. Mohon ketikkan nama lengkap Anda (minimal 2 karakter, tanpa awalan "/").'
}

export function formatOnboardingCompleteMessage(
  fullName: string,
  locationUnit: string,
): string {
  return [
    `Terima kasih, ${fullName}. Aktivasi akun selesai untuk lokasi/unit ${locationUnit}.`,
    '',
    'Sekarang Anda dapat langsung menuliskan keluhan atau permintaan IT di chat ini.',
    'Perintah tersedia: /status dan /batal.',
  ].join('\n')
}

export function formatUnregisteredOrInactiveMessage(isInactive: boolean): string {
  if (isInactive) {
    return [
      'Akses akun Telegram Anda pada Helpdesk IT PT XYZ saat ini sedang dinonaktifkan.',
      'Silakan hubungi Staf IT Support atau Kabag/Manager IT apabila Anda memerlukan aktivasi kembali.',
    ].join('\n')
  }

  return [
    'Akun Telegram Anda belum terdaftar pada Helpdesk IT PT XYZ.',
    'Silakan buka tautan undangan aktivasi resmi yang dibagikan oleh Tim IT atau Kabag/Manager IT PT XYZ untuk mulai menggunakan bot ini.',
  ].join('\n')
}

export function formatInvitationErrorMessage(
  reason: InvitationErrorReason,
): string {
  switch (reason) {
    case 'invalid_code':
      return 'Kode undangan tidak ditemukan. Pastikan Anda membuka tautan undangan terbaru dari Tim IT PT XYZ.'
    case 'inactive':
      return 'Tautan undangan ini sudah tidak aktif. Silakan minta tautan undangan baru kepada Tim IT atau Kabag/Manager IT.'
    case 'expired':
      return 'Tautan undangan ini telah kedaluwarsa. Silakan minta tautan undangan baru kepada Tim IT atau Kabag/Manager IT.'
    case 'exhausted':
      return 'Batas penggunaan tautan undangan ini telah habis. Silakan minta tautan undangan baru kepada Tim IT atau Kabag/Manager IT.'
  }
}

export function formatClarificationQuestionMessage(
  question: string,
  roundNumber: number,
  maxRounds: number,
): string {
  return [
    `Pertanyaan Klarifikasi (${roundNumber}/${maxRounds}):`,
    question,
    '',
    'Silakan balas langsung pesan ini (atau ketik /batal untuk membatalkan laporan).',
  ].join('\n')
}

export function formatAddNotePromptMessage(): string {
  return 'Silakan ketik keterangan tambahan yang ingin disertakan pada laporan Anda. Bot akan memperbarui ringkasan draf secara otomatis.'
}

export function formatSessionCancelledMessage(): string {
  return 'Sesi pelaporan tiket aktif telah dibatalkan. Kirim pesan baru kapan saja apabila Anda ingin membuat laporan lagi.'
}

export function formatNoActiveSessionToCancelMessage(): string {
  return 'Saat ini tidak ada sesi pelaporan tiket aktif yang perlu dibatalkan.'
}

export function formatPendingDraftReminderMessage(): string {
  return 'Anda masih memiliki draf tiket yang menunggu konfirmasi di atas. Silakan tekan tombol yang tersedia pada pesan draf atau ketik /batal untuk membatalkan.'
}

export function formatUnsupportedMessageTypeMessage(): string {
  return 'Saat ini bot hanya memproses laporan berupa pesan teks. Mohon tuliskan kendala IT Anda dalam bentuk teks.'
}

export function formatUnknownCommandMessage(): string {
  return 'Perintah tidak dikenali. Gunakan /status untuk melihat status tiket, /batal untuk membatalkan draf, atau langsung ketik keluhan IT Anda.'
}

export function formatFullTranscript(
  messages: readonly TriageMessageTurn[],
): string {
  return messages
    .map((turn) => {
      const speaker = turn.role === 'user' ? 'Pelapor' : 'Bot'
      return `${speaker}: ${turn.text}`
    })
    .join('\n')
}
