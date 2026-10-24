/**
 * 金額を日本円表記にフォーマット
 */
export function formatCurrency(amount: number): string {
  return amount.toLocaleString('ja-JP');
}

/**
 * 金額表示の共通ロジック。画面に出す金額はすべてこれを通す。
 * - 既定（符号なし）: ¥1,234。負の値も絶対値で表示し、正負は色で表現する（収支・取引・合計など）
 * - signed: true（残高用）: 負のときだけ先頭に − を付ける（−¥1,234 / ¥1,234）
 * ¥ は常に数字の直前、− は ¥ の前に置く。
 */
export function formatYen(amount: number, options: { signed?: boolean } = {}): string {
  if (options.signed && amount < 0) {
    return `−¥${formatCurrency(Math.abs(amount))}`;
  }
  return `¥${formatCurrency(Math.abs(amount))}`;
}

/**
 * 今月の開始日と終了日を取得
 */
export function getCurrentMonthRange(): { start: string; end: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();

  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  return { start, end };
}

/**
 * 日付を表示用にフォーマット（YYYY-MM-DD → M月D日）
 */
export function formatDate(dateStr: string): string {
  const [, month, day] = dateStr.split('-');
  return `${parseInt(month)}月${parseInt(day)}日`;
}

/**
 * 日付を曜日付きでフォーマット
 */
export function formatDateWithDay(dateStr: string): string {
  const date = new Date(dateStr);
  const days = ['日', '月', '火', '水', '木', '金', '土'];
  const dayOfWeek = days[date.getDay()];
  const [, month, day] = dateStr.split('-');
  return `${parseInt(month)}月${parseInt(day)}日 (${dayOfWeek})`;
}

/**
 * UUIDを生成
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * 今日の日付をYYYY-MM-DD形式で取得
 */
export function getTodayString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
