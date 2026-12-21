/**
 * OG cards: the title card on the page's grey. A Pilat Book title, centred
 * in a 560 column, steps down from 64 to 56 to 48 to stay within three
 * lines; a TIP's number sits above it in mono.
 */

const ground = '#f5f5f5'
const ink = '#000000'
const grey = 'rgba(0, 0, 0, 0.56)'
const column = 560
const steps = [64, 56, 48]

/** Pilat Book sets about 2.35 characters per em, less a margin for word breaks. */
function titleSize(text: string) {
  for (const size of steps) {
    const perLine = (column / size) * 2.35 * 0.88
    if (Math.ceil(text.length / perLine) <= 3) return size
  }
  return steps[steps.length - 1]
}

function Card({ label, title }: { label?: string; title: string }) {
  const size = titleSize(title)
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        background: ground,
        color: ink,
      }}
    >
      {label && (
        <div
          style={{
            display: 'flex',
            marginBottom: 24,
            color: grey,
            fontFamily: 'Tempo JetBrains Mono',
            fontWeight: 400,
            fontSize: 24,
            lineHeight: 1,
            letterSpacing: '0.02em',
          }}
        >
          {label}
        </div>
      )}
      <div
        style={{
          width: column,
          textAlign: 'center',
          fontFamily: 'Pilat',
          fontWeight: 500,
          fontSize: size,
          lineHeight: 1.05,
          letterSpacing: '-0.02em',
          textWrap: 'balance',
          lineClamp: 3,
        }}
      >
        {title}
      </div>
    </div>
  )
}

export function OgIndex() {
  return <Card title="Tempo Improvement Proposals" />
}

export function OgCard({ number, title }: { number: string; title: string }) {
  return <Card label={`TIP-${number}`} title={title} />
}
