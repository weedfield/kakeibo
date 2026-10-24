import styles from './NumberPad.module.scss'

interface NumberPadProps {
  value: string;
  onChange: (value: string) => void;
}

// キーは「意味（action）」と「見た目（label）」を分離する。
// 表示用の字形（⌫ など）はロジックの判定には使わない。
type Key =
  | { action: 'append'; label: string; text: string } // 数字・000（末尾に文字を追加）
  | { action: 'backspace'; label: string; ariaLabel: string }; // 末尾を1文字削除

const KEYS: Key[] = [
  { action: 'append', label: '1', text: '1' },
  { action: 'append', label: '2', text: '2' },
  { action: 'append', label: '3', text: '3' },
  { action: 'append', label: '4', text: '4' },
  { action: 'append', label: '5', text: '5' },
  { action: 'append', label: '6', text: '6' },
  { action: 'append', label: '7', text: '7' },
  { action: 'append', label: '8', text: '8' },
  { action: 'append', label: '9', text: '9' },
  { action: 'append', label: '000', text: '000' },
  { action: 'append', label: '0', text: '0' },
  { action: 'backspace', label: '⌫', ariaLabel: '削除' },
];

export function NumberPad({ value, onChange }: NumberPadProps) {
  const handlePress = (key: Key) => {
    if (key.action === 'backspace') {
      onChange(value.slice(0, -1));
    } else {
      onChange(value + key.text);
    }
  };

  return (
    <div className={styles.grid}>
      {KEYS.map((key, i) => (
        <button
          key={i}
          onClick={() => handlePress(key)}
          className={styles.key}
          aria-label={key.action === 'backspace' ? key.ariaLabel : undefined}
        >
          {key.label}
        </button>
      ))}
    </div>
  );
}
