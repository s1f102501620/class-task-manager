/**
 * 授業・課題管理アプリ v3
 * 週間カレンダー（時限 × 曜日）グリッド形式で課題を管理する。
 * データは localStorage に永続化する。
 */

/**
 * 課題1件を表すデータ構造。
 * @typedef {Object} Task
 * @property {number}       id        - 一意識別子（Date.now() で生成）
 * @property {string}       subject   - 授業名
 * @property {string}       task      - 課題名
 * @property {string}       deadline  - 締切日（YYYY-MM-DD 形式）
 * @property {number|null}  period    - 時限（1〜6、または null = 時限未設定）
 * @property {boolean}      completed - 完了フラグ
 */

/* =====================================================
   定数・設定
===================================================== */

/** 週の表示に使う曜日ラベル（月〜金） */
const DAY_LABELS = ["月", "火", "水", "木", "金"];

/** 時限定義（表示ラベル用）*/
const PERIODS = [
  { num: 1, time: "09:00\n10:40" },
  { num: 2, time: "10:50\n12:30" },
  { num: 3, time: "13:20\n15:00" },
  { num: 4, time: "15:10\n16:50" },
  { num: 5, time: "17:00\n18:40" },
  { num: 6, time: "18:50\n20:30" },
];

/** 「時限なし」課題を配置する仮想時限番号 */
const PERIOD_UNSET = 0;

/** 授業名のハッシュ値に応じて割り当てる背景色パレット */
const SUBJECT_COLORS = [
  "#BFDBFE", "#FED7AA", "#FBCFE8", "#A5F3FC",
  "#D9F99D", "#E9D5FF", "#FDE68A", "#C7D2FE",
];

/** localStorage のキー */
const STORAGE_KEY = "tasks_v3";

/** Toast の表示時間（ms） */
const TOAST_DURATION_MS = 2000;

/** 「元に戻す」付きトーストの表示時間（ミリ秒）。押す余裕を持たせるため通常より長め */
const UNDO_TOAST_DURATION_MS = 5000;

/** 検索キーワードの区切り（半角・全角の空白） */
const SEARCH_TERM_SEPARATOR = /[\s\u3000]+/;

/** 検索で一致した文字を囲む <mark> に付けるクラス（style.css と合わせる） */
const SEARCH_HIT_CLASS = "search-hit";

/** 検索欄にフォーカスを移すショートカットキー（PC 向け。GitHub などと同じ「/」） */
const SEARCH_SHORTCUT_KEY = "/";

/** 読み込み（追加・置き換え）の「元に戻す」トーストの表示時間（ミリ秒）。影響が大きいので少し長め */
const IMPORT_UNDO_TOAST_DURATION_MS = 8000;

/** トーストが消えるアニメーションの長さ（ミリ秒）。style.css の toast-out と合わせる */
const TOAST_FADE_MS = 200;

/** 表示モード（日表示 / 週表示）を保存する localStorage のキー */
const VIEW_MODE_STORAGE_KEY = "view_mode_v1";

/**
 * 表示モードの種類。
 * @readonly
 * @enum {string}
 */
const VIEW_MODE = Object.freeze({
  DAY: "day",   // 1日分の時間割（スマホ幅のみ）
  WEEK: "week", // 週間カレンダー
  LIST: "list", // 締切順の課題一覧（週に関係なく全件）
});

/**
 * 一覧表示のグループ。上から順に表示する。
 * @readonly
 * @type {ReadonlyArray<{id: string, label: string}>}
 */
const LIST_GROUPS = Object.freeze([
  { id: "overdue", label: "期限切れ" },
  { id: "soon",    label: "今日・明日" },
  { id: "later",   label: "これから" },
  { id: "done",    label: "完了" },
]);

/** 「完了」グループがこの件数を超えたら、一覧で最初から折りたたんでおく */
const DONE_GROUP_AUTO_COLLAPSE_COUNT = 10;

/** 締切からこの日数以上たった完了済みの課題を「古い完了」として、一覧からまとめて削除できる */
const OLD_DONE_THRESHOLD_DAYS = 30;

/** 曜日の1文字表記（Date.getDay() の順） */
const WEEKDAY_CHARS = "日月火水木金土";

/**
 * この幅以下を「スマホ幅」とみなし、日表示を使えるようにする。
 * style.css の @media (max-width: 480px) と値を揃えること。
 */
const NARROW_SCREEN_MAX_WIDTH_PX = 480;

/** 日表示で「スワイプした」とみなす横方向の最小移動量（px） */
const SWIPE_MIN_DISTANCE_PX = 60;

/** 横移動が縦移動の何倍以上ならスワイプとみなすか（縦スクロールとの区別） */
const SWIPE_DIRECTION_RATIO = 1.5;

/** スマホ幅かどうかを監視する MediaQueryList */
/** 授業メモの保存キー。値は `{ [授業名]: string }` の JSON（課題データとは別キー） */
const MEMO_STORAGE_KEY = "memos_v1";

/** メモ入力が止まってから保存するまでの待ち時間（ミリ秒） */
const MEMO_SAVE_DELAY_MS = 500;

/** 「保存しました」表示を消すまでの時間（ミリ秒） */
const MEMO_STATUS_CLEAR_MS = 1500;

/** 授業名セレクトで、メモがある授業の後ろに付ける印 */
const MEMO_OPTION_MARK = " 📝";

/** 書き出しファイルの識別子（他アプリの JSON を誤って読み込まないため） */
const BACKUP_FORMAT = "class-task-manager-backup";

/** 書き出しファイルの形式バージョン（形式を変えたら上げる） */
const BACKUP_VERSION = 1;

/** 書き出しファイル名の接頭辞。実際は `<接頭辞>-YYYY-MM-DD.json` */
const BACKUP_FILE_PREFIX = "class-task-manager";

/** ブラウザのタブ名（index.html の <title> と同じ） */
const APP_TITLE = "授業・課題管理";

/** 「追加」で読み込むとき、同じ授業のメモの内容が違う場合に間に挟む区切り */
const MEMO_MERGE_SEPARATOR = "\n\n--- 読み込んだメモ ---\n";

/** 締切日の形式（YYYY-MM-DD） */
const DATE_STR_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const narrowScreenQuery = window.matchMedia(`(max-width: ${NARROW_SCREEN_MAX_WIDTH_PX}px)`);

/* =====================================================
   状態変数
===================================================== */

/** @type {Task[]} */
let tasks = [];

/** 現在表示している週の月曜日 */
let currentWeekStart = getMonday(new Date());

/** 編集中の課題 id（新規追加時は null） */
let editingTaskId = null;

/** 完了絞り込み状態 */
let filterStatus = "all";

/** 授業名絞り込み（空文字 = 絞り込みなし） */
let filterSubject = "";

/** 検索キーワード（空白区切り。空 = 絞り込みなし）。保存しない */
let searchQuery = "";

/**
 * スマホ幅でユーザーが選んだ表示モード。
 * PC 幅では常に週表示になる（getEffectiveViewMode を参照）。
 * @type {string}
 */
/**
 * 授業ごとのメモ。キーは授業名。
 * @type {Object<string, string>}
 */
let memos = {};

/** メモ保存のデバウンス用タイマー ID */
let memoSaveTimerId = null;

/** 「保存しました」表示を消すタイマー ID */
let memoStatusTimerId = null;

let preferredViewMode = VIEW_MODE.DAY;

/** 日表示で選択中の曜日インデックス（0 = 月 〜 4 = 金） */
let selectedDayIndex = getDefaultDayIndex(currentWeekStart);

/**
 * 一覧表示でユーザーが開閉したグループの状態（キー: LIST_GROUPS の id、値: true = 折りたたみ）。
 * 再描画しても保たれるが、保存はしない（リロードで初期状態に戻る）。
 * ユーザーが触っていないグループは isListGroupCollapsedByDefault() に従う。
 * @type {Map<string, boolean>}
 */
const listGroupCollapseOverrides = new Map();

/* =====================================================
   DOM 参照
===================================================== */

const subjectInputEl       = document.getElementById("subjectInput");
const taskInputEl          = document.getElementById("taskInput");
const periodInputEl        = document.getElementById("periodInput");
const deadlineInputEl      = document.getElementById("deadlineInput");
const submitButtonEl       = document.getElementById("submitButton");
const modalTitleEl         = document.getElementById("modalTitle");

const calendarWrapEl       = document.getElementById("calendarWrap");
const calendarHeaderEl     = document.getElementById("calendarHeader");
const calendarGridEl       = document.getElementById("calendarGrid");
const emptyHintEl          = document.getElementById("emptyHint");
const weekRangeLabelEl     = document.getElementById("weekRangeLabel");
const prevWeekBtnEl        = document.getElementById("prevWeekBtn");
const nextWeekBtnEl        = document.getElementById("nextWeekBtn");
const todayBtnEl           = document.getElementById("todayBtn");

const fabAddBtnEl          = document.getElementById("fabAddBtn");
const modalOverlayEl       = document.getElementById("modalOverlay");
const modalCloseBtnEl      = document.getElementById("modalCloseBtn");

const filterAllBtnEl       = document.getElementById("filterAllBtn");
const filterIncompleteBtnEl= document.getElementById("filterIncompleteBtn");
const subjectFilterSelectEl= document.getElementById("subjectFilterSelect");
const searchInputEl        = document.getElementById("searchInput");
const emptyHintDefaultEl   = document.getElementById("emptyHintDefault");
const emptyHintSearchEl    = document.getElementById("emptyHintSearch");

const toastContainerEl     = document.getElementById("toastContainer");

const viewDayBtnEl         = document.getElementById("viewDayBtn");
const viewWeekBtnEl        = document.getElementById("viewWeekBtn");
const viewListBtnEl        = document.getElementById("viewListBtn");
const taskListEl           = document.getElementById("taskList");
const weekNavEl            = document.getElementById("weekNav");
const memoPanelEl          = document.getElementById("memoPanel");
const memoPanelTitleEl     = document.getElementById("memoPanelTitle");
const memoTextareaEl       = document.getElementById("memoTextarea");
const memoSaveStatusEl     = document.getElementById("memoSaveStatus");
const exportBtnEl          = document.getElementById("exportBtn");
const importBtnEl          = document.getElementById("importBtn");
const importFileInputEl    = document.getElementById("importFileInput");
const importOverlayEl      = document.getElementById("importOverlay");
const importSummaryEl      = document.getElementById("importSummary");
const importMergeBtnEl     = document.getElementById("importMergeBtn");
const importReplaceBtnEl   = document.getElementById("importReplaceBtn");
const importCancelBtnEl    = document.getElementById("importCancelBtn");
const importCloseBtnEl     = document.getElementById("importCloseBtn");

/* =====================================================
   ユーティリティ（日付）
===================================================== */

/**
 * 数値を2桁0埋め文字列にする。
 * @param {number} n
 * @returns {string}
 */
function pad(n) {
  return String(n).padStart(2, "0");
}

/**
 * Date → "YYYY-MM-DD"（ローカル日付、タイムゾーンずれ防止）
 * @param {Date} date
 * @returns {string}
 */
function toDateStr(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * "YYYY-MM-DD" → ローカル日付 Date
 * @param {string} s
 * @returns {Date}
 */
function parseDateStr(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * 指定日を含む週の月曜日（00:00:00 正規化）を返す。
 * @param {Date} date
 * @returns {Date}
 */
function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * 日付に N 日加算した新しい Date を返す。
 * @param {Date} date
 * @param {number} n
 * @returns {Date}
 */
function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/**
 * 2つの Date が同じ日かどうか判定する。
 * @param {Date} a
 * @param {Date} b
 * @returns {boolean}
 */
function isSameDate(a, b) {
  return toDateStr(a) === toDateStr(b);
}

/**
 * 今日の 00:00:00 を返す。
 * @returns {Date}
 */
function getToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * 指定週で日表示の初期選択にする曜日インデックスを返す。
 * 今日がその週の平日なら今日、そうでなければ月曜（0）。
 * @param {Date} weekStart - 週の月曜日
 * @returns {number} 0〜4
 */
function getDefaultDayIndex(weekStart) {
  const today = getToday();
  const index = DAY_LABELS.findIndex((_, i) => isSameDate(addDays(weekStart, i), today));
  return index >= 0 ? index : 0;
}

/* =====================================================
   表示モード（日表示 / 週表示）
===================================================== */

/**
 * 実際に使う表示モードを返す。
 * 日表示はスマホ幅のみ。PC 幅で日表示が選ばれていたら週表示にする。
 * @returns {string} VIEW_MODE のいずれか
 */
function getEffectiveViewMode() {
  if (preferredViewMode === VIEW_MODE.DAY && !narrowScreenQuery.matches) return VIEW_MODE.WEEK;
  return preferredViewMode;
}

/**
 * 表示モードの設定を localStorage から読み込む。
 * @returns {void}
 */
function loadViewMode() {
  try {
    const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (Object.values(VIEW_MODE).includes(saved)) preferredViewMode = saved;
  } catch (e) {
    console.warn("表示モード読込エラー:", e);
  }
}

/**
 * 表示モードを変更して保存・再描画する。
 * @param {string} mode - VIEW_MODE のいずれか
 * @returns {void}
 */
function setViewMode(mode) {
  preferredViewMode = mode;
  try {
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch (e) {
    console.warn("表示モード保存エラー:", e);
  }
  renderCalendar();
}

/**
 * 表示切替ボタンの押下状態と、カレンダーのモード用クラスを同期する。
 * @param {string} mode - 実際に使う表示モード
 * @returns {void}
 */
function syncViewModeUI(mode) {
  const isDay = mode === VIEW_MODE.DAY;
  const isList = mode === VIEW_MODE.LIST;
  viewDayBtnEl.setAttribute("aria-pressed", String(isDay));
  viewWeekBtnEl.setAttribute("aria-pressed", String(mode === VIEW_MODE.WEEK));
  viewListBtnEl.setAttribute("aria-pressed", String(isList));
  // 一覧は週に関係なく全件を出すので、週ナビとカレンダーを隠す
  weekNavEl.hidden = isList;
  calendarWrapEl.hidden = isList;
  taskListEl.hidden = !isList;
  calendarWrapEl.classList.toggle("is-day-view", isDay);
  calendarHeaderEl.classList.toggle("is-day-view", isDay);
  calendarGridEl.classList.toggle("is-day-view", isDay);
}

/**
 * 日表示の選択日を前後に動かす。週の端を越えたら前後の週へ移る
 * （金曜の次 → 翌週の月曜、月曜の前 → 前週の金曜）。
 * @param {number} step - +1 で次の日、-1 で前の日
 * @returns {void}
 */
function moveSelectedDay(step) {
  const lastIndex = DAY_LABELS.length - 1;
  const next = selectedDayIndex + step;
  if (next > lastIndex) {
    currentWeekStart = addDays(currentWeekStart, 7);
    selectedDayIndex = 0;
  } else if (next < 0) {
    currentWeekStart = addDays(currentWeekStart, -7);
    selectedDayIndex = lastIndex;
  } else {
    selectedDayIndex = next;
  }
  renderCalendar();
}

/* =====================================================
   ユーティリティ（色・表示）
===================================================== */

/**
 * 授業名から決定的にパレット色を返す（同名 → 常に同色）。
 * @param {string} name
 * @returns {string}
 */
function colorForSubject(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash + name.charCodeAt(i) * (i + 1)) % SUBJECT_COLORS.length;
  }
  return SUBJECT_COLORS[hash];
}

/**
 * 週ラベル文字列を組み立てる（例: "6/15(月) 〜 6/19(金)"）。
 * @param {Date} start - 月曜
 * @param {Date} end   - 金曜
 * @returns {string}
 */
function formatWeekRangeLabel(start, end) {
  const s = `${start.getMonth() + 1}/${start.getDate()}`;
  const e = `${end.getMonth() + 1}/${end.getDate()}`;
  return `${s}(月) 〜 ${e}(金)`;
}

/**
 * 課題の締切緊急度を判定する。完了済みは常に 'normal'。
 * @param {Task} task
 * @returns {'overdue'|'soon'|'normal'}
 */
function getUrgency(task) {
  if (task.completed) return "normal";
  const today = getToday();
  const dl = parseDateStr(task.deadline);
  if (dl < today) return "overdue";
  if (dl <= addDays(today, 1)) return "soon";
  return "normal";
}

/**
 * ブラウザのタブ名（document.title）を更新する。
 * 期限切れ・今日・明日締切の未完了課題があれば「(2) 授業・課題管理」のように件数を付ける。
 * 絞り込みに関係なく全課題で数える（別タブを見ていても気づけるように）。
 * @returns {void}
 */
function updateDocumentTitle() {
  const urgentCount = tasks.filter(t => getUrgency(t) !== "normal").length;
  document.title = (urgentCount > 0 ? `(${urgentCount}) ` : "") + APP_TITLE;
}

/* =====================================================
   ストレージ
===================================================== */

/**
 * tasks を localStorage に保存する。
 * 失敗してもアプリは継続動作させる（Safari プライベートモード等への対策）。
 * @returns {void}
 */
function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (e) {
    console.warn("保存エラー:", e);
    showToast("保存に失敗しました", "error");
  }
}

/**
 * localStorage から tasks を読み込む。
 * データ破損時は空配列にフォールバックする。
 * @returns {void}
 */
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    tasks = raw ? JSON.parse(raw) : [];
    // 旧データ互換: period フィールドがなければ null を付与
    tasks = tasks.map(t => ({ period: null, ...t }));
  } catch (e) {
    console.warn("読込エラー:", e);
    tasks = [];
  }
}

/* =====================================================
   授業メモ（localStorage: memos_v1）
===================================================== */

/**
 * localStorage から授業メモを読み込む。壊れていたら空にする。
 * @returns {void}
 */
function loadMemos() {
  try {
    const raw = localStorage.getItem(MEMO_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    memos = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (e) {
    console.warn("メモ読込エラー:", e);
    memos = {};
  }
}

/**
 * 授業メモを localStorage に保存する。
 * @returns {boolean} 保存に成功したら true
 */
function saveMemos() {
  try {
    localStorage.setItem(MEMO_STORAGE_KEY, JSON.stringify(memos));
    return true;
  } catch (e) {
    console.warn("メモ保存エラー:", e);
    showToast("メモの保存に失敗しました", "error");
    return false;
  }
}

/**
 * 指定した授業のメモを更新して保存する。空文字ならキーごと消す。
 * @param {string} subject - 授業名
 * @param {string} text    - メモ本文
 * @returns {boolean} 保存に成功したら true
 */
function setMemo(subject, text) {
  if (!subject) return false;
  if (text.trim() === "") {
    delete memos[subject];
  } else {
    memos[subject] = text;
  }
  return saveMemos();
}

/**
 * 授業名の変更に合わせてメモを引き継ぐ。
 * 旧授業名の課題が1件も残っておらず、新授業名にメモがまだないときだけ移す
 * （一部の課題だけ名前を変えた場合や、既存の授業にまとめた場合は何もしない）。
 * @param {string} oldSubject - 変更前の授業名
 * @param {string} newSubject - 変更後の授業名
 * @returns {boolean} メモを移したら true
 */
function carryOverMemo(oldSubject, newSubject) {
  if (oldSubject === newSubject || !memos[oldSubject]) return false;
  if (tasks.some(t => t.subject === oldSubject)) return false;
  if (memos[newSubject]) return false;
  memos[newSubject] = memos[oldSubject];
  delete memos[oldSubject];
  return saveMemos();
}

/**
 * 授業名セレクトの該当する選択肢だけ、メモの印を付け直す（全体を作り直さない）。
 * @param {string} subject - 授業名
 * @returns {void}
 */
function updateSubjectOptionMark(subject) {
  const opt = [...subjectFilterSelectEl.options].find(o => o.value === subject);
  if (opt) opt.textContent = memos[subject] ? subject + MEMO_OPTION_MARK : subject;
}

/**
 * 保存待ちのメモがあればすぐ保存する（授業の切替・ページ離脱時用）。
 * @returns {void}
 */
function flushPendingMemo() {
  if (memoSaveTimerId === null) return;
  clearTimeout(memoSaveTimerId);
  memoSaveTimerId = null;
  const subject = memoTextareaEl.dataset.subject;
  if (subject && setMemo(subject, memoTextareaEl.value)) updateSubjectOptionMark(subject);
}

/**
 * 保存状態の表示を更新する。
 * @param {string} text - 表示する文言（空で消す）
 * @returns {void}
 */
function setMemoStatus(text) {
  clearTimeout(memoStatusTimerId);
  memoSaveStatusEl.textContent = text;
  if (text) {
    memoStatusTimerId = setTimeout(() => { memoSaveStatusEl.textContent = ""; }, MEMO_STATUS_CLEAR_MS);
  }
}

/**
 * 授業名の絞り込みに合わせてメモパネルを表示／非表示にする。
 * 授業が選ばれていればその授業のメモを入れる。
 * @returns {void}
 */
function renderMemoPanel() {
  if (!filterSubject) {
    memoPanelEl.hidden = true;
    memoTextareaEl.dataset.subject = "";
    return;
  }
  memoPanelEl.hidden = false;
  memoPanelTitleEl.textContent = `${filterSubject} のメモ`;
  // 入力中（同じ授業）の再描画では中身を上書きしない
  if (memoTextareaEl.dataset.subject !== filterSubject) {
    memoTextareaEl.dataset.subject = filterSubject;
    memoTextareaEl.value = memos[filterSubject] || "";
    setMemoStatus("");
  }
}

/**
 * メモ入力時：少し待ってから保存する（デバウンス）。
 * @returns {void}
 */
function handleMemoInput() {
  const subject = memoTextareaEl.dataset.subject;
  if (!subject) return;
  clearTimeout(memoSaveTimerId);
  memoSaveStatusEl.textContent = "入力中…";
  memoSaveTimerId = setTimeout(() => {
    memoSaveTimerId = null;
    if (setMemo(subject, memoTextareaEl.value)) {
      setMemoStatus("保存しました");
      updateSubjectOptionMark(subject);
    }
  }, MEMO_SAVE_DELAY_MS);
}

/* =====================================================
   データの書き出し・読み込み（tasks_v3 + memos_v1 を1ファイルに）
===================================================== */

/**
 * @typedef {Object} BackupFile
 * @property {string} format     - 常に BACKUP_FORMAT
 * @property {number} version    - BACKUP_VERSION
 * @property {string} exportedAt - 書き出し日時（ISO 文字列）
 * @property {Task[]} tasks      - 課題
 * @property {Object<string, string>} memos - 授業メモ
 */

/**
 * 今のデータを書き出し用のオブジェクトにまとめる。
 * @returns {BackupFile}
 */
function buildBackup() {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    tasks,
    memos,
  };
}

/**
 * 課題1件の形式が正しいか確認する。
 * @param {*} t
 * @returns {boolean}
 */
function isValidTask(t) {
  return !!t && typeof t === "object"
    && (typeof t.id === "number" || typeof t.id === "string")
    && typeof t.subject === "string"
    && typeof t.task === "string"
    && typeof t.deadline === "string" && DATE_STR_PATTERN.test(t.deadline)
    && (t.period === null || t.period === undefined
        || (Number.isInteger(t.period) && t.period >= 1 && t.period <= PERIODS.length))
    && typeof t.completed === "boolean";
}

/**
 * 読み込んだ JSON を確認し、使える形に整えて返す。形式が違えば Error を投げる。
 * @param {*} data - JSON.parse の結果
 * @returns {{tasks: Task[], memos: Object<string, string>}}
 * @throws {Error} message は画面にそのまま出せる文言
 */
function parseBackup(data) {
  if (!data || data.format !== BACKUP_FORMAT) {
    throw new Error("このアプリの書き出しファイルではありません");
  }
  if (typeof data.version !== "number" || data.version > BACKUP_VERSION) {
    throw new Error("新しい版のアプリで書き出したファイルです。ページを再読み込みしてください");
  }
  if (!Array.isArray(data.tasks) || !data.tasks.every(isValidTask)) {
    throw new Error("課題データの形式が正しくありません");
  }
  const rawMemos = data.memos ?? {};
  if (typeof rawMemos !== "object" || Array.isArray(rawMemos)
      || !Object.values(rawMemos).every(v => typeof v === "string")) {
    throw new Error("メモデータの形式が正しくありません");
  }
  return {
    tasks: data.tasks.map(t => ({ ...t, period: t.period ?? null })),
    memos: { ...rawMemos },
  };
}

/**
 * 今のデータを JSON ファイルとしてダウンロードさせる。
 * @returns {void}
 */
function handleExport() {
  flushPendingMemo();
  const json = JSON.stringify(buildBackup(), null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${BACKUP_FILE_PREFIX}-${toDateStr(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`課題 ${tasks.length}件・メモを書き出しました`);
}

/**
 * 読み込み方法の選択待ちのデータ（ダイアログを開いている間だけ入る）。
 * @type {{tasks: Task[], memos: Object<string, string>}|null}
 */
let pendingImport = null;

/**
 * 今のデータに読み込んだデータを足し合わせる（「追加」モード）。
 * - 課題：id（文字列として比較）が同じものは読み込んだ側で上書き、それ以外は追加。
 * - メモ：片方にしかない授業はそのまま。両方にあって内容が違えば、今のメモの後ろに区切り付きで足す
 *         （読み込んだメモがすでに今のメモに含まれていれば何もしない）。
 * 引数は変更せず、新しいオブジェクトを返す。
 * @param {{tasks: Task[], memos: Object<string, string>}} current
 * @param {{tasks: Task[], memos: Object<string, string>}} incoming
 * @returns {{tasks: Task[], memos: Object<string, string>, added: number, updated: number}}
 */
function mergeBackup(current, incoming) {
  const byId = new Map(current.tasks.map(t => [String(t.id), t]));
  let added = 0;
  let updated = 0;
  for (const t of incoming.tasks) {
    const key = String(t.id);
    if (byId.has(key)) updated++; else added++;
    byId.set(key, t);
  }

  const mergedMemos = { ...current.memos };
  for (const [subject, text] of Object.entries(incoming.memos)) {
    const mine = mergedMemos[subject];
    if (!text) continue;
    if (!mine) {
      mergedMemos[subject] = text;
    } else if (!mine.includes(text)) {
      mergedMemos[subject] = mine + MEMO_MERGE_SEPARATOR + text;
    }
  }

  return { tasks: [...byId.values()], memos: mergedMemos, added, updated };
}

/**
 * 選ばれたファイルを確認し、読み込み方法（追加 / 置き換え）を選ぶダイアログを開く。
 * @param {File} file
 * @returns {Promise<void>}
 */
async function handleImportFile(file) {
  let parsed;
  try {
    parsed = parseBackup(JSON.parse(await file.text()));
  } catch (e) {
    const message = e instanceof SyntaxError ? "JSON ファイルとして読めませんでした" : e.message;
    showToast(`読み込めません：${message}`, "error");
    return;
  }
  openImportDialog(parsed);
}

/**
 * 読み込み方法の選択ダイアログを開く。
 * @param {{tasks: Task[], memos: Object<string, string>}} parsed
 * @returns {void}
 */
function openImportDialog(parsed) {
  pendingImport = parsed;
  const memoCount = Object.keys(parsed.memos).length;
  importSummaryEl.textContent =
    `ファイル：課題 ${parsed.tasks.length}件・メモ ${memoCount}件\n` +
    `今のデータ：課題 ${tasks.length}件・メモ ${Object.keys(memos).length}件`;
  importOverlayEl.hidden = false;
  importMergeBtnEl.focus();
}

/**
 * 読み込み方法の選択ダイアログを閉じる（データは変えない）。
 * @returns {void}
 */
function closeImportDialog() {
  importOverlayEl.hidden = true;
  pendingImport = null;
}

/**
 * 選択待ちのデータを指定の方法で反映して保存する。
 * @param {'merge'|'replace'} mode
 * @returns {void}
 */
function applyImport(mode) {
  if (!pendingImport) return;
  const incoming = pendingImport;
  closeImportDialog();
  flushPendingMemo();

  // 「元に戻す」用に、反映前の課題とメモを丸ごと控えておく（配列・オブジェクトは複製）
  const snapshot = takeDataSnapshot();

  let message;
  if (mode === "merge") {
    const result = mergeBackup({ tasks, memos }, incoming);
    tasks = result.tasks;
    memos = result.memos;
    message = `課題 ${result.added}件を追加・${result.updated}件を更新しました`;
  } else {
    tasks = incoming.tasks;
    memos = incoming.memos;
    message = `課題 ${tasks.length}件・メモ ${Object.keys(memos).length}件に置き換えました`;
  }

  saveTasks();
  saveMemos();
  memoTextareaEl.dataset.subject = ""; // 同じ授業を表示中でもメモ欄を読み込んだ内容に更新する
  renderCalendar();
  showUndoToast(message, () => restoreDataSnapshot(snapshot), IMPORT_UNDO_TOAST_DURATION_MS);
}

/**
 * 課題とメモの現在の状態を複製して返す（読み込みの「元に戻す」用）。
 * @returns {{tasks: Task[], memos: Object<string, string>}}
 */
function takeDataSnapshot() {
  return {
    tasks: tasks.map(t => ({ ...t })),
    memos: { ...memos },
  };
}

/**
 * takeDataSnapshot で控えた状態に課題とメモを戻し、保存・再描画する。
 * 読み込み後に行った変更（入力中のメモを含む）も、控えた時点の状態に戻る。
 * @param {{tasks: Task[], memos: Object<string, string>}} snapshot
 * @returns {void}
 */
function restoreDataSnapshot(snapshot) {
  // 保存待ちのメモがあると、戻した直後に上書き保存されてしまうので破棄する
  if (memoSaveTimerId !== null) {
    clearTimeout(memoSaveTimerId);
    memoSaveTimerId = null;
  }
  tasks = snapshot.tasks;
  memos = snapshot.memos;
  saveTasks();
  saveMemos();
  memoTextareaEl.dataset.subject = ""; // メモ欄を戻した内容で読み込み直す
  renderCalendar();
  showToast("読み込み前に戻しました", "success");
}

/* =====================================================
   Toast 通知
===================================================== */

/**
 * 画面下部に一時的な通知を表示する。
 * @param {string} message
 * @param {'success'|'error'} [type='success']
 * @returns {void}
 */
function showToast(message, type = "success") {
  const el = document.createElement("div");
  el.classList.add("toast", `toast-${type}`);
  el.textContent = message;
  toastContainerEl.appendChild(el);
  setTimeout(() => el.remove(), TOAST_DURATION_MS + 300);
}

/**
 * 「元に戻す」ボタン付きのトーストを表示する。押すと onUndo を1回だけ呼んでトーストを消す。
 * 表示時間は既定で UNDO_TOAST_DURATION_MS。新しい「元に戻す」トーストが出たら、古いものは消す
 * （古い操作を後から戻すと、間の操作と食い違うことがあるため）。
 * @param {string} message
 * @param {() => void} onUndo
 * @param {number} [durationMs=UNDO_TOAST_DURATION_MS] - 表示時間（ミリ秒）
 * @returns {void}
 */
function showUndoToast(message, onUndo, durationMs = UNDO_TOAST_DURATION_MS) {
  toastContainerEl.querySelectorAll(".toast-undo").forEach(t => t.remove());

  const el = document.createElement("div");
  el.classList.add("toast", "toast-success", "toast-undo");
  el.style.setProperty("--toast-out-delay", `${durationMs - TOAST_FADE_MS}ms`);
  el.setAttribute("role", "status");

  const text = document.createElement("span");
  text.textContent = message;
  const undoBtn = document.createElement("button");
  undoBtn.type = "button";
  undoBtn.classList.add("toast-undo-btn");
  undoBtn.textContent = "元に戻す";
  undoBtn.addEventListener("click", () => {
    el.remove();
    onUndo();
  }, { once: true });

  el.append(text, undoBtn);
  toastContainerEl.appendChild(el);
  setTimeout(() => el.remove(), durationMs + TOAST_FADE_MS);
}

/**
 * tasks から条件に合う課題を取り除き、元の位置つきで返す（元に戻すときに同じ順へ戻すため）。
 * @param {(t: Task) => boolean} shouldRemove
 * @returns {Array<{index: number, task: Task}>} 取り除いた課題（index の昇順）
 */
function removeTasksWithPositions(shouldRemove) {
  const removed = [];
  tasks.forEach((t, index) => { if (shouldRemove(t)) removed.push({ index, task: t }); });
  tasks = tasks.filter(t => !shouldRemove(t));
  return removed;
}

/**
 * removeTasksWithPositions で取り除いた課題を元の位置に戻し、保存・再描画する。
 * 間に追加された課題があっても消さない（位置が末尾を超える分は末尾に足す）。
 * 同じ id の課題がすでにある場合（読み込みなどで戻っている）は重複させない。
 * @param {Array<{index: number, task: Task}>} removed
 * @returns {void}
 */
function restoreRemovedTasks(removed) {
  const existingIds = new Set(tasks.map(t => String(t.id)));
  removed
    .filter(({ task }) => !existingIds.has(String(task.id)))
    .forEach(({ index, task }) => tasks.splice(Math.min(index, tasks.length), 0, task));
  saveTasks();
  renderCalendar();
  showToast("元に戻しました", "success");
}

/* =====================================================
   絞り込み
===================================================== */

/**
 * 現在の絞り込み条件を適用してリストを返す。
 * @param {Task[]} list
 * @returns {Task[]}
 */
function applyFilters(list) {
  const terms = getSearchTerms();
  return list.filter(t => {
    if (filterStatus === "incomplete" && t.completed) return false;
    if (filterSubject && t.subject !== filterSubject) return false;
    if (terms.length > 0 && !matchesSearch(t, terms)) return false;
    return true;
  });
}

/**
 * 検索欄で Esc を押したとき：文字があれば消して絞り込みを解除、空ならフォーカスを外す。
 * `type="search"` の標準のクリア動作がないブラウザ（iOS の外付けキーボードなど）でも同じ動きにする。
 * 日本語入力の変換中（isComposing）の Esc は変換の取り消しなので何もしない。
 * @param {KeyboardEvent} e
 * @returns {void}
 */
function handleSearchKeydown(e) {
  if (e.key !== "Escape" || e.isComposing) return;
  e.preventDefault();
  if (searchInputEl.value === "") {
    searchInputEl.blur();
    return;
  }
  searchInputEl.value = "";
  searchQuery = "";
  renderCalendar();
}

/**
 * キー入力が文字入力欄（input / textarea / select / contenteditable）に向いているか。
 * @param {EventTarget|null} target
 * @returns {boolean}
 */
function isTypingTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * ページのどこかで「/」を押したら検索欄にフォーカスし、中の文字を選択する（PC 向けショートカット）。
 * 入力欄に文字を打っているとき・モーダル（課題の追加・編集／読み込み）が開いているとき・
 * 修飾キー（Ctrl / Cmd / Alt）付き・日本語変換中は何もしない。
 * @param {KeyboardEvent} e
 * @returns {void}
 */
function handleSearchShortcut(e) {
  if (e.key !== SEARCH_SHORTCUT_KEY || e.isComposing) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (isTypingTarget(e.target)) return;
  if (!modalOverlayEl.hidden || !importOverlayEl.hidden) return;
  e.preventDefault(); // 「/」が検索欄に入力されないように
  searchInputEl.focus();
  searchInputEl.select();
}

/**
 * 検索欄の文字列を、比較用のキーワード配列にする（全角空白も区切りとして扱い、小文字にそろえる）。
 * @returns {string[]} キーワードがなければ空配列
 */
function getSearchTerms() {
  return searchQuery
    .split(SEARCH_TERM_SEPARATOR)
    .map(w => normalizeForSearch(w))
    .filter(Boolean);
}

/**
 * 検索用に文字列をそろえる（全角英数→半角、小文字化）。
 * @param {string} text
 * @returns {string}
 */
function normalizeForSearch(text) {
  return String(text).normalize("NFKC").toLowerCase();
}

/**
 * 課題が検索キーワードをすべて含むか（課題名・授業名が対象の AND 検索）。
 * @param {Task} taskItem
 * @param {string[]} terms - getSearchTerms() の結果
 * @returns {boolean}
 */
function matchesSearch(taskItem, terms) {
  const haystack = normalizeForSearch(`${taskItem.task} ${taskItem.subject}`);
  return terms.every(term => haystack.includes(term));
}

/**
 * 文字列の中で検索キーワードに一致する範囲を、元の文字列の位置で返す。
 * 1文字ずつ normalizeForSearch をかけて「そろえた後の位置 → 元の位置」の対応表を作るので、
 * 全角英字（「Ｗｏｒｄ」）や「㈱」のように長さが変わる文字でも元の文字列の正しい場所を指せる。
 * @param {string} text
 * @param {string[]} terms - getSearchTerms() の結果（そろえ済み）
 * @returns {{start: number, end: number}[]} 重なりをまとめ、start の昇順に並べた範囲（end は含まない）
 */
function findSearchRanges(text, terms) {
  if (terms.length === 0 || !text) return [];
  const chars = Array.from(String(text)); // サロゲートペア（絵文字など）を1文字として扱う
  let normalized = "";
  /** そろえた後の各位置が、元の何文字目（chars の添字）から来たか */
  const sourceIndex = [];
  chars.forEach((ch, i) => {
    const n = normalizeForSearch(ch);
    normalized += n;
    for (let k = 0; k < n.length; k++) sourceIndex.push(i);
  });

  const ranges = [];
  for (const term of terms) {
    let from = 0;
    while (from <= normalized.length - term.length) {
      const at = normalized.indexOf(term, from);
      if (at === -1) break;
      ranges.push({ start: sourceIndex[at], end: sourceIndex[at + term.length - 1] + 1 });
      from = at + term.length;
    }
  }
  ranges.sort((a, b) => a.start - b.start);

  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else merged.push({ ...r });
  }
  // chars の添字を文字列（UTF-16）の位置に直す
  const offsets = [0];
  chars.forEach(ch => offsets.push(offsets[offsets.length - 1] + ch.length));
  return merged.map(r => ({ start: offsets[r.start], end: offsets[r.end] }));
}

/**
 * 要素に文字列を入れ、検索キーワードに一致する部分を <mark class="search-hit"> で囲む。
 * innerHTML は使わず、テキストノードと mark 要素を組み立てる（課題名に < などがあっても安全）。
 * @param {HTMLElement} el
 * @param {string} text
 * @param {string[]} terms - getSearchTerms() の結果。空なら普通に textContent を入れる
 * @returns {void}
 */
function setTextWithSearchHighlight(el, text, terms) {
  const ranges = findSearchRanges(text, terms);
  if (ranges.length === 0) {
    el.textContent = text;
    return;
  }
  el.textContent = "";
  let pos = 0;
  for (const { start, end } of ranges) {
    if (start > pos) el.append(text.slice(pos, start));
    const mark = document.createElement("mark");
    mark.className = SEARCH_HIT_CLASS;
    mark.textContent = text.slice(start, end);
    el.append(mark);
    pos = end;
  }
  if (pos < text.length) el.append(text.slice(pos));
}

/**
 * 授業名セレクトの選択肢を最新の tasks から再構築する。
 * @returns {void}
 */
function refreshSubjectFilterOptions() {
  const subjects = [...new Set(tasks.map(t => t.subject))].sort();
  subjectFilterSelectEl.innerHTML = "";

  const allOpt = document.createElement("option");
  allOpt.value = "";
  allOpt.textContent = "すべての授業";
  subjectFilterSelectEl.appendChild(allOpt);

  subjects.forEach(s => {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = memos[s] ? s + MEMO_OPTION_MARK : s;
    subjectFilterSelectEl.appendChild(opt);
  });

  // 既選択授業が残っていれば保持する
  if (filterSubject && subjects.includes(filterSubject)) {
    subjectFilterSelectEl.value = filterSubject;
  } else {
    filterSubject = "";
  }
}

/* =====================================================
   描画 ── 曜日ヘッダー
===================================================== */

/**
 * カレンダー上部の曜日ヘッダー行を生成する。
 * 時限列の空白セル + 月〜金の各セル。
 * 日表示では時限列の空白を置かず、各曜日セルを「曜日タブ」ボタンにする。
 * @param {Date[]} weekDates - 月〜金の Date 配列
 * @param {Date}   today
 * @param {string} viewMode - VIEW_MODE のいずれか
 * @param {Task[]} filteredTasks - 絞り込み済みの課題リスト（タブの件数バッジ用）
 * @returns {void}
 */
function renderCalendarHeader(weekDates, today, viewMode, filteredTasks) {
  calendarHeaderEl.innerHTML = "";
  const isDayView = viewMode === VIEW_MODE.DAY;

  if (!isDayView) {
    // 時限列の空白
    const spacer = document.createElement("div");
    spacer.classList.add("ch-period-spacer");
    calendarHeaderEl.appendChild(spacer);
  }

  weekDates.forEach((date, i) => {
    const cell = document.createElement(isDayView ? "button" : "div");
    cell.classList.add("ch-day");
    if (isSameDate(date, today)) cell.classList.add("is-today");

    if (isDayView) {
      cell.type = "button";
      const isSelected = i === selectedDayIndex;
      cell.classList.toggle("is-selected", isSelected);
      cell.setAttribute("aria-pressed", String(isSelected));
      cell.addEventListener("click", () => {
        selectedDayIndex = i;
        renderCalendar();
      });
    }

    const nameEl = document.createElement("span");
    nameEl.classList.add("ch-day-name");
    nameEl.textContent = DAY_LABELS[i];

    const dateEl = document.createElement("span");
    dateEl.classList.add("ch-day-date");
    dateEl.textContent = date.getDate();

    cell.appendChild(nameEl);
    cell.appendChild(dateEl);

    if (isDayView) {
      // その日の未完了課題数をバッジで表示（0件なら出さない）
      const dateStr = toDateStr(date);
      const pendingCount = filteredTasks.filter(t => t.deadline === dateStr && !t.completed).length;
      cell.setAttribute(
        "aria-label",
        `${DAY_LABELS[i]}曜 ${date.getDate()}日${pendingCount ? `（未完了 ${pendingCount}件）` : ""}`
      );
      if (pendingCount > 0) {
        const badgeEl = document.createElement("span");
        badgeEl.classList.add("ch-day-badge");
        badgeEl.textContent = pendingCount;
        cell.appendChild(badgeEl);
      }
    }

    calendarHeaderEl.appendChild(cell);
  });
}

/* =====================================================
   描画 ── 時限 × 曜日グリッド
===================================================== */

/**
 * 締切日と時限の表示文字列（例: "12/18(金) 3限"）。
 * @param {Task} taskItem
 * @returns {string}
 */
function formatTaskWhen(taskItem) {
  const d = parseDateStr(taskItem.deadline);
  const dateLabel = `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAY_CHARS[d.getDay()]})`;
  return taskItem.period ? `${dateLabel} ${taskItem.period}限` : dateLabel;
}

/**
 * 1件の課題カード DOM を組み立てる。
 * @param {Task} taskItem
 * @param {{showWhen?: boolean}} [options] - showWhen: 締切日・時限も表示する（一覧用）
 * @returns {HTMLElement}
 */
function buildTaskCard(taskItem, options = {}) {
  const card = document.createElement("div");
  card.classList.add("task-card");

  const urgency = getUrgency(taskItem);
  if (urgency === "overdue") {
    card.classList.add("urgency-overdue");
  } else if (urgency === "soon") {
    card.classList.add("urgency-soon");
  } else if (!taskItem.completed) {
    // 通常 → 授業名カラー
    card.style.backgroundColor = colorForSubject(taskItem.subject);
  }
  if (taskItem.completed) card.classList.add("completed");

  const subjectEl = document.createElement("p");
  subjectEl.classList.add("task-card-subject");
  const searchTerms = getSearchTerms();
  setTextWithSearchHighlight(subjectEl, taskItem.subject, searchTerms);

  const taskEl = document.createElement("p");
  taskEl.classList.add("task-card-task");
  setTextWithSearchHighlight(taskEl, taskItem.task, searchTerms);

  const actions = document.createElement("div");
  actions.classList.add("card-actions");

  const completeBtn = document.createElement("button");
  completeBtn.type = "button";
  completeBtn.classList.add("icon-btn", "complete-btn");
  completeBtn.textContent = taskItem.completed ? "↺" : "✓";
  completeBtn.setAttribute("aria-label", taskItem.completed ? "未完了に戻す" : "完了にする");
  completeBtn.addEventListener("click", () => handleToggleComplete(taskItem));

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.classList.add("icon-btn", "edit-btn");
  editBtn.textContent = "✎";
  editBtn.setAttribute("aria-label", "編集");
  editBtn.addEventListener("click", () => openEditModal(taskItem));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.classList.add("icon-btn", "delete-btn");
  deleteBtn.textContent = "✕";
  deleteBtn.setAttribute("aria-label", "削除");
  deleteBtn.addEventListener("click", () => handleDeleteTask(taskItem));

  actions.appendChild(completeBtn);
  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);

  card.appendChild(subjectEl);
  card.appendChild(taskEl);
  if (options.showWhen) {
    const whenEl = document.createElement("p");
    whenEl.classList.add("task-card-when");
    whenEl.textContent = formatTaskWhen(taskItem);
    card.appendChild(whenEl);
  }
  card.appendChild(actions);

  return card;
}

/**
 * カレンダーグリッド全体（時限行 × 曜日列）を生成する。
 * グリッドは [時限ラベル] [月セル][火セル]...[金セル] の繰り返し。
 * 「時限なし」の課題は最下行（PERIOD_UNSET）にまとめる。
 *
 * 日表示では選択中の曜日の列だけを描画する（時限ラベル + 1列）。
 *
 * @param {Date[]} weekDates - 月〜金の Date 配列（日表示なら選択日のみ）
 * @param {Date}   today
 * @param {Task[]} filteredTasks - 絞り込み済みの課題リスト
 * @returns {void}
 */
function renderCalendarGrid(weekDates, today, filteredTasks) {
  calendarGridEl.innerHTML = "";

  // 表示する時限行の一覧（時限なし課題がある場合のみ PERIOD_UNSET 行を追加）
  const hasUnset = filteredTasks.some(t => !t.period);
  const periodRows = [
    ...PERIODS,
    ...(hasUnset ? [{ num: PERIOD_UNSET, time: "未設定" }] : []),
  ];

  periodRows.forEach(period => {
    // ── 左端：時限ラベルセル ──
    const labelCell = document.createElement("div");
    labelCell.classList.add("period-label");

    const numEl = document.createElement("span");
    numEl.classList.add("period-num");
    numEl.textContent = period.num === PERIOD_UNSET ? "—" : `${period.num}限`;

    const timeEl = document.createElement("span");
    timeEl.classList.add("period-time");
    // 改行を \n → <br> で表現するため innerHTML を使う
    timeEl.innerHTML = period.time.replace("\n", "<br>");

    labelCell.appendChild(numEl);
    if (period.num !== PERIOD_UNSET) labelCell.appendChild(timeEl);
    calendarGridEl.appendChild(labelCell);

    // ── 各曜日のセル（月〜金） ──
    weekDates.forEach(date => {
      const dateStr = toDateStr(date);
      const isToday = isSameDate(date, today);

      // この時限・この日の課題を取り出す
      const cellTasks = filteredTasks
        .filter(t => {
          if (t.deadline !== dateStr) return false;
          if (period.num === PERIOD_UNSET) return !t.period;
          return Number(t.period) === period.num;
        })
        .sort((a, b) => a.completed - b.completed); // 未完了を上に

      const cell = document.createElement("div");
      cell.classList.add("day-cell");
      if (isToday) cell.classList.add("is-today");
      if (cellTasks.length === 0) cell.classList.add("is-empty");

      cellTasks.forEach(t => cell.appendChild(buildTaskCard(t)));
      calendarGridEl.appendChild(cell);
    });
  });
}

/* =====================================================
   描画 ── 課題一覧（締切順）
===================================================== */

/**
 * 課題が一覧のどのグループに入るかを返す。
 * @param {Task} taskItem
 * @returns {string} LIST_GROUPS の id
 */
function getListGroupId(taskItem) {
  if (taskItem.completed) return "done";
  const urgency = getUrgency(taskItem);
  if (urgency === "overdue") return "overdue";
  if (urgency === "soon") return "soon";
  return "later";
}

/**
 * 締切日 → 時限（未設定は最後）の順に比べる。
 * @param {Task} a
 * @param {Task} b
 * @returns {number}
 */
function compareByDeadline(a, b) {
  if (a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
  const pa = a.period || PERIODS.length + 1;
  const pb = b.period || PERIODS.length + 1;
  return pa - pb;
}

/**
 * 絞り込み済みの全課題を、グループ（期限切れ／今日・明日／これから／完了）ごとに締切順で描画する。
 * @param {Task[]} filteredTasks
 * @returns {void}
 */
function renderTaskList(filteredTasks) {
  taskListEl.innerHTML = "";

  if (filteredTasks.length === 0) {
    const empty = document.createElement("p");
    empty.classList.add("empty-hint");
    empty.textContent = getSearchTerms().length > 0
      ? "検索に一致する課題はありません。"
      : "課題はありません。右下の ＋ から追加してください。";
    taskListEl.appendChild(empty);
    return;
  }

  const sorted = [...filteredTasks].sort(compareByDeadline);
  LIST_GROUPS.forEach(group => {
    const items = sorted.filter(t => getListGroupId(t) === group.id);
    if (items.length === 0) return;
    // 完了は新しい順の方が見やすい
    if (group.id === "done") items.reverse();

    const section = document.createElement("section");
    section.classList.add("task-list-group", `task-list-group--${group.id}`);

    const isCollapsed = listGroupCollapseOverrides.has(group.id)
      ? listGroupCollapseOverrides.get(group.id)
      : isListGroupCollapsedByDefault(group.id, items.length);
    const bodyId = `task-list-body-${group.id}`;

    // 見出しはボタンにして、押すとグループを開閉する
    const heading = document.createElement("h2");
    heading.classList.add("task-list-heading");
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.classList.add("task-list-toggle");
    toggleBtn.dataset.groupId = group.id;
    toggleBtn.setAttribute("aria-expanded", String(!isCollapsed));
    toggleBtn.setAttribute("aria-controls", bodyId);
    toggleBtn.textContent = `${group.label}（${items.length}）`;
    heading.appendChild(toggleBtn);

    // 「完了」グループには、古い完了済みをまとめて削除するボタンを付ける（対象があるときだけ）
    if (group.id === "done") {
      const oldDoneCount = items.filter(isOldCompletedTask).length;
      if (oldDoneCount > 0) {
        const purgeBtn = document.createElement("button");
        purgeBtn.type = "button";
        purgeBtn.classList.add("task-list-purge");
        purgeBtn.textContent = `古い完了を削除（${oldDoneCount}）`;
        purgeBtn.title = `締切から${OLD_DONE_THRESHOLD_DAYS}日以上たった完了済みの課題を削除します`;
        heading.appendChild(purgeBtn);
      }
    }
    section.appendChild(heading);

    const body = document.createElement("div");
    body.id = bodyId;
    body.classList.add("task-list-body");
    body.hidden = isCollapsed;
    items.forEach(t => body.appendChild(buildTaskCard(t, { showWhen: true })));
    section.appendChild(body);

    taskListEl.appendChild(section);
  });
}

/**
 * ユーザーがまだ開閉していないグループを、最初から折りたたむかどうか。
 * 完了済みが多いと一覧が長くなるので、「完了」だけ件数が多いときに畳む。
 * @param {string} groupId - LIST_GROUPS の id
 * @param {number} itemCount - そのグループの件数
 * @returns {boolean}
 */
function isListGroupCollapsedByDefault(groupId, itemCount) {
  return groupId === "done" && itemCount > DONE_GROUP_AUTO_COLLAPSE_COUNT;
}

/**
 * 一覧のグループ見出しが押されたら、そのグループを開閉する。
 * 一覧はたびたび作り直されるので、親の taskListEl でまとめて受け取る（イベント委譲）。
 * @param {MouseEvent} event
 * @returns {void}
 */
function handleListGroupToggle(event) {
  if (event.target.closest(".task-list-purge")) {
    handlePurgeOldCompleted();
    return;
  }
  const toggleBtn = event.target.closest(".task-list-toggle");
  if (!toggleBtn) return;
  const groupId = toggleBtn.dataset.groupId;
  const body = document.getElementById(toggleBtn.getAttribute("aria-controls"));
  const willCollapse = toggleBtn.getAttribute("aria-expanded") === "true";

  listGroupCollapseOverrides.set(groupId, willCollapse);

  toggleBtn.setAttribute("aria-expanded", String(!willCollapse));
  if (body) body.hidden = willCollapse;
}

/* =====================================================
   描画 ── エントリーポイント
===================================================== */

/**
 * ヘッダー・グリッド・週ラベルをすべて再描画する。
 * 状態変数（tasks / filterStatus / filterSubject / currentWeekStart）
 * を参照するため、これらを変更した後に必ず呼び出す。
 * @returns {void}
 */
function renderCalendar() {
  const today     = getToday();
  const weekDates = DAY_LABELS.map((_, i) => addDays(currentWeekStart, i));

  // タブ名に急ぎの件数
  updateDocumentTitle();

  // 週ラベル更新
  weekRangeLabelEl.textContent = formatWeekRangeLabel(weekDates[0], weekDates[4]);

  // 授業名セレクト更新
  refreshSubjectFilterOptions();

  // 授業メモ（授業で絞り込んでいるときだけ）
  renderMemoPanel();

  // 表示モード（スマホ幅のみ日表示あり）
  const viewMode = getEffectiveViewMode();
  syncViewModeUI(viewMode);

  // 絞り込み適用
  const filtered = applyFilters(tasks);

  // 一覧モード：週に関係なく全件を締切順で表示して終わり
  if (viewMode === VIEW_MODE.LIST) {
    emptyHintEl.hidden = true;
    renderTaskList(filtered);
    return;
  }

  // 空状態ヒント
  // ── この週に該当課題があるかどうかを判定 ──
  const weekDateStrs = new Set(weekDates.map(d => toDateStr(d)));
  const hasTasksThisWeek = filtered.some(t => weekDateStrs.has(t.deadline));
  // この週に表示する課題が1件もなければヒントを出す（他の週に課題があっても出す）
  emptyHintEl.hidden = hasTasksThisWeek;
  const isSearching = getSearchTerms().length > 0;
  emptyHintDefaultEl.hidden = isSearching;
  emptyHintSearchEl.hidden = !isSearching;

  // ヘッダー & グリッド描画
  renderCalendarHeader(weekDates, today, viewMode, filtered);
  const gridDates = viewMode === VIEW_MODE.DAY ? [weekDates[selectedDayIndex]] : weekDates;
  renderCalendarGrid(gridDates, today, filtered);
}

/* =====================================================
   操作ハンドラー（完了切替・削除）
===================================================== */

/**
 * 課題の完了フラグを反転し、保存・再描画・Toast を実行する。
 * @param {Task} taskItem
 * @returns {void}
 */
function handleToggleComplete(taskItem) {
  taskItem.completed = !taskItem.completed;
  saveTasks();
  renderCalendar();
  showToast(taskItem.completed ? "完了にしました ✓" : "未完了に戻しました", "success");
}

/**
 * 課題を削除し、保存・再描画・Toast を実行する。
 * @param {Task} taskItem
 * @returns {void}
 */
function handleDeleteTask(taskItem) {
  const removed = removeTasksWithPositions(t => t.id === taskItem.id);
  saveTasks();
  renderCalendar();
  showUndoToast("課題を削除しました", () => restoreRemovedTasks(removed));
}

/**
 * 完了済みで、締切から OLD_DONE_THRESHOLD_DAYS 日以上たった課題かどうか。
 * @param {Task} taskItem
 * @returns {boolean}
 */
function isOldCompletedTask(taskItem) {
  if (!taskItem.completed) return false;
  const thresholdDate = addDays(getToday(), -OLD_DONE_THRESHOLD_DAYS);
  return parseDateStr(taskItem.deadline) <= thresholdDate;
}

/**
 * 一覧に表示中（絞り込み済み）の「古い完了」課題を、確認のうえまとめて削除する。
 * 授業で絞り込んでいるときは、その授業の分だけが対象になる。
 * @returns {void}
 */
function handlePurgeOldCompleted() {
  const targetIds = new Set(applyFilters(tasks).filter(isOldCompletedTask).map(t => t.id));
  if (targetIds.size === 0) return;

  const message = `締切から${OLD_DONE_THRESHOLD_DAYS}日以上たった完了済みの課題 ${targetIds.size} 件を削除します。\nよろしいですか？（削除直後なら「元に戻す」で戻せます）`;
  if (!window.confirm(message)) return;

  const removed = removeTasksWithPositions(t => targetIds.has(t.id));
  saveTasks();
  renderCalendar();
  showUndoToast(`${removed.length} 件の古い完了を削除しました`, () => restoreRemovedTasks(removed));
}

/* =====================================================
   モーダル操作
===================================================== */

/**
 * モーダルを新規追加モードで開く。
 * @returns {void}
 */
function openAddModal() {
  editingTaskId = null;
  modalTitleEl.textContent = "課題を追加";
  submitButtonEl.textContent = "追加する";
  subjectInputEl.value  = "";
  taskInputEl.value     = "";
  periodInputEl.value   = "";
  deadlineInputEl.value = "";

  modalOverlayEl.hidden = false;
  subjectInputEl.focus();
}

/**
 * モーダルを編集モードで開き、既存値をプリセットする。
 * @param {Task} taskItem
 * @returns {void}
 */
function openEditModal(taskItem) {
  editingTaskId = taskItem.id;
  modalTitleEl.textContent = "課題を編集";
  submitButtonEl.textContent = "保存する";
  subjectInputEl.value  = taskItem.subject;
  taskInputEl.value     = taskItem.task;
  periodInputEl.value   = taskItem.period != null ? String(taskItem.period) : "";
  deadlineInputEl.value = taskItem.deadline;

  modalOverlayEl.hidden = false;
  subjectInputEl.focus();
}

/**
 * モーダルを閉じて編集状態をリセットする。
 * @returns {void}
 */
function closeModal() {
  modalOverlayEl.hidden = true;
  editingTaskId = null;
}

/**
 * フォーム送信処理。
 * editingTaskId が設定されていれば更新、なければ新規追加。
 * @returns {void}
 */
function handleSubmitTaskForm() {
  const subject  = subjectInputEl.value.trim();
  const task     = taskInputEl.value.trim();
  const periodRaw = periodInputEl.value;
  const deadline = deadlineInputEl.value;
  const period   = periodRaw !== "" ? Number(periodRaw) : null;

  if (!subject || !task || !deadline) {
    showToast("授業名・課題名・締切日を入力してください", "error");
    return;
  }

  if (editingTaskId !== null) {
    // 既存課題の更新
    const target = tasks.find(t => t.id === editingTaskId);
    if (target) {
      const oldSubject = target.subject;
      target.subject  = subject;
      target.task     = task;
      target.period   = period;
      target.deadline = deadline;

      // 授業名を変えたら：メモを引き継ぎ、旧授業で絞り込み中なら新しい授業名に追従する
      if (oldSubject !== subject) {
        flushPendingMemo();
        carryOverMemo(oldSubject, subject);
        if (filterSubject === oldSubject && !tasks.some(t => t.subject === oldSubject)) {
          filterSubject = subject;
        }
      }
    }
    showToast("課題を更新しました", "success");
  } else {
    // 新規追加
    /** @type {Task} */
    const newTask = {
      id: Date.now(),
      subject,
      task,
      period,
      deadline,
      completed: false,
    };
    tasks.push(newTask);
    showToast("課題を追加しました ✓", "success");
  }

  saveTasks();

  // 追加・編集した課題の週へ自動移動
  const deadlineDate = parseDateStr(deadline);
  currentWeekStart = getMonday(deadlineDate);
  // 日表示でもその課題が見えるよう、締切の曜日を選択する（土日なら金曜）
  const weekdayIndex = (deadlineDate.getDay() + 6) % 7; // 月=0 … 日=6
  selectedDayIndex = Math.min(weekdayIndex, DAY_LABELS.length - 1);
  renderCalendar();
  closeModal();
}

/* =====================================================
   イベントリスナー
===================================================== */

// 週ナビゲーション
prevWeekBtnEl.addEventListener("click", () => {
  currentWeekStart = addDays(currentWeekStart, -7);
  renderCalendar();
});
nextWeekBtnEl.addEventListener("click", () => {
  currentWeekStart = addDays(currentWeekStart, 7);
  renderCalendar();
});
todayBtnEl.addEventListener("click", () => {
  currentWeekStart = getMonday(new Date());
  selectedDayIndex = getDefaultDayIndex(currentWeekStart);
  renderCalendar();
});

// 表示切替（日表示 / 週表示）
viewDayBtnEl.addEventListener("click", () => setViewMode(VIEW_MODE.DAY));
viewWeekBtnEl.addEventListener("click", () => setViewMode(VIEW_MODE.WEEK));
viewListBtnEl.addEventListener("click", () => setViewMode(VIEW_MODE.LIST));

// 一覧のグループ見出しで開閉
taskListEl.addEventListener("click", handleListGroupToggle);

// 画面幅がスマホ⇔PC をまたいだら描画し直す（端末の回転・ウィンドウ幅変更）
narrowScreenQuery.addEventListener("change", renderCalendar);

// 日表示：グリッドを左右にスワイプして前後の曜日へ
/** @type {{x: number, y: number}|null} スワイプ開始位置 */
let swipeStart = null;
calendarGridEl.addEventListener("touchstart", e => {
  if (getEffectiveViewMode() !== VIEW_MODE.DAY || e.touches.length !== 1) {
    swipeStart = null;
    return;
  }
  swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
calendarGridEl.addEventListener("touchend", e => {
  if (!swipeStart) return;
  const dx = e.changedTouches[0].clientX - swipeStart.x;
  const dy = e.changedTouches[0].clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE_PX) return;
  if (Math.abs(dx) < Math.abs(dy) * SWIPE_DIRECTION_RATIO) return;
  // 左へスワイプ = 次の日、右へスワイプ = 前の日
  moveSelectedDay(dx < 0 ? 1 : -1);
}, { passive: true });

// FAB / モーダル
fabAddBtnEl.addEventListener("click", openAddModal);
modalCloseBtnEl.addEventListener("click", closeModal);
modalOverlayEl.addEventListener("click", e => {
  if (e.target === modalOverlayEl) closeModal();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !modalOverlayEl.hidden) closeModal();
});

// フォーム送信
submitButtonEl.addEventListener("click", handleSubmitTaskForm);

// 絞り込み
filterAllBtnEl.addEventListener("click", () => {
  filterStatus = "all";
  filterAllBtnEl.classList.add("is-active");
  filterIncompleteBtnEl.classList.remove("is-active");
  renderCalendar();
});
filterIncompleteBtnEl.addEventListener("click", () => {
  filterStatus = "incomplete";
  filterIncompleteBtnEl.classList.add("is-active");
  filterAllBtnEl.classList.remove("is-active");
  renderCalendar();
});
subjectFilterSelectEl.addEventListener("change", e => {
  flushPendingMemo();
  filterSubject = e.target.value;
  renderCalendar();
});

// 検索（入力のたびに絞り込む。件数が少ないのでその場で描き直して問題ない）
searchInputEl.addEventListener("input", e => {
  searchQuery = e.target.value;
  renderCalendar();
});
searchInputEl.addEventListener("keydown", handleSearchKeydown);
document.addEventListener("keydown", handleSearchShortcut);

// 授業メモ
memoTextareaEl.addEventListener("input", handleMemoInput);
memoTextareaEl.addEventListener("blur", flushPendingMemo);
window.addEventListener("pagehide", flushPendingMemo);

// 開きっぱなしで日付が変わっても、画面に戻ったときに色分け・タブ名を今日基準で描き直す
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") renderCalendar();
});

// データの書き出し・読み込み
exportBtnEl.addEventListener("click", handleExport);
importBtnEl.addEventListener("click", () => importFileInputEl.click());
importFileInputEl.addEventListener("change", () => {
  const file = importFileInputEl.files[0];
  importFileInputEl.value = ""; // 同じファイルを続けて選べるように
  if (file) handleImportFile(file);
});
importMergeBtnEl.addEventListener("click", () => applyImport("merge"));
importReplaceBtnEl.addEventListener("click", () => applyImport("replace"));
importCancelBtnEl.addEventListener("click", closeImportDialog);
importCloseBtnEl.addEventListener("click", closeImportDialog);
importOverlayEl.addEventListener("click", (e) => {
  if (e.target === importOverlayEl) closeImportDialog();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !importOverlayEl.hidden) closeImportDialog();
});

/* =====================================================
   初期化
===================================================== */

loadTasks();
loadMemos();
loadViewMode();
renderCalendar();