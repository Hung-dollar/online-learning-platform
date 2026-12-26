const ANSWER_MAP = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  1: 0,
  2: 1,
  3: 2,
  4: 3,
};

const QUESTION_START_RE = /^(?:(?:câu|cau|question)\s*\d+\s*[:.)]\s*|\d+\s*[.)]\s+)/i;
const QUESTION_PREFIX_STRIP_RE = /^(?:(?:câu|cau|question)\s*\d+\s*[:.)]\s*|\d+\s*[.)]\s+)/i;
const OPTION_LINE_RE = /^(\*?)\s*([A-Da-d])\s*[.):-]\s*(.+)$/;
const ANSWER_LINE_RE = /^(?:đáp\s*án(?:\s*đúng)?|dap\s*an(?:\s*dung)?|answer|ans)\s*[:-]?\s*([A-Da-d1-4])\b/i;

export const SAMPLE_BULK_TEXT = `Câu 1: Giao thức nào mã hóa dữ liệu truyền tải trên Web?
A. HTTP
*B. HTTPS
C. FTP
D. Telnet

Câu 2: Mã trạng thái HTTP nào biểu thị người dùng chưa đăng nhập?
A. 200 OK
B. 404 Not Found
C. 401 Unauthorized
D. 500 Internal Server Error
Đáp án: C`;

function parseAnswerToken(token) {
  if (!token) return null;
  const key = String(token).trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(ANSWER_MAP, key) ? ANSWER_MAP[key] : null;
}

export function parseBulkQuizText(rawText) {
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n');
  if (!normalized.trim()) {
    return { questions: [], errors: [] };
  }

  const lines = normalized.split('\n');
  const blocks = [];
  let current = [];
  let currentHasOption = false;

  const flush = () => {
    const cleaned = current.map((l) => l.trim()).filter(Boolean);
    if (cleaned.length > 0) {
      blocks.push(cleaned);
    }
    current = [];
    currentHasOption = false;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    if (currentHasOption && QUESTION_START_RE.test(trimmed)) {
      flush();
    }
    if (OPTION_LINE_RE.test(trimmed)) {
      currentHasOption = true;
    }
    current.push(trimmed);
  }
  flush();

  const questions = [];
  const errors = [];

  blocks.forEach((blockLines, idx) => {
    const blockLabel = `Câu ${idx + 1}`;
    const stemLines = [];
    const options = ['', '', '', ''];
    const seenOption = [false, false, false, false];
    let correctIndex = null;
    let startedOptions = false;

    for (const line of blockLines) {
      const answerMatch = line.match(ANSWER_LINE_RE);
      if (answerMatch && startedOptions) {
        const parsed = parseAnswerToken(answerMatch[1]);
        if (parsed !== null) {
          correctIndex = parsed;
        }
        continue;
      }

      const optMatch = line.match(OPTION_LINE_RE);
      if (optMatch) {
        startedOptions = true;
        const isStarred = optMatch[1] === '*';
        const optIdx = ANSWER_MAP[optMatch[2].toUpperCase()];
        const optText = optMatch[3].trim();
        options[optIdx] = optText;
        seenOption[optIdx] = Boolean(optText);
        if (isStarred) {
          correctIndex = optIdx;
        }
        continue;
      }

      if (!startedOptions) {
        stemLines.push(line);
      } else {
        // Nối dòng mô tả phụ vào câu hỏi nếu không khớp đáp án
        errors.push(`${blockLabel}: dòng không hợp lệ "${line}"`);
        return;
      }
    }

    const questionText = stemLines.join(' ').replace(QUESTION_PREFIX_STRIP_RE, '').trim();
    if (!questionText) {
      errors.push(`${blockLabel}: thiếu nội dung câu hỏi`);
      return;
    }

    const missingLabels = ['A', 'B', 'C', 'D'].filter((_, i) => !seenOption[i]);
    if (missingLabels.length > 0) {
      errors.push(`${blockLabel}: thiếu phương án ${missingLabels.join(', ')}`);
      return;
    }

    if (correctIndex === null || correctIndex < 0 || correctIndex > 3) {
      errors.push(
        `${blockLabel}: chưa đánh dấu đáp án đúng (thêm dấu * trước phương án hoặc dòng "Đáp án: A/B/C/D")`,
      );
      return;
    }

    questions.push({
      question_text: questionText,
      options,
      correct_index: correctIndex,
    });
  });

  return { questions, errors };
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function parseQuizCsv(csvText) {
  const cleaned = String(csvText || '').replace(/^\uFEFF/, '');
  if (!cleaned.trim()) {
    return { questions: [], errors: ['Tệp CSV rỗng'] };
  }

  const rawRows = parseCsvRows(cleaned);
  const questions = [];
  const errors = [];

  rawRows.forEach((cols, idx) => {
    const rowNum = idx + 1;
    const trimmedCols = cols.map((c) => c.trim());
    if (trimmedCols.every((c) => c === '')) {
      return;
    }

    // Tự động bỏ qua dòng tiêu đề nếu khớp tên cột phổ biến
    if (idx === 0 && /question|câu\s*hỏi|nội\s*dung/i.test(trimmedCols[0])) {
      return;
    }

    if (trimmedCols.length < 6) {
      errors.push(
        `Dòng ${rowNum}: cần đủ 6 cột (question_text, option_a, option_b, option_c, option_d, correct_answer)`,
      );
      return;
    }

    const [questionText, optA, optB, optC, optD, rawCorrect] = trimmedCols;
    if (!questionText) {
      errors.push(`Dòng ${rowNum}: thiếu nội dung câu hỏi`);
      return;
    }
    const options = [optA, optB, optC, optD];
    if (options.some((o) => !o)) {
      errors.push(`Dòng ${rowNum}: cần điền đầy đủ 4 phương án A, B, C, D`);
      return;
    }

    const correctIndex = parseAnswerToken(rawCorrect);
    if (correctIndex === null) {
      errors.push(`Dòng ${rowNum}: cột đáp án đúng "${rawCorrect}" không hợp lệ (chỉ nhận A-D hoặc 1-4)`);
      return;
    }

    questions.push({
      question_text: questionText,
      options,
      correct_index: correctIndex,
    });
  });

  return { questions, errors };
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateSampleQuizCsv() {
  const rows = [
    ['question_text', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_answer'],
    [
      'Giao thức nào dùng để mã hóa dữ liệu trên Web?',
      'HTTP',
      'HTTPS',
      'FTP',
      'Telnet',
      'B',
    ],
    [
      'Thuộc tính cookie nào giúp ngăn JavaScript đọc session?',
      'HttpOnly',
      'Domain',
      'Path',
      'Max-Age',
      'A',
    ],
    [
      'Phương thức HTTP nào phù hợp nhất để xóa một tài nguyên?',
      'GET',
      'POST',
      'PUT',
      'DELETE',
      'D',
    ],
  ];
  return `\uFEFF${rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n')}\r\n`;
}
