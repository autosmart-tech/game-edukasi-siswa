/**
 * Google Apps Script (Code.gs) — Penghubung Google Spreadsheet dengan Cloudflare Workers
 * Game Edukasi 3D MIS UNGGULAN AL-QUR'AN
 *
 * Cara pasang:
 * 1. Buka Google Spreadsheet baru -> menu Ekstensi -> Apps Script.
 * 2. Hapus kode bawaan dan tempel seluruh script ini, lalu Simpan.
 * 3. (Opsional tapi disarankan) Isi SECRET_TOKEN jika ingin menyamakan dengan GSHEET_WEBHOOK_SECRET di Cloudflare.
 * 4. Klik Terapkan -> Deployment baru -> Jenis: Aplikasi Web.
 *    - Jalankan sebagai: Saya (email Anda)
 *    - Yang memiliki akses: Siapa saja
 * 5. Salin URL Web App (https://script.google.com/macros/s/.../exec)
 *    lalu tempel di Panel Kepsek/Admin -> Pengaturan Spreadsheet (.gs).
 */

const SECRET_TOKEN = ''; // Kosongkan jika tidak memakai token rahasia, atau samakan dengan GSHEET_WEBHOOK_SECRET
const SHEET_NILAI = 'Rekap Nilai';
const SHEET_SOAL = 'Bank Soal';

function jsonOut(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getOrCreateScoresSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NILAI);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NILAI);
    sheet.appendRow([
      'Waktu',
      'Nama Siswa',
      'No Absen',
      'Sekolah',
      'Kelas',
      'Mata Pelajaran',
      'Skor',
      'Koin',
      'Nyawa Sisa',
      'Gerbang',
      'Status',
      'ID Rekap',
    ]);
    sheet.getRange(1, 1, 1, 12).setFontWeight('bold').setBackground('#e0f2fe');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getOrCreateQuestionsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_SOAL);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_SOAL);
    sheet.appendRow([
      'Mapel',
      'Kelas',
      'Pertanyaan',
      'Pilihan A',
      'Pilihan B',
      'Pilihan C',
      'Pilihan D',
      'Kunci (A/B/C/D)',
      'Pembahasan',
    ]);
    sheet.getRange(1, 1, 1, 9).setFontWeight('bold').setBackground('#dcfce7');
    sheet.setFrozenRows(1);
    sheet.appendRow([
      'Matematika',
      1,
      'Hasil dari 4 + 3 adalah ...',
      '5',
      '6',
      '7',
      '8',
      'C',
      '4 ditambah 3 sama dengan 7.',
    ]);
  }
  return sheet;
}

function checkSecret(provided) {
  if (!SECRET_TOKEN) return true;
  return String(provided || '') === SECRET_TOKEN;
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (!checkSecret(params.secret)) {
      return jsonOut({ ok: false, error: 'Secret token tidak valid.' });
    }

    const action = params.action || 'exportQuestions';
    if (action === 'exportQuestions') {
      const sheet = getOrCreateQuestionsSheet();
      const values = sheet.getDataRange().getValues();
      const questions = [];
      const keyMap = { A: 0, B: 1, C: 2, D: 3, '0': 0, '1': 1, '2': 2, '3': 3 };

      for (let i = 1; i < values.length; i++) {
        const row = values[i];
        const subject = String(row[0] || '').trim();
        const grade = Number(row[1] || 1);
        const soal = String(row[2] || '').trim();
        const pA = String(row[3] || '').trim();
        const pB = String(row[4] || '').trim();
        const pC = String(row[5] || '').trim();
        const pD = String(row[6] || '').trim();
        const kunciRaw = String(row[7] || 'A').trim().toUpperCase();
        const pembahasan = String(row[8] || '').trim();

        if (!soal || !pA || !pB || !pC || !pD) continue;
        questions.push({
          subject: subject || 'Matematika',
          grade: grade >= 1 && grade <= 6 ? grade : 1,
          soal: soal,
          pilihan: [pA, pB, pC, pD],
          jawaban: keyMap[kunciRaw] !== undefined ? keyMap[kunciRaw] : 0,
          pembahasan: pembahasan || 'Jawaban benar!',
        });
      }

      return jsonOut({ ok: true, questions: questions });
    }

    return jsonOut({ ok: true, message: 'Code.gs aktif.' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    if (!checkSecret(body.secret)) {
      return jsonOut({ ok: false, error: 'Secret token tidak valid.' });
    }

    const sheet = getOrCreateScoresSheet();
    const results = Array.isArray(body.results) ? body.results : [];
    if (results.length === 0) {
      return jsonOut({ ok: true, added: 0 });
    }

    const lastRow = sheet.getLastRow();
    const existingIds = new Set();
    if (lastRow >= 2) {
      const idCol = sheet.getRange(2, 12, lastRow - 1, 1).getValues();
      for (let i = 0; i < idCol.length; i++) {
        if (idCol[i][0]) existingIds.add(String(idCol[i][0]));
      }
    }

    let added = 0;
    const rowsToAppend = [];
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (!r || !r.id || existingIds.has(String(r.id))) continue;
      existingIds.add(String(r.id));
      const waktu = r.createdAtMs
        ? Utilities.formatDate(new Date(r.createdAtMs), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss')
        : '';
      rowsToAppend.push([
        waktu,
        r.studentName || '-',
        r.absen || '-',
        r.schoolName || '-',
        Number(r.grade || 1),
        r.subject || '-',
        Number(r.score || 0),
        Number(r.coins || 0),
        Number(r.livesLeft || 0),
        String(Number(r.gatesCleared || 0)) + '/5',
        r.status || 'Selesai',
        String(r.id),
      ]);
      added += 1;
    }

    if (rowsToAppend.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, 12).setValues(rowsToAppend);
    }

    return jsonOut({ ok: true, added: added });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}
