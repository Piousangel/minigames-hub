import type { Metadata } from 'next'
import { DuskSlingProto } from '@/components/DuskSlingProto'

export const metadata: Metadata = {
  title: 'Dusk Sling prototype (internal)',
  robots: { index: false, follow: false },
}

export default function DuskSlingProtoPage() {
  return (
    <main className="mx-auto max-w-md px-4 py-3 lg:max-w-5xl">
      <h1 className="mb-1 text-center text-lg font-bold lg:text-left">노을 새총 (시험판)</h1>
      <p className="mb-2 text-center text-xs text-fg-muted lg:text-left">비공개 시험판이에요. 탑을 밀어 해바라기를 화분 칸에 심어 보세요. 기록은 이 화면 밖으로 전송되지 않아요.</p>
      <DuskSlingProto />
    </main>
  )
}
